/** What the screens of the municipal dealers and the investment bank say (`ui/families/capital-markets.json`; Stage 35, E10): their work, holdings and figures in words, and their orders as drafted. Pure, so that each is tested. */
import { capitalMarketsUi, deskKind, type ControlMode, type UnderwriterPolicy } from '@denovo/config';
import type { BreakEvenRow, IssueRoom, IssuesCounted, LaunchProposal, MonthAhead, MonthRef, UnderwritingMonth, UnderwritingOffer, UnderwritingTeam, UnderwritingView } from '@denovo/sim';
import { formatMoney, formatPercent } from '@denovo/ui';
import { why } from '../../../business-words';
import { monthNameAt, share, termText } from '../../../figures';
import { askedIn } from '../../../game-months';
import type { FamilyFigure } from '../FamilyFigures';
import { distanceShort } from '../health-words';

const words = capitalMarketsUi;
/** Cents, written short. */
export const short = (cents: number): string => formatMoney(cents / 100);
const count = (value: number): string => value.toLocaleString('en-US', { maximumFractionDigits: 1 });
/** A fee as a part of the size of the work: "0.60%". */
export const feeRate = (value: number): string => formatPercent(value, { kind: 'ratio', decimals: 2 });

/** A client keeps the number the change list calls it by: it has no other name. */
export const clientName = (line: string, issuer: number): string => words.clients[deskKind(line)].replace('{number}', askedIn(issuer));
type Asked = Pick<UnderwritingOffer, 'kind' | 'security' | 'months'>;
/** What a client asks for, with how long it runs: "Revenue bonds, 10 years". */
export function workText({ kind, security, months }: Asked): string {
  const name = words.kinds[kind === 'placement' ? 'placement' : security];
  return months === 0 ? name : `${name}, ${kind === 'advice' ? `about ${termText(months)}` : termText(months)}`;
}
/** What to expect of it in the market of the last close. */
export const likelyText = ({ kind, likely }: Pick<UnderwritingOffer, 'kind' | 'likely'>): string =>
  kind === 'advice' ? `${share(likely)} chance that it closes` : kind === 'placement' ? (likely > 0 ? `Investors would lend about ${share(likely)}` : 'Investors would lend too little, and it is withdrawn') : `Investors would take about ${share(likely)} at once`;

type Close = NonNullable<NonNullable<MonthAhead['month']>['underwriting']>;
export type Ahead = Pick<Close, 'deals' | 'refusals' | 'sales' | 'evidence'>;
/** The desk's close in the coming month, as `monthAhead` plays it. */
export const closeOf = (ahead: MonthAhead | null): Ahead | null => ahead?.month?.underwriting ?? null;
/** Reasons an issue over the share of its signer's capital is left for: the player's bounds are asked first. */
const OVER = new Set(['Over the largest commitment', 'Over the inventory limit', 'Capital limit for one issue']);
/** What the coming month would make of a piece of work: signed and by whom, or why not. */
export function verdictOf({ issuer, buys }: Pick<UnderwritingOffer, 'issuer' | 'buys'>, ahead: Ahead, { issue, company }: Pick<UnderwritingView['limits'], 'issue' | 'company'>): { readonly says: string; readonly signed: boolean } {
  const deal = ahead.deals.find((one) => one.mandate.issuer === issuer);
  if (deal) return { says: words.verdicts[deal.by], signed: true };
  const refusal = ahead.refusals.find((one) => one.issuer === issuer);
  // What no bound of the player's would let through is told by what does hold it.
  if (refusal && buys > issue && OVER.has(refusal.reason)) return { says: words.verdicts[company ? 'company' : 'bank'].replace('{issue}', short(issue)), signed: false };
  return { says: refusal ? `Left. ${why(refusal.reason)}` : words.verdicts.nobody, signed: false };
}
/** What becomes of a holding in the coming month. */
export function soldText(issuer: number, ahead: Ahead): string {
  const sale = ahead.sales.find((one) => one.issuer === issuer);
  return sale ? words.verdicts[sale.all ? 'sold' : 'part'].replace('{amount}', short(sale.proceeds)) : '';
}

