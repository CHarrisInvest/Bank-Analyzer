/**
 * Catalog 20 (12 §3, §4.6; 07 §§10–11): the syndications desk as agent. A credit larger than the
 * bank may or will hold is led: the bank keeps one piece, which stays an ordinary loan in its
 * own book, and places the rest with a panel of participants at closing. From then on the desk
 * services the participants' parts: what the borrower pays is collected for them and remitted
 * the same month, less the servicing fee, and what is lost is lost in proportion.
 *
 * The month: orders and the desk's standing are locked on what was known at the open; the
 * panel's room is cleared before a loan is booked; credits are led as the month's loans are
 * made; the desk's costs are paid with the month's expenses; and at 11a, on open books, the
 * placements, the agent fee and the month's servicing are posted once. Nothing here is drawn:
 * a forecast, which makes no loan one at a time, leads nothing and services what there is.
 */
import { syndicationOrder, syndicationPolicy, type BusinessCase, type SyndicationMandate, type SyndicationOrder, type SyndicationPolicy } from '@denovo/config';
import { credit, debit, openPeriod, periodRecord, post, type Ledger } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import type { Catalog } from '../bank/catalog';
import { cellOf, lendingLimits, PAYING, type LeadDesk, type MaterialLoan } from '../bank/material';
import { cents, roundHalfAway as round } from '../core/money';
import { LATE } from '../kernels/loan-grid';
import type { ValidationResult } from '../game/decisions';
import { decisionsOf } from '../game/month/parts';
import { saleMarketOf } from '../game/sales';
import type { GameState } from '../game/state';
import { technologyEffects } from '../game/technology';
import { log } from './lifecycle';
import { allocate, held, others, service, type AgentEvent, type Credit, type Serviced } from './syndication-book';

export const CUSTODY = '2377';
export const AGENT_FEES = '7187';

export interface Book {
  credits: Credit[];
}
type Led = LeadDesk['led'][number];
interface Plan {
  month: number;
  /** The policy in force this month, after the desk's mode, and the order locked for it. */
  policy: SyndicationPolicy;
  order?: SyndicationOrder;
  expires: number;
  seats: number;
  /** Why the desk leads nothing this month; empty where it may. */
  reason: string;
  finding: boolean;
  /** Credits it may lead this month and may yet administer, and what the panel will take, set at clearing. */
  capacity: number;
  slots: number;
  room: number;
  stress: number;
  payroll: number;
  cost: number;
  /** The legal limit and the bank's own as the month's loans were made, and the credits led then. */
  legal: number;
  house: number;
  led: Led[];
}
export interface Desk {
  id: number;
  paid: number;
  expires: number;
  seats: number;
  policy: SyndicationPolicy;
  book: Book;
  pending?: SyndicationOrder | undefined;
  plan?: Plan;
  hire?: number;
  exit?: number;
  completed?: number;
  history: Close[];
}
/** What a close keeps of a month: the plan it ran on, what it read, and what it posted. Cents. */
export type Close = Plan & ReturnType<typeof execute>;

export function syndicationDesk(c: Catalog, b: BusinessCase, paid: number, mode: SyndicationPolicy['mode']): Desk {
  if (!b.terms.syndication) throw Error('Missing participation agreement');
  const q = c.config.syndications;
  return { id: b.id, paid, expires: b.terms.syndication.expires, seats: 0, book: { credits: [] },
    policy: { mode, lead: true, hold: q.hold.standard, fee: q.fees[1] }, history: [] };
}

function agreement(s: GameState, d: Desk) {
  const b = s.businesses.cases.find((x) => x.id === d.id);
  if (!b?.terms.syndication) throw Error('Missing syndication authority');
  return { b, t: b.terms.syndication };
}
const documented = (t: SyndicationMandate) => t.accepted && t.approved;

