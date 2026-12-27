/**
 * The group's companies and its money, for Corporate > Structure (STATUS items 119, 121, 127 and 135; Stage 35, F1b): what each has
 * and owes, how much of each kind of order the game would take now and why no more, and what the holding company owes past its date,
 * with the orders that would bring it the cash. No rule is told here a second time: every amount is tried on a copy by the engine
 * that would take it, and whether an order has the bills paid is found by playing it. A read model: nothing in the month reads it.
 */
import { groupMoneyUi, type BusinessCase, type EntityOrder } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { commonPrices } from '../corporate/common';
import type { DecisionPatch, ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';
import { openingPaid, owedBefore } from './companies';
import { administrative } from '../corporate/access';
import { retirement } from '../corporate/programs';
import { ownerBills, ownerFree } from './data-services';
import { capitalShort, firstCapital } from './issue-room';
import { DOUBT, type PlayOn } from './pay-in';
import { exposure, isParent, profile } from './powers';
import { leastCapital } from './proposed-terms';
import { homeBar, mostAtOnce, parentBars, purseOf } from './settle';

export type MoneyAct = EntityOrder['action'];
export interface MoneyRoom {
  /** The most the game would take of this order now, cents; nothing where it takes none. */
  readonly most: number;
  /** The one sum it takes: what setting a business up costs. */
  readonly exact: boolean;
  /** The least it takes: what a company must be formed on, or a loan that costs a cent. */
  readonly least: number;
  /** A sum to begin with, where the game proposes one. */
  readonly proposed: number | null;
  /** Why it takes none, or no more, in the engine's own words; null where nothing more is to be said. */
  readonly why: string | null;
}
export interface GroupCompany {
  readonly id: number;
  readonly line: string;
  /** Who pays into it and is paid by it. */
  readonly owner: 'bank' | 'parent';
  /** A company with books of its own; false for one still to be formed, and for a desk of the bank's own that waits for its setup. */
  readonly formed: boolean;
  readonly desk: boolean;
  /** Cents: its cash, what its equity comes to, and what it owes: bills and tax past their date or due, and money the bank lent it for a month. */
  readonly cash: number;
  readonly equity: number;
  readonly bills: number;
  readonly tax: number;
  readonly lent: number;
  /** Its net income: the last month's, and over the last twelve it has closed. Null before its first close. */
  readonly last: number | null;
  readonly year: number | null;
  /** For a dealer whose capital carries no issue its clients bring: what more would carry the smallest, cents. Null for any other. */
  readonly shortOfIssue: number | null;
  readonly orders: Readonly<Partial<Record<MoneyAct, MoneyRoom>>>;
  /** What it could spare that waits in it, and why. */
  readonly waiting: number;
  readonly waits: string | null;
}
/** An order that would bring the holding company cash, tried on a copy and played. */
export interface OwnerWay {
  readonly way: 'dividend' | 'stock' | 'company';
  /** The order itself; null where the game takes none. */
  readonly patch: DecisionPatch | null;
  /** Dollars of it in cents: of stock, what it is offered at in all. */
  readonly amount: number;
  readonly shares: number | null;
  /** The company of the group that sends the money. */
  readonly id: number | null;
  /** The month of the game from whose start all is paid and nothing bars its companies for it once its cash is in, with this order beside what is signed already; null where that does not come within the months played. */
  readonly clears: number | null;
  /** The month from which something is unpaid again after that, where it does not last. */
  readonly again: number | null;
  /** Why the game takes none; null too where it takes one that, played, brings no cash. */
  readonly why: string | null;
  /** The game takes it, and played it brings no cash: no way. */
  readonly dry: boolean;
}
/** An order for the holding company's cash that is signed, or authorized and not settled yet. */
export interface OwnerSigned {
  readonly way: OwnerWay['way'] | 'debt';
  readonly amount: number;
  readonly shares: number | null;
  readonly id: number | null;
  /** The month of the game in whose play the cash comes; null where none comes within the months played. */
  readonly comes: number | null;
}
export interface OwnerDebts {
  readonly cash: number;
  /** Bills that found no cash, since which month, and what bills the coming month adds. */
  readonly unpaid: number;
  readonly since: number | null;
  readonly monthly: number;
  /** Loans, notes and preferred stock of its own whose payment was missed. */
  readonly missed: readonly { readonly id: number; readonly kind: string; readonly since: number; readonly owed: number }[];
  /** They are past their date, and whether its supervisor has restricted it for that. */
  readonly overdue: boolean;
  readonly restricted: boolean;
  /** What falls due in the year ahead beside what is past its date: its bills, interest and repayments on its loans and notes, and dividends it has declared. */
  readonly year: { readonly bills: number; readonly interest: number; readonly principal: number; readonly dividends: number };
  /** What it owes now and all of that year: what would have it out of trouble for a year. */
  readonly needs: number;
  /** What is on its way to it already, told wherever its own cash does not pay the year ahead, and what that comes to with what it holds: the month from which it is free, this one where it owes nothing now, and the one from which something is unpaid again. */
  readonly signed: readonly OwnerSigned[];
  readonly settled: Pick<OwnerWay, 'clears' | 'again'> & {
    /** Where its debts are paid now, or by what comes first, and something is unpaid again before `clears`: the month of that, and the one from which it is free until then, null where something else holds it back all along. */
    readonly dips: { readonly clears: number | null; readonly again: number } | null;
  };
  /** The ways open beside that: none where that has the holding company free for a good while. */
  readonly ways: readonly OwnerWay[];
  /** For how many months each is followed. */
  readonly followed: number;
}
export interface GroupMoney {
  readonly month: number;
  /** What stops every order between the holding company, the bank and their companies. */
  readonly bars: readonly string[];
  /** The orders for the group's money signed for this month already: they go together, and no more can be added. */
  readonly signed: readonly EntityOrder[];
  readonly companies: readonly GroupCompany[];
  readonly owner: OwnerDebts | null;
  /** What each owner has to spare for its companies, cents. */
  readonly spare: { readonly bank: number; readonly parent: number | null };
}

type Take = (patch: DecisionPatch) => ValidationResult;
/** What the business view already says of a company's money. */
export interface EntityFacts { readonly id: number; readonly finished: boolean; readonly entity: { readonly cash: number; readonly due: number; readonly distributionCeiling: number; readonly distributionBar: string; readonly waiting: number; readonly support: { readonly lacks: number } | null } | null }

const YEAR = 12, { least: LEAST, climb: CLIMB, steps: STEPS } = groupMoneyUi.reckoned.room;
const whole = (cents: number) => Math.floor(Math.max(0, cents) / 100) * 100;
const reasonOf = (result: ValidationResult): string | null => (result.ok ? null : (result.issues[0]?.reason ?? 'The order is not open now.'));
/** Why an order for the group's money is refused: under the board's bar of confidence it lets no sum go, and its word for one too large would be untrue. */
const worded = (c: Catalog, s: GameState, why: string | null) => (why === 'Risk exceeds mandate' && s.governance.sentiment <= c.config.governance.concern ? DOUBT : why);

function companyOf(c: Catalog, s: GameState, b: BusinessCase, facts: EntityFacts | undefined, take: Take): GroupCompany {
  const month = s.meta.monthIndex, { entity } = profile(c, b.terms.line), desk = entity === 'bank', x = s.entityBooks?.children.find((one) => one.scope === b.id);
  const order = (action: MoneyAct, amount: number) => worded(c, s, reasonOf(take({ entityOrders: [{ id: b.id, month, action, amount }] })));
  /**
   * The most of an order up to `most`: all of it, or as far as the game goes. The smallest sums may be refused where larger ones are
   * taken (what a loan of a dollar costs rounds to nothing), so the search climbs from `from` until one is, and the least is told too.
   */
  const room = (action: MoneyAct, most: number, none: string | null, proposed: number | null = null, from = LEAST): MoneyRoom => {
    const shut = (why: string | null): MoneyRoom => ({ most: 0, exact: false, least: 0, proposed: null, why });
    if (most <= 0) return shut(none ?? order(action, LEAST));
    const start = Math.min(from, most), first = order(action, start);
    let refused = 0, taken = first === null ? start : null;
    for (let at = start; taken === null && at < most; ) { refused = at; at = Math.min(most, at * CLIMB); if (order(action, at) === null) taken = at; }
    if (taken === null) return shut(first);
    let least = taken;
    if (refused > 0) for (let k = 0; k < STEPS && least - refused > 1; k++) { const at = Math.floor((refused + least) / 2); if (order(action, at) === null) least = at; else refused = at; }
    const told = (sum: number, why: string | null): MoneyRoom => ({ most: sum, exact: false, least: refused > 0 ? least : 0, proposed: proposed === null ? null : Math.min(sum, proposed), why });
    if (taken === most || order(action, most) === null) return told(most, null);
    let [low, high] = [taken, most];
    for (let k = 0; k < STEPS; k++) { const at = Math.max(low, whole((low + high) / 2)); if (order(action, at) === null) low = at; else high = at; }
    // The reason is the one just past the most, not that of a sum far beyond it.
    return told(low, order(action, high));
  };
  const winding = b.status === 'runoff', equity = x ? classTotal(c, x.ledger.balances, 'equity') : 0, short = x && !winding ? capitalShort(c, b.terms, equity) : null;
  const cost = exposure(b.terms.route), orders: Partial<Record<MoneyAct, MoneyRoom>> = {}, set = openingPaid(s, b);
  const commit = () => { const why = order('commit', cost); return { most: why === null ? cost : 0, exact: true, least: cost, proposed: cost, why }; };
  if (desk) orders.commit = commit();
  else {
    const once = mostAtOnce(c, s, b), { board, cash } = once, bar = worded(c, s, once.bar), lacks = facts?.entity?.support?.lacks ?? 0, limit = whole(Math.min(board, cash));
    const least = x ? 0 : Math.max(LEAST, cost + leastCapital(c, b.terms));
    // While it winds down no more goes in than it lacks, to the cent.
    const most = winding ? Math.min(limit, lacks) : limit;
    orders.capitalize = !x && limit < least
      ? { most: 0, exact: false, least: 0, proposed: null, why: bar || order('capitalize', least) || 'Its owner cannot pay in at once what the company must be formed on.' }
      : { ...room('capitalize', most, bar || null, x ? short && Math.ceil(short.usual / 100) * 100 : Math.max(least, firstCapital(c, s, profile(c, b.terms.line), b.terms).amount), Math.max(LEAST, least)), least };
    if (x && !set && !winding) orders.commit = commit();
    if (x) {
      const { cash: free, liquid } = purseOf(c, s);
      if (!winding) orders.advance = room('advance', whole(Math.min(free, liquid)), null);
      const ceiling = facts?.entity?.distributionCeiling ?? 0;
      orders.distribute = ceiling > 0 ? room('distribute', ceiling, null, ceiling) : { most: 0, exact: false, least: 0, proposed: null, why: facts?.entity?.distributionBar || null };
    }
  }
  const periods = x?.ledger.periods.slice(-YEAR) ?? [], waiting = facts?.entity?.waiting ?? 0;
  return {
    id: b.id, line: b.terms.line, owner: isParent(profile(c, b.terms.line)) ? 'parent' : 'bank', formed: !!x, desk, cash: facts?.entity?.cash ?? 0, equity,
    bills: x ? owedBefore(s, b.id, month) : 0, tax: x?.tax.payable ?? 0, lent: facts?.entity?.due ?? 0,
    last: periods.at(-1)?.netIncome ?? null, year: periods.length > 0 ? periods.reduce((sum, period) => sum + period.netIncome, 0) : null,
    // What is stopped signs none for another reason, and is told that.
    shortOfIssue: b.status === 'effective' ? (short?.least ?? null) : null, orders, waiting, waits: waiting > 0 ? homeBar(c, s, b) || null : null,
  };
}

type Draft = (patch: DecisionPatch) => { readonly result: ValidationResult; readonly state: GameState };
interface Sent { /** The order itself, the same on a copy played on. */ readonly key: string; readonly way: OwnerSigned['way']; readonly amount: number; readonly shares: number | null; readonly id: number | null; /** The month its terms name. */ readonly due: number; /** Whether the cash has come, on a copy played on. */ readonly came: (copy: GameState) => boolean }
/** Every order signed for the holding company's cash that has not brought it yet: a company's money, a dividend of the bank's, a sale of shares, a loan or notes. */
function signedFor(s: GameState): Sent[] {
  const month = s.meta.monthIndex, owned = (id: number) => s.entityBooks?.children.some((x) => x.scope === id && x.owner === 2) ?? false, sale = s.common.orders.at(-1);
  return [
    ...(s.entityBooks?.pending ?? []).flatMap((o): Sent[] => (o.action !== 'distribute' || !owned(o.id) ? [] : [{
      key: `company.${o.id}`, way: 'company', amount: o.amount, shares: null, id: o.id, due: month,
      came: (x) => { const row = x.entityBooks?.children.find((one) => one.scope === o.id)?.history.at(-1); return row?.period === month && row.order?.action === 'distribute'; },
    }])),
    ...s.distributions.orders.flatMap((o): Sent[] => (!o.internal || o.paid !== null || !['scheduled', 'pending', 'approved', 'declared', 'arrears'].includes(o.status) ? [] : [{
      key: `dividend.${o.id}`, way: 'dividend', amount: o.amount, shares: null, id: null, due: Math.max(month, o.due ?? o.execute + o.mandate.command.lag), came: (x) => (x.distributions.orders.find((one) => one.id === o.id)?.paid ?? null) !== null,
    }])),
    ...(sale?.status !== 'pending' || sale.terms.issuer !== 2 || administrative(sale.terms.action) || retirement(sale.terms.action) || ['split', 'takePrivate'].includes(sale.terms.action) ? [] : [{
      key: `stock.${sale.id}`, way: 'stock' as const, amount: sale.terms.shares * sale.terms.price, shares: sale.terms.shares, id: null, due: sale.terms.settle, came: (x: GameState) => x.common.orders.some((one) => one.id === sale.id && one.status === 'settled'),
    }]),
    ...s.bank.finance.orders.flatMap((o): Sent[] => (o.status !== 'pending' || o.command.entity !== 2 || !['issue', 'draw'].includes(o.command.action) ? [] : [{
      key: `debt.${o.id}`, way: 'debt', amount: o.command.amount, shares: null, id: null, due: o.due, came: (x) => x.bank.finance.orders.some((one) => one.id === o.id && one.status === 'settled'),
    }])),
  ];
}
/** What the holding company has to pay in the year ahead, as the engine will ask it: a loan is paid its interest by the quarter and its principal at its end, and preferred stock may go without. */
function yearAhead(c: Catalog, s: GameState): OwnerDebts['year'] {
  const month = s.meta.monthIndex, { commitment } = c.config.instruments;
  let bills = 0, interest = 0, principal = 0;
  for (let k = 0; k < YEAR; k++) bills += ownerBills(c, s, month + k);
  for (const i of s.bank.finance.issues) {
    if (i.terms.entity !== 2 || i.terms.kind === 'preferred' || i.retired !== null) continue;
    const end = i.maturity ?? Infinity, months = Math.min(YEAR, Math.max(1, end - month + 1));
    // What a missed payment has run up to already is told as owed.
    interest += (i.missed === null ? i.accrued : 0) + Math.ceil(((i.par * i.coupon + (i.terms.kind === 'line' ? (i.quote.subscribed - i.par) * commitment : 0)) / YEAR) * months);
    if (end < month + YEAR && (i.missed === null || end > month)) principal += i.par;
  }
  return { bills, interest, principal, dividends: s.distributions.orders.reduce((sum, o) => sum + (o.entity === 2 && o.paid === null && o.declared !== null ? o.amount : 0), 0) };
}
function ownerDebts(c: Catalog, s: GameState, facts: readonly EntityFacts[], draft: Draft, play: PlayOn): OwnerDebts | null {
  const { parent } = s.organization, month = s.meta.monthIndex, { followed, tries, larger, lasting, lot, cushion } = groupMoneyUi.reckoned.ways;
  if (!parent) return null;
  const at = (code: string) => ledgerBalance(c, parent.ledger, code), unpaid = 0 - at(c.roles.accruedExpenses), cash = at(c.roles.cash), monthly = ownerBills(c, s), { review } = parent;
  const missed = s.bank.finance.issues.flatMap((i) => (i.terms.entity === 2 && i.missed !== null ? [{ id: i.id, kind: i.terms.kind as string, since: i.missed, owed: i.accrued + (i.maturity !== null && i.maturity <= month ? i.par : 0) }] : []));
  const owed = unpaid + missed.reduce((sum, one) => sum + one.owed, 0), overdue = !!review?.input.overdue, year = yearAhead(c, s), needs = owed + year.bills + year.interest + year.principal + year.dividends;
  const sent = signedFor(s), pay = overdue || owed > 0, horizon = Math.max(followed, ...sent.map((one) => one.due - month + 2));
  /** Nothing is owed past its date; and where it owes something now, nothing holds it back any more. */
  const settledUp = ({ organization: { parent: own } }: GameState) => !!own && own.unpaidSince === null && !own.review?.input.overdue, clear = (x: GameState) => settledUp(x) && !(pay && x.organization.parent?.review?.restricted);
  type Stretch = Pick<OwnerWay, 'clears' | 'again'>;
  /**
   * The months in which it is free, by the start of each, told from `from` on: the month the last of the cash is in. A run of them
   * that began before is told from its beginning. Where it is never free from then on, the last run before is told, with its end.
   */
  const stretch = (free: readonly boolean[], from: number): Stretch => {
    const after = free.findIndex((ok, k) => ok && k >= from), found = after >= 0 ? after : free.lastIndexOf(true), end = free.indexOf(false, found);
    if (found < 0) return { clears: null, again: null };
    return { clears: month + free.lastIndexOf(false, found) + 1, again: end < 0 ? null : month + end };
  };
  /**
   * Plays on with what is signed there, and tells the month in whose play the cash of each order comes. It is followed to the end, or
   * until every order has come or will not and something is unpaid again after the last: cash that comes after a shortfall is seen.
   * Where the cash of `own` will not come the rest is not asked.
   */
  const follow = (state: GameState, own?: string): OwnerDebts['settled'] & { readonly came: ReadonlyMap<string, number> } => {
    const orders = signedFor(state), came = new Map<string, number>(), free = [!pay], paid = [!pay], from = () => Math.max(0, ...[...came.values()].map((at) => at + 1 - month));
    play(state, horizon, (copy) => {
      const at = copy.meta.monthIndex, waiting = new Set(signedFor(copy).map((one) => one.key));
      for (const one of orders) if (!came.has(one.key) && one.came(copy)) came.set(one.key, at - 1);
      free.push(clear(copy));
      paid.push(settledUp(copy));
      if (orders.some((one) => !came.has(one.key) && waiting.has(one.key))) return false;
      if (own !== undefined && !came.has(own)) return true;
      const start = free.indexOf(true, from());
      return start >= 0 && free.indexOf(false, start) >= 0;
    });
    const told = stretch(free, from()), first = paid.indexOf(true), dip = first < 0 ? -1 : paid.indexOf(false, first), at = free.indexOf(true);
    return { ...told, dips: told.clears !== null && dip >= 0 && month + dip < told.clears ? { clears: at >= 0 && at < dip ? month + at : null, again: month + dip } : null, came };
  };
  /** Free for `months` at the least, or for as long as is followed. */
  const lasts = (one: Stretch, months = Infinity) => one.clears !== null && (one.again === null || one.again - one.clears >= months);
  const none = (why: string | null, dry = false) => ({ patch: null, clears: null, again: null, why, dry });
  const tried = (patch: DecisionPatch): Omit<OwnerWay, 'way' | 'amount' | 'shares' | 'id'> => {
    const { result, state } = draft(patch);
    if (!result.ok) return none(reasonOf(result));
    // What is signed and brings no cash is no way: a dividend left out in its month, a sale that finds no price.
    const own = signedFor(state).find((one) => !sent.some((before) => before.key === one.key))?.key ?? '', { came, clears, again } = follow(state, own);
    return came.has(own) ? { patch, clears, again, why: null, dry: false } : none(null, true);
  };
  // What is signed is followed first: a way is told beside it, and none where it is enough.
  const tell = pay || (sent.length > 0 && cash < needs), { came: comes, ...settled } = tell ? follow(s) : { came: new Map<string, number>(), clears: null, again: null, dips: null };
  const signed = tell ? sent.map((one): OwnerSigned => ({ way: one.way, amount: one.amount, shares: one.shares, id: one.id, comes: comes.get(one.key) ?? null })) : [];
  const ways: OwnerWay[] = [];
  if (pay && !lasts(settled, lasting)) {
    const coming = signed.reduce((sum, one) => sum + (one.comes === null ? 0 : one.amount), 0), dollars = (amount: number) => Math.ceil(amount / 100) * 100;
    // Prices and rates move in a month that is played, so an order is drawn up for a little more.
    const amount = dollars(Math.max(monthly, needs - cash - coming) * (1 + cushion));
    // What a company of its own may send home stays in the group; what the bank pays up leaves the bank; new shares bring new money.
    for (const one of facts) {
      const most = one.entity?.distributionCeiling ?? 0;
      if (most <= 0 || !s.entityBooks?.children.some((x) => x.scope === one.id && x.owner === 2) || sent.some((x) => x.id === one.id)) continue;
      const found = tried({ entityOrders: [{ id: one.id, month, action: 'distribute', amount: Math.min(most, amount) }] });
      ways.push({ way: 'company', amount: Math.min(most, amount), shares: null, id: one.id, ...found, why: worded(c, s, found.why) });
    }
    // One dividend and one sale at a time: while one is signed there is no other to tell of.
    if (!sent.some((one) => one.way === 'dividend')) ways.push({ way: 'dividend', amount, shares: null, id: null, ...tried({ dividend: { authorized: true, entity: 1, action: 'special', amount, declare: month, lag: 0, seekExcess: false } }) });
    if (!sent.some((one) => one.way === 'stock')) {
      const settles = c.config.access.review, quoted = (shares: number) => commonPrices(c, s, shares).find((one) => one.action === 'placement')?.quote, lots = (shares: number) => Math.ceil(shares / lot) * lot;
      let shares = 0, told: OwnerWay = { way: 'stock', amount: 0, shares: null, id: null, ...none(null) };
      for (let k = 0; k < tries && !lasts(told); k++) {
        const quote = quoted(Math.max(1, shares));
        if (!quote?.available || !(quote.price > 0)) break;
        shares = lots(k === 0 ? amount / (quote.price * (1 - quote.fee)) : shares * larger);
        const one = tried({ common: { authorized: true, action: 'placement', issuer: 2, shares, price: quote.price, minimum: 1, settle: month + settles } });
        // A larger sale is told only where it does more: one that is refused, or does no more, leaves the smaller.
        if (!told.patch || (one.clears !== null && (told.clears === null || one.again === null || one.again > (told.again ?? 0)))) told = { way: 'stock', amount: shares * quote.price, shares, id: null, ...one };
        if (!one.patch) break;
      }
      ways.push(told);
    }
  }
  return { cash, unpaid, since: parent.unpaidSince, monthly, missed, overdue, restricted: !!review?.restricted, year, needs, signed, settled, ways, followed: horizon };
}

export function groupMoney(c: Catalog, s: GameState, facts: readonly EntityFacts[], submit: (state: GameState, patch: DecisionPatch) => ValidationResult, play: PlayOn): GroupMoney {
  // Tried beside what is signed for the month already: that is told by itself, and shuts the way to more of the same.
  const signed = s.entityBooks?.pending ?? [];
  const draft: Draft = (patch) => { const state = { ...s }; return { result: submit(state, patch), state }; }, take: Take = (patch) => draft(patch).result;
  const open = s.businesses.cases.filter((b) => {
    if (b.terms.route.mode === 'buy' || !['effective', 'suspended', 'runoff'].includes(b.status)) return false;
    const x = s.entityBooks?.children.some((one) => one.scope === b.id), over = facts.find((one) => one.id === b.id);
    // A desk of the bank's own has no money but its setup; a company that is over is told as long as it holds something.
    return profile(c, b.terms.line).entity === 'bank' ? b.status === 'effective' && !openingPaid(s, b) : b.status === 'effective' || (!!x && (!over?.finished || (over.entity?.cash ?? 0) > 0));
  });
  const { cash, liquid } = purseOf(c, s);
  return {
    month: s.meta.monthIndex, bars: parentBars(s), signed, companies: open.map((b) => companyOf(c, s, b, facts.find((one) => one.id === b.id), take)), owner: ownerDebts(c, s, facts, draft, play),
    spare: { bank: whole(Math.min(cash, liquid)), parent: s.organization.parent ? ownerFree(c, s) : null },
  };
}
