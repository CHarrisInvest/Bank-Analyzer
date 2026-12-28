/** What the screens of the group's insurer say (`ui/families/insurer.json`; Stage 35, E11), and the orders their drafts come to. Pure, so that each is tested. */
import { bankConfig, CAPITAL_PARTS, INSURER_FIGURES, insurerUi, POLICY_FLOWS, type ControlMode, type InsurancePrice, type InsurerCover, type InsurerInvestments, type InsurerPolicy } from '@denovo/config';
import { formatShareSet } from '@denovo/ui/format';
import type { CompanyLicense, FirstPayment, InsurerMonth, InsurerTeam, InsurerView, MonthAhead, MonthRef } from '@denovo/sim';
import { stopOf, why } from '../../../business-words';
import { readPercent } from '../../../components/NumberField';
import { monthNameAt, readWhole, share, termText } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';
import { dollars, type Business } from '../words';
import { headsText, short } from './clients-words';
import { asDollars, fill, readDollars } from './lending-words';
import { rowsOf } from './rows';

const { insurer: words, company } = insurerUi;
type Desk = NonNullable<Business['insurer']>;
export type InsurerBook = NonNullable<Desk['book']>;
export interface Said { readonly says: string; readonly bad: boolean }
const lowered = (text: string) => text.replace(/^./, (first) => first.toLowerCase());
const capital = (text: string) => text.replace(/^./, (first) => first.toUpperCase());
export const policiesText = (policies: number): string => headsText(Math.round(policies), 'policy', 'policies');

/* ---- how it stands ---- */

/** What holds its room, in the engine's word for it, said to the player. */
export function heldText(cause: string): string {
  const { held } = words;
  return cause === 'the player’s bound' ? held.bound : cause === 'its surplus' ? held.surplus : cause === 'its teams' ? held.teams : cause === 'the capital its state requires' ? held.capital : cause === 'Nothing may be written' ? held.none : lowered(why(cause).replace(/\.$/, ''));
}
/** What its level of capital means for a company at work, one winding down, and one its state holds. */
export function levelText(level: string, stage: InsurerView['stage']): Said {
  const { levels } = words;
  if (stage === 'seized') return { says: levels.seized, bad: true };
  if (level === '') return { says: levels.none, bad: false };
  if (stage === 'closing') return { says: levels[level === 'authorized' ? 'closingShort' : 'closing'], bad: true };
  return { says: levels[level as 'company' | 'regulatory' | 'authorized'], bad: true };
}
export function roomTexts(room: NonNullable<InsurerBook['room']>, stage: InsurerView['stage'], month: number, now: MonthRef, force: number): string[] {
  const { room: said } = words, put = { month: monthNameAt(now, month), room: short(room.room), ceiling: short(room.ceiling), held: heldText(room.held), offered: short(room.offered), waiting: short(room.waiting), refused: short(room.refused), watched: short(room.watched), over: said[force > room.watched ? 'over' : 'under'] };
  if (stage === 'closing' || stage === 'seized') return [];
  return [fill(said[room.room > 0 ? 'open' : 'shut'], put), ...(room.waiting > 0 || room.refused > 0 ? [fill(said.short, put)] : room.offered > 0 ? [fill(said.asked, put)] : []), fill(said.watched, put)];
}
/** Who worked there in the last month closed, who goes, and when those start who are still to come. */
export function peopleTexts({ people: [officers, underwriters, adjusters], stage, notice, joins, held }: Pick<InsurerView, 'people' | 'stage' | 'notice' | 'joins' | 'held'>, now: MonthRef): string {
  const { people } = words, put = { officers: headsText(officers, 'officer'), underwriters: headsText(underwriters, 'underwriter'), adjusters: headsText(adjusters, 'claims adjuster') };
  const ends = stage === 'closing' || stage === 'seized' || stage === 'over', none = officers + underwriters + adjusters === 0;
  const comes = held ? people[held] : joins !== null ? fill(people.joins, { month: monthNameAt(now, joins) }) : '';
  const there = none ? (ends ? people.gone : '') : fill(people[notice ?? (ends ? 'leaving' : 'there')], put);
  return [there, comes].filter(Boolean).join(' ') || words.stages[stage];
}
/** What it does now, in a sentence: one that is set up covers nobody before it has a team and a bound. */
export function stageText({ stage, teams, policy }: Pick<InsurerView, 'stage' | 'teams' | 'policy'>): string {
  return words.stages[stage !== 'open' ? stage : teams === 0 ? 'hiring' : policy?.writing?.premium ? 'open' : 'unbound'];
}
/** What handing it to the state's fund came to: over zero what it had more than it owed (`Close.estate`), under zero what it owed more than it had. */
export const estateText = (estate: number): string => fill(words.estate[Math.abs(estate) < 50 ? 'even' : estate > 0 ? 'over' : 'short'], { amount: dollars(Math.abs(estate)) });

