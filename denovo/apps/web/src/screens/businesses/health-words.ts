/** What Businesses > Business health says of a line (`ui/business-health.json`): the management accounts' own figures, put beside each other and in words. */
import { businessCatalogUi, businessHealthUi } from '@denovo/config';
import type { BreakEvenRow, ChangePart, HealthRow, HealthView, MonthRef, PerformanceSpan, Volume } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { monthNameAt, termText } from '../../figures';
import { volumeText } from './catalog-words';
import { exact } from './performance-words';

const words = businessHealthUi;
export const healthPath = '/play/businesses/health';
export type HealthSpan = Extract<PerformanceSpan, keyof typeof words.spans>;
export type Sorting = keyof typeof words.sorts;
export type Sharing = HealthView['method'];

/** A change of money, with its sign. */
export const moved = (cents: number): string => formatMoney(cents / 100, { signed: true });
export const movedExact = (cents: number): string => (cents > 0 ? `+${exact(cents)}` : exact(cents));

export type Reading = keyof typeof words.readings;
/** Whether a line pays its whole way, its own costs alone, or neither, by its income before tax and its share of the common costs. */
export const readingOf = (pretax: number, common: number): Exclude<Reading, 'none'> => (pretax >= 0 ? 'pays' : pretax + common >= 0 ? 'ownOnly' : 'loses');
const commonOf = ({ figures }: Pick<HealthRow, 'figures'>): number => figures.allocated + figures.overhead;
export const readingOfRow = (row: Pick<HealthRow, 'figures' | 'seen'>): Reading => (row.seen === 0 ? 'none' : readingOf(row.figures.pretax, commonOf(row)));
/** The sentence and the sums it stands on. */
export function readingText(row: Pick<HealthRow, 'figures' | 'seen'>): string {
  const { figures: f } = row, reading = readingOfRow(row);
  if (reading === 'none') return words.readings.none;
  const own = f.provision + f.direct;
  return `${words.readings[reading]} ${words.sums.replace('{revenue}', exact(f.revenue)).replace('{own}', exact(own)).replace('{left}', exact(f.revenue - own)).replace('{common}', exact(commonOf(row)))}`;
}
/** What the line would be with overhead shared this way, where that is not what it is with the other. */
export function flipText(row: Pick<HealthRow, 'figures' | 'either' | 'seen'>, from: Sharing, to: Sharing): string | null {
  // The common costs but for overhead are the same either way: what the two results differ by is overhead alone.
  const own = row.figures.pretax + commonOf(row), as = (way: Sharing) => readingOf(row.either[way], own - row.either[way]), would = as(to);
  return row.seen === 0 || would === as(from) || would === 'loses' ? null : words.flips[would];
}

const last = (row: HealthRow) => (row.kind === 'business' || row.kind === 'book' ? 0 : 1);
/** Lines of business and the books every bank has, in the order asked for; what belongs to no line stands under them. Those with nothing to compare come last. */
export function sorted<R extends HealthRow>(rows: readonly R[], by: Sorting): R[] {
  const value = (row: HealthRow) => (by === 'contribution' ? row.figures.pretax : (row.change?.pretax ?? -Infinity));
  return rows.filter((row) => row.kind !== 'shared').sort((a, b) => last(a) - last(b) || (value(b) === value(a) ? 0 : value(b) - value(a)));
}
export const isLine = (row: Pick<HealthRow, 'kind'>): boolean => row.kind === 'business' || row.kind === 'book';

const GROUP: Readonly<Record<ChangePart, keyof typeof words.groups>> = {
  balances: 'volume', work: 'volume', rate: 'price', fee: 'price', interest: 'rest', fees: 'rest', gains: 'rest', ftp: 'rest', provision: 'rest', direct: 'rest', allocated: 'rest', overhead: 'rest',
};
export const groupOf = (part: ChangePart): string => words.groups[GROUP[part]];
/** The months a result is set against, in words, or why there are none. */
export function againstText({ before, from, to }: Pick<HealthView, 'before' | 'from' | 'to'>, now: MonthRef): string {
  if (!before) return to === 0 ? words.change.first : words.change.noBefore;
  const span = (a: number, b: number) => (a === b ? monthNameAt(now, a) : `${monthNameAt(now, a)} to ${monthNameAt(now, b)}`);
  return `${span(from, to)}, against ${span(before.from, before.to)}.`;
}
/** What to know of a line that was not there in one of the two periods. */
export function cameOrWent({ seen, seenBefore, change }: Pick<HealthRow, 'seen' | 'seenBefore' | 'change'>): string | null {
  return change === null ? null : seen === 0 && seenBefore > 0 ? words.change.ended : seenBefore === 0 && seen > 0 ? words.change.began : null;
}

/** The unit a distance is told in: the count where the line has one, and the money where it is money itself. */
function leading(measure: NonNullable<BreakEvenRow['measure']>, volume: Volume): { readonly amount: string; readonly unit: string } {
  const said = businessCatalogUi.measures[measure], [first = ''] = volumeText(measure, volume);
  return { amount: first, unit: said?.count ?? said?.money ?? '' };
}
/** How far a business has to go, in a word or two and what it is counted in; what stands in its place where it has no such figure. */
export function distanceShort(row: BreakEvenRow | undefined): { readonly says: string; readonly unit: string | null } {
  if (!row) return { says: words.breakEven.book, unit: null };
  if (row.reached) return { says: words.breakEven.reached, unit: null };
  if (row.why !== null || row.measure === null || row.distance === null) return { says: words.why[row.why ?? 'unknown'].short, unit: null };
  const { amount, unit } = leading(row.measure, row.distance);
  return { says: words.breakEven.more.replace('{amount}', amount), unit };
}
/** Each volume of a row as its catalog counts it, by lines; what is said where there is none. */
export const volumeLines = (row: BreakEvenRow, volume: Volume | null, none: string): string[] => (row.measure === null || volume === null ? [none] : volumeText(row.measure, volume));
/** What a pace is taken from: a year's, or the average month of a line that is counted by the month. */
export const paceText = (row: BreakEvenRow): string | null => (row.over === null ? null : words.breakEven[row.measure === 'closings' ? 'average' : 'pace'].replace('{months}', row.over === 12 ? 'last 12 months' : row.over === 1 ? 'first month' : `first ${termText(row.over)}`));
