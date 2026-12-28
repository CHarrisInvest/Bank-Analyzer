/** What the screens of community development say (`ui/families/community.json`; Stage 35, E12), and the orders their drafts come to. Pure, so that each is tested. */
import { bankConfig, COMMUNITY_FIGURES, COMMUNITY_MOVES, communityUi, type CommunityPolicy, type CommunityTake, type ControlMode } from '@denovo/config';
import type { CommunityDeskView, CommunityHolding, CommunityMonth, CommunityOffer, CommunityTeam, MonthAhead, MonthRef } from '@denovo/sim';
import { readPercent } from '../../../components/NumberField';
import { monthAt, monthNameAt, share, termText } from '../../../figures';
import { askedIn } from '../../../game-months';
import type { FamilyFigure } from '../FamilyFigures';
import { why as wordOf } from '../../../business-words';
import { dollars } from '../words';
import { headsText, short } from './clients-words';
import { fill, readDollars, type Drafted } from './lending-words';

const words = communityUi;
export type Ahead = NonNullable<NonNullable<MonthAhead['month']>['community']>;
/** The month's close on the copy; null while it is played, or where the order would be refused. */
export const closeOf = (ahead: MonthAhead | null): Ahead | null => ahead?.month?.community ?? null;
const lowered = (text: string) => text.replace(/^./, (first) => first.toLowerCase());
/** By the number the change list gives it. */
export const offerName = ({ kind, offer }: { readonly kind: CommunityOffer['kind']; readonly offer: number }): string => `${words.short[kind]} ${askedIn(offer)}`;
export const why = (reason: string): string => words.reasons[reason] ?? wordOf(reason);
const drawsText = (draws: number): string => (draws > 1 ? fill(words.offer.parts, { draws: String(draws), interval: headsText(bankConfig.community.loan.interval, 'month') }) : words.offer.once);

/** What an offer pays, or brings, in a sentence or three. */
export function offerText(one: CommunityOffer, now: MonthRef): string {
  const draws = drawsText(one.draws);
  if (one.fund) return fill(words.offer.fund, { price: share(one.fund.price), credits: short(one.fund.credits), losses: short(one.fund.losses), draws, month: monthNameAt(now, now.period + one.fund.service) });
  return fill(words.offer[one.kind === 'deposit' ? 'deposit' : 'loan'], { rate: share(one.rate, 2), term: termText(one.months), over: share(Math.abs(one.over), 2), draws });
}
/** The paper of a tax credit fund and what is wrong with it. */
export function paperText({ fund }: Pick<CommunityOffer, 'fund'>, now: MonthRef): { readonly says: string; readonly bad: boolean } | null {
  if (!fund) return null;
  const { paper, fault } = fund, judged = fault ? (words.paper.faults[fault as keyof typeof words.paper.faults] ?? fault) : words.paper.good;
  if (!paper) return { says: `${words.paper.none} ${judged}`, bad: true };
  return { says: `${fill(words.paper.says, { allocated: String(paper.allocated), service: monthNameAt(now, paper.service), signed: monthNameAt(now, paper.signed), income: share(paper.income) })} ${judged}`, bad: fault !== '' };
}
const UNSET = new Set(['Over the most of one holding', 'Over the most held']);
/** What the coming month would make of an offer. */
export function verdictOf({ offer, fund }: Pick<CommunityOffer, 'offer' | 'fund'>, ahead: Ahead): { readonly says: string; readonly taken: boolean } {
  const deal = ahead.deals.find((one) => one.offer.offer === offer), refusal = ahead.refusals.find((one) => one.offer === offer);
  if (deal) return ahead.failed ? { says: fill(words.verdicts.failed, { why: why(ahead.failed) }), taken: false } : { says: words.verdicts[deal.by === 'order' ? 'signed' : deal.by], taken: true };
  if (!refusal) return { says: ahead.policy.mode === 'manual' ? words.verdicts.nobody : fund ? words.verdicts.yours : words.verdicts.none, taken: false };
  // A bound of nothing leaves every offer: that is the cause, and not the size of this one.
  if (refusal.by !== 'order' && UNSET.has(refusal.reason) && (ahead.policy.total === 0 || ahead.policy.each === 0)) return { says: words.verdicts[refusal.by === 'delegated' ? 'unsetHead' : 'unsetRule'], taken: false };
  return { says: fill(words.verdicts.left, { why: why(refusal.reason) }), taken: false };
}
/** An offer as it is signed: word for word as it was made. */
export const takeOf = ({ offer, kind, amount, rate, months, draws, fund }: CommunityOffer): CommunityTake => ({ offer, kind, amount, rate, months, draws, ...(fund ? { fund: { price: fund.price, service: fund.service, paper: fund.paper } } : {}), approved: true });

