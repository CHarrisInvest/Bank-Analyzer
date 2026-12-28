import { interrupted } from '../shocks/interrupted';
import { cashBalance } from '../bank/bank';
import { fundingRoom } from '../bank/funding';
import { fundingStandingOf } from '../game/sales';
import { mismatched, reciprocal, type Ticket } from './reciprocal';
import type { Rng } from '../core/rng';
import { interbankInputs, type InterbankInputs as Inputs, type BusinessCase } from '@denovo/config';
import { totalDeposits } from '../bank/measures';
import { capitalRoom } from '../bank/capital';
import { depositRateCap } from '../bank/wholesale';
import { credit, debit, post } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { cents, roundHalfAway as round } from '../core/money';
import { decisionsOf, type MonthWork } from '../game/month/parts';
import type { GameState } from '../game/state';
import type { Desk, Plan, ServiceClose } from './service';
import { ruleHolds } from './who-decides';

export const line = 'correspondent_banking';
export const product = 'loans_to_depositories';
export const deposit = 'correspondent_due_to';
const loanIndex = (c: Catalog) => c.loans.findIndex((p) => p.id === product);
const depositIndex = (c: Catalog) => c.deposits.findIndex((p) => p.id === deposit);

// Outside domestic banks. One gross reciprocal file per independent legal name.
// Keep drawn and undrawn amounts until expiry even after service is transferred.
export interface Respondent {
  id: number;
  failedAt: number;
  receipted: boolean;
  placementClaim: number;
  placementCollected: boolean;
  active: boolean;
  watch: boolean;
  blocked: boolean;
  failed: boolean;
  dueTo: number;
  dueFrom: number;
  drawn: number;
  limit: number;
  expires: number;
  hold: boolean;
  recall: boolean;
  nonaccrual: boolean;
  late: number;
  pending: number;
  accrued: number;
  loanDue: number;
  /** Interest on the loan missed since it stopped accruing, in cents: income when the bank catches up, and never if it fails. */
  missed?: number;
  placementDue: number;
  claim: number;
}
/** Why what is reported of a client bank would not be taken; null where it would. */
export function noticeBar(r: Respondent | undefined, n: Inputs['orders']['notices'][number], month: number, recall: boolean): string | null {
  const FAILED = 'That bank has failed already.', NOT_FAILED = 'That bank has not failed.', OTHER_MONTH = 'The bank did not fail in that month.';
  if (!r) return 'The business does not serve that bank.';
  switch (n.status) {
    case 'released': return r.hold ? null : 'Nothing holds that bank’s accounts.';
    case 'discharge': return !r.failed ? NOT_FAILED : !r.pending ? 'No draw of that bank’s waits to be paid.' : !n.verified || n.chargedMonth !== r.failedAt ? OTHER_MONTH : null;
    case 'placementReceipt': return !r.failed ? NOT_FAILED : r.placementCollected ? 'What was placed there has been settled already.' : n.chargedMonth !== r.failedAt ? OTHER_MONTH : Number(n.receipt) > r.placementClaim ? 'It is more than the bank claims there.' : null;
    case 'receipt': return !r.failed ? NOT_FAILED : r.receipted ? 'The credit has been settled already.' : n.chargedMonth !== r.failedAt ? OTHER_MONTH : Number(n.receipt) > r.claim ? 'It is more than the bank claims there.' : null;
    case 'returned': return r.failed ? FAILED : r.hold ? 'That bank’s accounts are held.' : !(r.recall || recall) ? 'Nothing placed there was called back.' : Number(n.returned) > r.dueFrom ? 'It is more than is placed there.' : null;
    case 'draw': return r.failed ? FAILED : month >= r.expires || !!r.pending || r.drawn >= r.limit || !!r.late || r.nonaccrual ? 'That bank’s credit line is not open to a draw.' : null;
    case 'missed':
    case 'nonaccrual': return r.failed ? FAILED : !r.drawn ? 'That bank owes nothing on its line.' : null;
    default: return r.failed ? FAILED : null;
  }
}
export const invalidNotice = (r: Respondent | undefined, n: Inputs['orders']['notices'][number], month: number, recall: boolean) => noticeBar(r, n, month, recall) !== null;
export function lockBanks(c: Catalog, s: GameState, d: Desk, b: BusinessCase, a: Plan, available: number, seniorRisk = 0) {
  const q = c.config.correspondent,
    t = b.terms.correspondent;
  if (!t) throw Error('Missing correspondent agreement');
  const cap = s.bank.capital,
    group = s.organization.parent?.review,
    chosen = decisionsOf(s);
  // Under nothing in a bank not closed yet (10 §10), its limits are nothing.
  const capital = Math.max(0, cap?.totalCapital ?? 0);
  const single = Math.floor(
    capital *
    Math.min(q.house, c.config.material.lendingLimit.shareOfCapital * chosen.material.houseLimitShare),
  );
  const prior = d.history.at(-1)?.interbank;
  const disrupted = interrupted(s, d.id);
  const renew = !!(
    a.authority &&
    a.operational &&
    a.funding &&
    a.staffing &&
    t.accepted &&
    t.reviewed &&
    t.expires > a.month &&
    !disrupted &&
    !s.runs.player.months &&
    cap?.wellCapitalized &&
    !cap.deNovoLeverageShortfall &&
    !s.enforcement.held &&
    s.compliance.strength.length &&
    !(
      group &&
      (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet))
    ) &&
    t.limit + t.placement <= single &&
    !(a.policy.mode !== 'manual' && ruleHolds(d.history.at(-1)))
  );
  if (!renew) a.room = 0;
  if (disrupted) {
    a.limit = 0;
    a.operational = false;
  }
  if (!a.room) {
    a.portable = 0;
    a.transferred = !!d.history.at(-1)?.transferred;
  }
  const orders = d.instructions ?? { notices: [], recall: false };
  delete d.instructions;
  const limits = cap && capitalRoom(cap, chosen.capitalTargets).byTarget;
  const rwa =
    limits && chosen.growthGate
      ? Math.max(0, (Math.min(limits.cet1, limits.total) - seniorRisk) / q.weight - (prior?.unused ?? 0) * (1 - Number(c.loanCommitmentConversion[loanIndex(c)])))
      : Number.MAX_SAFE_INTEGER;
  const floor = totalDeposits(c, s.bank.ledger.balances) * chosen.minimumCashShareOfDeposits;
  const room = Math.floor(
    Math.min(
      rwa,
      Math.max(0, available - floor - a.fixed - a.payroll - a.severance - a.termination - (prior?.unused ?? 0) - (prior?.payable ?? 0) - (prior?.accrued ?? 0)),
    ),
  );
  return { orders, disrupted, exiting: d.exit !== undefined, renew, room, single, aggregate: Math.floor(capital * q.aggregate) };
}