/** An order for the desk is the player's and of this month: it is kept whole and locked when the month runs. */
export function submitSyndications(s: GameState, order: SyndicationOrder): ValidationResult | null {
  const reject: ValidationResult = { ok: false, issues: [{ control: 'syndications', code: 'notAllowed' }] };
  const parsed = syndicationOrder.safeParse(order);
  if (!parsed.success || !s.entityBooks?.syndications) return reject;
  const o = parsed.data, d = s.entityBooks.syndications.find((x) => x.id === o.id);
  if (!d || d.pending || d.completed !== undefined || o.month !== s.meta.monthIndex) return reject;
  const { b, t } = agreement(s, d);
  if (b.pending || (d.exit !== undefined && !o.policy)) return reject;
  if (o.renew && (o.renew.panel !== t.panel || o.renew.expires <= Math.max(d.expires, o.month))) return reject;
  s.entityBooks = { ...s.entityBooks, syndications: s.entityBooks.syndications.map((x) => (x === d ? { ...d, pending: o } : x)) };
  return null;
}

/**
 * The policy in force under the desk's mode (26 §§1–2). By hand the player's values stand. A
 * policy keeps them inside the house's bounds. A department head uses the house's own hold and
 * fee, and leads nothing while the bank is short of capital or under an order.
 */
export function policyInForce(c: Catalog, s: GameState, p: SyndicationPolicy): SyndicationPolicy {
  const q = c.config.syndications;
  if (p.mode === 'manual') return p;
  const [low, base, high] = q.fees;
  if (p.mode === 'policy') return { ...p, hold: Math.min(1, Math.max(q.hold.least, p.hold)), fee: Math.min(high, Math.max(low, p.fee)) };
  const sound = !!s.bank.capital?.wellCapitalized && !s.enforcement.held;
  return { ...p, lead: p.lead && sound, hold: q.hold.standard, fee: base };
}

function monthlyCost(c: Catalog, seats: number, credits: number, live: boolean) {
  const q = c.config.syndications;
  const payroll = seats * q.staff * (live ? 1 : 2);
  const platform = live ? q.platform : seats ? q.platform * c.config.profit.terminationMonths : 0;
  return { payroll, cost: payroll + platform + q.administer * credits + Math.floor(credits / q.span) * q.step };
}

/** Locks the month for each desk on what was known as it opened (C2): its order, its people, its standing and what it costs. */
export function lockSyndications(c: Catalog, s: GameState) {
  const month = s.meta.monthIndex, q = c.config.syndications;
  const desks = s.entityBooks?.syndications ?? [];
  for (const d of desks) {
    if (d.completed !== undefined) continue;
    const { b, t } = agreement(s, d), route = b.terms.route, prior = d.history.at(-1), o = d.pending;
    delete d.pending;
    if (o?.renew) d.expires = o.renew.expires;
    if (o?.policy) d.policy = o.policy;
    const policy = policyInForce(c, s, d.policy);
    const finding = !s.compliance.strength.every((x) => x >= c.config.service.compliance) || !!s.incidents.tail;
    if (b.status === 'effective' && (finding || month >= d.expires)) {
      b.status = 'suspended';
      log(s, b, 'Leading suspended. Servicing continues. Renew the agreement and clear findings before an explicit restart.', true);
    }
    if (!d.seats && b.status === 'effective' && !decisionsOf(s).staffing.hiringFreeze) {
      d.hire ??= month + (route.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths);
      if (month >= d.hire) d.seats = 'producers' in route ? route.producers : 1;
    }
    const seats = d.seats, credits = d.book.credits.length;
    const ramp = 'rampMonths' in route ? Math.min(1, (month - d.paid) / route.rampMonths) : 1;
    const family = Number(c.loanFamily[c.loans.findIndex((l) => l.id === q.products[0])]);
    const tech = Number(technologyEffects(c, s.technology).lenders[family]);
    const reason = b.status !== 'effective' ? b.status : !documented(t) ? 'Documentation' : !seats ? 'Hiring' : !policy.lead ? 'Paused' :
      s.runs.player.months ? 'Funding interruption' : !s.bank.capital?.wellCapitalized ? 'Capital' : '';
    const capacity = reason ? 0 : Math.floor(seats * q.capacity * tech * ramp);
    const slots = reason ? 0 : Math.max(0, Math.min(capacity, seats * q.span - credits));
    const live = d.exit === undefined || credits > 0;
    d.plan = { month, policy, ...(o ? { order: o } : {}), expires: d.expires, seats, reason, finding, capacity, slots, room: 0, stress: 1,
      ...monthlyCost(c, seats, credits, live), legal: 0, house: 0, led: [] };
    if (!live) d.seats = 0;
    if (o || prior?.reason !== reason || prior?.policy.mode !== policy.mode || prior?.capacity !== capacity)
      s.changes.push({ month, area: 'corporate', mode: d.policy.mode, kind: 'action', control: 'business.syndications.' + d.id,
        to: (reason || 'Leading') + ', hold ' + policy.hold + ' of the legal limit, fee ' + policy.fee + ', ' + slots + ' credits this month', unit: 'text' });
  }
  // The pieces the desks keep report what happens to them this month.
  if (desks.some((d) => d.plan)) s.bank.loans.material.agentEvents = [];
}

