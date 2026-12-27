import { endsIn } from './agreement';
import { interrupted } from '../shocks/interrupted';
import {deskCash} from './service';
import {dealerStanding,checkDealer} from './dealer';
import {brokerProgram} from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Closings } from '../bank/loan-book';
import { brokeredAllowed } from '../bank/wholesale';
import { waiverHeld } from '../game/applications';
import type { MonthWork } from '../game/month/parts';
import type { GameState } from '../game/state';
import { LATE, LATE_SLOTS, lateIn } from '../kernels/loan-grid';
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
  const deficiency = g.securedLine?.deficiencies.reduce((n, x) => n + x.amount, 0) ?? 0;
  return { debt, paying, deficiency };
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
      control: (d.bank?'business.networking':'business.brokerDealer')+'.brokerage',
      to: message,
      unit: 'text',
    });
    s.businesses.events.push({ month: h.month, id: d.id, message });
  }
  const old = (prev?.wealth?.broker?.sweep??0)+(d.bank?-1:1)*(h.movement?.basis.placed??0);
  const capital=d.bank?null:dealerStanding(c,s,d.id);
  const receipt=d.recovery;
  delete d.recovery;
  const sweep = brokerProgram(s.businesses.cases.find((b) => b.id === d.id)?.terms.wealth)?.sweep;
  const initialFile = !!sweep && !d.ownership && !prev?.wealth?.broker?.fileUsed;
  const existing = initialFile ? sweep.existing : (d.ownership?.existing ?? null);
  // An attestation is a dated observation, never a standing policy.
  if (d.ownership) {
    s.changes.push({
      month: h.month,
      area: 'staffing',
      mode: h.policy.mode,
      kind: 'action',
      control: (d.bank?'business.networking':'business.brokerDealer')+'.linkedDeposits',
      to: existing === null ? 'Unavailable' : existing + ' cents per owner',
      unit: 'text',
    });
    delete d.ownership;
  }
  const operating = (prev?.wealth?.inputs.broker?.operating ?? 0) + Number(!!prev?.wealth?.broker?.enabled);
  return {
    policy,
    existing,
    initialFile,
    operating,
    sofr: s.rates.sofr,
    run: s.runs.player.rate,
    runoff: d.exit !== undefined,
    eligible: brokeredAllowed(c, s.bank.capital, waiverHeld(s, h.month)),
    room: Math.min(Number.MAX_SAFE_INTEGER, old + Math.floor(Math.max(0, work.hold.borrowRoom))),
    ...(d.bank?(!prev||d===custodian(s,true)?exposure(c,s):{debt:0,paying:0,deficiency:0}):{debt:0,paying:0,deficiency:0,owned:{cash:0,liquid:deskCash(c,s,d),equity:capital?.equity??0,...(receipt?{receipt}:{})}}),
  };
}
export function placeSweep(c: Catalog, s: GameState, d: Desk, h: ServiceClose, work: MonthWork) {
  const r = h.wealth?.broker;
  if (!r) return;
  const line = s.bank.loans.grid.securedLine;
  if (line&&d.bank) line.holdMaturity = r.bankCalls > 0;
  if (
    r.sweep &&
    h.wealth?.linked &&
    h.wealth.inputs.broker?.existing === null &&
    d.history.at(-1)?.wealth?.inputs.broker?.existing !== null
  ) {
    s.businesses.events.push({
      month: h.month,
      id: d.id,
      message:
        'Linked sweep coverage needs current same-category deposit evidence. Unverified balances are uninsured.',
    });
  }
  const i = deposit(c),
    book = s.bank.deposits,
    plan = work.depositPlan;
  const cell = i * c.depositSegments.length + c.depositSegments.findIndex((a) => a.id === 'wholesale');
  // Two custodians, one bank product, and those of either kind that are over. Reserve incremental room separately.
  const others=(s.entityBooks?.services?.desks??[]).flatMap(x=>{
    const last=x.brokerage&&x.id!==d.id?x.history.at(-1):undefined,now=last?.month===h.month?last.wealth?.broker:undefined;
    return now?[{now,weight:now.sweep+(x.history.at(-2)?.wealth?.broker?.sweep??0)}]:[];
  });
  const booked=others.length>0,sum=(of:(x:(typeof others)[number])=>number)=>others.reduce((n,x)=>n+of(x),0);
  const opening=d.history.at(-1)?.wealth?.broker?.sweep??0;
  const delta=r.sweep+sum(x=>x.now.sweep)-Number(book.balance[i]);
  if ((!booked&&(plan.inflow[cell]||plan.outflow[cell]))||plan.shiftOut[cell]||plan.shiftInto[cell])
    throw Error('Duplicate sweep');
  const a=opening+r.sweep,b=sum(x=>x.weight);
  book.rate[i] = b?(a*r.policy.rate+sum(x=>x.weight*x.now.policy.rate))/(a+b):r.policy.rate;
  book.sweepUninsured = r.uninsured+sum(x=>x.now.uninsured);
  plan.inflow[cell] = Math.max(0, delta);
  plan.outflow[cell] = Math.max(0, -delta);
  work.hold.borrowRoom = Math.max(0, work.hold.borrowRoom - Math.max(0, r.sweep-opening-(d.bank?-1:1)*(h.movement?.basis.placed??0)));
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
/** The brokerage the bank opened last through an outside broker, or the group's own last broker-dealer: the one whose clients' cash and loans the bank's books hold, from the first month it closed. One before it is over, and holds none. */
export const custodian = (s: GameState, bank: boolean): Desk | undefined => s.entityBooks?.services?.desks.findLast((d) => d.bank === bank && d.brokerage && d.history.length > 0);
const current = (s: GameState) => custodian(s, true)?.history.at(-1);
// All extensions go through ordinary capital, shared funding and credit.
// Use the grid's current debt after any contractual balloon payments.
export function requestLine(c: Catalog, s: GameState, x: Closings, room: number) {
  const h = current(s),
    r = h?.wealth?.broker;
  if (!r) return;
  const i = product(c),
    g = s.bank.loans.grid,
    row = i * g.tiers;
  const { debt, paying, deficiency } = exposure(c, s);
  const spread = c.config.brokerage.spread,
    rate = Math.max(0, s.rates.sofr + spread);
  const limit = Math.min(r.limit, debt + Math.floor(room));
  const active = h.wealth?.inputs.broker;
  const target = active && !active.runoff && !r.enabled ? debt : r.target;
  // A breached limit stops new advances. It is not a cash receipt.
  if (r.sale + r.shortfall > paying) throw Error('Call exceeds performing principal');
  g.securedLine = {
    product: i,
    unused: 0,
    limit,
    qualified: debt <= r.limit,
    repayment: r.bankCalls ? r.sale : deficiency ? 0 : Math.min(paying, Math.max(0, debt - target)),
    availableSale: r.availableSale,
    called: r.shortfall,
    holdMaturity: false,
    deficiencies: g.securedLine?.deficiencies ?? [],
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
  const { debt, deficiency } = exposure(c, s),
    span = c.credit.config.recoveries.toMonth;
  const pending = b.recoveries.subarray(i * span, (i + 1) * span).reduce((a, v) => a + v, 0);
  const unused = g.securedLine?.unused ?? 0;
  const sweep = h.wealth?.broker?.sweep??0;
  const total = deposits.balance.reduce((a, v) => a + v, 0);
  const interest = Number(b.interest[i]),
    expense = Number(deposits.interest[p])-dealerExpense(c,s);
  return {
    sweep,
    expense,
    concentration: total ? sweep / total : 0,
    debt,
    deficiency,
    call60:
      g.securedLine?.deficiencies.reduce((n, x) => n + (x.stage === LATE.days60 ? x.amount : 0), 0) ?? 0,
    call90:
      g.securedLine?.deficiencies.reduce((n, x) => n + (x.stage === LATE.days90 ? x.amount : 0), 0) ?? 0,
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
/** What the bank's books hold for a brokerage's clients: nothing for one that is over and has another after it. */
const custodyOf=(c:Catalog,s:GameState,d:Desk,h:ServiceClose):CustodyClose=>d===custodian(s,true)?readBooks(c,s,h):
  {sweep:0,expense:0,concentration:0,debt:0,deficiency:0,call60:0,call90:0,unused:0,interest:0,cured:0,originated:0,paid:0,allowance:0,reserve:0,provision:0,charged:0,recovered:0,liquidated:0,pending:0,outstanding:false};
const expenseOf=(c:Catalog,s:GameState,d:Desk)=>d===custodian(s,false)?dealerExpense(c,s):0;
export function dealerExpense(c:Catalog,s:GameState){
 const amount=(bank:boolean)=>{
   const d=custodian(s,bank);
   const r=d?.history.at(-1)?.wealth?.broker;
   return ((r?.sweep??0)+(d?.history.at(-2)?.wealth?.broker?.sweep??0))*(r?.policy.rate??0);
 };
 const a=amount(false),b=amount(true);
 return a?Math.round(Number(s.bank.deposits.interest[deposit(c)])*a/(a+b)):0;
}
export function recordCustody(c: Catalog, s: GameState) {
  for(const d of s.entityBooks?.services?.desks??[]){
    if(!d.brokerage)continue;
    const h=d.history.at(-1);
    if(!d.bank){
      if(h?.dealer)h.dealerExpense=expenseOf(c,s,d);
      continue;
    }
    if(!h?.wealth?.broker)continue;
    h.custody=custodyOf(c,s,d,h);
    realize(h.wealth,h.custody.liquidated);
  }
}
// Sales in the credit phase remove securities from the same client
// statement. Cash must never exceed the surviving pledged lots.
export function realize(w: NonNullable<ServiceClose['wealth']>, amount: number) {
  const r = w.broker;
  if (!r) return;
  if (amount > r.availableSale) throw Error('Liquidation exceeds surviving collateral');
  for (const row of w.rows) {
    const lot = row.lot;
    if (!lot || !amount) continue;
    const sold = Math.min(amount, lot.availableSale);
    lot.availableSale -= sold;
    r.availableSale -= sold;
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
  if (amount) throw Error('Liquidation exceeds surviving collateral');
}
function invalidDeficiencies(
  s: GameState,
  line: NonNullable<GameState['bank']['loans']['grid']['securedLine']>,
) {
  const grid = s.bank.loans.grid;
  const size = grid.tiers * grid.buckets;
  const seen = new Map<number, number>();
  for (const { cell, stage, amount } of line.deficiencies) {
    if (
      !Number.isSafeInteger(cell) ||
      cell < 0 ||
      cell >= size ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !(stage === LATE.troubled || stage === LATE.days60 || stage === LATE.days90)
    )
      return true;
    const slot = (line.product * size + cell) * LATE_SLOTS + stage;
    const total = (seen.get(slot) ?? 0) + amount;
    if (!grid.late || total > Number(grid.late[slot])) return true;
    seen.set(slot, total);
  }
  return false;
}
export function invalidCustody(c: Catalog, s: GameState, d: Desk, h: ServiceClose, prev?: ServiceClose) {
  const x = h.custody,
    r = h.wealth?.broker,
    a = h.wealth?.inputs.broker;
  if(h===d.history.at(-1)&&d.brokerage){
    const all=s.entityBooks?.services?.desks??[];
    if(all.reduce((n,v)=>n+(v.history.at(-1)?.wealth?.broker?.sweep??0),0)!==s.bank.deposits.balance[deposit(c)]||
       all.reduce((n,v)=>n+(v.history.at(-1)?.wealth?.broker?.uninsured??0),0)!==s.bank.deposits.sweepUninsured)return true;
  }
  if (!d.brokerage) return !!x || !!r||!!h.dealer;
  if(!d.bank)return !!x||checkDealer(c,h,prev)||!a||
    (h.month===d.paid+1&&(a.operating||a.owned?.receipt))||
    (h===d.history.at(-1)&&h.dealerExpense!==expenseOf(c,s,d))||
    (d.completed!==undefined&&h.month>=d.completed&&!!(r?.pending||r?.margin||r?.sweep||r?.dealerLoss))||a.runoff!==(d.exit!==undefined&&h.month>=d.exit)||
    (a.initialFile&&a.existing!==brokerProgram(s.businesses.cases.find(b=>b.id===d.id)?.terms.wealth)?.sweep?.existing)||
    (a.initialFile&&prev?.wealth?.broker?.fileUsed)||(h===d.history.at(-1)&&a.sofr!==s.rates.sofr);
  if(h.dealer||a?.owned)return true;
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
    (x.call60 !== prev.wealth?.broker?.shortfall ||
      x.call90 !== prev.custody.call60 ||
      prev.custody.call90 > x.charged ||
      a.debt !== prev.custody.debt ||
      a.deficiency !== prev.custody.deficiency ||
      (a.initialFile && prev.wealth?.broker?.fileUsed) ||
      a.operating !== (prev.wealth?.inputs.broker?.operating ?? 0) + Number(!!prev.wealth?.broker?.enabled))
  )
    return true;
  if (h.month === d.paid + 1 && (a.debt || a.operating)) return true;
  if (
    a.runoff !== (d.exit !== undefined && h.month >= d.exit) ||
    a.run < 0 ||
    a.run > 1 ||
    (a.existing !== null && (!Number.isSafeInteger(a.existing) || a.existing < 0)) ||
    (a.initialFile &&
      a.existing !==
        brokerProgram(s.businesses.cases.find((b) => b.id === d.id)?.terms.wealth)?.sweep?.existing) ||
    a.deficiency < 0 ||
    !Number.isSafeInteger(a.deficiency) ||
    a.paying > a.debt - a.deficiency ||
    x.deficiency !== r.shortfall + x.call60 + x.call90 ||
    x.deficiency > x.debt ||
    x.deficiency > x.allowance ||
    x.deficiency > a.deficiency + r.shortfall ||
    a.deficiency + r.shortfall - x.deficiency > x.charged ||
    (r.bankCalls && (x.paid !== r.sale - x.liquidated || x.originated || x.unused)) ||
    (a.deficiency && (x.originated || x.unused)) ||
    a.paying < 0 ||
    !Number.isSafeInteger(a.room)
  )
    return true;
  if (h === d.history.at(-1) && d === custodian(s, true)) {
    const g = s.bank.loans.grid.securedLine;
    if (
      !g ||
      g.product !== product(c) ||
      g.called !== 0 ||
      g.repayment !== 0 ||
      g.holdMaturity !== false ||
      g.availableSale !== r.availableSale ||
      !Array.isArray(g.deficiencies) ||
      invalidDeficiencies(s, g) ||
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
    (
      JSON.stringify(x) !== JSON.stringify(custodyOf(c, s, d, h)))
  );
}
export function brokerAvailable(s: GameState, product: 'credit' | 'sweep') {
  return s.entityBooks?.services?.desks.some(d=>{if(!d.brokerage||(!d.bank&&product==='credit'))return false;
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
    !interrupted(s, b.id) &&
    s.meta.monthIndex < (endsIn(b) ?? 0) &&
    (product !== 'credit' || (!h?.custody?.deficiency && !h?.wealth?.broker?.bankCalls)) &&
    (product !== 'sweep' || h?.wealth?.inputs.broker?.eligible) &&
    h?.wealth?.broker?.live.some((a) => a.product === product)
  );})??false;
}
