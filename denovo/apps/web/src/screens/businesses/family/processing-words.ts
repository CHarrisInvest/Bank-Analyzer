/** What the screens of processing for other banks say (`ui/families/processing.json`; Stage 35, E12), and the orders their drafts come to. Pure, so that each is tested. */
import { bankConfig, PROCESSING_FIGURES, PROCESSING_VOLUME, processingUi, type ControlMode, type ServicesPolicy } from '@denovo/config';
import type { MonthAhead, MonthRef, ProcessingClient, ProcessingMonth, ProcessingRequest, ProcessingTeam, ProcessingView } from '@denovo/sim';
import { monthNameAt, readWhole, share, termText } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import type { FamilyFigure } from '../FamilyFigures';
import { dollars } from '../words';
import { headsText, short } from './clients-words';
import { fill, type Drafted } from './lending-words';

const words = processingUi;
export const clientName = (client: number): string => fill(words.requests.client, { number: String(client) });
export const countText = (count: number): string => (Math.round(count) || 0).toLocaleString('en-US');
/** Cents of a price that is told to the hundredth of a dollar. */
export const priceText = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

/** The contract a bank asks for, line by line. */
export function requestTexts({ paper: p, months, conversion }: ProcessingRequest): string[] {
  const { requests: say } = words;
  return [
    `${fill(say.price, { price: priceText(p.price) })}, ${fill(say.least, { minimum: dollars(p.minimum) })}`, fill(say.term, { term: termText(p.term), notice: headsText(p.notice, 'month') }),
    fill(say.deposit, { deposit: dollars(p.deposit) }), fill(say.convert, { conversion: dollars(conversion), months: headsText(months, 'month') }),
  ];
}
export function clientText(one: ProcessingClient, now: MonthRef): { readonly says: string; readonly bad: boolean } {
  const { clients: say } = words, month = (period: number | null | undefined) => monthNameAt(now, period ?? now.period);
  if (one.stands === 'converting') return { says: fill(say.converting, { left: headsText(one.left, 'month'), slips: one.slips > 0 ? fill(say.slips, { slips: headsText(one.slips, 'month') }) : '' }), bad: false };
  if (one.stands === 'leaving' && one.leaves) return { says: fill(say.leaving, { month: month(one.leaves.month), cause: words.causes[one.leaves.cause] }), bad: true };
  if (one.stands === 'gone') return { says: fill(say.gone, { month: month(one.leaves?.month) }), bad: true };
  return { says: fill(say.live, { month: month(one.live), term: month(one.term) }), bad: false };
}

/* ---- drafts and the one order they make ---- */

