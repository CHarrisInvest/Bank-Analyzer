/** What the screens of treasury management and the safe boxes say (`ui/families/treasury.json`; Stage 35, E1): the price list, the terms and boxes as drafted, and the figures. Pure, so that each is tested. */
import { bankConfig, treasuryUi, type BoxTerms, type TreasuryTerms } from '@denovo/config';
import type { BoxOffice, MonthRef, TreasuryMonth, TreasuryServiceRow, TreasuryView } from '@denovo/sim';
import { formatMoney, formatMoneyFull } from '@denovo/ui';
import { monthShortAt, share } from '../../../figures';
import type { FamilyFigure } from '../FamilyFigures';

const words = treasuryUi, { treasury } = bankConfig;
export const short = (cents: number): string => formatMoney(cents / 100);
/** A price for one item: to the cent, or finer where a reduction makes it so. */
export const itemPrice = (cents: number): string => (Number.isInteger(Math.round(cents * 1e6) / 1e6) ? formatMoneyFull(cents / 100) : `$${(Math.round(cents * 10 + 1e-6) / 1000).toFixed(3)}`);
export const count = (value: number): string => (Math.abs(value) >= 10 ? Math.round(value) : Number(value.toFixed(1))).toLocaleString('en-US');

export type Price = Pick<TreasuryServiceRow, 'name' | 'price' | 'cost' | 'items' | 'hard' | 'last'>;
/** What a small customer pays for a service in a month, cents. */
export const monthly = ({ price, items }: Pick<Price, 'price' | 'items'>): number => price * items;
/** "200 payments, paid in money or with the credit on balances". */
export const usageText = ({ name, items, hard }: Pick<Price, 'name' | 'items' | 'hard'>): string => `${count(items)} ${items === 1 ? words.services[name].item.replace(' a month', '') : words.services[name].items}${hard ? ', paid in money' : ''}`;
export const lastText = ({ name, last }: Pick<Price, 'name' | 'last'>): string => (!last ? 'Not at work' : last.items === 0 ? 'Nothing' : `${count(last.items)} ${words.services[name].items}`);

/** What has been chosen of the terms and not signed. Figures are kept as typed. */
export interface ClientDraft {
  readonly middle?: string;
  readonly adoption?: string;
  readonly concession?: string;
  readonly fraction?: string;
  readonly spread?: string;
  readonly sweep?: TreasuryTerms['sweep'];
}
export type ClientFigure = 'middle' | 'adoption' | 'concession' | 'fraction' | 'spread';
/** What may be typed, in percent. No more customers take the services up than usually do: the game asks nothing for more. */
export const BOUNDS: Readonly<Record<ClientFigure, readonly [least: number, most: number]>> = { middle: [0, 100], adoption: [0, treasury.adoption * 100], concession: [0, 100], fraction: [0, 100], spread: [-10, 10] };
export const boundText = (field: ClientFigure): string => (field === 'adoption' ? `From 0% to ${String(BOUNDS.adoption[1])}%, what customers usually do.` : `From ${String(BOUNDS[field][0]).replace('-', '−')}% to ${String(BOUNDS[field][1])}%.`);
export const typed = (value: number): string => String(Math.round(value * 1e6) / 1e4);
export function draftTerms(set: TreasuryTerms, draft: ClientDraft): { readonly terms: TreasuryTerms; readonly problems: Readonly<Partial<Record<ClientFigure, string>>> } {
  const problems: Partial<Record<ClientFigure, string>> = {};
  const read = (field: ClientFigure): number => {
    const text = draft[field];
    if (text === undefined) return set[field];
    const value = Number(text.replace(/[\s%]/g, '').replace('−', '-')), [least, most] = BOUNDS[field];
    if (text.trim() !== '' && value >= least && value <= most) return Math.round(value * 1e4) / 1e6;
    problems[field] = `Enter a figure ${boundText(field).replace(/^./, (first) => first.toLowerCase())}`;
    return set[field];
  };
  const sweep = draft.sweep ?? set.sweep;
  return { terms: { middle: read('middle'), adoption: read('adoption'), concession: read('concession'), spread: read('spread'), sweep, fraction: sweep === 'none' ? 0 : read('fraction') }, problems };
}
/** Of terms drafted: what to know before they are signed. */
export function termsNotes({ sweep, fraction, adoption }: TreasuryTerms): string[] {
  return [...(sweep !== 'none' && fraction === 0 ? ['With no part of the balance swept, the service bills nothing.'] : []), ...(adoption === 0 ? ['With nobody taking the services up, the desk earns no fees.'] : [])];
}
/** Whether a rule kept the last month closer than the terms are set. */
export const heldBack = ({ terms, ran, automatic }: Pick<TreasuryView, 'terms' | 'ran' | 'automatic'>): boolean => automatic && ran !== null && (ran.fraction < terms.fraction || ran.concession < terms.concession) && ran.sweep === terms.sweep;

