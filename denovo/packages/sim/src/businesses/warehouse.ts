import { interrupted } from '../shocks/interrupted';
import { type BusinessCase, type WarehouseInput, type WarehouseOrders, type NdfiOrders, type AblOrders } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { monthIndex } from '../core/ids';
import { totalDeposits } from '../bank/measures';
import { capitalRoom } from '../bank/capital';
import { hashString, hex64 } from '../core/hash';
import { debit, credit, post, entriesBetween } from '../accounting/ledger';
import { roundHalfAway as round, cents } from '../core/money';
import type { Rng } from '../core/rng';
import { decisionsOf, type EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { demandMultiple, nonbankMultiple } from '../markets/loan-demand';
import { demandInputs } from '../game/credit';
import type { Desk, Plan } from './service';
import { ruleHolds } from './who-decides';

export const warehouseProduct = 'ndfi_warehouse';
const product = (c: Catalog) => c.loans.findIndex(p => p.id === warehouseProduct);
interface Parcel {
  id: string; face: number; amount: number; age: number; days: number; spread: number;
  pending: boolean; waiting: number; ineligible?: true; releaseAt?: number; late: number; deferred: number;
  /** Interest missed while late, in cents: income when the takeout is made good, and never if the line fails. */
  missed?: number;
}
interface Facility {
  id: number; expires: number; failedAt?: number; parcels: Parcel[]; estate: number; collateral: number;
}
export interface Book { successor?: string; next: number; lines: Facility[] }
export function conflictingRenewal(s: GameState, id: number, orders: WarehouseOrders | AblOrders | NdfiOrders) {
  return orders.notices.some(n => n.status === 'renew') && s.businesses.cases.some(b => b.id === id && b.pending === 'runoff');
}
/** Why an order for one lender would not be taken; null where it would. */
export function warehouseNoticeBar(n: WarehouseOrders['notices'][number], old: Book | undefined, month: number, exit: boolean): string | null {
  const f = old?.lines.find(x => x.id === n.id);
  if (!f) return 'The business has no such borrower.';
  if (n.status === 'discharge') return f.failedAt === undefined ? 'That borrower has not failed.' : n.failedAt !== f.failedAt ? 'It did not fail in that month.' : !f.parcels.some(r => r.pending && r.releaseAt === undefined) ? 'No draw of that borrower’s waits to be paid.' : null;
  if (f.failedAt !== undefined) return 'That borrower has failed. What it owes is settled by a sale or a release alone.';
  if (n.status === 'withdraw') return !f.parcels.some(r => r.id === n.parcel && r.pending && r.releaseAt === undefined) ? 'No draw of that borrower’s waits to be paid.' : null;
  if (n.status === 'renew' && exit) return 'The business is winding down and renews no line.';
  if (n.status === 'renew' && f.expires !== month) return 'A line can be renewed only in the month it ends.';
  if (n.status === 'cure' && !f.parcels.some(p => p.late)) return 'That borrower is not behind.';
  if (n.status === 'missed' && !f.parcels.some(p => !p.pending)) return 'That borrower owes nothing.';
  return null;
}
export function warehouseBar(o: WarehouseOrders, old: Book | undefined, month: number, exit: boolean): string | null {
  if (o.successor) {
    if (!exit) return 'Its service is handed over only while the business winds down. Close it first.';
    if (old?.successor) return 'Its service is handed over already.';
    if (!old?.lines.length) return 'It has no borrowers left to hand over.';
  }
  return o.notices.map(n => warehouseNoticeBar(n, old, month, exit)).find(why => why !== null) ?? null;
}
export const invalidOrders = (o: WarehouseOrders, old: Book | undefined, month: number, exit: boolean) => warehouseBar(o, old, month, exit) !== null;

// Underwrite the entire commitment on the prior close. Existing tenders
// rank ahead of discretionary growth, including after suspension or runoff.
export function lockWarehouse(parts: EngineParts, s: GameState, d: Desk, b: BusinessCase, a: Plan, netCash: number, seniorCash: number, priorRisk: number) {
  const { catalog: c, config: { warehouse: q, marketDynamics: md }, markets, calendar } = parts;
  const t = b.terms.warehouse;
  if (!t) throw Error('Missing warehouse mandate');
  const cap = s.bank.capital, group = s.organization.parent?.review, chosen = decisionsOf(s);
  const value = cap?.totalCapital ?? 0;
  // Capital may stand under nothing in a bank not closed yet (10 §10): the limits are then nothing.
  const single = Math.max(0, Math.floor(value * Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * chosen.material.houseLimitShare)));
  const prior = d.history.at(-1)?.warehouse;
  const disrupted = interrupted(s, d.id);
  const authorized = !!(a.authority && a.operational && a.staffing && a.funding && t.reviewed && t.accepted &&
    a.month < t.expires && !disrupted && !s.runs.player.months && cap?.wellCapitalized && !cap.deNovoLeverageShortfall &&
    !s.enforcement.held && s.compliance.strength.length && !(group && (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet))) &&
    t.limit <= single && !(a.policy.mode !== 'manual' && ruleHolds(d.history.at(-1))));
  const deposits = totalDeposits(c, s.bank.ledger.balances);
  const floor = deposits * chosen.minimumCashShareOfDeposits;
  const available = netCash - seniorCash;
  const team = c.config.service.pools.warehouse;
  const cashRoom = Math.floor(available - floor - a.fixed - a.payroll - a.severance - a.termination -
    a.prices * (team.step + (a.opening + a.room) * team.each) - (prior?.unused ?? 0));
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
  const aggregate = Math.max(0, Math.floor(value * q.aggregate));
  a.room = eligible ? Math.max(0, Math.floor(Math.min(a.room, cash / t.limit, capital / t.limit, aggregate / t.limit - a.opening))) : 0;
  if (disrupted) { a.limit = 0; a.operational = false; }
  if (!a.room) { a.portable = 0; a.transferred = !!d.history.at(-1)?.transferred; }
  const orders = d.warehouseOrders ?? { notices: [] };
  delete d.warehouseOrders;
  const meta = markets?.assets.loanTam.meta;
  const stock = round((meta?.nationalPools.find(x => x.id === 'mortgageWarehouse')?.banks ?? 0) * 100);
  const inputs = s.macro ? demandInputs(c, s.macro) : null;
  const demand = inputs ? demandMultiple(md, 'mortgage', inputs) : 1;
  const boom = inputs ? Math.min(q.boom, Math.max(0, nonbankMultiple(md, 'mortgage', inputs) - 1)) : 0;
  const season = md.loans.demand.markets.mortgage?.seasonal?.[(calendar.monthOfYear(monthIndex(a.month)) - 1) % 12] ?? 1;
  const m = meta?.mortgage.national;
  const flow = m ? round((m.purchase + m.refinance) * 100 / 12 * demand * season * (q.independent + boom)) : 0;
  return { underwriting, orders, disrupted, exit: d.exit !== undefined, eligible, cash, capital, cet1, total, leverage, cet1Target, totalTarget, single, aggregate, stock, flow, season, demand };
}