export interface TermsDraft {
  readonly mode?: ControlMode;
  readonly people?: string;
  readonly most?: string;
  readonly steps?: string;
}
const MOST = { people: 500, most: 500, steps: 100 } as const;
/** What the draft would sign, and what is wrong with a figure. Given to another, the desk goes on with what is in force (26 §1). */
export function draftTerms(view: Pick<ProcessingView, 'policy' | 'handed'>, draft: TermsDraft): Drafted<ServicesPolicy> {
  const mode = draft.mode ?? view.policy.mode, base = mode === view.policy.mode ? view.policy : view.handed[mode], problems: Record<string, string> = {};
  const read = (key: 'people' | 'most' | 'steps'): number => {
    const text = draft[key], typed = text === undefined ? base[key] : readWhole(text), value = typed !== null && typed <= MOST[key] ? typed : null;
    if (value === null) problems[key] = `Enter a whole number from 0 to ${String(MOST[key])}.`;
    return value ?? base[key];
  };
  const policy: ServicesPolicy = { mode, people: read('people'), most: read('most'), steps: read('steps') };
  return { policy, problems, changed: (Object.keys(policy) as (keyof ServicesPolicy)[]).some((key) => policy[key] !== view.policy[key]) };
}
/** All that is drafted for the month: the desk takes one order, and one order holds each of these. */
export interface OrderDraft {
  readonly signs: readonly number[];
  readonly step: boolean;
  readonly stops: readonly number[];
  readonly terms: TermsDraft;
}
export const NOTHING: OrderDraft = { signs: [], step: false, stops: [], terms: {} };
export function orderOf(view: Pick<ProcessingView, 'id' | 'policy' | 'handed' | 'requests'>, draft: OrderDraft): { readonly order: UndatedOrders | null; readonly problem: string | null; readonly holds: string | null } {
  const { policy, problems, changed } = draftTerms(view, draft.terms), signs = view.requests.filter((one) => draft.signs.includes(one.paper.client)).map((one) => one.paper), problem = Object.values(problems)[0] ?? null, { holds } = words;
  const parts = {
    ...(changed && !problem ? { policy } : {}), ...(signs.length > 0 ? { signs } : {}), ...(draft.step ? { step: true as const } : {}), ...(draft.stops.length > 0 ? { stop: [...draft.stops] } : {}),
  };
  if (Object.keys(parts).length === 0) return { order: null, problem, holds: null };
  const list = [
    ...(signs.length > 0 ? [signs.length === 1 ? holds.sign : fill(holds.signs, { count: String(signs.length) })] : []), ...(draft.step ? [holds.step] : []),
    ...(draft.stops.length > 0 ? [draft.stops.length === 1 ? holds.stop : fill(holds.stops, { count: String(draft.stops.length) })] : []), ...(changed && !problem ? [holds.terms] : []),
  ].map((text, i) => (i === 0 ? text : text.replace(/^./, (first) => first.toLowerCase())));
  return { order: { dataServices: { id: view.id, ...parts } }, problem, holds: `This order holds: ${list.join(', ')}.` };
}
export function termsNotes({ mode, people, most, steps }: ServicesPolicy, { team, platform }: Pick<ProcessingView, 'team' | 'platform'>): { readonly says: string; readonly bad: boolean }[] {
  const { notes } = words;
  if (mode === 'manual') return people < team.needs ? [{ says: notes.fewer, bad: true }] : [];
  if (most < team.needs) return [{ says: notes.fewer, bad: true }];
  return most <= team.people && steps <= platform.steps + platform.building.length ? [{ says: notes.idle, bad: false }] : [];
}
/** Contracts chosen that call for more people than its terms let it have, said before they are signed: while they are brought over, or once they are served. */
export function signingText({ team, platform }: Pick<ProcessingView, 'team' | 'platform'>, { mode, people, most }: ServicesPolicy, chosen: readonly ProcessingRequest[]): string | null {
  const { convert, people: each } = bankConfig.dataServices, has = mode === 'manual' ? people : most;
  const needs = Math.max(team.needs + chosen.length * convert.people, Math.ceil((platform.spoken + chosen.reduce((n, one) => n + one.paper.accounts, 0)) / each.accounts));
  return chosen.length > 0 && has < needs ? fill(words.notes.signing, { needs: headsText(needs, 'person', 'people'), people: headsText(has, 'person', 'people') }) : null;
}
export interface Told {
  readonly says: string;
  readonly bad: boolean;
}
/** What the coming month would make of the order, or why the game would refuse it. */
export function aheadTexts(ahead: MonthAhead | null, view: Pick<ProcessingView, 'requests'>, draft: OrderDraft, changed: boolean, now: MonthRef, bar: (reason: string) => string): Told[] {
  if (!ahead) return [];
  if (ahead.why !== null) return [{ says: bar(ahead.why), bad: true }];
  const h = ahead.month?.dataServices, month = monthNameAt(now, now.period);
  if (!h || h.month !== now.period) return [];
  const cost = view.requests.filter((one) => h.signs.some((x) => x.client === one.paper.client)).reduce((n, one) => n + one.conversion, 0);
  return [
    ...(draft.signs.length > 0 ? [{ says: fill(words.ahead.signs, { month, accounts: countText(h.signs.reduce((n, x) => n + x.accounts, 0)), cost: dollars(cost) }), bad: false }] : []),
    ...(draft.step ? [{ says: fill(words.ahead.step, { month }), bad: !h.ordered }] : []), ...(changed ? [{ says: fill(words.ahead.terms, { month, people: headsText(h.target, 'person', 'people') }), bad: false }] : []),
  ];
}

