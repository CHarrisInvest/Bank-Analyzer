import { dividendScale } from './register';
import {preferredCost} from './terms';
/** Private common distributions, 8.6. Standing instructions and one-off
 * orders belong to the issuer. Only phase 11a can change either ledger. */
import { dividendSchema, type DividendCommand } from '@denovo/config';
import { MONTHS_PER_QUARTER as Q, MONTHS_PER_YEAR as Y } from '../core/time';
import { deliberate, type Minute, type Proposal } from '../governance/consent';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { ValidationResult } from '../game/decisions';
import { capacity, deliver, portion, type Delivery } from './payout';

type Instruction = Extract<DividendCommand,{ action: 'policy' | 'special' }>;
type Policy = Extract<Instruction,{ action: 'policy' }>;
type Holders = GameState['organization']['entities'][number]['owners'];
export interface Mandate {
  command: Instruction;
  since: number;
  holders: Holders;
}
type Status = 'scheduled' | 'pending' | 'approved' | 'cancelled' | 'denied' | 'omitted' | 'declared' | 'arrears' | 'paid';
export interface Order extends Delivery {
  id: number;
  mandate: Mandate;
  requested: number;
  execute: number;
  earnings: number;
  status: Status;
  review: { filed: number; decides: number; expires: number; excess: boolean; nonObjection: boolean;
    result: 'pending' | 'approved' | 'denied' | 'cancelled' } | null;
  declared: number | null;
  due: number | null;
  paid: number | null;
  reason: string;
}
export interface Distributions {
  next: number;
  mandates: Mandate[];
  orders: Order[];
  events: { month: number; id: number; status: Status; reason: string }[];
}
export function shares(m: Mandate) {
  return m.holders.reduce((n,h) => n + h.shares,0);
}
/** Exact largest remainder in register order even when cents × shares exceeds 2^53. */
export function allocations(o: Order) {
  const count = BigInt(shares(o.mandate));
  const rows = o.mandate.holders.map((h,i) => {
    const product = BigInt(h.shares) * BigInt(o.amount);
    return { ...h, i, amount: Number(product / count), remainder: product % count };
  });
  const left = o.amount - rows.reduce((v,h) => v+h.amount,0);
  for (const h of [...rows].sort((a,b) => Number(b.remainder-a.remainder) || a.i-b.i).slice(0,left)) h.amount++;
  return rows.map(({holder,shares,amount}) => ({ holder,shares,amount }));
}
export function policyAmount(p: Policy['policy'], earnings: number, count: number, years: number) {
  if (p.kind === 'none') return 0;
  if (p.kind === 'payout') return portion(Math.max(0,earnings),p.rate);
  let unit = p.cents;
  for (let i=0; i<years && p.growth; i++) {
    unit += 'rate' in p.growth ? portion(unit,p.growth.rate) : p.growth.cents;
    if (!Number.isSafeInteger(unit * count)) return null;
  }
  return Number.isSafeInteger(unit * count) ? unit * count : null;
}
const pending = (o: Order) => ['scheduled','pending','approved'].includes(o.status);
const terms = (m: Mandate) => JSON.stringify(m);
function proposal(m: Mandate): Proposal {
  const p = m.command;
  const amount = p.action === 'special' ? p.amount : p.policy.kind === 'none' ? 0 : p.limit;
  return { kind:'dividendPolicy', issuer:p.entity, terms:terms(m), cost:0, amount };
}
export function authority(s: GameState, m: Mandate) {
  const p = proposal(m);
  return s.governance.minutes.findLast(v => v.proposal.kind === p.kind && v.month === m.since &&
    v.entity === p.issuer && v.accepted && v.authorized && !v.withdrawn && v.effective === m.since &&
    JSON.stringify(v.proposal) === JSON.stringify(p));
}
export function sameOwners(s: GameState,m: Mandate) {
  const units = dividendScale(s, m.command.entity === 1, m.since, s.meta.monthIndex);
  return JSON.stringify(s.organization.entities[m.command.entity - 1]?.owners) ===
    JSON.stringify(m.holders.map(h => ({ ...h, shares: h.shares * units })));
}
function record(s: GameState,o: Order,month: number,status: Status,reason: string) {
  if (status === 'omitted' && o.review?.result === 'pending') o.review.result = 'cancelled';
  const changed = status !== o.status || reason !== o.reason;
  o.status = status;
  o.reason = reason;
  if (!changed) return;
  s.distributions.events.push({ id:o.id,month,status,reason });
  if (status === 'denied' || status === 'arrears' || status === 'omitted')
    s.alerts.push({ kind:'organization', month, severity:status === 'arrears' ? 'red' : 'amber', policy:'Dividend '+status+': '+reason });
}
function schedule(s: GameState,m: Mandate,month: number) {
  const p = m.command;
  const internal = p.entity === 1 && s.organization.issuer === 2;
  const end = month - month % Q;
  const earnings = (p.entity === 1 ? s.bank.ledger.periods.slice(-(Q + month % Q)).reduce((n,r) =>
    n + (r && r.period >= 0 && r.period < end ? r.netIncome : 0),0)
    : s.governance.quarters.at(-1)?.income ?? 0)-preferredCost(s.bank.finance,end-Q,end,p.entity===1);
  const amount = p.action === 'special' ? p.amount : policyAmount(p.policy,earnings,shares(m),Math.floor((month-m.since)/Y));
  const o: Order = { id:s.distributions.next++, entity:p.entity, internal, requested:month, mandate:m,
    amount:amount ?? 0, earnings, execute:p.action === 'special' ? p.declare : month,
    status:'scheduled', review:null, declared:null, due:null, paid:null, reason:'' };
  s.distributions.orders.push(o);
  record(s,o,month,'scheduled','Authorized instruction');
  if (!amount || (p.action === 'policy' && amount > p.limit))
    record(s,o,month,'omitted',amount === 0 ? 'No positive earnings or rounded payout' : 'Outside approved amount');
  return o;
}
function cancel(s: GameState,o: Order,month: number) {
  if (o.review?.result === 'pending') o.review.result = 'cancelled';
  record(s,o,month,'cancelled','Withdrawn before declaration');
}

