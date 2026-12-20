import { type BusinessCase, type AblInput, type AblOrders } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { LoanPlan } from '../bank/demand';
import { exp } from '../core/dmath';
import { materialThreshold } from '../bank/material';
import { totalDeposits } from '../bank/measures';
import { capitalRoom } from '../bank/capital';
import { hashString, hex64 } from '../core/hash';
import { debit, credit, post, entriesBetween } from '../accounting/ledger';
import { roundHalfAway as round, cents } from '../core/money';
import type { Rng } from '../core/rng';
import { decisionsOf, type EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { demandMultiple } from '../markets/loan-demand';
import { demandInputs } from '../game/credit';
import type { Desk, Plan } from './service';

export const ablProduct = 'abl';
const product = (c: Catalog) => c.loans.findIndex(p => p.id === ablProduct);
interface Facility {
  id: number; borrower: string; pledge: string; expires: number; limit: number; spread: number;
  ar: number[]; inventory: number; mark: number; defect: string; certificate: number; audited: number;
  funded: number; pending: number; deferred: number; late: number; deficiency: number; arrears: number;
  opened: number; material: boolean; watch: boolean;
  failedAt?: number; estate: number; releaseAt?: number; proceeds?: number;
}
export interface Book { next: number; lines: Facility[]; pipeline: number; successor?: string }
export function invalidAblOrders(o: AblOrders, old: Book | undefined, month: number, exit: boolean) {
  return (!!o.successor && (!exit || !!old?.successor || !old?.lines.length)) || o.notices.some(n => {
    const f = old?.lines.find(x => x.id === n.id);
    if (!f) return true;
    if (n.status === 'discharge' || n.status === 'liquidate')
      return f.failedAt !== n.failedAt || (n.status === 'discharge' ? !f.pending || f.releaseAt !== undefined : !f.estate || f.proceeds !== undefined || Number(n.proceeds) > f.estate);
    return f.failedAt !== undefined || (n.status === 'renew' && (exit || f.expires !== month)) ||
      (n.status === 'withdraw' && (!f.pending || f.releaseAt !== undefined)) ||
      (n.status === 'missed' && !f.funded) || (n.status === 'cure' && !f.late && !f.deficiency);
  });
}

// Underwrite the entire commitment on the prior close. Existing tenders
// rank ahead of discretionary growth, including after suspension or runoff.
export function lockAbl(parts: EngineParts, s: GameState, d: Desk, b: BusinessCase, a: Plan, netCash: number, seniorCash: number, priorRisk: number) {
  const { catalog: c, config: { abl: q, marketDynamics: md }, } = parts;
  const t = b.terms.abl;
  if (!t) throw Error('Missing abl mandate');
  const cap = s.bank.capital, group = s.organization.parent?.review, chosen = decisionsOf(s);
  const value = cap?.totalCapital ?? 0;
  const single = Math.floor(value * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * chosen.material.houseLimitShare));
  const prior = d.history.at(-1)?.abl;
  const disrupted = !!s.incidents.tail;
  const authorized = !!(a.authority && a.operational && a.staffing && a.funding && t.reviewed && t.accepted &&
    a.month < t.expires && !disrupted && !s.runs.player.months && cap?.wellCapitalized && !cap.deNovoLeverageShortfall &&
    !s.enforcement.held && s.compliance.strength.length && !(group && (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet))) &&
    t.limit <= single && !(a.policy.mode !== 'manual' && (prior?.deficiency || prior?.charged || prior?.blocked || prior?.late)));
  const deposits = totalDeposits(c, s.bank.ledger.balances);
  const floor = deposits * chosen.minimumCashShareOfDeposits;
  const available = netCash - seniorCash;
  const team = c.config.service.pools.abl;
  const cashRoom = Math.floor(available - floor - a.fixed - a.payroll - a.severance - a.termination -
    a.prices * (team.step + (a.opening + a.room) * (team.each + q.audit)) - (prior?.unused ?? 0));
  const cash = Math.max(0, cashRoom);
  const limits = cap && capitalRoom(cap, chosen.capitalTargets).byTarget;
  const risk = priorRisk +
    (prior?.unused ?? 0) * (1 - Number(c.loanCommitmentConversion[product(c)]));
  const cet1 = Math.floor((limits?.cet1 ?? 0) - risk), total = Math.floor((limits?.total ?? 0) - risk);
  const { cet1: cet1Target, total: totalTarget, leverage: leverageTarget } = chosen.capitalTargets;
  const leverage = Math.floor((limits?.leverage ?? 0) * leverageTarget);
  const underwriting = {
    openingEntries: entriesBetween(s.bank.ledger, a.month, a.month).length, netCash, deposits, cashFloor: chosen.minimumCashShareOfDeposits,
    seniorCash, seniorRisk: priorRisk, priorUnused: prior?.unused ?? 0, serviceRoom: a.room,
    equity: cap?.cet1 ?? 0, totalCapital: value, tier1: cap?.tier1 ?? 0, rwa: cap?.riskWeightedAssets ?? 0,
    leverageAssets: cap?.leverageAssets ?? 0, leverageTarget, houseLimitShare: chosen.material.houseLimitShare, authorized
  };
  const headroom = Math.min(cet1, total);
  const capital = Math.max(0, headroom);
  const eligible = authorized && cashRoom >= 0 && headroom >= 0 && leverage >= 0;
  const aggregate = Math.floor(value * q.aggregate);
  a.room = eligible ? Math.max(0, Math.floor(Math.min(a.room, cash / t.limit, capital / t.limit, aggregate / t.limit - a.opening))) : 0;
  if (disrupted) { a.limit = 0; a.operational = false; }
  if (!a.room) { a.portable = 0; a.transferred = !!d.history.at(-1)?.transferred; }
  const orders = d.ablOrders ?? { notices: [] };
  delete d.ablOrders;
  const demand = s.macro ? demandMultiple(md, 'ci', demandInputs(c, s.macro)) : 1;
  return { underwriting, orders, disrupted, exit: d.exit !== undefined, eligible, cash, capital, cet1, total, leverage, cet1Target, totalTarget, single, aggregate, demand };
}