/* ---- capital ---- */

export interface CapitalRow { readonly id: string; readonly name: string; readonly value: string; readonly says: string; readonly bad?: boolean }
export function capitalRows({ statutory: x, group, storm }: Desk, stage: InsurerView['stage']): CapitalRow[] {
  if (!x) return [];
  const { capital: said } = words, { levels } = bankConfig.insurer.capital, level = short(x.authorized);
  return [
    { id: 'surplus', name: 'Its capital', value: short(x.surplus), says: said.surplus, bad: x.required > 0 && x.surplus < x.required },
    // Nobody asks a plan of a company that is on its way out.
    ...(stage === 'closing' || stage === 'seized' ? [] : [{ id: 'twice', name: 'Asked for a plan under', value: short(Math.round(levels.company * x.authorized)), says: said.twice }]),
    { id: 'required', name: 'Required minimum', value: short(x.required), says: fill(said.required, { level }) },
    { id: 'floor', name: 'Taken over under', value: short(x.floor), says: said.floor },
    ...(storm && storm.hundredYears > 0 ? [{ id: 'storm', name: 'Storm of a hundred years', value: short(storm.hundredYears), says: fill(said.storm, { cover: storm.beforeCover > storm.hundredYears ? fill(said.covered, { before: short(storm.beforeCover) }) : '' }).trim() }] : []),
    ...(group && group.required > 0 ? [{ id: 'group', name: 'What the group gives up', value: short(group.required), says: fill(said[group.small ? 'groupSmall' : 'group'], { first: short(group.tier1), second: short(group.tier2) }) }] : []),
  ];
}
export const partRows = ({ statutory: x }: Desk): { readonly name: string; readonly value: string; readonly how: string }[] =>
  x ? [...CAPITAL_PARTS.map((key) => ({ name: words.parts[key].name, value: short(x.parts[key]), how: words.parts[key].how })), { name: 'Together', value: short(x.total), how: words.capital.adds }] : [];

/** The first payment, whether the board and the holding company's cash allow it now, and what they allow. */
export function firstTexts(first: FirstPayment, most: Pick<InsurerView['owner'], 'board' | 'cash'> | null): Said[] {
  const { first: said } = words, put = { amount: dollars(first.amount), surplus: dollars(first.surplus), setup: dollars(first.setup), equity: short(first.equity), needs: short(first.needs) };
  const doubt = first.confidence < first.calm, over = most !== null && most.board < first.amount;
  return [
    { says: fill(said.says, put), bad: false }, { says: fill(said.board, put), bad: first.equity < first.needs },
    ...(most ? [over ? { says: fill(said.over, { most: short(most.board) }), bad: true } : { says: said.fits, bad: false }] : []),
    ...(most && most.cash < first.amount ? [{ says: fill(said.cash, { cash: short(most.cash) }), bad: true }] : []),
    ...(doubt ? [{ says: fill(said.doubt, { confidence: String(Math.round(first.confidence)), calm: String(first.calm) }), bad: over }] : []), { says: said.rule, bad: false },
  ];
}

/* ---- its months ---- */