/** What has been chosen of the desk's terms and not signed. Figures are kept as typed. */
export interface TermsDraft {
  readonly mode?: ControlMode;
  readonly commitment?: string;
  readonly inventory?: string;
  readonly spread?: string;
  readonly utilization?: string;
  readonly revenue?: boolean;
  readonly equity?: boolean;
  readonly services?: boolean;
  readonly review?: boolean;
}
export const MOST = { amount: 1e14, spread: 0.05 } as const;
const amount = (text: string): number | null => {
  const value = Number(text.replace(/[\s,$]/g, ''));
  return text.trim() === '' || !Number.isFinite(value) || value < 0 || value * 100 > MOST.amount ? null : Math.round(value * 100);
};
const part = (text: string, most: number): number | null => {
  const value = Number(text.replace(/[\s%]/g, ''));
  return text.trim() === '' || !Number.isFinite(value) || value < 0 || value > most * 100 ? null : Math.round(value * 1e4) / 1e6;
};
type Problem = 'commitment' | 'inventory' | 'spread' | 'utilization';
/** What the draft would sign, and what is wrong with a figure. Given to another, the desk goes on with what is in force (26 §1). */
export function draftTerms(view: Pick<UnderwritingView, 'policy' | 'handed' | 'banking'>, draft: TermsDraft): { readonly policy: UnderwriterPolicy; readonly problems: Readonly<Partial<Record<Problem, string>>> } {
  const mode = draft.mode ?? view.policy.mode, base = mode === view.policy.mode ? view.policy : view.handed[mode], problems: Partial<Record<Problem, string>> = {};
  const read = (key: Problem, how: (text: string) => number | null, says: string): number => {
    const text = draft[key], value = text === undefined ? base[key] : how(text);
    if (value === null) problems[key] = says;
    return value ?? base[key];
  };
  const money = 'Enter an amount of $0 or more, and no more than $1 trillion.';
  const policy: UnderwriterPolicy = {
    ...base, mode, override: false,
    commitment: read('commitment', amount, money), inventory: read('inventory', amount, money),
    spread: read('spread', (text) => part(text, MOST.spread), `Enter a figure from 0% to ${String(MOST.spread * 100)}%.`), utilization: read('utilization', (text) => part(text, 1), 'Enter a figure from 0% to 100%.'),
    review: draft.review ?? base.review,
    ...(view.banking ? { equity: draft.equity ?? base.equity ?? false, services: draft.services ?? base.services ?? false } : { revenue: draft.revenue ?? base.revenue }),
  };
  return { policy, problems };
}
/** What to know of terms before they are signed: a rule that signs nothing, bounds at odds, a desk that would be stopped. */
export function termsNotes({ mode, commitment, inventory, services, review, utilization }: UnderwriterPolicy): { readonly says: string; readonly bad: boolean }[] {
  const rule = mode !== 'manual', { notes } = words, none = commitment === 0 || inventory === 0;
  return [
    ...(!review && mode !== 'delegated' ? [{ says: notes.unreviewed, bad: true }] : []),
    ...(utilization === 0 ? [{ says: notes.full, bad: true }] : []),
    ...(rule && none && !services ? [{ says: notes.idle, bad: false }] : rule && !none && inventory < commitment ? [{ says: notes.smaller, bad: false }] : []),
  ];
}
/** The desk's terms with its rule held for one month: a review is still made, or the desk would be stopped. */
export const heldFor = (policy: UnderwriterPolicy): UnderwriterPolicy => ({ ...policy, review: true, override: true });

/** How busy clients were as they asked for the coming month. */
export function marketText(market: number): string {
  const { bands: [low, high] } = words.market;
  return words.market[market < low ? 'dry' : market > high ? 'booming' : 'usual'].replace('{percent}', share(market));
}