function empty(id: number): Respondent {
  return {
    id,
    failedAt: -1,
    receipted: false,
    placementClaim: 0, placementCollected: false,
    active: true,
    watch: false,
    blocked: false,
    failed: false,
    dueTo: 0,
    dueFrom: 0,
    drawn: 0,
    limit: 0,
    expires: 0,
    hold: false,
    recall: false,
    nonaccrual: false,
    late: 0,
    pending: 0,
    accrued: 0,
    loanDue: 0,
    placementDue: 0,
    claim: 0,
  };
}

export function clearBanks(c: Catalog, b: BusinessCase, a: Plan, old: Respondent[], input: Inputs) {
  const t = b.terms.correspondent,
    p = c.loans[loanIndex(c)],
    q = c.config.correspondent;
  if (!t || !p) throw Error('Missing domestic bank terms');
  const { orders, disrupted, run, funds, stress } = input;
  const price = c.config.service.pricing[a.price];
  const rate = Math.min(
    input.cap,
    Math.max(
      0,
      funds -
      q.depositSpread +
      (a.price === 'discount' ? q.priceStep : a.price === 'premium' ? -q.priceStep : 0),
    ),
  );
  const lending = Math.max(0, funds + p.rate.spread),
    placement = Math.max(0, funds - q.placementSpread);
  const banks: Respondent[] = [];
  let paid = 0,
    draw = 0,
    charged = 0,
    recovered = 0,
    placementRecovered = 0,
    written = 0,
    placed = 0,
    returned = 0,
    withdrawn = 0,
    received = 0;
  let interest = 0,
    earned = 0,
    acl = 0,
    reserve = 0,
    available = 0,
    unused = 0,
    drawn = 0,
    dueTo = 0,
    dueFrom = 0;
  let placementRisk = 0;
  let lost = 0,
    stock = 0,
    failed = 0,
    impaired = 0,
    largest = 0;
  let room = input.room,
    exposure = old.reduce((n, r) => n + r.limit + r.dueFrom + r.loanDue + r.placementDue, 0);
  const runoff = input.exiting,
    transfer = !!orders.successor?.accepted && !disrupted;
  const refinance = p.term.refinancedShare ?? 0;
  const attrition =
    a.opening *
    (runoff
      ? c.config.service.runoff
      : q.turnover * price * (1 + stress + (a.backlog ? c.config.service.servicePenalty : 0)));
  let churn = runoff
    ? Math.ceil(attrition)
    : Math.floor((a.month + 1) * attrition) - Math.floor(a.month * attrition);
  // The clearing envelope is gross. Never finance a payment from an
  // unconfirmed recall, fresh deposits or assumed estate recoveries.
  let fundsLeft = input.settlement, shortfall = 0, pending = 0, payable = 0, estate = 0,
    recalled = 0, blocked = 0, paidExpense = 0, accrued = 0, loanDue = 0, placementDue = 0,
    loanCash = 0, placementCash = 0, discharged = 0, expired = 0, accepted = 0;
  let openingBase = 0, closingBase = 0, allocated = 0;
  const send = (amount: number, unavailable: boolean) => {
    if (unavailable) return 0;
    const sent = Math.min(amount, fundsLeft);
    shortfall += amount - sent;
    fundsLeft -= sent;
    return sent;
  };
  const tape: Ticket[] = [];
  const settle = (r: Respondent, fresh: boolean) => {
    const x = { ...r },
      n = orders.notices.find((v) => v.id === r.id);
    const status = input.defaults.includes(r.id) ? 'failed' : n?.status;
    x.hold = n?.status === 'blocked' || (r.hold && n?.status !== 'current' && n?.status !== 'released');
    x.blocked = disrupted || x.hold;
    // A draw tendered in time precedes the close's default determination.
    const requested = !fresh && !r.failed && a.month < r.expires &&
      (n?.status === 'draw' || (run && !r.nonaccrual && !r.late)) ? r.limit - r.drawn - r.pending : 0;
    x.pending += requested;
    accepted += requested;
    if (status === 'failed' && !x.failed) {
      charged += x.drawn;
      written += x.dueFrom;
      x.claim = x.drawn;
      x.placementClaim = x.dueFrom;
      x.failed = true;
      x.failedAt = a.month;
      expired += x.limit - x.drawn - x.pending;
      x.drawn = x.dueFrom = 0;
      x.limit = x.pending;
    }
    if (x.failed) {
      if (status === 'discharge') {
        if (!n?.verified || n.chargedMonth !== x.failedAt || !x.pending) throw Error('Unverified discharge');
        discharged += x.pending;
        x.pending = x.limit = 0;
      }
      if (n?.status === 'placementReceipt') {
        if (invalidNotice(r, n, a.month, orders.recall) || !n.verified || !n.receipt) throw Error('Unverified placement recovery');
        x.placementCollected = true;
        x.placementClaim -= n.receipt;
        placementRecovered += n.receipt;
      }
      const receipt = n?.status === 'receipt' ? n.receipt ?? 0 : 0;
      if (receipt && (receipt > x.claim || x.receipted || n?.chargedMonth !== x.failedAt || !n.verified))
        throw Error('Unverified recovery');
      if (receipt) x.receipted = true;
      x.claim -= receipt;
      recovered += receipt;
      failed++;
    }
    x.watch = !x.failed && (status === 'watch' || (x.watch && status !== 'current'));
    x.late = x.failed || status === 'current' ? 0 : r.late || status === 'missed' ? r.late + 1 : 0;
    x.nonaccrual = !x.failed && (status === 'nonaccrual' || (r.nonaccrual && status !== 'current') ||
      (x.late >= 3 && c.credit.nonaccrualAt90[loanIndex(c)] === 1));
    if (!fresh && x.active && (x.failed || run || transfer || status === 'withdraw' || churn > 0)) {
      x.active = false;
      lost++;
      if (churn > 0) churn--;
    }
    if (fresh) x.dueTo = q.deposit;
    // Prior deposit interest, withdrawal, then contractual draw in roster
    // order. Unsent amounts stay with the original claimant, even on exit.
    const coupon = send(r.accrued, x.blocked);
    paidExpense += coupon;
    if (!x.active) x.dueTo -= send(x.dueTo, x.blocked);
    if (!x.active) payable += x.dueTo;
    openingBase += r.dueTo; closingBase += x.dueTo;
    const total = round((openingBase * rate + closingBase * rate) * (1 / 12 / 2));
    x.accrued = r.accrued - coupon + total - allocated;
    allocated = total;
    accrued += x.accrued;
    if (x.failed) estate += x.dueTo + x.accrued;
    const review = x.watch || x.nonaccrual || !!x.late;
    x.recall = !!x.dueFrom && (r.recall || orders.recall || !x.active);
    if (x.recall && !x.blocked) {
      if (status === 'returned') x.dueFrom -= Number(n?.returned);
      else if (!review) x.dueFrom = 0;
    }
    x.recall = x.recall && !!x.dueFrom;
    if (x.recall) recalled += x.dueFrom;
    if (!x.failed && a.month >= x.expires) {
      expired += x.limit - x.drawn - x.pending;
      x.limit = x.drawn + x.pending;
      if (!x.blocked && !review) {
        paid += x.drawn;
        x.limit -= x.drawn;
        x.drawn = 0;
      }
    }
    const repayment = x.failed ? 0 : r.drawn - x.drawn;
    if (!x.failed && !x.blocked && !review) {
      // A deterministic fraction of maturing borrowers tenders again.
      const rolls =
        fresh ||
        (!r.limit && !r.expires) ||
        (a.month === r.expires && round(r.id * refinance) > round((r.id - 1) * refinance));
      if (
        x.active &&
        rolls &&
        input.renew &&
        !run &&
        !x.limit &&
        Math.min(room, fundsLeft) >= t.limit &&
        x.dueFrom + x.loanDue + x.placementDue + t.limit <= input.single &&
        exposure + t.limit <= input.aggregate
      ) {
        x.limit = t.limit;
        x.expires = a.month + p.term.months;
        room -= x.limit;
        exposure += x.limit;
      }
      if (
        x.active &&
        fresh &&
        !orders.recall &&
        Math.min(room, fundsLeft - x.limit) >= t.placement &&
        exposure + t.placement <= input.aggregate
      ) {
        x.dueFrom = t.placement;
        room -= x.dueFrom; fundsLeft -= x.dueFrom;
        exposure += x.dueFrom;
      }
    }
    // Modeled utilization requests apply only to eligible performing
    // facilities. Accepted draws survive maturity and policy restrictions.
    const normal = !x.failed && !x.blocked && !review && a.month < x.expires
      ? Math.max(0, round(x.limit * Math.min(1, q.usage + stress)) - x.drawn - x.pending) : 0;
    x.pending += normal;
    accepted += normal;
    const funded = send(x.pending, x.blocked || x.failed);
    x.drawn += funded;
    x.pending -= funded;
    draw += funded;
    pending += x.pending;
    if (!x.blocked && !review) available += x.dueFrom;
    if (x.blocked) blocked += x.drawn + x.dueFrom;
    // Accrue on funded balances only. Carry unremitted coupons gross.
    // Reverse unpaid income on failure or a supported nonaccrual.
    const coming = round(x.drawn * lending / 12), pays = !x.blocked && !x.late && !x.nonaccrual;
    const caught = pays ? x.missed ?? 0 : 0;
    const loanIncome = x.failed || x.nonaccrual ? -r.loanDue : coming + caught;
    if (x.failed || pays) delete x.missed;
    else if (x.nonaccrual) x.missed = (x.missed ?? 0) + r.loanDue + coming;
    const placementIncome = x.failed ? -r.placementDue : round(x.dueFrom * placement / 12);
    x.loanDue += loanIncome;
    x.placementDue += placementIncome;
    const collected = pays ? x.loanDue : 0;
    const receivedInterest = !x.blocked && !review ? x.placementDue : 0;
    x.loanDue -= collected;
    x.placementDue -= receivedInterest;
    loanDue += x.loanDue;
    placementDue += x.placementDue;
    loanCash += collected;
    placementCash += receivedInterest;
    interest += loanIncome;
    earned += placementIncome;
    tape.push({
      id: r.id, opening: r, credit: funded, requested: requested + normal, repayment,
      withdrawal: r.dueTo + (fresh ? q.deposit : 0) - x.dueTo, deposit: fresh ? q.deposit : 0,
      returned: x.failed ? 0 : Math.max(0, r.dueFrom - x.dueFrom), placed: fresh ? x.dueFrom : 0,
      defaulted: !r.failed && x.failed, receipt: n?.status === 'receipt' ? n.receipt ?? 0 : 0, placementReceipt: n?.status === 'placementReceipt' ? n.receipt ?? 0 : 0, coupon, collected, receivedInterest,
      facility: x.expires > r.expires ? x.limit : 0, discharge: status === 'discharge' ? r.pending : 0
    });
    const loss =
      review ? q.watchLoss : p.credit.ttcNco + stress * (p.credit.severeNco - p.credit.ttcNco);
    const life = Math.max(1, x.expires - a.month) / 12;
    acl += x.drawn * loss * life;
    reserve += (x.limit - x.drawn) * (x.failed ? 1 : loss * life);
    placementRisk += x.dueFrom * loss / 12;
    if (review) impaired += x.drawn + x.dueFrom;
    received += Math.max(0, x.dueTo - r.dueTo);
    withdrawn += Math.max(0, r.dueTo - x.dueTo);
    if (!x.failed) {
      placed += Math.max(0, x.dueFrom - r.dueFrom);
      returned += Math.max(0, r.dueFrom - x.dueFrom);
    }
    dueTo += x.dueTo;
    dueFrom += x.dueFrom;
    drawn += x.drawn;
    unused += x.limit - x.drawn;
    largest = Math.max(largest, x.limit + x.dueFrom + x.loanDue + x.placementDue);
    if (x.active) stock++;
    if (x.active || x.failed || x.dueTo || x.dueFrom || x.limit || x.accrued || x.placementDue || x.loanDue) banks.push(x);
  };
  for (const x of old) settle(x, false);
  const pool = q.roster - old.length;
  const portable = Math.floor(a.portable),
    referral = Math.floor(stock * q.referral);
  const bids = Math.floor((q.contacts * (1 - stress)) / price);
  const contest = Math.floor(bids / (1 + c.config.service.outsideWeight * price));
  const asked = input.renew && !run && !shortfall ? Math.min(pool, portable + referral + contest) : 0;
  const won = Math.max(0, Math.floor(Math.min(asked, a.room, input.capacity / q.deposit)));
  for (let i = 1, left = won; left > 0 && i <= q.roster; i++) {
    if (old.some((x) => x.id === i)) continue;
    settle(empty(i), true);
    left--;
  }
  const added = stock + lost - a.opening;
  const moved = Math.min(added, portable),
    referrals = Math.min(added - moved, referral);
  const billable = a.month >= t.expires ? 0 : banks.filter((x) => x.active && !x.blocked).length;
  const transactions = Math.floor(Math.max(0, Math.min(billable, a.limit - a.backlog)) * q.transactions);
  const cost = transactions * q.processing + (disrupted ? round(a.opening * q.outageCost) : 0);
  const outstanding = !!(dueTo || dueFrom || drawn || unused || withdrawn || accrued || loanDue || placementDue);
  const opening = old.reduce((n, r) => n + r.dueTo, 0);
  const expense = round((opening * rate + dueTo * rate) * (1 / 12 / 2));
  const gross = round((transactions * c.config.service.pools.correspondent.fee * price) / q.transactions);
  const fees = round(gross * (b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1));
  const net = received - withdrawn + returned - placed + paid - draw + loanCash + placementCash + recovered + placementRecovered;
  return {
    banks,
    input,
    stock,
    lost,
    asked,
    won: added,
    moved,
    referrals,
    rate,
    lending,
    placement,
    paid,
    draw,
    charged,
    recovered,
    written,
    placementRecovered,
    placed,
    returned,
    withdrawn,
    received,
    interest,
    earned,
    acl,
    reserve,
    available,
    unused,
    drawn,
    dueTo,
    dueFrom,
    failed,
    placementRisk: round(placementRisk),
    impaired,
    largest,
    outstanding,
    transactions,
    cost,
    net,
    settled: net + fees - paidExpense,
    tape, pending, earmarked: pending + payable + accrued, accepted, discharged, expired, shortfall, payable, estate, recalled, blocked,
    paidExpense, accrued, loanDue, placementDue, loanCash, placementCash,
    expense,
    fees,
    transfer,
    mirror: reciprocal(tape, rate, lending, placement, fees, a.month, banks),
  };
}
export type Interbank = ReturnType<typeof clearBanks>;