// Take from cleared, approved commercial borrowers before any ordinary
// pipeline, guarantee, material-credit formation or lender commission.
export function carve(c: Catalog, plan: LoanPlan, enabled: boolean) {
  const sources: AblInput['sources'] = [];
  let flow = 0;
  const share = c.loans[product(c)]?.marketShare;
  if (!share) throw Error('Missing ABL share');
  if (enabled) for (const id of ['ci_line', 'ci_term'] as const) {
    const index = c.loans.findIndex(p => p.id === id);
    for (let tier = 0; tier < c.tiers; tier++) {
      const row = index * c.tiers + tier;
      const before = Number(plan.volume[row]);
      for (const field of [plan.applications, plan.approved, plan.volume]) {
        const n = Number(field[row]);
        field[row] = n - basis(n, share);
      }
      const after = Number(plan.volume[row]);
      sources.push({ product: id, tier, before, after });
      flow += before - after;
    }
  }
  return { flow, sources };
}

export function basis(face: number, advance: number) {
  // Floor the legal maximum, including exact decimal boundaries.
  return Number(BigInt(face) * BigInt(round(advance * 1e6)) / 1000000n);
}

type Terms = NonNullable<BusinessCase['terms']['abl']>;
type Rules = Catalog['config']['abl'];
export function borrowingBase(q: Rules, t: Terms, ar: number, inventory: number, mark: number, stress: number, valid: boolean) {
  const excess = Math.max(0, basis(ar, q.largest) - basis(ar, q.concentration));
  const eligible = valid ? basis(ar - excess, 1 - q.exclusion) : 0;
  const value = valid ? basis(basis(basis(inventory, mark), 1 - q.obsolete), 1 - stress * q.stressMark) : 0;
  const invoices = basis(eligible, t.receivable);
  const goods = Math.min(basis(value, t.inventory), basis(t.limit, q.inventoryCap));
  const reserve = round((invoices + goods) * q.reserve);
  return { excess, eligible, value, invoices, goods, reserve, available: Math.min(t.limit, invoices + goods - reserve) };
}
const sum = (a: number[]) => a.reduce((v, n) => v + n, 0);