export function holdingText(one: CommunityHolding, now: MonthRef): { readonly says: string; readonly bad: boolean } {
  const { holding } = words, month = (period: number) => monthNameAt(now, period);
  if (one.fund) return { says: one.fund.service > now.period ? fill(holding.waiting, { month: month(one.fund.service) }) : fill(holding.bringing, { had: short(one.fund.had), credits: short(one.fund.credits) }), bad: false };
  if (one.late) return { says: one.kind === 'deposit' ? holding.failed : fill(holding.late, { months: headsText(one.late, 'month') }), bad: true };
  return { says: fill(holding[one.kind === 'deposit' ? 'deposit' : 'paying'], { rate: share(one.rate, 2), month: month(one.until) }), bad: false };
}
export const nextText = ({ next }: CommunityHolding, now: MonthRef): string => (next ? fill(words.holding.next, { amount: short(next.amount), month: monthNameAt(now, Math.max(now.period, next.month)) }) : words.holding.none);

export interface LimitRow {
  readonly name: string;
  readonly how: string;
  readonly amount: string;
  readonly over: boolean;
  readonly sum: boolean;
}
/** The public welfare limit with what counts to it, and what is chosen for the month. */
export function limitRows({ limit, holder }: Pick<CommunityDeskView, 'limit' | 'holder'>, chosen: number): LimitRow[] {
  const { limit: say } = words, room = limit.cap - limit.total - chosen;
  const row = (key: 'cap' | 'direct' | 'within' | 'chosen' | 'room', cents: number, more: Partial<LimitRow> = {}): LimitRow => ({ name: say[key].name, how: fill(say[key].how, { share: share(limit.share) }), amount: short(cents || 0), over: false, sum: false, ...more });
  if (holder === 'parentSub') return [];
  return [row('cap', limit.cap), row('direct', -limit.direct), ...(limit.within ? [row('within', -limit.within)] : []), ...(chosen ? [row('chosen', -chosen)] : []), row('room', room, { over: room < 0, sum: true })];
}

/* ---- its terms ---- */