export function competeBanks(
  c: Catalog,
  s: GameState,
  work: MonthWork,
  d: Desk,
  b: BusinessCase,
  a: Plan,
  lock: ReturnType<typeof lockBanks>,
  risk: Rng | null,
) {
  const book = s.bank.deposits,
    i = depositIndex(c),
    cell = i * c.depositSegments.length + c.wholesaleSegment;
  const prev = d.history.at(-1)?.interbank,
    plan = work.depositPlan;
  const stress = Math.min(1, Math.max(0, 1 - work.cycle.demandMultiple));
  const credit = c.loans[loanIndex(c)]?.credit;
  if (!credit) throw Error('Missing domestic credit');
  // The full unsecured balance is lost absent an actual estate receipt.
  const defaults = risk
    ? (prev?.banks ?? [])
      .filter(
        (x) =>
          !x.failed &&
          risk.uniform() <
          (x.watch || x.late || x.nonaccrual
            ? c.config.correspondent.watchLoss
            : credit.ttcNco + stress * (credit.severeNco - credit.ttcNco)) /
          12,
      )
      .map((x) => x.id)
    : [];
  const row = clearBanks(c, b, a, prev?.banks ?? [], {
    ...lock,
    priorExpense: prev?.accrued ?? 0,
    settlement: Math.max(0, Math.floor(cashBalance(c, s.bank) + Math.min(work.hold.borrowRoom,
      Object.values(fundingRoom(c, s.bank, s.rates, fundingStandingOf(c, s), decisionsOf(s).waterfall)).reduce((v, n) => v + n, 0)))),
    defaults,
    cap: s.bank.capital?.wellCapitalized ? 1 : depositRateCap(c, s.rates, i, undefined, true),
    capacity: Math.min(Number.MAX_SAFE_INTEGER, work.hold.borrowRoom),
    run: !!s.runs.player.rate,
    funds: s.rates.fedFunds,
    stress,
  });
  if (!d.completed) {
    if (
      book.balance[i] !== (prev?.dueTo ?? 0) ||
      plan.inflow[cell] ||
      plan.outflow[cell] ||
      plan.shiftOut[cell] ||
      plan.shiftInto[cell]
    )
      throw Error(
        'Overlapping respondent obligations ' +
        JSON.stringify([
          a.month,
          book.balance[i],
          prev?.dueTo,
          plan.inflow[cell],
          plan.outflow[cell],
          plan.shiftOut[cell],
          plan.shiftInto[cell],
        ]),
      );
    book.rate[i] = row.rate;
    book.paidAdd[i] = 0;
    plan.inflow[cell] = row.received;
    plan.outflow[cell] = row.withdrawn;
    work.hold.borrowRoom = Math.max(0, work.hold.borrowRoom - row.received);
    if (row.input.run) {
      s.runs.player.fled += row.withdrawn;
      s.runs.player.fledInRun += row.withdrawn;
      const alert = s.alerts.findLast((v) => v.kind === 'depositRun' && v.month === a.month);
      if (alert) Object.assign(alert, { amount: s.runs.player.fled });
    }
    if (
      row.input.orders.notices.length ||
      row.input.orders.successor ||
      row.input.orders.recall ||
      row.charged ||
      row.pending !== prev?.pending || row.estate !== prev?.estate || row.returned || row.withdrawn ||
      row.impaired !== prev?.impaired
    ) {
      const message =
        'Respondents ' +
        row.stock +
        ', withdrawals ' +
        row.withdrawn +
        ', drawn ' +
        row.drawn +
        ', pending ' + row.pending + ', estate ' + row.estate + ', blocked ' + row.blocked + ', watch or late ' +
        row.impaired +
        ', loss ' +
        (row.charged + row.written) +
        ' cents';
      s.businesses.events.push({ month: a.month, id: b.id, message });
      s.changes.push({
        month: a.month,
        area: 'staffing',
        kind: 'action',
        mode: d.policy.mode,
        control: 'business.correspondent_banking.settlement',
        to: message,
        unit: 'text',
      });
    }
  }
  return row;
}

