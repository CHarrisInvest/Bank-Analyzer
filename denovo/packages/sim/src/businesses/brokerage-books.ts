import type { Catalog } from '../bank/catalog';
import type { Closings } from '../bank/loan-book';
import { brokeredAllowed } from '../bank/wholesale';
import { waiverHeld } from '../game/applications';
import type { MonthWork } from '../game/month/parts';
import type { GameState } from '../game/state';
import { lateIn } from '../kernels/loan-grid';
import type { Desk, ServiceClose } from './service';
import type { BrokerInputs } from './brokerage';

const product = (c: Catalog) => c.loans.findIndex((l) => l.id === 'securities_based');
const deposit = (c: Catalog) => c.deposits.findIndex((l) => l.id === 'sweep_brokerage');
function exposure(c: Catalog, s: GameState) {
  const g = s.bank.loans.grid,
    width = g.tiers * g.buckets,
    start = product(c) * width;
  let debt = 0,
    paying = 0;
  for (let j = start; j < start + width; j++) {
    const amount = Number(g.balance[j]);
    debt += amount;
    paying += Math.max(0, amount - (g.late ? lateIn(g.late, j) : 0) - Number(g.modified?.[j] ?? 0));
  }
  return { debt, paying };
}
export function brokerInputs(
  c: Catalog,
  s: GameState,
  d: Desk,
  h: ServiceClose,
  work: MonthWork,
): BrokerInputs | undefined {
  if (!d.brokerage) return;
  const prev = d.history.at(-1);
  const policy = { ...(d.exit !== undefined ? (prev?.wealth?.broker?.policy ?? d.brokerage) : d.brokerage) };
  if (d.exit === undefined && h.policy.mode !== 'manual') {
    const stressed = !!prev?.queue || !!prev?.wealth?.broker?.bankCalls || !s.bank.capital?.wellCapitalized;
    policy.rate = Math.min(
      policy.rate,
      Math.max(0, (prev?.wealth?.inputs.broker?.sofr ?? 0) * c.config.brokerage.competition),
    );
    if (h.policy.mode === 'delegated') {
      policy.free = !stressed;
      if (stressed) policy.ltv = c.config.brokerage.initial;
    }
  }
  if (JSON.stringify(policy) !== JSON.stringify(prev?.wealth?.broker?.policy)) {
    const message =
      'Sweep ' + policy.rate + ', credit LTV ' + policy.ltv + ', research ' + (policy.free ? 'free' : 'paid');
    s.changes.push({
      month: h.month,
      area: 'staffing',
      mode: h.policy.mode,
      kind: 'action',
      control: 'business.networking.brokerage',
      to: message,
      unit: 'text',
    });
    s.businesses.events.push({ month: h.month, id: d.id, message });
  }
  const old = Number(s.bank.deposits.balance[deposit(c)]);
  const operating = (prev?.wealth?.inputs.broker?.operating ?? 0) + Number(!!prev?.wealth?.broker?.enabled);
  return {
    policy,
    operating,
    sofr: s.rates.sofr,
    run: s.runs.player.rate,
    runoff: d.exit !== undefined,
    eligible: brokeredAllowed(c, s.bank.capital, waiverHeld(s, h.month)),
    room: Math.min(Number.MAX_SAFE_INTEGER, old + Math.floor(Math.max(0, work.hold.borrowRoom))),
    ...exposure(c, s),
  };
}
export function placeSweep(c: Catalog, s: GameState, d: Desk, h: ServiceClose, work: MonthWork) {
  const r = h.wealth?.broker;
  if (!r) return;
  const i = deposit(c),
    book = s.bank.deposits,
    plan = work.depositPlan;
  const cell = i * c.depositSegments.length + c.depositSegments.findIndex((a) => a.id === 'wholesale');
  const opening = Number(book.balance[i]),
    delta = r.sweep - opening;
  if (plan.inflow[cell] || plan.outflow[cell] || plan.shiftOut[cell] || plan.shiftInto[cell])
    throw Error('Duplicate sweep');
  book.rate[i] = r.policy.rate;
  book.sweepUninsured = r.uninsured;
  plan.inflow[cell] = Math.max(0, delta);
  plan.outflow[cell] = Math.max(0, -delta);
  work.hold.borrowRoom = Math.max(0, work.hold.borrowRoom - Math.max(0, delta));
  const run = s.runs.player;
  if (r.flight) {
    run.fled += r.flight;
    run.fledInRun += r.flight;
    const alert = s.alerts.findLast((a) => a.kind === 'depositRun' && a.month === h.month);
    if (alert) Object.assign(alert, { amount: run.fled });
  }
  if (
    r.bankCalls ||
    r.dealerCalls ||
    r.halt ||
    !!opening !== !!r.sweep ||
    r.live.length !== d.history.at(-1)?.wealth?.broker?.live.length
  ) {
    const message =
      'Brokerage ' +
      r.live.map((a) => a.product).join(', ') +
      '. Sweep ' +
      r.sweep +
      ' cents. Calls at bank ' +
      r.bankCalls +
      ', dealer ' +
      r.dealerCalls +
      (r.halt ? '. Crypto trading halted.' : '');
    s.businesses.events.push({ month: h.month, id: d.id, message });
    s.alerts.push({
      month: h.month,
      kind: 'organization',
      severity: r.bankCalls || r.halt ? 'red' : 'amber',
      policy: message,
    });
  }
}
function current(s: GameState) {
  return s.entityBooks?.services?.desks.find((d) => d.brokerage)?.history.at(-1);
}
// All extensions go through ordinary capital, shared funding and credit.
// Use the grid's current debt after any contractual balloon payments.
export function requestLine(c: Catalog, s: GameState, x: Closings, room: number) {
  const h = current(s),
    r = h?.wealth?.broker;
  if (!r) return;
  const i = product(c),
    g = s.bank.loans.grid,
    row = i * g.tiers;
  const { debt, paying } = exposure(c, s);
  const spread = c.config.brokerage.spread,
    rate = Math.max(0, s.rates.sofr + spread);
  const limit = Math.min(r.limit, debt + Math.floor(room));
  const active = h.wealth?.inputs.broker;
  const target = active && !active.runoff && !r.enabled ? debt : r.target;
  g.securedLine = {
    product: i,
    unused: 0,
    limit,
    qualified: debt <= r.limit,
    repayment: Math.min(paying, Math.max(r.sale, debt - target)),
  };
  for (let j = row; j < row + g.tiers; j++) {
    if (x.volume[j]) throw Error('Duplicate brokerage loan');
    for (let k = j * g.buckets; k < (j + 1) * g.buckets; k++)
      if (g.balance[k]) {
        g.coupon[k] = rate;
        g.spread[k] = spread;
      }
  }
  const draw = r.bankCalls || !h.authority ? 0 : Math.max(0, Math.min(limit, r.target) - debt);
  x.volume[row] = draw;
  x.coupon[row] = rate;
  x.spread[row] = spread;
  x.floating[row] = 1;
  x.severity[row] = 1;
}
export function closeLine(c: Catalog, s: GameState) {
  const line = s.bank.loans.grid.securedLine;
  if (!line) return;
  const { debt } = exposure(c, s);
  const r = current(s)?.wealth?.broker;
  if (!r) throw Error('Missing collateral book');
  // Revalue the borrowing base after forced sales and before CECL and capital.
  const sold = Number(s.bank.loans.liquidated[line.product]);
  line.limit = Math.min(
    line.limit,
    Math.floor(Math.max(0, r.bankPledge - sold) * (1 - c.config.brokerage.haircut) * r.policy.ltv),
  );
  line.unused = Math.max(0, line.limit - debt);
  line.qualified = debt <= line.limit;
}
function readBooks(c: Catalog, s: GameState, h: ServiceClose) {
  const b = s.bank.loans,
    g = b.grid,
    i = product(c),
    p = deposit(c),
    deposits = s.bank.deposits;
  const { debt } = exposure(c, s),
    span = c.credit.config.recoveries.toMonth;
  const pending = b.recoveries.subarray(i * span, (i + 1) * span).reduce((a, v) => a + v, 0);
  const unused = g.securedLine?.unused ?? 0;
  const sweep = Number(deposits.balance[p]);
  const total = deposits.balance.reduce((a, v) => a + v, 0);
  const interest = Number(b.interest[i]),
    expense = Number(deposits.interest[p]);
  return {
    sweep,
    expense,
    concentration: total ? sweep / total : 0,
    debt,
    unused,
    interest,
    cured: Number(b.curedInterest[i]),
    originated: Number(b.flows.originated[i]),
    paid: Number(b.flows.scheduled[i]) + Number(b.flows.prepaid[i]) + Number(b.flows.matured[i]),
    allowance: Number(b.allowance[i]),
    reserve: Number(b.unfunded[i]),
    provision: Number(b.provision[i]),
    charged: Number(b.chargedOff[i]),
    recovered: Number(b.recovered[i]),
    liquidated: Number(b.liquidated[i]),
    pending,
    outstanding: !!(
      sweep ||
      debt ||
      interest ||
      expense ||
      pending ||
      unused ||
      h.wealth?.broker?.pending ||
      h.wealth?.broker?.margin
    ),
  };
}
export type CustodyClose = ReturnType<typeof readBooks>;
export function recordCustody(c: Catalog, s: GameState) {
  const h = current(s);
  if (h?.wealth?.broker) {
    h.custody = readBooks(c, s, h);
    realize(h.wealth, h.custody.liquidated);
  }
}
// Sales in the credit phase remove securities from the same client
// statement. Any shortfall has already left with departing accounts.
export function realize(w: NonNullable<ServiceClose['wealth']>, amount: number) {
  const r = w.broker;
  if (!r) return;
  for (const row of w.rows) {
    const lot = row.lot;
    if (!lot || !amount) continue;
    const sold = Math.min(amount, lot.bankPledge);
    lot.bankPledge -= sold;
    lot.bankSale += sold;
    lot.equities -= sold;
    lot.ending -= sold;
    row.ending -= sold;
    w.total -= sold;
    w.providerAssets -= sold;
    r.bankPledge -= sold;
    r.equities -= sold;
    r.sale += sold;
    amount -= sold;
  }
}
export function invalidCustody(c: Catalog, s: GameState, d: Desk, h: ServiceClose, prev?: ServiceClose) {
  const x = h.custody,
    r = h.wealth?.broker,
    a = h.wealth?.inputs.broker;
  if (!d.brokerage) return !!x || !!r;
  if (!x || !r || !a || !h.wealth) return true;
  if (
    Object.entries(x).some(
      ([k, v]) =>
        !['outstanding', 'concentration'].includes(k) &&
        (!Number.isSafeInteger(v) || (Number(v) < 0 && k !== 'provision')),
    ) ||
    !(x.concentration >= 0 && x.concentration <= 1) ||
    x.outstanding !==
      !!(x.sweep || x.debt || x.interest || x.expense || x.pending || x.unused || r.pending || r.margin)
  )
    return true;
  if (
    prev?.custody &&
    (a.debt !== prev.custody.debt ||
      a.operating !== (prev.wealth?.inputs.broker?.operating ?? 0) + Number(!!prev.wealth?.broker?.enabled))
  )
    return true;
  if (h.month === d.paid + 1 && (a.debt || a.operating)) return true;
  if (
    a.runoff !== (d.exit !== undefined && h.month >= d.exit) ||
    a.run < 0 ||
    a.run > 1 ||
    a.paying > a.debt ||
    a.paying < 0 ||
    !Number.isSafeInteger(a.room)
  )
    return true;
  if (h === d.history.at(-1)) {
    const g = s.bank.loans.grid.securedLine;
    if (
      !g ||
      g.product !== product(c) ||
      g.qualified !== x.debt <= g.limit ||
      g.unused !== Math.max(0, g.limit - x.debt) ||
      g.limit > r.limit ||
      a.sofr !== s.rates.sofr
    )
      return true;
  }
  if (
    x.sweep !== r.sweep ||
    r.insured + r.uninsured !== x.sweep ||
    h.wealth.total !== x.sweep + r.cash + r.pending + r.crypto + r.robo + r.equities ||
    r.bankPledge + r.dealerPledge > r.equities ||
    r.gross !== h.gross ||
    a.debt + x.originated !== x.debt + x.paid + x.charged + x.liquidated ||
    (d.completed !== undefined && h.month >= d.completed && x.outstanding)
  )
    return true;
  return (
    h === d.history.at(-1) &&
    (s.bank.deposits.sweepUninsured !== r.uninsured ||
      JSON.stringify(x) !== JSON.stringify(readBooks(c, s, h)))
  );
}
export function brokerAvailable(s: GameState, product: 'credit' | 'sweep') {
  const d = s.entityBooks?.services?.desks.find((x) => x.brokerage);
  const b = d && s.businesses.cases.find((x) => x.id === d.id);
  const h = d?.history.at(-1);
  const review = b?.terms.wealth?.network?.review;
  const withdraws =
    review &&
    d &&
    s.meta.monthIndex === d.paid + review.afterMonths + 1 &&
    (h?.wealth?.providerAssets ?? 0) < review.minimumAssets;
  return !!(
    !withdraws &&
    b?.status === 'effective' &&
    !b.pending &&
    !s.incidents.tail &&
    s.meta.monthIndex < (b.terms.wealth?.expires ?? 0) &&
    (product !== 'sweep' || h?.wealth?.inputs.broker?.eligible) &&
    h?.wealth?.broker?.live.some((a) => a.product === product)
  );
}