/** Called on an isolated draft. Changes, including specials and delegation,
 * always require the player's signed command. Rejections retain board minutes. */
export function instruct(c: Catalog, s: GameState, raw: DividendCommand): ValidationResult | null {
  const reject = (): ValidationResult => ({ ok:false, issues:[{control:'dividend',code:'notAllowed'}] });
  const parsed = dividendSchema.safeParse(raw);
  if (!parsed.success || s.status !== 'active') return reject();
  const p = parsed.data;
  const month = s.meta.monthIndex;
  const entity = s.organization.entities[p.entity-1];
  if (!entity) return reject();
  const rules = c.config.governance;
  const d = s.distributions = structuredClone(s.distributions);
  if (p.action === 'cancel') {
    const o = d.orders.find(x => x.id === p.id && x.entity === p.entity);
    if (!o || !pending(o)) return reject();
    cancel(s,o,month);
    return null;
  }
  const prior = d.mandates.find(m => m.command.entity === p.entity);
  if (p.action === 'declare') {
    if (!month || month % Q || !prior || prior.command.action !== 'policy' || prior.command.policy.kind === 'none' ||
      !authority(s,prior) || d.orders.some(o => o.requested === month && o.entity === p.entity && o.mandate.command.action === 'policy')) return reject();
    schedule(s,prior,month);
    return null;
  }
  if (p.lag > rules.distributions.maxLag || (p.action === 'special' &&
      (p.declare < month || p.declare >= month + rules.expires))) return reject();
  // A resubmission must not duplicate an outstanding cash claim.
  // Cancellation releases the terms for a new signed instruction.
  if (p.action === 'special' && d.orders.some(o =>
    pending(o) && JSON.stringify(o.mandate.command) === JSON.stringify(p))) return reject();
  const m: Mandate = { command:p, since:month, holders:structuredClone(entity.owners) };
  const item = proposal(m);
  const minute: Minute = { ...deliberate(c,s,item,true), effective:null, withdrawn:false };
  if (minute.accepted && (item.amount ?? 0) > minute.equity * rules.costLimit) {
    minute.accepted = false;
    minute.decision = 'counter';
    minute.counter = JSON.stringify({ maximum:Math.floor(minute.equity * rules.costLimit) });
    minute.reason = 'Reduce exposure and resubmit';
  }
  s.governance = { ...s.governance, minutes:[...s.governance.minutes,minute] };
  if (!minute.accepted) return reject();
  minute.effective = month;
  if (p.action === 'special') schedule(s,m,month);
  else {
    for (const o of d.orders) if (o.entity === p.entity && o.mandate.command.action === 'policy' && pending(o)) cancel(s,o,month);
    d.mandates = d.mandates.filter(x => x.command.entity !== p.entity);
    d.mandates.push(m);
  }
  return null;
}