export interface TermsDraft {
  readonly mode?: ControlMode;
  readonly total?: string;
  readonly each?: string;
  readonly spread?: string;
  readonly loans?: boolean;
  readonly deposits?: boolean;
  readonly review?: boolean;
}
const LEAST = -0.05, MOST = 0.05;
/** What the draft would sign, and what is wrong with a figure. Given to another, the desk goes on with what is in force (26 §1). */
export function draftTerms(view: Pick<CommunityDeskView, 'policy' | 'handed'>, draft: TermsDraft): Drafted<CommunityPolicy> {
  const mode = draft.mode ?? view.policy.mode, base = mode === view.policy.mode ? view.policy : view.handed[mode], problems: Record<string, string> = {};
  const read = (key: 'total' | 'each' | 'spread', how: (text: string) => number | null, says: string): number => {
    const text = draft[key], value = text === undefined ? base[key] : how(text);
    if (value === null) problems[key] = says;
    return value ?? base[key];
  };
  const money = 'Enter whole dollars, $1.00B at most.', percent = (text: string) => { const n = readPercent(text); return n !== null && n > LEAST && n < MOST ? Math.round(n * 1e6) / 1e6 : null; };
  const policy: CommunityPolicy = {
    mode, total: read('total', (text) => readDollars(text), money), each: read('each', (text) => readDollars(text), money), spread: read('spread', percent, 'Enter a figure over -5% and under 5%.'),
    loans: draft.loans ?? base.loans, deposits: draft.deposits ?? base.deposits, review: draft.review ?? base.review,
  };
  return { policy, problems, changed: (Object.keys(policy) as (keyof CommunityPolicy)[]).some((key) => policy[key] !== view.policy[key]) };
}
/** What to know of terms before they are signed. */
export function termsNotes({ mode, review, total, each, loans, deposits }: CommunityPolicy): { readonly says: string; readonly bad: boolean }[] {
  const rule = mode !== 'manual', idle = total === 0 || each === 0 || (!loans && !deposits), { notes } = words;
  return [...(!review && mode !== 'delegated' ? [{ says: notes.unreviewed, bad: true }] : []), ...(rule && idle ? [{ says: notes.idle, bad: false }] : rule && each > total ? [{ says: notes.smaller, bad: false }] : [])];
}

/* ---- its months ---- */