export const spanText = (months: readonly unknown[]): string => (months.length >= 12 ? 'Last 12 months' : `Its ${String(months.length)} ${months.length === 1 ? 'month' : 'months'}`);
/** What moved the premium in force, each line with its sign, so that they add up over a month and over the year. */
export function policyRows(months: readonly InsurerMonth[]): FamilyFigure[] {
  const year = months.slice(-12), last = year.at(-1);
  if (!last) return [];
  const over = (rows: readonly InsurerMonth[]) => { const f = { renewed: 0, won: 0, placed: 0, ended: 0, force: rows.at(-1)?.force ?? 0, opening: 0 }; for (const m of rows) { f.renewed += m.renewed; f.won += m.won; f.placed += m.placed; f.ended -= m.ended; } f.opening = f.force - f.renewed - f.won - f.placed - f.ended; return f; };
  const one = over([last]), all = over(year);
  return POLICY_FLOWS.filter((key) => key === 'opening' || key === 'force' || one[key] !== 0 || all[key] !== 0).map((key) => ({ id: key, ...words.months[key], last: short(one[key] || 0), year: short(all[key] || 0), ...(key === 'force' ? { sum: true } : {}) }));
}
const SIGN: Readonly<Record<(typeof INSURER_FIGURES)[number], number>> = { earned: 1, ceded: -1, fresh: -1, learned: -1, borne: 1, selling: -1, interest: 1, realized: 1, office: -1, result: 1 };
export function resultRows(months: readonly InsurerMonth[]): FamilyFigure[] {
  const { money } = rowsOf(words.figures, months), always = ['earned', 'fresh', 'office', 'result'];
  return INSURER_FIGURES.filter((key) => always.includes(key) || months.slice(-12).some((m) => m[key] !== 0)).map((key) => money(key, (m) => SIGN[key] * m[key] || 0, undefined, key === 'result'));
}
export function ratioRows(months: readonly InsurerMonth[]): FamilyFigure[] {
  const { ratio } = rowsOf(words.ratios, months), claims = (m: InsurerMonth) => m.fresh + m.learned, none = 'Nothing earned', write = (value: number) => share(value);
  if (!months.slice(-12).some((m) => m.earned > 0)) return [];
  return [
    ratio('claims', claims, (m) => m.earned, none, write), ...(months.slice(-12).some((m) => m.ceded > 0) ? [ratio('net', (m) => claims(m) - m.borne, (m) => m.earned - m.ceded, none, write)] : []),
    ratio('policies', (m) => claims(m) + m.selling, (m) => m.earned, none, write), ratio('combined', (m) => claims(m) + m.selling + m.office, (m) => m.earned, none, write),
  ];
}

/* ---- cover, bonds, a usual company ---- */

export function coverTexts(cover: InsurerBook['cover'], covers: boolean, now: MonthRef): string[] {
  const { cover: said } = words, x = cover.inForce;
  return [
    x ? fill(said.inForce, { who: x.label, keeps: short(x.retention), limit: short(x.limit), premium: dollars(x.premium), month: monthNameAt(now, x.last) }) : covers ? said.none : said.nobody,
    ...(x && cover.paidAhead > 0 ? [fill(said.ahead, { ahead: capital(short(cover.paidAhead)) })] : []), ...(cover.owed > 0 ? [fill(said.owed, { owed: short(cover.owed) })] : []), ...cover.failed.map((who) => fill(said.failed, { who })),
  ];
}
const termWords = (months: number): string => termText(months);
/** What its terms have it hold, and what it buys while its capital keeps it from more. */
export function bondTexts({ float, held, terms }: Pick<InsurerBook['bonds'], 'float' | 'held' | 'terms'>, buys: InsurerInvestments | null, spare: number): string[] {
  const { bonds: said } = words;
  if (!terms || (terms.share === 0 && !terms.own)) return [said.off];
  const less = buys && (buys.share < terms.share || buys.other < terms.other) ? [fill(said.warned, { what: buys.share < terms.share ? said.warnedAll : said.warnedOther })] : [];
  return [fill(said.says, { float: short(float), share: formatShareSet(terms.share), months: termWords(terms.months) }), ...(terms.own ? [fill(said.own, { own: formatShareSet(terms.own) })] : []), ...(held > 1.02 * (terms.share * float + (terms.own ?? 0) * Math.max(0, spare)) ? [said.more] : []), ...less];
}
export function outlookTexts(x: NonNullable<Desk['outlook']>, force: number | null, teams = 0): string[] {
  const { outlook: said } = words, put = { teams: headsText(x.teams, 'underwriting team'), premium: short(x.breakEven ?? 0), capital: short(x.capital), losses: short(x.losses), months: termText(x.months ?? 0) };
  return [fill(said[x.breakEven === null ? 'never' : 'covers'], put), fill(said.capital, put), x.months === null ? said.noMonths : fill(said.months, put), ...(force === null ? [] : [fill(said.mine, { force: short(force), teams: headsText(teams, 'underwriting team') })]), said.aside];
}