const over = (top: number, bottom: number): number | null => (bottom > 0 ? top / bottom : null);
const add = (rows: readonly UnderwritingMonth[], f: (row: UnderwritingMonth) => number): number => rows.reduce((sum, row) => sum + f(row), 0);
/** The desk's figures over its last month and its last twelve, each with how it is reckoned. */
export function figureRows(months: readonly UnderwritingMonth[], total: number): FamilyFigure[] {
  const last = months.slice(-1), year = months.slice(-12), [now] = last;
  if (!now) return [];
  const { figures } = words;
  const row = (id: keyof typeof figures, text: (rows: readonly UnderwritingMonth[]) => string, from?: string, sum = false): FamilyFigure => ({ id, name: figures[id].name, how: figures[id].how, last: text(last), year: text(year), ...(from ? { from } : {}), ...(sum ? { sum } : {}) });
  const ratio = (top: (m: UnderwritingMonth) => number, bottom: (m: UnderwritingMonth) => number, none: string, write = (value: number) => share(value)) => (rows: readonly UnderwritingMonth[]) => {
    const value = over(add(rows, top), add(rows, bottom));
    return value === null ? none : write(value);
  };
  const work = (m: UnderwritingMonth) => m.bought + m.placed + m.companies, money = (f: (m: UnderwritingMonth) => number) => (rows: readonly UnderwritingMonth[]) => short(add(rows, f));
  return [
    row('signed', (rows) => `${count(add(rows, (m) => m.signed))} of ${count(add(rows, (m) => m.asked ?? 0))}`),
    row('taken', ratio((m) => m.sold, (m) => m.bought, 'Nothing bought'), now.bought > 0 ? `${short(now.sold)} of ${short(now.bought)}.` : undefined),
    row('rate', ratio((m) => m.fees, work, 'No work closed', feeRate), work(now) > 0 ? `${short(now.fees)} on ${short(work(now))}.` : undefined),
    row('use', ratio((m) => m.inHand, (m) => m.places, 'No team'), now.places > 0 ? `${count(now.inHand)} in hand, and room for ${count(now.places)}.` : undefined),
    row('fees', money((m) => m.fees)), row('trading', money((m) => m.trading)), row('office', money((m) => -m.office)), row('work', money((m) => -m.work)), row('result', money((m) => m.result), undefined, true),
    { ...row('held', () => short(now.held)), year: `${short(add(year, (m) => m.held) / year.length)} on average`, from: total > 0 ? `${share(now.held / total)} of the ${short(total)} it may hold at most.` : undefined },
  ];
}
/** How far it has to go to cover its costs, where the engine has an answer. */
export function breakEvenText(row: BreakEvenRow | undefined): string | null {
  if (!row) return null;
  const { says, unit } = distanceShort(row);
  return unit ? `${says}, in ${unit.replace(/^./, (first) => first.toLowerCase())}` : says;
}

/** One limit of the desk: what it allows, and what the order drafted takes of it. */
export interface LimitRow {
  readonly name: string;
  readonly most: string;
  readonly takes: string;
  readonly over: boolean;
}
export function limitRows(view: Pick<UnderwritingView, 'limits' | 'netCapital' | 'offers'>, chosen: readonly number[], ahead: Ahead | null): LimitRow[] {
  const picked = view.offers.filter((one) => chosen.includes(one.issuer)), buys = picked.reduce((sum, one) => sum + one.buys, 0), largest = Math.max(0, ...picked.map((one) => one.buys));
  const { issue, total, held } = view.limits, free = ahead && !ahead.evidence.reason ? ahead.evidence : null;
  return [
    ...(free ? [{ name: 'Pieces of work the team has room for', most: count(free.slots), takes: count(picked.length), over: picked.length > free.slots }] : []),
    { name: 'One issue', most: short(issue), takes: short(largest), over: largest > issue },
    { name: 'All it holds and signs for', most: short(total), takes: short(held + buys), over: held + buys > total },
    // The cash is looked at only where something is to be signed.
    ...(free && picked.length > 0 ? [{ name: 'Cash free after its month’s costs', most: short(free.cash), takes: short(buys), over: buys > free.cash }] : []),
    ...(view.netCapital ? [{ name: 'Net capital over the least it must keep', most: short(view.netCapital.excess), takes: '', over: view.netCapital.excess < 0 }] : []),
  ];
}
/** The chosen work as one sentence: what it buys and what investors would leave of it. */
export function chosenText(offers: readonly UnderwritingOffer[]): string {
  if (offers.length === 0) return 'Nothing is chosen.';
  const buys = offers.reduce((sum, one) => sum + one.buys, 0), left = offers.reduce((sum, one) => sum + one.buys * (1 - one.likely), 0), fees = offers.reduce((sum, one) => sum + one.fee, 0), costs = offers.reduce((sum, one) => sum + one.costs, 0);
  const pieces = `${count(offers.length)} ${offers.length === 1 ? 'piece' : 'pieces'} of work chosen, for ${short(fees)} of fees at most and ${short(costs)} of costs.`;
  return buys > 0 ? `${pieces} The desk buys ${short(buys)}, and in the market of the last close investors would leave it about ${short(left)}.` : `${pieces} The desk buys nothing.`;
}