/* ---- its months ---- */

const add = (rows: readonly ProcessingMonth[], f: (row: ProcessingMonth) => number): number => rows.reduce((sum, row) => sum + f(row), 0);
type Reads = Record<Exclude<(typeof PROCESSING_FIGURES)[number], 'each'>, (m: ProcessingMonth) => number>;
const READS: Reads = {
  clients: (m) => m.clients, pay: (m) => -m.record.costs.payroll - m.record.costs.severance, platform: (m) => -m.record.costs.platform, service: (m) => -m.record.costs.service, convert: (m) => -m.record.costs.conversion,
  once: (m) => -m.record.costs.repair - m.record.costs.setup - m.record.costs.termination, lost: (m) => -m.record.lost, charge: (m) => -m.charge, result: (m) => m.result,
};
/** What clients pay stands apart from the bank's charge, in all and for an account (12 §3): the charge is a cost here, and the bank's income. */
export function figureRows(months: readonly ProcessingMonth[]): FamilyFigure[] {
  const year = months.slice(-12), last = year.slice(-1);
  if (last.length === 0) return [];
  const each = (rows: readonly ProcessingMonth[]) => { const served = add(rows, (m) => m.record.served); return served > 0 ? priceText(add(rows, (m) => m.record.gross - m.record.credit) / served) : 'Nobody served'; };
  return PROCESSING_FIGURES.flatMap((key): FamilyFigure[] => {
    if (key === 'each') return [{ id: key, ...words.figures.each, last: each(last), year: each(year) }];
    const [one, all] = [add(last, READS[key]), add(year, READS[key])];
    return ['clients', 'pay', 'charge', 'result'].includes(key) || Math.round(one / 100) !== 0 || Math.round(all / 100) !== 0 ? [{ id: key, ...words.figures[key], last: short(one || 0), year: short(all || 0), ...(key === 'result' ? { sum: true } : {}) }] : [];
  });
}
export function volumeRows(months: readonly ProcessingMonth[]): FamilyFigure[] {
  const year = months.slice(-12), now = year.at(-1), [first] = year;
  if (!first || !now) return [];
  const flows = { arrived: (m: ProcessingMonth) => m.record.volume.arrived, grown: (m: ProcessingMonth) => m.record.volume.grown, departed: (m: ProcessingMonth) => -m.record.volume.departed, waited: (m: ProcessingMonth) => m.record.queue };
  const write = (n: number) => (Math.round(n) < 0 ? `−${countText(-n)}` : countText(n));
  return PROCESSING_VOLUME.flatMap((key) => {
    const [one, all] = key === 'opening' ? [now.record.volume.opening, first.record.volume.opening] : key === 'ending' ? [now.record.accounts, now.record.accounts] : [flows[key](now), add(year, flows[key])];
    return key === 'opening' || key === 'ending' || one !== 0 || all !== 0 ? [{ id: key, ...words.volume[key], last: write(one), year: write(all), ...(key === 'ending' ? { sum: true } : {}) }] : [];
  });
}

/* ---- the bank's charge ---- */