/** Clears the panel before any loan is booked: what it will take this month, less in strained credit markets. */
export function clearSyndications(c: Catalog, s: GameState) {
  const { panel } = c.config.syndications;
  const stress = Math.max(1, saleMarketOf(c, s.macro).stress);
  for (const d of s.entityBooks?.syndications ?? []) {
    if (!d.plan) continue;
    d.plan.stress = stress;
    d.plan.room = d.plan.reason ? 0 : Math.min(panel.members * panel.ticket, Math.floor(panel.monthly / stress));
  }
}

/** The desk that leads as the month's loans are made, or none. Its room and slots are spent in place. */
export function leadingDesk(c: Catalog, s: GameState, totalCapital: number): LeadDesk | undefined {
  const d = s.entityBooks?.syndications?.find((x) => x.plan && !x.plan.reason && x.plan.slots > 0 && x.plan.room > 0);
  const p = d?.plan;
  if (!d || !p) return undefined;
  const q = c.config.syndications;
  const limits = lendingLimits(c.config.material, totalCapital, decisionsOf(s).material);
  p.legal = limits.legal;
  p.house = limits.house;
  const lead: LeadDesk = { desk: d.id, products: new Set(q.products.map((id) => c.loans.findIndex((l) => l.id === id))), hold: p.policy.hold, skin: q.skin, room: p.room, slots: p.slots, led: p.led };
  return lead;
}

function journal(c: Catalog, l: Ledger, id: number, m: number, phase: 'opex' | 'corporate', source: string, items: [string, number][]) {
  if (!items.some((x) => x[1])) return;
  post(c.chart, l, { period: m, phase, source,
    lines: items.filter((x) => x[1]).map(([code, n]) => (n > 0 ? debit : credit)(code, cents(Math.abs(n)), { line: 'business.' + id })) });
}

/** The desk's people, platform and administration are paid with the month's costs. */
export function costSyndications(c: Catalog, s: GameState) {
  for (const d of s.entityBooks?.syndications ?? []) {
    const p = d.plan;
    if (!p) continue;
    journal(c, s.bank.ledger, d.id, p.month, 'opex', 'syndications.office', [
      ['8110', p.payroll], [c.config.authority.books.expense, p.cost - p.payroll], [c.roles.cash, -p.cost]]);
  }
}

interface Reading {
  readonly loan: number;
  readonly balance: number;
  readonly paying: boolean;
  readonly rate: number;
}
/** What the close reads of the bank's books: each retained piece, and the pieces of the credits led this month. */
export interface Tape {
  readonly readings: Reading[];
  readonly events: AgentEvent[];
  readonly opened: { readonly loan: number; readonly borrower: string; readonly product: number; readonly tier: number; readonly rate: number }[];
  readonly servicingFee: number;
  readonly share: number;
}