/* ---- the license of its home state, of an insurer and a title company alike ---- */

function filled(text: string, { state, expires, filed, cost, evidence, due }: CompanyLicense, now: MonthRef): string {
  return fill(text, { state, expires: monthNameAt(now, expires), month: monthNameAt(now, filed?.due ?? now.period), again: monthNameAt(now, filed?.again ?? now.period), cost: dollars(cost), until: monthNameAt(now, evidence.expires), due: monthNameAt(now, due) });
}
export function licenseTexts(license: CompanyLicense, now: MonthRef, stopped: boolean): string {
  const { license: said } = company, { filed, expires } = license, ran = expires <= now.period;
  return [said.runs, ran ? said.ran : stopped && filed?.granted ? said.granted : '', filed && ran ? (filed.granted === null ? said.filed : filed.granted ? '' : said.refused) : ''].filter(Boolean).map((text) => filled(text, license, now)).join(' ');
}
export const licenseBar = (license: CompanyLicense, now: MonthRef): string | null => (license.why === null ? null : filled(company.license.bars[license.why], license, now));
export const filingTexts = (license: CompanyLicense, now: MonthRef): string[] => [company.license.asks, company.license.after].map((text) => filled(text, license, now));

/* ---- drafts and orders ---- */

export interface TermsDraft {
  readonly mode?: ControlMode; readonly price?: InsurancePrice; readonly premium?: string; readonly utilization?: string; readonly margin?: string; readonly review?: boolean;
  readonly share?: string; readonly own?: string; readonly other?: string; readonly months?: string;
}
type Problem = 'premium' | 'utilization' | 'margin' | 'share' | 'own' | 'other' | 'months';
export const NOTHING = { price: 'standard', premium: 0, utilization: 1 } as const;
const PART = 'Enter a share from 0% to 100%.', { least, most } = bankConfig.insurer.float.months;
const part = (text: string) => readPercent(text, { min: 0, max: 100 });
/** What is drawn up where nothing is put in bonds yet: the kinds and the term a usual company buys, and nothing of either until a share is given. */
export const noBonds: InsurerInvestments = { share: 0, own: 0, other: bankConfig.insurer.study.invest.other, months: bankConfig.insurer.study.invest.months };
/** What the draft would sign, and what is wrong with a figure. Given to another, the company goes on with what is in force (26 §1). */
export function draftTerms(policy: InsurerPolicy, handed: Readonly<Record<ControlMode, InsurerPolicy>>, draft: TermsDraft): { readonly policy: InsurerPolicy; readonly problems: Readonly<Partial<Record<Problem, string>>>; readonly changed: boolean } {
  const mode = draft.mode ?? policy.mode, base = mode === policy.mode ? policy : handed[mode], problems: Partial<Record<Problem, string>> = {};
  const read = (key: Problem, now: number, how: (text: string) => number | null, says: string): number => { const text = draft[key], value = text === undefined ? now : how(text); if (value === null) problems[key] = says; return value ?? now; };
  const w = base.writing ?? NOTHING, x = base.invest ?? noBonds, typed = (...keys: (keyof TermsDraft)[]) => keys.some((key) => draft[key] !== undefined);
  const margin = read('margin', base.margin, (text) => { const n = /^\d*\.?\d+$/.test(text.trim()) ? Number(text) : NaN; return n >= 1 && n <= 10 ? Math.round(n * 100) / 100 : null; }, 'Enter a figure from 1 to 10.');
  const writing = { price: draft.price ?? w.price, premium: read('premium', w.premium, (text) => readDollars(text), 'Enter whole dollars, $0 or more.'), utilization: read('utilization', w.utilization, part, PART) };
  const own = read('own', x.own ?? 0, part, PART);
  const invest: InsurerInvestments = {
    share: read('share', x.share, part, PART), ...(own > 0 || x.own !== undefined ? { own } : {}), other: read('other', x.other, part, PART),
    months: read('months', x.months, (text) => { const n = readWhole(text); return n !== null && n >= least && n <= most ? n : null; }, `Enter whole months, from ${String(least)} to ${String(most)}.`),
  };
  const next: InsurerPolicy = { ...base, mode, margin, review: draft.review ?? base.review, ...(base.writing || typed('price', 'premium', 'utilization') ? { writing } : {}), ...(base.invest || typed('share', 'own', 'other', 'months') ? { invest } : {}) };
  return { policy: next, problems, changed: draft.mode !== undefined && draft.mode !== policy.mode || !same(next, policy) };
}
/** Alike whatever the order their parts stand in. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return a === b;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}
export function termsNotes({ mode, review, writing }: InsurerPolicy, watched: number | null): Said[] {
  const { notes } = words;
  return [...(!review && mode !== 'delegated' ? [{ says: notes.unreviewed, bad: true }] : []), ...(!writing?.premium ? [{ says: notes.nothing, bad: false }] : mode === 'manual' && watched !== null && writing.premium > watched ? [{ says: notes.past, bad: false }] : [])];
}
/** The layer asked of the reinsurers; null while a figure cannot be read. */
export function layerOf(keeps: string, limit: string): { readonly layer: { readonly retention: number; readonly limit: number } | null; readonly problems: { readonly keeps?: string; readonly limit?: string } } {
  const retention = readDollars(keeps, 100), over = readDollars(limit, 100), says = 'Enter whole dollars, $1 or more.';
  return { layer: retention !== null && over !== null ? { retention, limit: over } : null, problems: { ...(retention === null ? { keeps: says } : {}), ...(over === null ? { limit: says } : {}) } };
}
/** A quarter of a year's premium, paid as the cover is signed: the engine's own rounding (`depositOf`). */
export const quarterOf = ({ premium }: Pick<InsurerCover, 'premium'>): number => Math.round((premium * 3) / 12);
export function failsText({ reinsurer }: Pick<InsurerCover, 'reinsurer'>): string {
  const { reinsurers } = bankConfig.insurer.cover, odds = reinsurers[(reinsurer - 1) % reinsurers.length]?.default ?? 0;
  return share(odds, 1);
}

