/** What the catalog says of a way into a line: its cost, its months and what it must reach, from the engine's figures in cents. */
import { businessCatalogUi, businessesUi } from '@denovo/config';
import { formatBps, formatMoney, formatPercent } from '@denovo/ui';
import type { CatalogLine, CatalogWay, LineCatalog, Volume, WayStudy } from '@denovo/sim';
import { stopOf, type Stop } from '../../business-words';
import { lineName, reviewName, type Business, type Line } from './words';

export const ROUTES = ['partner', 'build', 'liftout', 'buy'] as const;
export type Route = (typeof ROUTES)[number];
const words = businessCatalogUi;

export const money = (cents: number): string => formatMoney(cents / 100);
export const monthsText = (months: number): string => (months === 0 ? 'At once' : `${String(months)} ${months === 1 ? 'month' : 'months'}`);

/** The business the bank has in a line: the one at work or on its way, or none once it is refused, withdrawn or closed. */
export const standingIn = (cases: readonly Business[], line: string) => cases.findLast((c) => c.terms.line === line && !c.standing.finished && c.status !== 'refused' && c.status !== 'cancelled');

/** What stops a line, or a way into it, each thing once. */
export const stopsOf = (bars: readonly string[]): Stop[] => [...new Map(bars.map((bar) => stopOf(bar)).map((stop) => [stop.says, stop])).values()];
/** What stops one way and not the line as a whole: a purchase the board finds too large. */
export const stopsOfWay = (line: CatalogLine, way: CatalogWay): Stop[] => stopsOf(way.bars.filter((bar) => !line.bars.includes(bar)));

/** What the bank keeps of the income of a way. An agent card program is paid by what is spent. */
export function keepsText(line: string, way: CatalogWay): string {
  if (way.share === 1) return 'All of it';
  return line === 'agentCards' ? `${formatBps(way.share)} of card spending` : formatPercent(way.share, { kind: 'ratio', decimals: way.share < 0.01 ? 2 : 0 });
}
export const teamText = (way: CatalogWay): string => (way.mode === 'buy' ? 'The seller’s' : way.team === 0 ? 'The outside company’s' : way.team === 1 ? 'One to start' : `${String(way.team)} to start`);

/** Why a line has no such way. */
export const notOffered = (line: Pick<Line, 'id' | 'modes'>): { readonly mode: Route; readonly says: string }[] =>
  ROUTES.filter((mode) => !line.modes.includes(mode)).map((mode) => ({ mode, says: words.notOffered.find((one) => one.lines.includes(line.id) && one.modes.includes(mode))?.says ?? '' }));

/** What the volumes of a line are counted in: "home loans a month, and dollars of loans". */
export function measureText(measure: WayStudy['measure']): string {
  const { count, money: behind } = words.measures[measure] ?? {};
  return [count, behind ? `dollars ${behind}` : undefined].filter(Boolean).join(', and ');
}
/** A volume, each part of it that has words. */
export function volumeText(measure: WayStudy['measure'], volume: Volume): string[] {
  const said = words.measures[measure];
  const parts = [said?.count && volume.count !== null ? volume.count.toLocaleString('en-US') : null, said?.money && volume.cents !== null ? money(volume.cents) : null];
  return parts.filter((part) => part !== null);
}

/** What is said where no volume the people on the terms can serve covers their cost. */
export const NEVER = 'At no size it can reach';

/** The advised size beside the bank's own. It locks nothing, whichever it is. */
export function sizeText(line: string, view: Pick<LineCatalog, 'assets'>): { readonly says: string; readonly stands: string; readonly below: boolean } {
  const advice = words.advice[line] ?? { says: 'Any size.' };
  if (advice.assets === undefined) return { says: advice.says, stands: 'This is advice. It locks nothing.', below: false };
  const below = view.assets < advice.assets;
  return { says: advice.says, below, stands: `The bank has ${money(view.assets)} of assets${below ? ', which is less. It may still go ahead: the advice locks nothing.' : ', which is enough. The advice locks nothing either way.'}` };
}

/** Each review a launch waits for, the slowest last. The ways of a line ask for the same ones. */
export const reviewsOf = (line: CatalogLine): { readonly what: string; readonly months: number; readonly cost: number }[] =>
  [...new Map(line.ways.flatMap((way) => way.reviews).map((review) => [review.kind, review])).values()]
    .sort((a, b) => a.months - b.months)
    .map((review) => ({ what: reviewName(line.id, review.kind), months: review.months, cost: review.cost }));
const PERMITS = ['license', 'finra', 'powers', 'gse', 'ginnie', 'usda', 'servicer', 'governmentServicer'];
/** The licenses, registrations and outside approvals among them. */
export const permitsOf = (line: CatalogLine): string[] => [...new Set(line.ways.flatMap((way) => way.reviews).filter((review) => PERMITS.includes(review.kind)).map((review) => reviewName(line.id, review.kind)))];

export interface Filters {
  readonly family: string;
  readonly owner: string;
  readonly openOnly: boolean;
}
export const ALL = 'all';
export const NO_FILTERS: Filters = { family: ALL, owner: ALL, openOnly: false };
/** The families and their lines a filter leaves, in the catalog's order. */
export const shownLines = (view: LineCatalog, profiles: readonly Line[], { family, owner, openOnly }: Filters) =>
  businessesUi.families
    .filter((one) => family === ALL || one.id === family)
    .map((one) => ({ ...one, lines: one.lines.filter((id) => (owner === ALL || profiles.some((profile) => profile.id === id && profile.entity === owner)) && (!openOnly || view.lines.some((line) => line.id === id && line.open))) }))
    .filter((one) => one.lines.length > 0);

export const ownerText = (line: Pick<Line, 'entity' | 'addonOf'>): string => (line.addonOf ? `Part of ${lineName(line.addonOf)}` : businessesUi.owners[line.entity].name);