/** Of a launch: what the capital it opens on carries beside the issues clients bring, a sentence each. `held`: what keeps its owner from putting in more. */
export function issueTexts(room: IssueRoom, bankShare: number, held: LaunchProposal['held']): string[] {
  const { issues } = words, { fits, other } = room, put = (says: string) => says
    .replace('{least}', short(room.least)).replace('{most}', short(room.most)).replace('{usual}', short(room.usual)).replace('{capital}', short(room.capital)).replace('{carries}', short(room.carries)).replace('{needs}', short(room.needs))
    .replace('{share}', share(bankShare)).replace('{fits}', count(Math.max(1, Math.floor(fits * 100))));
  const enough = put(issues[fits <= 0 ? 'none' : fits >= 1 ? 'all' : 'some']);
  return [
    `${put(issues.clients)}${bankShare < 1 ? ` ${put(issues.part)}` : ''}`,
    `${put(issues[room.company ? 'company' : 'bank'])}, ${enough}`,
    ...(room.carries < room.usual ? [`${put(issues.needs)}${held ? ` ${issues[held.by].replace('{most}', short(held.most))}` : ''}`] : []),
    ...(other ? [issues.other] : []),
  ];
}

/** What the figures of when such a desk pays are counted in, and whether its capital lets it take that. */
export function countedText({ least, most, share: part, carries, company, other }: IssuesCounted): string {
  const { counted } = words, put = (says: string) => says.replace('{least}', short(least)).replace('{most}', short(most)).replace('{share}', share(part)).replace('{carries}', short(carries));
  const lacks = other ? (carries < least ? 'other' : carries < most ? 'part' : null) : carries < least ? (company ? 'company' : 'bank') : null;
  return put([counted[other ? 'mix' : part < 1 ? 'share' : 'each'], ...(lacks ? [counted[lacks]] : [])].join(' '));
}

/** What the people of a launch cost and can do, a sentence each. `signer`: whether a company signs, on its own capital, or the bank. */
export function teamTexts(line: string, team: UnderwritingTeam, bankers: number, partner: boolean, company: boolean): string[] {
  const { launch } = words, people = `${count(team.people)} people`;
  const says = (partner ? launch.partnerPeople : launch.people).replace('{people}', people).replace('{bankers}', bankers === 1 ? 'one banker' : `${count(bankers)} bankers`).replace('{payroll}', short(team.payroll));
  const limits = (company ? launch.limits : launch.bank).replace('{issue}', share(team.issue)).replace('{total}', share(team.total));
  return [says, launch.running.replace('{running}', short(team.running)), launch.places[deskKind(line)].replace('{places}', count(team.places)), limits, launch.bounds];
}
/** Its people, by what they do. */
export function peopleTexts({ team, joins }: Pick<UnderwritingView, 'team' | 'joins'>, now: MonthRef): string {
  const { directors, associates, analysts } = team, named = [[directors, 'managing director'], [associates, 'associate'], [analysts, 'analyst']] as const;
  const there = named.filter(([many]) => many > 0).map(([many, what]) => `${count(many)} ${what}${many === 1 ? '' : 's'}`);
  if (there.length > 0) return `${there.join(', ')}.`;
  return joins !== null && joins >= now.period ? `They start in ${monthNameAt(now, joins)}.` : 'Nobody works there.';
}