/* ---- what the coming month would make of it ---- */

/** A draft the game would not take: why, beside its form. */
export const refusedSaid = (reason: string): Said => ({ says: fill(company.refused, { why: stopOf(reason).says }), bad: true });

export function insurerAhead(ahead: MonthAhead | null, order: { readonly cover?: InsurerCover | undefined; readonly appointment?: { readonly share: number } | undefined } | null, now: MonthRef): Said[] | null {
  const h = ahead?.month?.insurer, w = h?.work, { ahead: said } = words, month = monthNameAt(now, now.period);
  if (ahead?.why) return [refusedSaid(ahead.why)];
  if (!h || h.month !== now.period) return null;
  if (order?.cover) return [{ says: fill(said.cover, { month, who: `Reinsurer ${String(order.cover.reinsurer)}`, keeps: short(order.cover.retention), limit: short(order.cover.limit), quarter: dollars(quarterOf(order.cover)) }), bad: false }];
  const agency = order?.appointment ? [{ says: fill(said[order.appointment.share > 0 ? 'agency' : 'ends'], { month, share: formatShareSet(order.appointment.share, 1) }), bad: false }] : [];
  if (h.reason) return [...agency, { says: fill(said.shut, { month, why: lowered(why(h.reason)) }), bad: true }];
  if (!w) return [...agency, { says: words.market.none, bad: true }];
  return [...agency, w.cause === 'Nothing may be written' ? { says: fill(said.nothing, { month }), bad: true } : { says: fill(said.open, { month, room: short(w.room ?? 0), held: heldText(w.cause ?? '') }), bad: w.room === 0 }, { says: said.average, bad: false }];
}

/* ---- a launch ---- */

export function insurerTeamTexts(team: InsurerTeam, partner: boolean): string[] {
  const { launch } = words, put = { officers: headsText(team.officers, 'officer'), underwriters: headsText(team.underwriters, 'underwriter'), adjusters: headsText(team.adjusters, 'claims adjuster'), payroll: short(team.payroll), running: short(team.running), policies: policiesText(team.policies), premium: short(team.premium), agencies: String(Math.round(team.agencies)) };
  return [launch[partner ? 'outside' : 'people'], launch.running, launch.capacity, launch.agencies, launch.bound].map((text) => fill(text, put));
}
export { asDollars };