export function clearAbl(c: Catalog, b: BusinessCase, a: Plan, old: Book, input: AblInput) {
  const t = b.terms.abl, q = c.config.abl, p = c.loans[product(c)], size = c.config.material.sizes.abl;
  if (!t || !p || !size || p.term.refinancedShare === undefined) throw Error('Missing ABL terms');
  const { month } = a, { orders, stress } = input, term = p.term.months;
  const spread = p.rate.spread * c.config.service.pricing[a.price];
  const share = b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1;
  const nco = p.credit.ttcNco + stress * (p.credit.severeNco - p.credit.ttcNco);
  // The county clearing has already applied rivals. Only incremental
  // premium-price refusals leave this funnel. Keep unfinished files once.
  const outside = round(input.flow * Math.max(0, c.config.service.pricing[a.price] - 1));
  let pipeline = input.exit ? 0 : old.pipeline + input.flow - outside;
  const additions: Facility[] = [];
  let next = old.next, consumed = 0;
  // Low / central / high representative tickets use the material book's
  // log dispersion, subject to the signed maximum and single-name limit.
  const ticket = (id: number) => Math.min(t.limit, round(size.median * 100 * exp((id % 3 - 1) * size.sigma)));
  while (additions.length < a.room && additions.length + old.lines.length < q.maximum && pipeline >= ticket(next)) {
    const id = next++, limit = ticket(id), borrower = 'abl/' + b.id + '/' + id;
    pipeline -= limit; consumed += limit;
    additions.push({
      id, limit, borrower, opened: month, material: limit >= materialThreshold(c.config.material, input.underwriting.totalCapital), watch: false, pledge: borrower + '/working-capital', expires: month + term, spread,
      ar: [limit], inventory: basis(limit, q.stockRatio), mark: 1, defect: '', certificate: month, audited: month,
      funded: 0, pending: 0, deferred: 0, late: 0, deficiency: 0, arrears: 0, estate: 0
    });
  }
  const won = additions.length, asked = won + Math.floor(pipeline / ticket(next));
  const refused = input.exit ? old.pipeline : Math.max(0, pipeline - ticket(next) + 1);
  if (!input.exit) pipeline -= refused;
  const moved = Math.min(won, Math.floor(a.portable));
  const transfer = !!(input.exit && orders.successor?.accepted && orders.successor.consent && !input.disrupted);
  const successor = transfer ? orders.successor?.name : old.successor;
  let draw = 0, paid = 0, charged = 0, recovered = 0, interest = 0, received = 0, receivable = 0, fees = 0, earned = 0, partner = 0, renewed = 0,
    balance = 0, pending = 0, unused = 0, base = 0, deficiency = 0, estate = 0, late = 0, deferred = 0, frozen = 0,
    performing = 0, blocked = 0, audits = 0, discharged = 0, queued = 0, released = 0, collections = 0, diluted = 0, expired = 0, refinanced = 0;
  const lines: Facility[] = [];
  const tape = [];
  for (const [index, prior] of [...old.lines, ...additions].entries()) {
    const f = { ...prior, ar: prior.ar.slice() };
    const fresh = f.id >= old.next, n = orders.notices.find(o => o.id === f.id), status = n?.status;
    const held = !!(input.disrupted || n?.hold);
    const verified = n?.collateral === 'verified';
    const review = !!(fresh || f.watch || status === 'review' || verified || n?.collateral === 'auditFailed' || month - f.audited >= q.auditEvery);
    const serviced = !held && a.operational && index + a.backlog < a.limit;
    const audit = review && serviced;
    if (audit) { audits++; f.audited = month; }
    if (n?.mark !== undefined) f.mark = n.mark;
    const defect = n?.collateral;
    if (defect && ['disputed', 'unowned', 'junior', 'auditFailed'].includes(defect)) f.defect = defect;
    if (verified && audit) f.defect = '';
    const active = f.failedAt === undefined;
    // A liquidation receipt verifies current sale value, never title.
    // Stale invoices still age out and a prior competing lien must clear.

    const failure = active && (status === 'failed' || input.defaults.includes(f.id) || (f.late >= q.chargeAfter && status !== 'cure'));
    const missed = status === 'missed' || (f.late > 0 && status !== 'cure');
    if (status === 'withdraw' || status === 'discharge') f.releaseAt = month;
    if (status === 'liquidate') f.proceeds = n?.proceeds ?? 0;
    // Age before availability. Collections leave the pool even if only
    // part of the receipt is needed to retire the bank's advance.
    let collected = 0, written = 0, aged = 0, receipt = 0, advance = 0, coupon = 0, net = 0, yieldFee = 0, liquidated = 0;
    const update = active && !failure && !missed && serviced && defect !== 'stale' && defect !== 'aged' && !f.defect;
    if (!fresh) {
      f.ar.unshift(0);
      if (f.ar.length > q.age) aged = f.ar.pop() ?? 0;
      for (let j = 1; j < f.ar.length; j++) {
        const value = Number(f.ar[j]);
        const remit = update ? basis(value, q.collection) : 0;
        const loss = basis(value - remit, n?.dilution ?? q.dilution);
        collected += remit; written += loss; f.ar[j] = value - remit - loss;
      }
      if (update) {
        f.certificate = month;
        f.ar[0] = basis(Math.max(0, f.limit - sum(f.ar)), 1 - (n?.dilution ?? q.dilution));
      }
    }
    collections += collected; diluted += written; expired += aged;
    const stale = month - f.certificate >= q.stale || month - f.audited >= q.auditEvery;
    const pool = borrowingBase(q, { ...t, limit: f.limit }, sum(f.ar), f.inventory, f.mark, stress, !stale && !f.defect);
    const withdrawing = f.releaseAt !== undefined;
    if (withdrawing && !held) {
      discharged += f.pending; f.pending = 0; delete f.releaseAt;
    }
    if (failure) {
      f.failedAt = month; f.estate = f.funded; charged += f.funded; f.funded = 0; f.arrears = 0;
      yieldFee = f.deferred; f.deferred = 0;
    }
    if (f.failedAt !== undefined) {
      frozen += f.pending; unused += f.pending;
      if (!held && f.proceeds !== undefined) {
        const sale = borrowingBase(q, { ...t, limit: f.limit }, sum(f.ar), f.inventory, f.mark, stress, !f.defect);
        liquidated = Math.min(f.proceeds, f.estate, basis(sale.value + sale.eligible, 1 - q.liquidationCost));
        recovered += liquidated; f.estate = 0; delete f.proceeds;
      }
    } else {
      const renew = status === 'renew' && input.eligible && update && !f.deficiency && pool.available >= f.funded + f.pending;
      if (renew) { f.expires = month + term; f.spread = spread; renewed++; }
      const live = month < f.expires;
      if (fresh || renew) {
        const gross = round(f.limit * p.fees.upfront);
        net = round(gross * share); partner += gross - net; fees += net; f.deferred += net;
      }
      // A documented miss is evidence even during a settlement outage.
      // An outage alone neither advances delinquency nor settles a cure.
      if (!held || status === 'missed') f.late = missed ? f.late + 1 : 0;
      const rate = Math.max(0, input.sofr + f.spread);
      // Pending is inside unused. All or nothing on the current certificate.
      if (f.pending && update && !f.late && f.funded + f.pending <= pool.available) {
        advance = f.pending; f.pending = 0; f.funded += advance; draw += advance;
      } else blocked += f.pending;
      const accrues = f.late < q.stopAfter;
      if (accrues) {
        f.arrears += round(f.funded * rate / 12);
        performing += f.funded;
        yieldFee = Math.min(f.deferred, round(f.deferred / Math.max(1, f.expires - month)));
      }
      if (!accrues) f.arrears = 0;
      if (!held && !f.late) {
        coupon = f.arrears; f.arrears = 0;
        receipt = !live ? f.funded : Math.min(f.funded, Math.max(collected, status === 'cure' ? f.funded - pool.available : 0));
        if (!live) refinanced += round(receipt * p.term.refinancedShare);
        f.funded -= receipt;
      }
      paid += receipt;
      if (!live && !f.funded && !f.pending) yieldFee = f.deferred;
      f.deferred -= yieldFee;
      f.deficiency = Math.max(0, f.funded - pool.available);
      if (live && update && !f.late && !f.pending && !withdrawing) {
        const target = Math.min(pool.available, round(f.limit * q.usage));
        f.pending = Math.max(0, target - f.funded);
      }
      f.watch = !!(f.deficiency || f.late || f.defect || stale);
      unused += live ? f.limit - f.funded : f.pending;
      balance += f.funded; deferred += f.deferred; base += pool.available;
      if (f.late) late += f.funded;
      deficiency += f.deficiency;
    }
    received += coupon;
    receivable += f.arrears;
    interest += coupon + f.arrears - prior.arrears;
    earned += yieldFee; pending += f.pending; estate += f.estate;
    if (f.releaseAt !== undefined) queued += f.pending;
    const retain = (f.failedAt === undefined && month < f.expires) || !!(f.funded || f.pending || f.estate);
    if (retain) lines.push(f); else released++;
    tape.push({ id: f.id, pledge: f.pledge, limit: f.limit, held, stale, audit, pool, aged, written, collected, receipt, advance, coupon, net, yieldFee, liquidated, retain });
  }
  const acl = round((balance - late) * nco * term / 12 + late * p.credit.lgd);
  const reserve = frozen + round((unused - frozen) * nco * term / 12);
  return {
    input, inputCheck: hex64(hashString(JSON.stringify(input))), book: { next, lines, pipeline, ...(successor ? { successor } : {}) },
    won, asked, moved, stock: lines.length, lost: released, transfer, renewed, consumed, outside, refused, draw, paid, charged, recovered,
    interest, received, receivable, fees, earned, partner, balance, pending, unused, base, deficiency, estate, late, deferred, frozen, performing, blocked,
    audits, cost: round(audits * q.audit * a.prices), discharged, queued, collections, diluted, expired, refinanced, acl, reserve,
    commitment: balance + unused, rate: Math.max(0, input.sofr + spread), tape
  };
}
export type Abl = ReturnType<typeof clearAbl>;
export function competeAbl(c: Catalog, s: GameState, b: BusinessCase, a: Plan, old: Book | undefined, lock: ReturnType<typeof lockAbl>, plan: LoanPlan, risk: Rng | null) {
  const stress = Math.max(0, Math.min(1, 1 - lock.demand)), credit = c.loans[product(c)]?.credit;
  if (!credit) throw Error('Missing ABL credit');
  const pd = (credit.ttcNco + stress * (credit.severeNco - credit.ttcNco)) / credit.lgd / 12;
  const defaults = risk ? (old?.lines ?? []).filter(f => f.failedAt === undefined && risk.uniform() < pd).map(f => f.id) : [];
  const x = clearAbl(c, b, a, old ?? { next: 1, lines: [], pipeline: 0 }, { ...lock, ...carve(c, plan, a.room > 0), sofr: s.rates.sofr, stress, defaults });
  if (lock.orders.notices.length) {
    const actions = lock.orders.notices.map(n => n.id + ' ' + n.status + (n.collateral ? ' ' + n.collateral : '')).join(', ');
    s.changes.push({ month: a.month, area: 'materialLoans', mode: 'manual', kind: 'action', control: 'business.abl.files', unit: 'text', to: actions });
  }
  if (x.won || x.blocked || x.charged || x.recovered || x.deficiency || x.late || x.transfer || x.renewed || x.discharged || x.audits)
    s.businesses.events.push({ month: a.month, id: b.id, message: 'ABL audits ' + x.audits + ', new ' + x.won + ', renewals ' + x.renewed + ', cents blocked ' + x.blocked + ', deficient ' + x.deficiency + ', late ' + x.late + ', charged ' + x.charged + ', recovered ' + x.recovered + ', released ' + x.discharged + (x.transfer ? ', servicing transferred only' : '') });
  return x;
}
export function ablPosition(c: Catalog, x: Abl, month: number) {
  return {
    product: product(c), balance: x.balance, unused: x.unused, pending: x.pending, draw: x.draw, charged: x.charged, recovered: x.recovered,
    interest: x.interest, receivable: x.receivable, earned: x.earned, acl: x.acl, reserve: x.reserve, frozen: x.frozen, rate: x.rate,
    positions: x.book.lines.filter(f => f.funded).map(f => ({
      amount: f.funded, late: f.late, performing: f.late < c.config.abl.stopAfter,
      nonaccrual: f.late >= c.config.abl.stopAfter, rate: Math.max(0, x.input.sofr + f.spread), months: Math.max(1, f.expires - month)
    }))
  };
}
export function postAbl(c: Catalog, s: GameState, phase: 'originations' | 'accrual') {
  const d = s.entityBooks?.services?.desks.findLast(d => d.pool === 'abl' && d.completed === undefined);
  const h = d?.history.at(-1), x = h?.abl;
  if (!x || !h) return;
  const { loans, ledger } = s.bank;
  const i = product(c), p = c.loans[i];
  if (!p) throw Error('Missing abl loan');
  const entry = (dr: string, cr: string, n: number, source: string) => {
    if (!n) return;
    const dims = { product: p.id };
    post(c.chart, ledger, { period: h.month, phase, source, lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)] });
  };
  if (phase === 'originations') {
    loans.grid.abl = ablPosition(c, x, h.month);
    entry(p.ledger.balance, c.roles.cash, x.draw, 'loans.drawn');
    entry(c.roles.cash, p.ledger.balance, x.paid, 'loans.principalRepaid');
    entry(c.roles.cash, c.roles.deferredLoanFees, x.fees, 'loans.feesCollected');
    loans.deferredFees[i] = Number(loans.deferredFees[i]) + x.fees;
  } else {
    const ar = c.roles.accruedInterestReceivable;
    if (x.interest < 0) entry(p.ledger.interestIncome, ar, -x.interest, 'loans.interestReversed');
    else entry(ar, p.ledger.interestIncome, x.interest, 'loans.interestAccrued');
    entry(c.roles.cash, ar, x.received, 'loans.interestCollected');
    entry(c.roles.deferredLoanFees, p.ledger.interestIncome, x.earned, 'loans.feesEarned');
    loans.interest[i] = x.interest;
    loans.deferredFees[i] = Number(loans.deferredFees[i]) - x.earned;
  }
}