/**
 * The desk's month from its plan and what it read, with nothing drawn and nothing posted: the
 * credits led are opened with their parts, each older credit is serviced, and the totals the
 * journal takes are added up. A saved close is checked by running this again.
 */
export function execute(c: Catalog, p: Plan, tape: Tape, opening: Book) {
  const q = c.config.syndications;
  const rows: Serviced[] = [];
  const credits: Credit[] = [];
  for (const old of opening.credits) {
    const seen = tape.readings.find((r) => r.loan === old.loan);
    const row = service(old, tape.events.filter((e) => e.loan === old.loan), seen ?? { balance: 0, paying: false, rate: old.rate }, tape.servicingFee);
    rows.push(row);
    if (row.balance > 0) credits.push({ ...old, balance: row.balance, paying: row.paying, rate: row.rate });
  }
  let placed = 0, fee = 0;
  const opened: Credit[] = [];
  for (const l of p.led) {
    const file = tape.opened.find((x) => x.loan === l.loan);
    if (!file) throw Error('A led credit has no retained piece');
    const made: Credit = { loan: l.loan, borrower: file.borrower, product: file.product, tier: file.tier, opened: p.month, asked: l.asked, retained: l.retained, placed: l.placed,
      parts: allocate(l.placed, q.panel), balance: l.retained, paying: true, rate: file.rate };
    opened.push(made);
    placed += l.placed;
    // Earned once, on what was placed with others. The piece kept earns no fee.
    fee += round(l.placed * p.policy.fee);
  }
  const partner = round(fee * (1 - tape.share));
  const sum = (f: (r: Serviced) => number) => rows.reduce((n, r) => n + f(r), 0);
  const collected = sum((r) => r.principal + r.interest + r.proceeds), skim = sum((r) => r.skim);
  const book: Book = { credits: [...credits, ...opened] };
  return { tape, book, rows, opened: opened.map((x) => x.loan), placed, fee, partner, collected, skim, remitted: collected - skim,
    principal: sum((r) => r.principal), interest: sum((r) => r.interest), proceeds: sum((r) => r.proceeds),
    loss: sum((r) => r.loss + r.forgiven), inKind: sum((r) => r.inKind),
    stock: book.credits.reduce((n, x) => n + others(x, x.balance), 0), retained: book.credits.reduce((n, x) => n + x.balance, 0),
    // A bank desk pays its costs in cash each month and services every credit it leads: nothing waits and nothing is owed.
    queue: 0, unpaid: 0, revenue: fee - partner + skim };
}

const read = (s: GameState, loan: MaterialLoan): Reading => {
  const { grid, material } = s.bank.loans;
  return { loan: loan.id, balance: loan.balance, paying: loan.stage === PAYING, rate: Number(grid.coupon[cellOf(grid, material, loan)]) };
};

/**
 * 11a, on open books (C2): the month's placements are funded by the participants and advanced
 * to the borrower through the agent, the agent fee is taken once, and what was collected for
 * the participants is remitted less the servicing fee. The custody account ends every month at
 * nothing: the agent holds no one's money overnight.
 */