export function basis(face: number, advance: number) {
  // Floor the legal maximum, including exact decimal boundaries.
  return Number(BigInt(face) * BigInt(round(advance * 1e6)) / 1000000n);
}
const monthDays = 30;
export function clearWarehouse(c: Catalog, b: BusinessCase, a: Plan, old: Book, input: WarehouseInput) {
  const q = c.config.warehouse, t = b.terms.warehouse, p = c.loans[product(c)];
  if (!t || !p) throw Error('No warehouse product');
  const { month } = a, { orders, stress } = input;
  const price = c.config.service.pricing[a.price];
  const spread = p.rate.spread * price;
  const share = b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1;
  const nco = p.credit.ttcNco + stress * (p.credit.severeNco - p.credit.ttcNco);
  const cap = Math.min(q.maximum, Math.floor(input.stock / t.limit));
  const pace = Math.floor(q.contacts * input.season * input.demand / (1 + c.config.service.outsideWeight * price));
  const asked = input.eligible && input.flow ? Math.max(0, Math.min(cap - old.lines.length, pace + Math.floor(a.portable))) : 0;
  const won = Math.min(asked, Math.floor(a.room), Math.floor(input.cash / t.limit), Math.floor(input.capital / t.limit),
    Math.max(0, Math.floor(input.aggregate / t.limit) - old.lines.length));
  const moved = Math.min(won, Math.floor(a.portable));
  const next = old.next + won;
  const additions = Array.from({ length: won }, (_, j): Facility => ({ id: old.next + j, expires: month + q.term, parcels: [], estate: 0, collateral: 0 }));
  const lines: Facility[] = [];
  let curtailed = 0, frozen = 0, discharged = 0, queued = 0, pendingBase = 0, pendingDeficiency = 0, draw = 0, paid = 0, charged = 0, recovered = 0, interest = 0, fees = 0, earned = 0, partner = 0, consumed = 0, released = 0, renewed = 0;
  let balance = 0, pending = 0, unused = 0, base = 0, deficiency = 0, face = 0, estate = 0, late = 0, deferred = 0, exposureDays = 0, performingDays = 0;
  const tape: { id: string; owner: number; face: number; amount: number; start: number; days: number; rate: number; interest: number; fee: number; earned: number; action: string }[] = [];
  const transfer = !!(input.exit && orders.successor?.accepted && orders.successor.consent && !input.disrupted);
  const flowLimit = Math.floor(input.flow / (1 + c.config.service.outsideWeight * price));
  for (const f of [...old.lines, ...additions]) {
    const notice = orders.notices.find(x => x.id === f.id);
    const status = notice?.status;
    const held = input.disrupted || status === 'hold';
    const failure = status === 'failed' || input.defaults.includes(f.id) || f.parcels.some(r => r.late >= q.chargeAfter && status !== 'cure');
    if (f.failedAt !== undefined) {
      const remaining: Facility = { ...f, parcels: [] };
      for (const r of f.parcels) {
        const releaseAt = r.releaseAt ?? (status === 'discharge' ? month : undefined);
        if (!held && releaseAt !== undefined) { discharged += r.amount; released += r.face; continue; }
        remaining.parcels.push({ ...r, waiting: r.waiting + monthDays, ...(releaseAt === undefined ? {} : { releaseAt }) });
        if (releaseAt !== undefined) queued += r.amount;
        frozen += r.amount; pending += r.amount; unused += r.amount; face += r.face;
      }
      if (f.estate) {
        if (held) { estate += f.estate; }
        else {
          // Foreclose the perfected lien once. External execution cash is
          // limited both by the claim and the stressed value of the pool.
          recovered += Math.min(f.estate, round(f.collateral * (1 - stress * q.stressMark)), round(f.estate * (1 - p.credit.lgd)));
          released += f.collateral;
          remaining.estate = remaining.collateral = 0;
        }
      }
      if (remaining.estate || remaining.parcels.length) lines.push(remaining);
      continue;
    }
    const clean = !f.parcels.some(r => r.late || r.pending || r.age >= r.days);
    const renew = status === 'renew' && input.eligible && clean && !failure && f.expires === month && old.lines.length <= cap && old.lines.length * t.limit <= input.aggregate;
    const expires = renew ? month + q.term : f.expires;
    if (renew) renewed++;
    const out: Facility = { id: f.id, expires, parcels: [], estate: 0, collateral: 0 };
    if (failure) out.failedAt = month;
    let used = 0;
    const carry = (r: Parcel, start: number, fresh: boolean) => {
      const rate = Math.max(0, input.sofr + r.spread);
      let action: string, coupon = 0, fee = 0, yieldFee = 0, days = 0;
      // A tender reserves line room. Only cash starts the loan clock.
      const releaseAt = r.releaseAt ?? (notice?.status === 'withdraw' && notice.parcel === r.id ? month : undefined);
      const ineligible = r.ineligible || status === 'ineligible';
      const allowed = (waiting: number) => ineligible || waiting >= p.term.months * monthDays ? 0 :
        basis(round(r.face * (1 - stress * q.stressMark)), t.advance);
      if (r.pending && !held && releaseAt !== undefined) {
        action = 'withdraw'; discharged += r.amount; released += r.face;
      } else if (r.pending && (held || failure || !allowed(r.waiting))) {
        const waiting = r.waiting + monthDays - start;
        out.parcels.push({ ...r, waiting, ...(ineligible ? { ineligible: true } : {}), ...(releaseAt === undefined ? {} : { releaseAt }) });
        if (releaseAt !== undefined) queued += r.amount;
        pending += r.amount; face += r.face; used += r.amount;
        if (failure) { action = 'freeze'; frozen += r.amount; }
        else {
          const eligibleBase = allowed(waiting);
          action = eligibleBase < r.amount ? 'deficient' : 'pending';
          pendingBase += eligibleBase;
          pendingDeficiency += Math.max(0, r.amount - eligibleBase);
        }
      } else if (failure) {
        action = 'charge'; charged += r.amount; out.estate += r.amount; out.collateral += r.face;
        yieldFee = r.deferred;
      } else {
        const funding = r.pending;
        if (funding) {
          // The requested maximum is conditional on current collateral.
          // A smaller advance leaves the difference in undrawn line room.
          const amount = Math.min(r.amount, allowed(r.waiting));
          curtailed += r.amount - amount;
          r = { ...r, amount };
          draw += r.amount;
          const gross = round(r.amount * p.fees.upfront);
          fee = round(gross * share); partner += gross - fee; fees += fee;
        }
        const due = Math.max(0, r.days - r.age);
        const past = !funding && (status === 'missed' || (r.late && status !== 'cure') ||
          (r.age >= p.term.months * monthDays && status === 'delay'));
        const takeout = !held && !past && status !== 'delay' && due <= monthDays - start;
        days = takeout ? due : monthDays - start;
        exposureDays += r.amount * days;
        const owed = round(r.amount * rate * days / 360), missed = r.missed ?? 0;
        if (!past) { coupon = owed + missed; performingDays += r.amount * days; }
        interest += coupon;
        const unearned = r.deferred + fee;
        yieldFee = takeout ? unearned : past ? 0 : Math.min(unearned, round(unearned * days / Math.max(1, due)));
        if (takeout) {
          action = funding ? 'turn' : 'repay'; paid += r.amount; released += r.face;
        } else {
          action = funding ? 'draw' : past ? 'delinquent' : 'carry';
          const end: Parcel = { ...r, pending: false, age: r.age + days, late: past ? r.late + 1 : 0, deferred: unearned - yieldFee };
          if (past) end.missed = missed + owed; else delete end.missed;
          out.parcels.push(end);
          deferred += end.deferred;
          if (end.late) late += r.amount;
          balance += r.amount; face += r.face;
          const allowed = end.age + end.waiting >= p.term.months * monthDays ? 0 : basis(round(r.face * (1 - stress * q.stressMark)), t.advance);
          base += allowed; deficiency += Math.max(0, r.amount - allowed);
          used += r.amount;
        }
      }
      earned += yieldFee;
      tape.push({ id: r.id, owner: f.id, face: r.face, amount: r.amount, start, days, rate, interest: coupon, fee, earned: yieldFee, action });
      // Until an actual release, the same capacity cannot be lent twice.
      return fresh || (action !== 'repay' && action !== 'turn') || !days ? 0 : r.amount;
    };
    let interim = 0;
    for (const r of f.parcels) interim += carry(r, 0, false);
    const live = !failure && month < expires;
    if (live && flowLimit > consumed && clean && status !== 'ineligible' && status !== 'missed' && status !== 'delay') {
      const days = q.days[0] + (month + f.id) % (q.days[1] - q.days[0] + 1);
      const target = Math.min(t.limit, round(t.limit * q.usage * monthDays / days * input.demand * input.season / 2));
      let first = 0;
      for (const start of [0, q.second]) {
        const available = t.limit - used - (start ? first : interim);
        const collateral = Math.min(flowLimit - consumed, Math.ceil(target / t.advance));
        const amount = Math.min(available, basis(round(collateral * (1 - stress * q.stressMark)), t.advance));
        if (amount <= 0) continue;
        consumed += collateral;
        const r = { id: [b.id, f.id, month, start].join('/'), face: collateral, amount, days, age: 0, waiting: 0, spread, pending: true, late: 0, deferred: 0 };
        carry(r, start, true);
        if (!start && days > q.second && !held) first = amount;
      }
    }
    if (live) unused += t.limit - out.parcels.reduce((v, r) => v + (r.pending ? 0 : r.amount), 0);
    else unused += out.parcels.reduce((v, r) => v + (r.pending ? r.amount : 0), 0);
    if (live || out.parcels.length || out.estate) lines.push(out);
    estate += out.estate;
  }
  const acl = round((balance - late) * nco * p.term.months / 12 + late * p.credit.lgd);
  const reserve = frozen + round((unused - frozen) * nco * q.term / 12);
  const successor = transfer ? orders.successor?.name : old.successor;
  return {
    input, inputCheck: hex64(hashString(JSON.stringify(input))), book: { next, lines, ...(successor ? { successor } : {}) }, frozen, discharged, queued, curtailed, pendingBase, pendingDeficiency, tape, stock: lines.length, won, moved, asked, lost: old.lines.length + won - lines.length,
    transfer, renewed, cap, pace, flowLimit, consumed, outside: input.flow - consumed, draw, paid, interest, fees, earned, partner, deferred,
    balance, pending, unused, base, face, released, deficiency: deficiency + pendingDeficiency, estate, charged, recovered, late, acl, reserve,
    average: round(exposureDays / monthDays), performing: round(performingDays / monthDays), spread,
    rate: Math.max(0, input.sofr + spread), commitment: balance + unused, haircut: face - base
  };
}
export type Warehouse = ReturnType<typeof clearWarehouse>;
export function competeWarehouse(c: Catalog, s: GameState, b: BusinessCase, a: Plan, old: Book | undefined, lock: ReturnType<typeof lockWarehouse>, risk: Rng | null) {
  const stress = Math.max(0, Math.min(1, 1 - lock.demand));
  const credit = c.loans[product(c)]?.credit;
  if (!credit) throw Error('Missing warehouse credit');
  const pd = (credit.ttcNco + stress * (credit.severeNco - credit.ttcNco)) / credit.lgd / 12;
  const defaults = risk ? (old?.lines ?? []).filter(f => f.failedAt === undefined && risk.uniform() < pd).map(f => f.id) : [];
  const x = clearWarehouse(c, b, a, old ?? { next: 1, lines: [] }, { ...lock, sofr: s.rates.sofr, stress, defaults });
  if (x.curtailed || x.discharged || x.charged || x.pending || x.deficiency || x.recovered || x.transfer || x.late || x.renewed) {
    s.businesses.events.push({ month: a.month, id: b.id, message: 'Warehouse cents pending ' + x.pending + ', curtailed ' + x.curtailed + ', queued releases ' + x.queued + ', discharged ' + x.discharged + ', deficient ' + x.deficiency + ', late ' + x.late + ', charged ' + x.charged + ', recovered ' + x.recovered + ', renewals ' + x.renewed + (x.transfer ? ', successor servicing only' : '') });
  }
  return x;
}
export function warehousePosition(c: Catalog, x: Warehouse) {
  return {
    product: product(c), balance: x.balance, unused: x.unused, pending: x.pending, draw: x.draw, charged: x.charged, recovered: x.recovered,
    interest: x.interest, earned: x.earned, acl: x.acl, reserve: x.reserve, frozen: x.frozen, rate: x.rate,
    positions: x.book.lines.flatMap(f => f.parcels.filter(r => !r.pending).map(r => ({
      amount: r.amount, late: r.late, performing: !r.late,
      nonaccrual: !!r.late, rate: Math.max(0, x.input.sofr + r.spread), months: Math.max(1, Math.ceil((r.days - r.age) / monthDays))
    })))
  };
}
export function postWarehouse(c: Catalog, s: GameState, phase: 'originations' | 'accrual') {
  const d = s.entityBooks?.services?.desks.findLast(d => d.pool === 'warehouse' && d.completed === undefined);
  const h = d?.history.at(-1), x = h?.warehouse;
  if (!x || !h) return;
  const { loans, ledger } = s.bank;
  const i = product(c), p = c.loans[i];
  if (!p) throw Error('Missing warehouse loan');
  const entry = (dr: string, cr: string, n: number, source: string) => {
    if (!n) return;
    const dims = { product: p.id };
    post(c.chart, ledger, { period: h.month, phase, source, lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)] });
  };
  if (phase === 'originations') {
    loans.grid.warehouse = warehousePosition(c, x);
    entry(p.ledger.balance, c.roles.cash, x.draw, 'loans.drawn');
    entry(c.roles.cash, p.ledger.balance, x.paid, 'loans.principalRepaid');
    entry(c.roles.cash, c.roles.deferredLoanFees, x.fees, 'loans.feesCollected');
    loans.deferredFees[i] = Number(loans.deferredFees[i]) + x.fees;
  } else {
    entry(c.roles.cash, p.ledger.interestIncome, x.interest, 'loans.interest');
    entry(c.roles.deferredLoanFees, p.ledger.interestIncome, x.earned, 'loans.feesEarned');
    loans.interest[i] = x.interest;
    loans.deferredFees[i] = Number(loans.deferredFees[i]) - x.earned;
  }
}