export interface PriceRow {
  readonly name: string;
  readonly how: string;
  readonly amount: string;
  readonly sum: boolean;
}
/** The three prices a person's month is held to, the most the agreement allows, what is billed, and the charge. */
export function chargeRows({ affiliate: a }: Pick<ProcessingView, 'affiliate'>): PriceRow[] {
  const { charge: say } = words, row = (key: 'market' | 'raised' | 'cost' | 'most' | 'billed' | 'platform' | 'total', cents: number, sum = false): PriceRow => ({ name: say[key].name, how: fill(say[key].how, { lent: a.lent.toLocaleString('en-US', { maximumFractionDigits: 1 }), agreed: String(a.agreed) }), amount: dollars(cents), sum });
  return [row('market', a.market), row('raised', a.raised), row('cost', a.cost), row('most', a.most), row('billed', a.billed, true), row('platform', a.platform), row('total', a.charge, true)];
}
export const chargeNotes = ({ affiliate: a, owes }: Pick<ProcessingView, 'affiliate' | 'owes'>): string[] => [
  ...(owes > 0 ? [words.charge.lends] : []), ...(a.owed > 0 ? [fill(words.charge.owed, { amount: dollars(a.owed) })] : []), ...(a.takenBack > 0 ? [fill(words.charge.taken, { amount: dollars(a.takenBack) })] : []),
];

/** What its people leave undone by the terms it has: played on, and not guessed. */
export function shortTexts({ short }: Pick<ProcessingView, 'short'>, now: MonthRef): string[] {
  if (!short) return [];
  const { stuck, waits, served, people, needs } = short, { notes } = words, with_ = headsText(people, 'person', 'people');
  return [
    ...(stuck > 0 ? [fill(notes.stuck, { people: with_, clients: headsText(stuck, 'client') })] : []), ...(waits ? [fill(notes.waits, { people: with_, accounts: countText(waits.accounts), month: monthNameAt(now, waits.month) })] : []),
    ...(served !== null ? [fill(notes.enough, { needs: String(needs), month: monthNameAt(now, served) })] : []),
  ];
}
/** What stands in its way or came to nothing, a sentence each. */
export const noteTexts = ({ dropped, stopped, short }: Pick<ProcessingView, 'dropped' | 'stopped' | 'short'>, now: MonthRef): string[] => [
  ...(dropped > 0 ? [fill(words.notes.dropped, { count: dropped === 1 ? 'one contract' : `${String(dropped)} contracts` })] : []), ...(stopped ? [words.notes.stopped] : []), ...shortTexts({ short }, now),
];
export function roomText({ building }: ProcessingView['platform'], now: MonthRef): string {
  const due = building[0];
  return `${words.platform.room.how}${due === undefined ? '' : ` ${fill(building.length === 1 ? words.platform.step : words.platform.building, { count: String(building.length), month: monthNameAt(now, Math.max(due, now.period)) })}`}`;
}
export const peopleText = ({ needs, joining }: ProcessingView['team'], now: MonthRef): string =>
  [fill(words.platform.people.how, { needs: headsText(needs, 'person', 'people') }), ...joining.map((one) => fill(words.platform.joining, { people: String(one.people), month: monthNameAt(now, one.month) }))].join(' ');
export const outageText = (outage: ProcessingView['outage']): string => (outage ? fill(words.platform.outage.how, { hours: String(outage.hours), credit: dollars(outage.credit), repair: dollars(outage.repair) }) : words.platform.calm);
export const stepText = ({ size, setup, monthly, lag }: ProcessingView['platform'], now: MonthRef): string => fill(words.orders.room.says, { accounts: countText(size), setup: dollars(setup), monthly: dollars(monthly), month: monthNameAt(now, now.period + lag) });
export const largestText = (largest: ProcessingView['largest']): string => (largest ? `${clientName(largest.client)}, ${share(largest.share)}` : words.clients.nobody);
/** Of a company that serves nobody now: before its first client, and after its last. */
export const nobodyText = ({ winding, months }: Pick<ProcessingView, 'winding' | 'months'>): string => (winding || months.some((m) => m.record.served > 0) ? words.clients.over : words.clients.none);
/** What the people of a launch cost and can do, a sentence each. */
export function teamTexts(team: ProcessingTeam): string[] {
  const { launch } = words, put = (text: string) => fill(text, { people: headsText(team.people, 'person', 'people'), payroll: short(team.payroll), platform: short(team.platform), step: short(team.step), room: countText(team.room), each: countText(team.each), charge: short(team.charge) });
  return [launch.people, launch.platform, launch.capacity, launch.charge, launch.wait].map(put);
}