export function position(c: Catalog, x: Interbank) {
  return {
    product: loanIndex(c),
    draw: x.draw,
    interest: x.interest,
    balance: x.drawn,
    unused: x.unused,
    charged: x.charged,
    recovered: x.recovered,
    acl: x.acl,
    reserve: x.reserve,
    frozen: x.banks.reduce((total, r) => total + (r.failed ? r.pending : 0), 0),
    dueFrom: x.dueFrom,
    available: x.available, receivable: x.loanDue + x.placementDue, earmarked: x.earmarked, pending: x.pending, payable: x.payable, accrued: x.accrued, shortfall: x.shortfall,
    rate: x.lending,
    placement: x.placement,
    positions: x.banks
      .filter((r) => r.drawn)
      .map((r) => ({ amount: r.drawn, until: r.expires, performing: !r.nonaccrual && r.late < 3, late: r.late, nonaccrual: r.nonaccrual })),
  };
}

export function settleBanks(c: Catalog, s: GameState) {
  for (const d of s.entityBooks?.services?.desks ?? []) {
    const h = d.history.at(-1),
      x = h?.interbank;
    if (!h || !x) continue;
    const { bank } = s,
      q = c.config.correspondent,
      p = c.loans[loanIndex(c)];
    if (!p) throw Error('Missing institutional credit');
    bank.loans.grid.interbank = position(c, x);
    // A discharged desk has nothing left to post, but its quoted rates still follow the market.
    if (d.completed !== undefined) continue;
    const entry = (dr: string, cr: string, n: number, source: string) => {
      if (!n) return;
      const dims = { line: 'business.' + d.id };
      post(c.chart, bank.ledger, {
        period: h.month,
        phase: 'originations',
        source,
        lines: [debit(dr, cents(n), dims), credit(cr, cents(n), dims)],
      });
    };
    const cash = c.roles.cash;
    entry(p.ledger.balance, cash, x.draw, 'loans.drawn');
    entry(cash, p.ledger.balance, x.paid, 'loans.principalRepaid');
    entry(q.asset, cash, x.placed, 'correspondent.placement');
    entry(cash, q.asset, x.returned, 'correspondent.placement');
    entry(cash, c.roles.provision, x.placementRecovered, 'correspondent.placement');
  }
}

