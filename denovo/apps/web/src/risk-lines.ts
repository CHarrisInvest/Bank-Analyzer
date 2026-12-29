/** What the Risk screens, Bank > Capital and Economy > Disasters say of the lines of business, of storms and of companies that fail (`ui/risk-lines.json`). */
import { businessesUi, riskLinesUi, shocksConfig } from '@denovo/config';
import type { LineLicense, LineLimit, MonthRef, PartnershipsView, RiskItemView, ShocksView, StruckView } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { monthNameAt } from './figures';
import { nameOf } from './names';
import { nameOf as companyOf } from './screens/businesses/partnership-words';
import { isPurchase, reviewName, type Business } from './screens/businesses/words';

const words = riskLinesUi, FUNDS = 'fund_finance', ABL = 'abl';
type Kind = keyof typeof words.kinds;
const PARTS: Readonly<Record<string, Kind>> = { loans: 'communityLoans', late: 'communityLate', deposits: 'communityDeposits', claims: 'communityClaims', funds: 'communityFunds', undrawn: 'communityUndrawn' };
const SWAPS: Readonly<Record<string, Kind>> = { customer: 'swapCustomer', dealer: 'swapDealer', 'customer:addOn': 'swapCustomerAddOn', 'dealer:addOn': 'swapDealerAddOn', secured: 'swapSecured' };
const FEES: Readonly<Record<string, string>> = { ndfi: 'ndfi_fund_finance', abl: 'abl' };

/** The plain name of a risk-weighted item; null for one with no name of its own, which no item of the engine is (`risk-lines.test.ts`). */
export function itemKnown({ id, group }: Pick<RiskItemView, 'id' | 'group'>): string | null {
  if (Object.hasOwn(words.items, id)) return words.items[id] ?? null;
  if (id === 'security:sub_debt_banks') return words.kinds.otherBanksDebt;
  const [kind = '', ...rest] = id.split(':'), one = rest.join(':');
  const named = (key: Kind, product = one) => { const name = nameOf(product); return name === product ? null : words.kinds[key].replace('{product}', name); };
  switch (kind) {
    case 'loan': case 'pastDue': case 'sale': case 'security': case 'commitment': case 'deferredFees': return named(kind);
    case 'deferredCommitmentFee': return named(kind, FEES[one] ?? one);
    case 'trust': return words.kinds[group === 'otherOffBalance' ? 'trustOff' : 'trust'];
    case 'underwriting': return words.kinds.underwriting;
    case 'community': case 'swap': { const key = (kind === 'swap' ? SWAPS : PARTS)[rest.slice(1).join(':')]; return key ? words.kinds[key] : null; }
    default: return null;
  }
}
export interface NamedItem { readonly name: string; readonly exposure: number; readonly weight: number; readonly weighted: number }
/** The items of a group by name: those of one name together (a swap, a pool or a client each has its own), at the weight they come to. */
export function itemsByName(items: readonly RiskItemView[]): NamedItem[] {
  const found = new Map<string, { exposure: number; weighted: number; weight: number }>();
  for (const item of items) {
    const name = itemKnown(item) ?? words.kinds.unknown, has = found.get(name);
    if (!has) found.set(name, { exposure: item.exposure, weighted: item.weighted, weight: item.weight });
    else { has.exposure += item.exposure; has.weighted += item.weighted; has.weight = has.exposure > 0 ? has.weighted / has.exposure : has.weight; }
  }
  return [...found].map(([name, one]) => ({ name, ...one }));
}

const put = (text: string, values: Readonly<Record<string, string>>) => text.replace(/\{([a-zA-Z]+)\}/g, (all, key: string) => values[key] ?? all);
const money = (dollars: number) => formatMoney(dollars);

/** Where a business stands against a limit of its own, and what that bars: null where it is not judged. */
export function limitStanding({ kind, line, limit, stands, each, closing }: LineLimit): { readonly says: string; readonly inside: boolean | null } {
  if (closing) return { says: words.standing.closing, inside: null };
  const outside = stands > limit, bars = words.bars[kind];
  // Of the limits on one name, no line of the terms' own size may be over: it is what the desk is held to, whatever it has with anyone.
  if (kind === 'promisedOne' || kind === 'clientOne') {
    if (each > limit) { const says = put(words.terms[kind], { each: money(each / 100) }); return { says: outside ? put(words.terms.outside, { says }) : says, inside: false }; }
    return outside ? { says: bars.outside, inside: false } : { says: stands === limit ? bars.full : words.standing.inside, inside: true };
  }
  if (outside) return { says: kind === 'promisedAll' && line === ABL ? words.terms.renews : bars.outside, inside: false };
  return { says: stands === limit || stands + each > limit ? bars.full : words.standing.inside, inside: true };
}
const told = ({ kind, line }: Pick<LineLimit, 'kind' | 'line'>) => (kind === 'promisedOne' && line === FUNDS ? words.house : words.limits[kind]);
/** The one name of each limit, on Risk and on the business's own page: all of one house count together where the desk lends to funds and finance companies. */
export const limitName = (one: Pick<LineLimit, 'kind' | 'line'>): string => told(one).name;
export const limitBasis = ({ company, ...one }: Pick<LineLimit, 'kind' | 'line' | 'company'>): string => put(told(one).basis, { signer: words.signers[company ? 'company' : 'bank'] });