export function settleSyndications(c: Catalog, s: GameState) {
  const desks = s.entityBooks?.syndications;
  if (!desks) return;
  const { material } = s.bank.loans;
  const events = material.agentEvents ?? [];
  delete material.agentEvents;
  for (const d of desks) {
    const p = d.plan;
    if (!p) continue;
    delete d.plan;
    const { b } = agreement(s, d);
    const mine = material.loans.filter((l) => l.agent === d.id);
    const tape: Tape = {
      readings: mine.filter((l) => d.book.credits.some((x) => x.loan === l.id)).map((l) => read(s, l)),
      events: events.filter((e) => d.book.credits.some((x) => x.loan === e.loan)),
      opened: p.led.map((x) => {
        const l = mine.find((y) => y.id === x.loan);
        if (!l) throw Error('A led credit has no retained piece');
        return { loan: l.id, borrower: l.borrower, product: l.product, tier: l.tier, rate: read(s, l).rate };
      }),
      servicingFee: c.config.sales.participations.servicingFee,
      share: b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1,
    };
    const h: Close = { ...p, ...execute(c, p, tape, d.book) };
    d.history.push(h);
    d.book = h.book;
    const l = s.bank.ledger, cash = c.roles.cash;
    const post2 = (source: string, items: [string, number][]) => journal(c, l, d.id, p.month, 'corporate', source, items);
    post2('syndications.funded', [[cash, h.placed], [CUSTODY, -h.placed]]);
    post2('syndications.advanced', [[CUSTODY, h.placed], [cash, -h.placed]]);
    post2('syndications.agentFee', [[cash, h.fee - h.partner], [AGENT_FEES, -h.fee], [AGENT_FEES, h.partner]]);
    post2('syndications.collected', [[cash, h.collected], [CUSTODY, -h.collected]]);
    post2('syndications.remitted', [[CUSTODY, h.remitted], [cash, -h.remitted]]);
    post2('syndications.servicing', [[CUSTODY, h.skim], [c.roles.loanServicingFees, -h.skim]]);
    if (h.placed || h.loss || h.inKind)
      log(s, b, 'Led ' + h.opened.length + ' credits, placed ' + h.placed + ' cents for a fee of ' + (h.fee - h.partner) + '. Participants lost ' + h.loss + ' and took ' + h.inKind + ' in kind.', h.loss > 0);
    if (d.exit !== undefined && !d.book.credits.length && !h.cost) d.completed = p.month;
  }
}