const add = (rows: readonly CommunityMonth[], f: (row: CommunityMonth) => number): number => rows.reduce((sum, row) => sum + f(row), 0);
/** Income, losses and costs, and beside them what tax credit funds saved in the bank's tax and cost there. */
export function figureRows(months: readonly CommunityMonth[]): FamilyFigure[] {
  const year = months.slice(-12), last = year.slice(-1), reads: Record<(typeof COMMUNITY_FIGURES)[number], (m: CommunityMonth) => number> = { interest: (m) => m.interest, losses: (m) => -m.losses, costs: (m) => -m.costs, result: (m) => m.result, saved: (m) => m.saved, shares: (m) => m.shares };
  if (last.length === 0) return [];
  return COMMUNITY_FIGURES.filter((key) => (key !== 'saved' && key !== 'shares') || year.some((m) => m.saved !== 0 || m.shares !== 0)).map((key) => ({ id: key, ...words.months[key], last: short(add(last, reads[key]) || 0), year: short(add(year, reads[key]) || 0), ...(key === 'result' ? { sum: true } : {}) }));
}
const paid = ({ record: r }: CommunityMonth) => r.lent + r.placed + r.drawn + r.invested, back = ({ record: { work } }: CommunityMonth) => work.principal + work.returned;
const gone = ({ record: { work } }: CommunityMonth) => work.chargedOff + work.lost, run = ({ record: { work } }: CommunityMonth) => work.impaired + work.amortized;
/** What moved its holdings, each line with its sign, so that they add up. */
export function moveRows(months: readonly CommunityMonth[]): FamilyFigure[] {
  const year = months.slice(-12), last = year.slice(-1), [first] = year, [now] = last;
  if (!first || !now) return [];
  const opening = (m: CommunityMonth) => m.record.stock - paid(m) + back(m) + gone(m) + run(m), flows = { lent: paid, repaid: (m: CommunityMonth) => -back(m), lost: (m: CommunityMonth) => -gone(m), run: (m: CommunityMonth) => -run(m) };
  return COMMUNITY_MOVES.flatMap((key) => {
    const [one, all] = key === 'opening' ? [opening(now), opening(first)] : key === 'ending' ? [now.record.stock, now.record.stock] : [flows[key](now), add(year, flows[key])];
    return key === 'opening' || key === 'ending' || one !== 0 || all !== 0 ? [{ id: key, ...words.moves[key], last: short(one || 0), year: short(all || 0), ...(key === 'ending' ? { sum: true } : {}) }] : [];
  });
}
/** What stands in its way or came to nothing, a sentence each. */
export function noteTexts(view: Pick<CommunityDeskView, 'months' | 'lacks' | 'dropped' | 'winding' | 'stopped' | 'line'>): string[] {
  const last = view.months.at(-1)?.record, { notes } = words;
  return [
    ...(view.dropped > 0 ? [fill(notes.dropped, { count: view.dropped === 1 ? 'one offer' : `${String(view.dropped)} offers` })] : []),
    ...(last && last.missed > 0 ? [fill(notes.missed, { amount: short(last.missed) })] : []),
    ...(last?.failed ? [fill(notes.failed, { why: lowered(why(last.failed)) })] : []),
    ...(view.lacks > 0 ? [fill(notes.lacks, { amount: short(view.lacks) })] : []),
    ...(view.stopped ? [notes.stopped] : []),
  ];
}
/** What became of the credits earned so far: what waits for tax to pay, apart from what was saved. */
export function carriedText({ carried: row }: Pick<CommunityDeskView, 'carried'>): string | null {
  if (!row) return null;
  if (row.carried <= 0) return words.carried.none;
  return `${fill(words.carried.waits, { carried: dollars(row.carried) })}${row.counted > 0 ? ` ${fill(words.carried.counted, { counted: dollars(row.counted) })}` : ''}`;
}
/** How much of loans would cover its costs; of a business that closes nothing would, and its costs are no more those of a desk at work. */
export const evenText = ({ breakEven: { monthly, balance }, winding }: Pick<CommunityDeskView, 'breakEven' | 'winding'>): string | null => (winding ? null : fill(words.even[balance === null ? 'never' : 'at'], { monthly: short(monthly), balance: short(balance ?? 0) }));
export const teamText = ({ officers, analysts }: CommunityDeskView['team']): string => [officers ? headsText(officers, 'officer') : '', analysts ? headsText(analysts, 'analyst') : ''].filter(Boolean).join(' and ') || 'Nobody';
/** Of its people: when they start, that the coming month has room where the last had none (the answers at the head of the page are the last month's), what they can still take on, and, as it winds down, that they leave or have left. */
export function peopleText({ team: { officers }, joins, places, winding, months }: Pick<CommunityDeskView, 'team' | 'joins' | 'places' | 'winding' | 'months'>, now: MonthRef): string {
  const { people } = words;
  if (winding) return officers > 0 ? people.leaving : people.gone;
  return joins !== null ? fill(people.hiring, { month: monthNameAt(now, Math.max(joins, now.period)) }) : fill(places > 0 && months.at(-1)?.record.evidence.slots === 0 ? people.early : people.team, { places: String(places) });
}
/** The tax credits still to come, by calendar year: as many years as are asked for, and the rest in one line. */
export function aheadRows(ahead: CommunityDeskView['ahead'], now: MonthRef, most = 12): { readonly year: string; readonly credits: string; readonly losses: string }[] {
  const shown = ahead.slice(0, most), rest = ahead.slice(most), sum = (f: (row: (typeof ahead)[number]) => number) => rest.reduce((n, row) => n + f(row), 0);
  return [...shown.map((row) => ({ year: String(Math.max(row.year, monthAt(now, now.period).year)), credits: short(row.credits), losses: short(row.losses) })), ...(rest.length > 0 ? [{ year: 'Later', credits: short(sum((row) => row.credits)), losses: short(sum((row) => row.losses)) }] : [])];
}
/** What the people of a launch cost and can do, a sentence each. */
export function teamTexts(team: CommunityTeam, partner: boolean, holder: CommunityDeskView['holder']): string[] {
  const { launch } = words, put = (text: string) => fill(text, { people: teamText(team), payroll: short(team.payroll), running: short(team.running), closes: String(team.closes), span: String(team.span) });
  return [launch[partner ? 'partner' : 'people'], launch.running, launch.capacity, launch[holder], launch.never].map(put);
}