function pay(c: Catalog,s: GameState,o: Order,month: number,beforeBills: boolean) {
  const test = capacity(c,s,month,o,true,false,beforeBills);
  if (test.reasons.length) return record(s,o,month,'arrears',test.reasons.join(', '));
  deliver(c,s,month,o,true);
  o.paid = month;
  record(s,o,month,'paid','Settled in cash');
}
export function duePayments(c: Catalog,s: GameState,month: number) {
  for (const o of s.distributions.orders) if (o.paid === null && o.due !== null && o.due <= month) pay(c,s,o,month,true);
}
function consider(c: Catalog,s: GameState,o: Order,month: number) {
  const m = o.mandate;
  const p = m.command;
  const rules = c.config.governance.distributions;
  const minute = authority(s,m);
  const amount = p.action === 'special' ? p.amount : policyAmount(p.policy,o.earnings,shares(m),Math.floor((o.requested-m.since)/Y));
  if (o.entity !== p.entity || amount !== o.amount || !amount || o.execute !== Math.max(
    p.action === 'special' ? p.declare : o.requested, o.review?.decides ?? 0) || !sameOwners(s,m))
    return record(s,o,month,'omitted','Terms or ownership changed before declaration');
  const test = capacity(c,s,month,o,false,p.lag === 0);
  const reasons = test.reasons;
  if (!minute || !sameOwners(s,m) || (p.action === 'special' && month >= minute.expires) ||
      (p.action === 'policy' && !s.distributions.mandates.some(x => terms(x) === terms(m))) ||
      !deliberate(c,s,proposal(m),true).accepted) reasons.push('Expired or changed board mandate');
  if (test.excess && !p.seekExcess) reasons.push('Above ordinary earnings room');
  if (!o.review && (test.nonObjection || (test.excess && p.seekExcess))) {
    const decides = month + (test.excess || test.action === 'informal' ? rules.extended : rules.review);
    o.review = { filed:month,decides,expires:decides+rules.validity,excess:test.excess && p.seekExcess,
      nonObjection:test.nonObjection,result:'pending' };
    o.execute = Math.max(o.execute,decides);
    record(s,o,month,'pending','Capital distribution review');
  }
  const review = o.review;
  if (review) {
    if (month < review.decides) return;
    if (month >= review.expires || (test.excess && !review.excess) || (test.nonObjection && !review.nonObjection))
      reasons.push('Expired or incomplete clearance');
    if (review.result === 'pending') {
      review.result = reasons.length ? 'denied' : 'approved';
      if (reasons.length) return record(s,o,month,'denied',reasons.join(', '));
      record(s,o,month,'approved','Same amount, ownership and continued capacity required');
    }
    if (review.result !== 'approved') reasons.push('No regulatory clearance');
  }
  if (month < o.execute) return;
  if (reasons.length) return record(s,o,month,'omitted',reasons.join(', '));
  deliver(c,s,month,o,false);
  o.declared = month;
  o.due = month + p.lag;
  record(s,o,month,'declared','Obligation recognized');
  if (!p.lag) {
    // Capacity included this exact immediate payment. No second use of ERI.
    deliver(c,s,month,o,true);
    o.paid = month;
    record(s,o,month,'paid','Settled in cash');
  }
}

export function declarations(c: Catalog,s: GameState,month: number,issuer: 1|2 = 1) {
  const d = s.distributions;
  if (!d.orders.length && !d.mandates.length) return;
  d.mandates = d.mandates.filter(m => sameOwners(s,m));
  if (month && month % Q === 0) for (const m of d.mandates) {
    const p = m.command;
    if (p.entity !== issuer || p.action !== 'policy' || p.policy.kind === 'none' ||
      d.orders.some(o => o.requested === month && o.entity === p.entity && o.mandate.command.action === 'policy')) continue;
    const o = schedule(s,m,month);
    if (p.mode === 'manual') record(s,o,month,'omitted','Manual instruction absent');
    else s.changes.push({ month,mode:p.mode,area:'corporate',kind:'action',control:'dividend',to:String(o.amount),unit:'text' });
  }
  for (const o of d.orders) if (o.entity === issuer && pending(o)) consider(c,s,o,month);
}
