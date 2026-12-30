/** What the screens of the two kinds of title company say (`ui/families/insurer.json`; Stage 35, E11), and the orders their drafts come to. Pure, so that each is tested. */
import { bankConfig, FILE_FIGURES, insurerUi, TITLE_FIGURES, type ClosingPrice, type ControlMode, type TitleCompanyPolicy } from '@denovo/config';
import type { ClosingMonth, ClosingPlace, ClosingTeam, ClosingView, MonthAhead, MonthRef } from '@denovo/sim';
import { why } from '../../../business-words';
import { readPercent } from '../../../components/NumberField';
import { monthNameAt, readWhole, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { dollars, type Business } from '../words';
import { headsText, short } from './clients-words';
import { refusedSaid, type Said } from './insurer-words';
import { fill } from './lending-words';
import { count, rowsOf } from './rows';

const { title: words, company } = insurerUi;
export type TitleDesk = NonNullable<Business['titleCompany']>;
const lowered = (text: string) => text.replace(/^./, (first) => first.toLowerCase());
const two = ([homes, again]: readonly [number, number]): number => homes + again;
const closersText = (n: number): string => headsText(n, 'closer');

/* ---- its files and figures ---- */

export function fileRows(months: readonly ClosingMonth[]): FamilyFigure[] {
  const { row, standing } = rowsOf(words.files, months), year = months.slice(-12), add = (rows: readonly ClosingMonth[], f: (m: ClosingMonth) => number) => rows.reduce((sum, m) => sum + f(m), 0);
  const reads: Readonly<Record<(typeof FILE_FIGURES)[number], (m: ClosingMonth) => number>> = { opened: (m) => two(m.opened), outside: (m) => m.outside, closed: (m) => two(m.closed), homes: (m) => m.closed[0], cancelled: (m) => two(m.cancelled), open: (m) => m.open, room: (m) => m.room };
  return months.length === 0 ? [] : FILE_FIGURES.filter((key) => key !== 'outside' || year.some((m) => m.outside > 0)).map((key) => (key === 'open' ? standing(key, reads.open, count) : row(key, (rows) => count(add(rows, reads[key])))));
}
const COSTS: Readonly<Record<(typeof TITLE_FIGURES)[number], (m: ClosingMonth) => number>> = {
  fees: (m) => m.fees, commission: (m) => m.commission, people: (m) => -m.people, office: (m) => -m.office, files: (m) => -m.files, partner: (m) => -m.partner, mistakes: (m) => -m.incurred, result: (m) => m.result,
};
export function moneyRows(months: readonly ClosingMonth[]): FamilyFigure[] {
  const { money } = rowsOf(words.figures, months), always = ['fees', 'office', 'result'];
  return months.length === 0 ? [] : TITLE_FIGURES.filter((key) => always.includes(key) || months.slice(-12).some((m) => COSTS[key](m) !== 0)).map((key) => money(key, (m) => COSTS[key](m) || 0, undefined, key === 'result'));
}
/** The title insurer's money, from the start of the span to its end. */
export function insurerRows(months: readonly ClosingMonth[]): FamilyFigure[] {
  const year = months.slice(-12), last = year.at(-1), { rows: names } = words.insurerMoney;
  if (!last) return [];
  const over = (rows: readonly ClosingMonth[]) => { let taken = 0, sent = 0; for (const m of rows) { taken += m.premium - m.commission; sent += m.remitted; } const ending = rows.at(-1)?.held ?? 0; return { opening: ending - taken + sent, taken, sent: -sent, ending }; };
  const one = over([last]), all = over(year);
  return (['opening', 'taken', 'sent', 'ending'] as const).map((key) => ({ id: key, ...names[key], last: short(one[key] || 0), year: short(all[key] || 0), ...(key === 'ending' ? { sum: true } : {}) }));
}

/* ---- its places and people ---- */

export function placeText({ home, works, expires, filed }: ClosingPlace, now: MonthRef): string {
  const { places: said } = words, put = { month: monthNameAt(now, expires ?? now.period), due: monthNameAt(now, filed?.due ?? now.period) };
  if (works) return `${fill(filed?.granted === null ? said.renewing : said.works, put)}.`;
  if (home) return `${fill(said.ran, put)}.`;
  return `${filed?.granted === null ? fill(said.filed, { month: put.due }) : filed?.granted === false ? fill(said.refused, { month: monthNameAt(now, Math.max(filed.again, now.period)) }) : said.none}.`;
}
/** People at work, with those on their way in or out. */
export function closersNow({ stage, partner, seats, held }: Pick<ClosingView, 'stage' | 'partner' | 'seats' | 'held'>, change: TitleDesk['change'], room: number, now: MonthRef): string {
  const { people } = words, rises = change !== null && change.target > seats, key = !change ? null : rises ? (held ?? 'comes') : change.due >= now.period ? 'comes' : 'waits';
  const moves = change && key ? ` ${fill(people[key], { count: closersText(change.target), month: monthNameAt(now, Math.max(change.due, now.period)) })}` : '';
  if (stage === 'over' || (stage === 'closing' && seats === 0)) return people.gone;
  if (stage === 'closing') return words.closing[1]?.says ?? '';
  return `${fill(partner ? people.partner : people.there, { files: count(room) })}${moves}`;
}
export function studyTexts(study: NonNullable<TitleDesk['study']>, months: readonly ClosingMonth[]): string[] {
  const { study: said } = words, year = months.slice(-12), closed = year.reduce((sum, m) => sum + two(m.closed), 0);
  return [fill(said[study.breakEven === null ? 'never' : 'covers'], { files: headsText(study.breakEven ?? 0, 'file') }), ...(year.length > 0 ? [fill(said.mine, { files: headsText(Math.round((10 * closed) / year.length) / 10, 'file'), span: year.length >= 12 ? 'the last 12 months' : year.length === 1 ? 'its one month' : `its ${String(year.length)} months` })] : []), said.aside];
}
/** An order signed for the company's money, which new terms may not undo. */
export const standsText = (stands: ClosingView['stands']): string | null => (stands === null ? null : fill(words.stands.says, { what: words.stands[stands] }));

/* ---- drafts and orders ---- */

export interface ClosingDraft { readonly mode?: ControlMode; readonly price?: ClosingPrice; readonly closers?: string; readonly share?: string; readonly review?: boolean }
export function draftClosing({ policy, handed, most, partner }: Pick<ClosingView, 'policy' | 'handed' | 'most' | 'partner'>, draft: ClosingDraft): { readonly policy: TitleCompanyPolicy; readonly problems: Readonly<Partial<Record<'closers' | 'share', string>>>; readonly changed: boolean } {
  const mode = draft.mode ?? policy.mode, base = mode === policy.mode ? policy : handed[mode], problems: Partial<Record<'closers' | 'share', string>> = {};
  const read = (key: 'closers' | 'share', how: (text: string) => number | null, says: string): number => { const text = draft[key], value = text === undefined ? base[key] : how(text); if (value === null) problems[key] = says; return value ?? base[key]; };
  const next: TitleCompanyPolicy = {
    ...base, mode, review: draft.review ?? base.review, price: draft.price ?? base.price, share: read('share', (text) => readPercent(text, { min: 0, max: 100 }), 'Enter a share from 0% to 100%.'),
    closers: partner ? base.closers : read('closers', (text) => { const n = readWhole(text); return n !== null && n <= most ? n : null; }, `Enter a whole number from 0 to ${String(most)}.`),
  };
  return { policy: next, problems, changed: (Object.keys(next) as (keyof TitleCompanyPolicy)[]).some((key) => next[key] !== policy[key]) };
}
export function closingNotes({ mode, review, closers, share: part }: TitleCompanyPolicy, partner: boolean): Said[] {
  const { notes } = words;
  return [...(!review && mode !== 'delegated' ? [{ says: notes.unreviewed, bad: true }] : []), ...(!partner && closers === 0 ? [{ says: notes.nobody, bad: true }] : []), ...(part === 0 ? [{ says: notes.nothing, bad: true }] : [])];
}
export const shareHint = ({ reach }: Pick<ClosingView, 'reach'>, price: ClosingPrice): string => fill(words.ask.share, { reach: share(reach.find((one) => one.channel === 'retail')?.parts[price] ?? 0) });
export const priceHint = ({ leaves }: Pick<ClosingView, 'leaves'>, price: ClosingPrice): string => fill(words.ask.price, { leaves: dollars(Math.round(leaves[price])) });
export const closersHint = ({ most, calls }: Pick<ClosingView, 'most' | 'calls'>): string => fill(words.ask.closers, { most: String(most), calls: String(calls) });

/** What the coming month would make of terms, a license filed for, or nothing signed. */
export function closingAhead(ahead: MonthAhead | null, license: boolean, seats: number, now: MonthRef): Said[] | null {
  const h = ahead?.month?.titleCompany, { ahead: said } = words, month = monthNameAt(now, now.period);
  if (ahead?.why) return [refusedSaid(ahead.why)];
  if (!h || h.month !== now.period) return null;
  const { change } = h, moves = change && change.due > now.period && !(h.frozen && change.target > seats) ? [{ says: fill(said[change.target > seats ? 'hires' : 'leave'], { count: closersText(change.target), month: monthNameAt(now, change.due) }), bad: false }] : [];
  const files = license ? [{ says: fill(said.files, { cost: dollars(h.filing), month, due: monthNameAt(now, now.period + bankConfig.titleCompany.state.months) }), bad: false }] : [];
  if (h.reason) return [...files, { says: fill(said.none, { month, why: lowered(why(h.reason)) }), bad: true }, ...moves];
  return [...files, { says: fill(said.room, { month, files: headsText(h.room, 'file'), fee: dollars(bankConfig.titleCompany.fee[h.price]) }), bad: h.room === 0 }, ...moves];
}

export function closingTeamTexts(team: ClosingTeam, partner: boolean): string[] {
  const { launch } = words, put = { closers: closersText(team.people), payroll: short(team.payroll), running: short(team.running), files: count(team.files), search: dollars(team.search), papers: dollars(team.papers) };
  return [launch[partner ? 'outside' : 'people'], launch.running, launch.capacity, launch[partner ? 'partnerEach' : 'each'], launch.source].map((text) => fill(text, put));
}
export { company };