/** The piece the bank kept of each credit a desk leads, with its share of its product's allowance and risk-weighted assets and its use of the legal limit. Cents. */
export function retainedPieces(c: Catalog, s: GameState, id: number) {
  const { material, grid, allowance } = s.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  const total = (p: number) => {
    let owed = 0;
    for (let cell = p * perProduct; cell < (p + 1) * perProduct; cell++) owed += Number(grid.balance[cell]);
    return owed;
  };
  const legal = lendingLimits(c.config.material, s.bank.capital?.totalCapital ?? 0, decisionsOf(s).material).legal;
  const before = new Map<number, number>();
  return material.loans.filter((l) => l.agent === id).map((l) => {
    const owed = total(l.product), reserve = Number(allowance[l.product]);
    // Cumulative shares, so that the pieces of a product and the rest of it add up to its allowance exactly.
    const upTo = (before.get(l.product) ?? 0) + l.balance;
    const acl = owed > 0 ? round((reserve * upTo) / owed) - round((reserve * (upTo - l.balance)) / owed) : 0;
    before.set(l.product, upTo);
    // Ninety days late or being liquidated weighs as past due (10 §3), as in the bank's own capital.
    const late = l.stage === LATE.days90 || l.stage === LATE.liquidation;
    const weight = Number(late ? c.loanPastDueWeight[l.product] : c.loanRiskWeight[l.product]);
    return { loan: l.id, borrower: l.borrower, product: l.product, balance: l.balance, stage: l.stage, acl, weight, rwa: l.balance * weight,
      legal, use: legal > 0 ? l.balance / legal : 0, placed: l.participated, kept: l.lent };
  });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const EMPTY: Book = { credits: [] };

/** Why the desks cannot be as they are saved: true where a close does not follow from its plan and its tape, or the books disagree. */
export function invalidSyndications(c: Catalog, s: GameState, packet: boolean, tick: boolean) {
  const ds = s.entityBooks?.syndications;
  const { material } = s.bank.loans;
  if (material.agentEvents) return true;
  const agents = material.loans.filter((l) => l.agent !== undefined);
  if (!ds || !s.entityBooks) return agents.length > 0;
  const l = s.bank.ledger, next = openPeriod(l);
  if (!ds.length || new Set(ds.map((x) => x.id)).size !== ds.length) return true;
  const sums = new Map<number, number>();
  const led = new Set<number>();
  for (const d of ds) {
    const b = s.businesses.cases.find((x) => x.id === d.id), t = b?.terms.syndication;
    if (!b || !t) return true;
    const most = 'producers' in b.terms.route ? b.terms.route.producers : 1;
    if (!Number.isSafeInteger(d.seats) || d.seats < 0 || d.seats > most) return true;
    if (d.plan || !documented(t) || b.effective === null || d.paid <= b.effective || d.paid >= next ||
      !syndicationPolicy.safeParse(d.policy).success || (!packet && d.history.length !== (d.completed ?? next - 1) - d.paid) ||
      (d.exit !== undefined) !== (b.status === 'runoff') ||
      (d.completed !== undefined && (d.exit === undefined || d.completed >= next || d.book.credits.length > 0)) ||
      (d.pending && submitSyndications({ ...s, entityBooks: { ...s.entityBooks, syndications: ds.map((x) => (x === d ? { ...d, pending: undefined } : x)) } }, d.pending)))
      return true;
    for (const x of d.book.credits) {
      const loan = agents.find((y) => y.id === x.loan);
      // Each credit is serviced by its own retained piece, as the books hold it now.
      if (led.has(x.loan) || !loan || loan.agent !== d.id || loan.balance !== x.balance || loan.lent !== x.retained || loan.participated !== x.placed ||
        x.asked !== x.retained + x.placed || x.parts.reduce((n, y) => n + y.original, 0) !== x.placed || x.balance > x.retained || x.balance <= 0 ||
        held(x, x.balance).some((v) => v < 0)) return true;
      led.add(x.loan);
    }
    const rows = tick ? d.history.slice(-2) : d.history;
    for (const [i, h] of rows.entries()) {
      const m = h.month, prev = rows[i - 1];
      if (m !== (d.completed ?? next - 1) + i + 1 - rows.length || !syndicationPolicy.safeParse(h.policy).success ||
        (h.order && (!syndicationOrder.safeParse(h.order).success || h.order.id !== d.id || h.order.month !== m)) ||
        h.slots > h.capacity || h.capacity < 0 || h.room < 0 || h.led.length > h.slots || h.placed > h.room) return true;
      if (prev || m === d.paid + 1) {
        const credits = prev?.book.credits.length ?? 0;
        const live = d.exit === undefined || m < d.exit || credits > 0;
        const { payroll, cost } = monthlyCost(c, h.seats, credits, live);
        if (h.payroll !== payroll || h.cost !== cost || h.expires !== (h.order?.renew?.expires ?? prev?.expires ?? t.expires)) return true;
        if (!same(h, { ...h, ...execute(c, h, h.tape, prev?.book ?? EMPTY) })) return true;
        // Nothing above the limit is ever kept, and a fee is earned only on what was placed.
        for (const x of h.led) if (x.retained > Math.min(h.legal, h.house) || x.retained + x.placed !== x.asked || x.placed <= 0) return true;
      }
      sums.set(m, (sums.get(m) ?? 0) + h.fee - h.partner);
    }
    const last = d.history.at(-1);
    if (!same(d.book, last?.book ?? EMPTY) || d.expires !== (last?.expires ?? t.expires)) return true;
    // The team leaves once its last credit is discharged and its notice is paid.
    if (last && d.seats !== (d.exit !== undefined && last.seats > 0 && last.payroll === last.seats * c.config.syndications.staff * 2 ? 0 : last.seats)) return true;
  }
  if (agents.some((x) => !led.has(x.id))) return true;
  if (!packet) for (const [m, earned] of sums) {
    if (m < (l.firstPeriod ?? 0) || (tick && m !== next - 1)) continue;
    const r = periodRecord(l, m);
    // Agent fees in the books are the desks' and no one else's, and the agent holds nobody's money at a close.
    if (r.activity[leafOf(c.chart, AGENT_FEES)] !== -earned || r.closing[leafOf(c.chart, CUSTODY)] !== 0) return true;
  }
  return false;
}