/** What handing these customers over usually costs, cents: the least the form takes. */
export const usualHandover = (customers: number): number => Math.ceil(customers) * words.handover.each;
/** A sum as typed, in cents, or what is wrong with it. */
export function readSum(text: string | null, usual: number): { readonly cents: number; readonly problem?: string } {
  const cents = text === null ? usual : text.trim() === '' ? NaN : Math.round(Number(text.replace(/[\s,$]/g, '')) * 100);
  return cents >= usual && cents <= 1e13 ? { cents } : { cents: usual, problem: `Enter ${formatMoneyFull(usual / 100, { cents: false })} or more, what it usually costs.` };
}

const add = (rows: readonly TreasuryMonth[], f: (row: TreasuryMonth) => number): number => rows.reduce((sum, row) => sum + f(row), 0);
export const costsOf = (m: TreasuryMonth): number => m.partner + m.payroll + m.payout + m.running + m.interest;
export function figureRows(months: readonly TreasuryMonth[]): FamilyFigure[] {
  const now = months.at(-1), year = months.slice(-12), before = months.at(-13) ?? months[0];
  if (!now || !before) return [];
  const row = (id: keyof typeof words.figures, last: string, all: string, from?: string): FamilyFigure => ({ id, name: words.figures[id].name, how: words.figures[id].how, last, year: all, ...(from ? { from } : {}), ...(id === 'result' ? { sum: true } : {}) });
  const money = (id: keyof typeof words.figures, f: (m: TreasuryMonth) => number, from?: string) => row(id, short(f(now)), short(add(year, f)), from), standing = (id: 'balances' | 'swept', f: (m: TreasuryMonth) => number) => row(id, short(f(now)), `${short(add(year, f) / year.length)} on average`);
  return [
    row('customers', count(now.customers), `${count(add(year, (m) => m.won))} won, ${count(add(year, (m) => m.lost))} lost`, `${count(now.won)} won and ${count(now.lost)} lost in the month${now.waiting > 0 ? `, and ${count(now.waiting)} waiting to be served` : ''}.`),
    row('paying', count(now.paying), `${count(add(year, (m) => m.paying) / year.length)} on average`, now.customers > 0 ? `${share(Math.min(1, now.paying / now.customers))} of its customers.` : undefined),
    money('fees', (m) => m.fees, now.paying > 0 ? `${short(now.fees / now.paying)} for each customer who pays by the item.` : undefined),
    money('offset', (m) => m.offset), money('concession', (m) => m.concession), money('partner', (m) => -m.partner), money('people', (m) => -(m.payroll + m.payout), now.payout > 0 ? `${short(now.payout)} of it is their part of the fees.` : undefined),
    money('running', (m) => -m.running), money('interest', (m) => -m.interest), money('result', (m) => m.fees - costsOf(m)), standing('balances', (m) => m.balances), standing('swept', (m) => m.repo + m.fund),
  ];
}

export interface BoxDraft {
  readonly capacity?: string;
  readonly rent?: string;
  readonly mode?: BoxTerms['mode'];
}
export const MOST_RENT = 100_000;
/** What a branch with no boxes yet is proposed: half of what a vault holds, at the usual rent, charged as set. */
const NEW_BOXES = { capacity: treasury.boxes.capacity / 2, rent: treasury.boxes.rent };
export function draftBoxes(row: Pick<BoxOffice, 'office' | 'terms'>, draft: BoxDraft): { readonly terms: BoxTerms; readonly problems: Readonly<{ capacity?: string; rent?: string }> } {
  const set = row.terms ?? { ...NEW_BOXES, office: row.office, mode: 'manual' as const }, problems: { capacity?: string; rent?: string } = {};
  const boxes = draft.capacity === undefined ? set.capacity : Number(draft.capacity.replace(/[\s,]/g, '')), least = row.terms ? 0 : 1, most = treasury.boxes.capacity;
  if (draft.capacity?.trim() === '' || !Number.isInteger(boxes) || boxes < least || boxes > most) problems.capacity = `Enter a whole number from ${String(least)} to ${String(most)}.`;
  const rent = draft.rent === undefined ? set.rent : Math.round(Number(draft.rent.replace(/[\s,$]/g, '')) * 100);
  if (draft.rent?.trim() === '' || !(rent >= 1 && rent <= MOST_RENT)) problems.rent = `Enter an amount from $0.01 to ${formatMoneyFull(MOST_RENT / 100, { cents: false })}.`;
  return { terms: { office: row.office, capacity: problems.capacity ? set.capacity : boxes, rent: problems.rent ? set.rent : rent, mode: draft.mode ?? set.mode }, problems };
}
/** What about a rent lets in time, and earns a month then, after its costs: the rule of thumb the game itself goes by. */
export function letInTime({ capacity, rent }: Pick<BoxTerms, 'capacity' | 'rent'>): { readonly boxes: number; readonly left: number } {
  const q = treasury.boxes, boxes = Math.round(capacity * Math.min(1, (q.utilization * q.rent) / rent));
  return { boxes, left: boxes * (rent - q.perBox) - capacity * q.space };
}
export const boxesText = ({ months, occupied, terms }: BoxOffice, now: MonthRef): string => {
  const last = months.at(-1);
  return !terms ? 'None' : !last ? `${String(terms.capacity)} from the coming month` : `${String(occupied)} of ${String(terms.capacity)} let in ${monthShortAt(now, last.month)}`;
};