/** The same limit as a business's own page tells it, beside what it has; both nothing until a month has measured them. */
export const limitText = (one: Pick<LineLimit, 'kind' | 'line'>, most: string): string => `At most ${most}. ${limitBasis({ ...one, company: false })}.`;
/** What a page shows before a first month has measured it. */
export const unmeasured: string = words.standing.unmeasured;

export interface ReviewRow { readonly key: string; readonly id: number; readonly line: string; readonly what: string; readonly filed: number | null; readonly due: number; readonly cost: number; readonly pending: boolean; readonly says: string; readonly refused: boolean }
const RECENT = 12;
/** The reviews of the bank's businesses: those that wait for an answer, the next first, then those answered in the last year, the latest first. */
export function reviewRows(cases: readonly Pick<Business, 'id' | 'status' | 'terms' | 'filed' | 'reviews' | 'relicensing' | 'filingCosts'>[], now: MonthRef): ReviewRow[] {
  const say = words.reviews, rows: ReviewRow[] = [];
  for (const one of cases) {
    const { id, terms: { line } } = one, over = ['refused', 'cancelled', 'expired'].includes(one.status);
    const row = (key: string, what: string, filed: number | null, { due, granted }: { readonly due: number; readonly granted: boolean | null }, cents: number | undefined, purchase: boolean) => {
      const pending = granted === null && !over, answered = granted !== null;
      if (!pending && due < now.period - RECENT) return;
      const text = pending ? say.pending : !answered ? say.ended : granted ? (purchase ? say.purchase : say.granted) : say.refused;
      rows.push({ key, id, line, what, filed, due, cost: (cents ?? 0) / 100, pending, says: put(text, { month: monthNameAt(now, due) }), refused: granted === false });
    };
    one.reviews.forEach((review, k) => { row(`${String(id)}.${review.kind}`, reviewName(line, review.kind), one.filed, review, one.filingCosts.reviews[k], isPurchase(one as Business)); });
    one.relicensing?.forEach((again, k) => { row(`${String(id)}.again${String(k)}`, say.renewal, again.filed, again, one.filingCosts.relicensing[k], false); });
  }
  return rows.sort((a, b) => (a.pending === b.pending ? (a.pending ? a.due - b.due : b.due - a.due) : a.pending ? -1 : 1));
}
/** When a license runs out, and what then. `closing`: its business is winding down. */
export function licenseText({ until }: Pick<LineLicense, 'until'>, closing: boolean, now: MonthRef): { readonly says: string; readonly due: boolean } {
  const say = words.licenses, left = until - now.period, key = closing && left > 0 ? 'closing' : left <= 0 ? 'over' : left <= say.soonMonths ? 'soon' : 'runs';
  return { says: put(say[key], { month: monthNameAt(now, until) }), due: key === 'over' || key === 'soon' };
}

const { aid, rebuilding } = shocksConfig;
/** What is still to come of the money a storm brings to a county's accounts, and what of it is still to go. */
export function aidText(row: StruckView, now: MonthRef): string {
  const toCome = row.aid - row.aidCome, say = words.storms;
  if (toCome > 0.5) return put(say.aidToCome, { amount: money(toCome), month: monthNameAt(now, row.month + aid.in[1]) });
  return row.aidThere > 0.5 ? put(say.aidLeaving, { amount: money(row.aidThere), month: monthNameAt(now, row.month + aid.out[1]) }) : say.aidGone;
}
export function rebuildingText(row: StruckView, now: MonthRef): string {
  const toCome = row.rebuilding - row.rebuildingSoFar, say = words.storms;
  return toCome > 0.5 ? put(say.loansToCome, { amount: money(toCome), from: monthNameAt(now, Math.max(now.period, row.month + rebuilding.months[0])), month: monthNameAt(now, row.month + rebuilding.months[1]) }) : say.loansDone;
}
/** What the month last played did to the nation; null before the first. */
export function nationText({ nation }: Pick<ShocksView, 'nation'>, now: MonthRef): string | null {
  if (now.period === 0) return null;
  const month = monthNameAt(now, now.period - 1);
  return nation.counties === 0 ? put(words.storms.nationNone, { month }) : put(words.storms.nation, { month, counties: nation.counties.toLocaleString('en-US'), destroyed: money(nation.destroyed) }).replace('1 of the nation’s counties were', '1 of the nation’s counties was');
}

export interface AskRow { readonly id: number; readonly line: string; readonly says: string; readonly now: boolean }
/** The businesses the player must start again, or will have to, after a company they rely on failed or a storm shut the head office: each once, by what keeps it longest. `headOffice`: the month its people are back, or null. */
export function askRows({ relied, businesses }: Pick<PartnershipsView, 'relied' | 'businesses'>, headOffice: number | null, now: MonthRef): AskRow[] {
  return businesses.flatMap(({ id, line, stopped }): AskRow[] => {
    const down = relied.filter((row) => row.back !== null && row.restarts.includes(id)).sort((a, b) => Number(b.back) - Number(a.back))[0];
    if (headOffice !== null && headOffice >= Number(down?.back ?? 0) && relied.some((row) => row.restarts.includes(id))) return [{ id, line, says: put(stopped ? words.asks.office : businessesUi.headOffice.stops, { month: monthNameAt(now, headOffice) }), now: false }];
    if (down) return [{ id, line, says: put(down.waiting.includes(id) ? words.asks.later : words.asks.will, { company: companyOf(down.name), month: monthNameAt(now, Number(down.back)) }), now: false }];
    return relied.some((row) => row.waiting.includes(id)) ? [{ id, line, says: words.asks.now, now: true }] : [];
  });
}