export function writeOffPlacement(c: Catalog, s: GameState) {
  const d = s.entityBooks?.services?.desks.findLast((d) => d.pool === 'correspondent' && !d.completed);
  const h = d?.history.at(-1);
  if (!d || !h?.interbank?.written) return;
  const amount = cents(h.interbank.written),
    dims = { line: 'business.' + d.id };
  post(c.chart, s.bank.ledger, {
    period: h.month,
    phase: 'credit',
    source: 'correspondent.failure',
    lines: [debit(c.roles.provision, amount, dims), credit(c.config.correspondent.asset, amount, dims)],
  });
}

export function invalidBanks(
  c: Catalog,
  b: BusinessCase,
  h: ServiceClose,
  prior: ServiceClose | undefined,
  first: boolean,
) {
  const x = h.interbank;
  if (!x) return !!b.terms.correspondent;
  if (!b.terms.correspondent || !interbankInputs.safeParse(x.input).success ||
      mismatched(x, h.month, prior?.interbank?.banks ?? (first ? [] : undefined))) return true;
  if (
    x.input.renew &&
    (b.terms.correspondent.limit + b.terms.correspondent.placement > x.input.single ||
      x.input.disrupted ||
      !h.authority ||
      !h.operational ||
      !h.funding ||
      !h.staffing ||
      !b.terms.correspondent.reviewed ||
      b.terms.correspondent.expires <= h.month)
  )
    return true;
  if ((prior || first) && x.input.priorExpense !== (prior?.interbank?.accrued ?? 0)) return true;
  if (
    (prior || first) &&
    x.input.defaults.some((id) => !prior?.interbank?.banks.some((v) => v.id === id && !v.failed))
  )
    return true;
  if (
    ![x.input.room, x.input.capacity, x.input.single, x.input.aggregate].every(Number.isSafeInteger) ||
    x.input.stress < 0 ||
    x.input.stress > 1 ||
    x.input.capacity < 0 ||
    x.input.room < 0
  )
    return true;
  const t = c.config.service.pools.correspondent;
  const gross = round(
    (x.transactions * t.fee * c.config.service.pricing[h.price]) / c.config.correspondent.transactions,
  );
  const net = round(gross * (b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1));
  if (
    h.stock !== x.stock ||
    x.fees !== net ||
    h.referrals !== x.referrals ||
    h.moved !== x.moved ||
    h.asked !== x.asked ||
    h.won !== x.won ||
    h.lost !== x.lost ||
    h.gross !== gross ||
    h.revenue !== net ||
    h.payout !== round(net * t.payout)
  )
    return true;
  if (
    h.won + x.lost > x.asked + h.opening ||
    x.banks.length > c.config.correspondent.roster ||
    new Set(x.banks.map((v) => v.id)).size !== x.banks.length ||
    x.banks.some(
      (v) =>
        v.drawn + v.pending > v.limit ||
        v.limit > Number(b.terms.correspondent?.limit) ||
        v.dueFrom > Number(b.terms.correspondent?.placement) ||
        v.id < 1 ||
        v.id > c.config.correspondent.roster ||
        ![v.id, v.late, v.pending, v.loanDue, v.placementDue, v.accrued, v.limit, v.drawn, v.claim, v.placementClaim, v.dueTo, v.dueFrom].every((n) => Number.isSafeInteger(n) && n >= 0),
    )
  )
    return true;
  if (
    (first || prior) &&
    x.input.orders.notices.some(
      (n) => invalidNotice(prior?.interbank?.banks.find(v => v.id === n.id), n, h.month, x.input.orders.recall),
    )
  )
    return true;
  return (
    (!!prior || first) &&
    JSON.stringify(clearBanks(c, b, h, prior?.interbank?.banks ?? [], x.input)) !== JSON.stringify(x)
  );
}
