/**
 * The group's companies and its money, for Corporate > Structure (STATUS items 119, 121, 127 and 135; Stage 35, F1b): what each has
 * and owes, how much of each kind of order the game would take now and why no more, and what the holding company owes past its date,
 * with the orders that would bring it the cash. No rule is told here a second time: every amount is tried on a copy by the engine
 * that would take it, and whether an order has the bills paid is found by playing it. A read model: nothing in the month reads it.
 */
import type { BusinessCase, EntityOrder } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { classTotal } from '../bank/measures';
import { commonPrices } from '../corporate/common';
import type { DecisionPatch, ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';
import { openingPaid, owedBefore } from './companies';
import { ownerBills, ownerFree } from './data-services';
import { capitalShort, firstCapital } from './issue-room';
import type { PlayOn } from './pay-in';
import { exposure, isParent, profile } from './powers';
import { leastCapital } from './proposed-terms';
import { homeBar, mostAtOnce, parentBars, purseOf } from './settle';

export type MoneyAct = EntityOrder['action'];
export interface MoneyRoom {
  /** The most the game would take of this order now, cents; nothing where it takes none. */
  readonly most: number;
  /** The one sum it takes: what setting a business up costs. */
  readonly exact: boolean;
  /** The least it takes: what a company must be formed on. */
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
  /** The month of the game at whose start its bills are paid and nothing bars its companies for them any more, following this order alone; null where that does not come within the months played. */
  readonly clears: number | null;
  readonly why: string | null;
}
export interface OwnerDebts {
  readonly cash: number;
  /** Bills that found no cash, since which month, and what the coming month adds. */
  readonly unpaid: number;
  readonly since: number | null;
  readonly monthly: number;
  /** Loans, notes and preferred stock of its own whose payment was missed. */
  readonly missed: readonly { readonly id: number; readonly kind: string; readonly since: number; readonly owed: number }[];
  /** They are past their date, and whether its supervisor has restricted it for that. */
  readonly overdue: boolean;
  readonly restricted: boolean;
  /** What it owes now, its next bills, and a year of them: what would have it out of trouble for a year. */
  readonly needs: number;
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

const YEAR = 12, STEPS = 14, LEAST = 100;
const whole = (cents: number) => Math.floor(Math.max(0, cents) / 100) * 100;
const reasonOf = (result: ValidationResult): string | null => (result.ok ? null : (result.issues[0]?.reason ?? 'The order is not open now.'));

function companyOf(c: Catalog, s: GameState, b: BusinessCase, facts: EntityFacts | undefined, take: Take): GroupCompany {
  const month = s.meta.monthIndex, { entity } = profile(c, b.terms.line), desk = entity === 'bank', x = s.entityBooks?.children.find((one) => one.scope === b.id);
  const order = (action: MoneyAct, amount: number) => reasonOf(take({ entityOrders: [{ id: b.id, month, action, amount }] }));
  /** The most of an order between a dollar and `most`: all of it, or as far as the game goes. */
  const room = (action: MoneyAct, most: number, none: string | null, proposed: number | null = null, from = LEAST): MoneyRoom => {
    if (most < LEAST) return { most: 0, exact: false, least: 0, proposed: null, why: none ?? order(action, LEAST) };
    const why = order(action, most);
    if (why === null) return { most, exact: false, least: 0, proposed: proposed === null ? null : Math.min(most, proposed), why: null };
    const first = order(action, from);
    if (first !== null) return { most: 0, exact: false, least: 0, proposed: null, why: first };
    let [low, high] = [from, most];
    for (let k = 0; k < STEPS; k++) { const at = whole((low + high) / 2); if (order(action, at) === null) low = at; else high = at; }
    // The reason is the one just past the most, not that of a sum far beyond it.
    return { most: low, exact: false, least: 0, proposed: proposed === null ? null : Math.min(low, proposed), why: order(action, high) };
  };
  const winding = b.status === 'runoff', equity = x ? classTotal(c, x.ledger.balances, 'equity') : 0, short = x && !winding ? capitalShort(c, b.terms, equity) : null;
  const cost = exposure(b.terms.route), orders: Partial<Record<MoneyAct, MoneyRoom>> = {}, set = openingPaid(s, b);
  const commit = () => { const why = order('commit', cost); return { most: why === null ? cost : 0, exact: true, least: cost, proposed: cost, why }; };
  if (desk) orders.commit = commit();
  else {
    const { board, cash, bar } = mostAtOnce(c, s, b), lacks = facts?.entity?.support?.lacks ?? 0, limit = whole(Math.min(board, cash));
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
      orders.distribute = ceiling > 0 ? { most: ceiling, exact: false, least: 0, proposed: ceiling, why: order('distribute', ceiling) } : { most: 0, exact: false, least: 0, proposed: null, why: facts?.entity?.distributionBar || null };
    }
  }
  const periods = x?.ledger.periods.slice(-YEAR) ?? [], waiting = facts?.entity?.waiting ?? 0;
  return {
    id: b.id, line: b.terms.line, owner: isParent(profile(c, b.terms.line)) ? 'parent' : 'bank', formed: !!x, desk, cash: facts?.entity?.cash ?? 0, equity,
    bills: x ? owedBefore(s, b.id, month) : 0, tax: x?.tax.payable ?? 0, lent: facts?.entity?.due ?? 0,
    last: periods.at(-1)?.netIncome ?? null, year: periods.length > 0 ? periods.reduce((sum, period) => sum + period.netIncome, 0) : null,
    shortOfIssue: short?.least ?? null, orders, waiting, waits: waiting > 0 ? homeBar(c, s, b) || null : null,
  };
}

/** Months an order for the holding company's cash is followed for, and how often a sale of shares is made larger until it has the bills paid. */
const FOLLOWED = 6, LARGER = 6;
type Draft = (patch: DecisionPatch) => { readonly result: ValidationResult; readonly state: GameState };
function ownerDebts(c: Catalog, s: GameState, facts: readonly EntityFacts[], draft: Draft, play: PlayOn): OwnerDebts | null {
  const { parent } = s.organization, month = s.meta.monthIndex;
  if (!parent) return null;
  const at = (code: string) => ledgerBalance(c, parent.ledger, code), unpaid = 0 - at(c.roles.accruedExpenses), monthly = ownerBills(c, s), { review } = parent;
  const missed = s.bank.finance.issues.flatMap((i) => (i.terms.entity === 2 && i.missed !== null ? [{ id: i.id, kind: i.terms.kind as string, since: i.missed, owed: i.accrued + (i.maturity !== null && i.maturity <= month ? i.par : 0) }] : []));
  const owed = unpaid + missed.reduce((sum, one) => sum + one.owed, 0), overdue = !!review?.input.overdue, needs = owed + (YEAR + 1) * monthly;
  /** The first month at whose start nothing of it is owed and nothing bars the companies for it, playing on with the order signed; and why the order is refused. */
  const follow = (patch: DecisionPatch): { readonly clears: number | null; readonly why: string | null } => {
    const { result, state } = draft(patch);
    if (!result.ok) return { clears: null, why: reasonOf(result) };
    let clears: number | null = null;
    play(state, FOLLOWED, (copy) => {
      const own = copy.organization.parent;
      if (!own || own.unpaidSince !== null || own.review?.input.overdue || own.review?.restricted) return false;
      clears = copy.meta.monthIndex;
      return true;
    });
    return { clears, why: null };
  };
  const ways: OwnerWay[] = [];
  if (owed > 0 || overdue) {
    const amount = Math.ceil(needs / 100) * 100;
    // What a company of its own may send home stays in the group; what the bank pays up leaves the bank; new shares bring new money.
    for (const one of facts) {
      const most = one.entity?.distributionCeiling ?? 0;
      if (most <= 0 || !s.entityBooks?.children.some((x) => x.scope === one.id && x.owner === 2)) continue;
      const patch: DecisionPatch = { entityOrders: [{ id: one.id, month, action: 'distribute', amount: Math.min(most, amount) }] };
      ways.push({ way: 'company', patch, amount: Math.min(most, amount), shares: null, id: one.id, ...follow(patch) });
    }
    const dividend: DecisionPatch = { dividend: { authorized: true, entity: 1, action: 'special', amount, declare: month, lag: 0, seekExcess: false } }, paid = follow(dividend);
    ways.push({ way: 'dividend', patch: paid.why === null ? dividend : null, amount, shares: null, id: null, ...paid });
    const settles = c.config.access.review, price = (shares: number) => commonPrices(c, s, shares).find((one) => one.action === 'placement')?.quote;
    let shares = 0, told: OwnerWay | null = null;
    for (let k = 0; k < LARGER && (told?.clears ?? null) === null; k++) {
      const quote = price(Math.max(1, shares));
      if (!quote?.available || !(quote.price > 0)) { told ??= { way: 'stock', patch: null, amount: 0, shares: null, id: null, clears: null, why: null }; break; }
      shares = k === 0 ? Math.ceil(amount / quote.price / 1000) * 1000 : shares * 2;
      const patch: DecisionPatch = { common: { authorized: true, action: 'placement', issuer: 2, shares, price: quote.price, minimum: 1, settle: month + settles } }, tried = follow(patch);
      told = { way: 'stock', patch: tried.why === null ? patch : null, amount: shares * quote.price, shares, id: null, ...tried };
      if (tried.why !== null) break;
    }
    if (told) ways.push(told);
  }
  return { cash: at(c.roles.cash), unpaid, since: parent.unpaidSince, monthly, missed, overdue, restricted: !!review?.restricted, needs, ways, followed: FOLLOWED };
}

export function groupMoney(c: Catalog, s: GameState, facts: readonly EntityFacts[], submit: (state: GameState, patch: DecisionPatch) => ValidationResult, play: PlayOn): GroupMoney {
  // Tried on a game with none of the month's money signed: what is signed already is told by itself, and shuts the way to more.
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
