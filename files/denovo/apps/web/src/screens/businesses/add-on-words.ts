/** What Businesses > Add-ons says of a step of the trees: where it stands, what stops it, what it costs and takes, and where it is taken up (`ui/add-ons.json`). */
import { addOnsUi, businessesUi, launchForm } from '@denovo/config';
import type { AddonStep, MonthRef } from '@denovo/sim';
import { stopOf, type Stop } from '../../business-words';
import { monthNameAt } from '../../figures';
import { ALL, monthsText } from './catalog-words';
import { catalogLink, dollars, lineName, pageLink, placeOf, startLink, stepLink, stepName } from './words';

const words = addOnsUi;
export const whatOf = (step: string): string => words.steps[step]?.what ?? businessesUi.lines[step]?.what ?? '';
export const effectOf = (step: string): string => words.steps[step]?.effect ?? '';
export const stateName = (step: Pick<AddonStep, 'state'>): string => words.states[step.state];

const NEEDS = 'Requires step ';
/** What stops a step, each thing once: another step by its name, anything else in the words of the catalog. */
export const stopsOfStep = (missing: readonly string[]): Stop[] => [
  ...new Map(
    missing
      .map((bar): Stop => (bar.startsWith(NEEDS) ? { says: `It stands on another step: ${stepName(bar.slice(NEEDS.length))}.`, mend: 'Take that one up first, and wait until it is at work.', to: stepLink(bar.slice(NEEDS.length)) } : stopOf(bar)))
      .map((stop) => [stop.says, stop]),
  ).values(),
];

const lineOf = (step: AddonStep): string => lineName(step.line ?? step.lines[0] ?? '');
/** How it is taken up, whatever it stands at. */
export const kindText = (step: AddonStep): string => words.kinds[step.kind].replace('{line}', lineOf(step));

/** Where it stands, in a sentence. */
export function stateText(step: AddonStep, now: MonthRef): string {
  const line = lineOf(step);
  switch (step.state) {
    case 'atWork':
      return step.kind === 'held' ? 'The bank does it already.' : step.kind === 'signed' || step.kind === 'order' ? `It is at work, as a part of ${line}.` : 'The bank has it, and it is at work.';
    case 'coming':
      return step.ready === null ? 'It is on its way.' : `It is on its way, and starts in ${monthNameAt(now, step.ready)} at the earliest.`;
    case 'earning':
      return 'The bank is earning it.';
    case 'stopped':
      return 'The business it is, or is part of, has been stopped or is winding down.';
    case 'passed':
      return 'The bank has gone past it, to a later step.';
    case 'open':
      return step.kind === 'line' || step.kind === 'raised' ? 'Nothing stands in the way of proposing it this month.' : 'Nothing stands in the way of it this month.';
    case 'atSigning':
      return `It comes with the agreement that starts a business the bank could propose this month: ${line}.`;
    case 'leftOut':
      return `The business was signed without it, and cannot take it up any more: ${line}.`;
    case 'closed':
      return `The bank cannot take it up now. ${step.missing.length > 1 ? 'Each of these must be mended first.' : 'This must be mended first.'}`;
  }
}

/** The bank's record towards a standing it earns: "2 of 6 loans closed in the last year, 3 of 6 months on trial". */
export const recordText = ({ files, asked, months, trial }: NonNullable<AddonStep['record']>): string => `${String(files)} of ${String(asked)} loans closed in the last year, and ${String(months)} of ${String(trial)} months at work`;

const settled = (step: AddonStep): boolean => ['atWork', 'stopped', 'passed', 'leftOut'].includes(step.state);
const spanText = ({ least, most }: { readonly least: number; readonly most: number }, say: (value: number) => string): string => (least === most ? say(least) : `${say(least)} to ${say(most)}`);
export function costText(step: AddonStep): string {
  if (step.cost) return spanText(step.cost, dollars);
  return step.kind === 'signed' ? 'Nothing beyond its agreement' : 'Nothing by itself';
}
/** Months: "5 to 8 months", counted from its signing or from the opening of what it is part of. */
export function timeText(step: AddonStep): string {
  if (step.kind === 'earned') return 'As the bank’s record grows';
  if (step.months) {
    const { least, most, from } = step.months;
    const months = least === most ? monthsText(least) : `${String(least)} to ${monthsText(most)}`;
    return from === 'opening' ? `${months} after the business opens` : `${months} from its signing`;
  }
  return step.kind === 'signed' ? 'At once, as the business opens' : 'At once, as the month is played';
}
/** Whether its cost and its time are still ahead of the bank. */
export const isAhead = (step: AddonStep): boolean => !settled(step) && step.state !== 'coming';
/** The same in the list, in a few words. */
export const aheadShort = (step: AddonStep): readonly string[] =>
  isAhead(step) ? [...(step.cost ? [costText(step)] : []), step.kind === 'earned' ? 'By its record' : step.months ? timeText(step).replace(/ (from|after) .*$/, '') : 'At once'] : [];

/** Whether another step is signed in the same agreement as this one: neither waits for the other. */
export const signedWith = (step: AddonStep, other: Pick<AddonStep, 'lines'> | undefined): boolean => step.kind === 'signed' && !!other?.lines.some((line) => step.lines.includes(line));
/** How a step stands to one it stands on: in place, signed with it, missing, or only the usual way. */
export function standText(step: AddonStep, on: AddonStep['on'][number], other: Pick<AddonStep, 'lines'> | undefined): string {
  if (on.met) return 'In place';
  if (!on.needed) return 'Not there. It is the usual way, and no condition';
  return !settled(step) && signedWith(step, other) ? 'Comes with the same agreement' : 'Not there yet';
}
/** The same in the list, in a few words. */
export function standsShort(step: AddonStep, steps: readonly AddonStep[]): string {
  if (!step.on.length) return 'Nothing';
  return step.on.map((on) => `${stepName(on.step)}${on.met || settled(step) || signedWith(step, steps.find((one) => one.id === on.step)) ? '' : on.needed ? ' (missing)' : ' (usual, not needed)'}`).join(', ');
}

export interface Lead {
  readonly says: string;
  readonly href: string;
}
/** Where a step is taken up, or read of: its page, the launch of its line, the business that has it, or its line in the catalog. */
export function leadsOf(step: AddonStep): readonly Lead[] {
  const { kind, state, line, business, ways, id } = step, to = words.steps[id]?.to;
  if (to) return [{ says: `Go to ${placeOf(to)}`, href: `#${to}` }];
  if (line === null) return [];
  if (business !== null) return [{ says: `Go to ${lineName(line)}`, href: pageLink(business) }];
  // A part of an agreement leads into its launch where the form of the launch asks for it.
  if (kind === 'signed' && !launchForm.fields.some((field) => field.path === step.term)) return [{ says: `See ${lineName(line)} in the catalog`, href: catalogLink(line) }];
  if (state === 'open' || state === 'atSigning') {
    const starts = ways.map((way) => ({ says: `Start ${lineName(line)}: ${businessesUi.routes[way].toLowerCase()}`, href: startLink(line, way) }));
    if (starts.length) return starts;
  }
  return [{ says: `See ${lineName(line)} in the catalog`, href: catalogLink(line) }];
}

export interface StepFilters {
  readonly tree: string;
  readonly openOnly: boolean;
}
export const NO_STEP_FILTERS: StepFilters = { tree: ALL, openOnly: false };
export const shownTrees = (steps: readonly AddonStep[], { tree, openOnly }: StepFilters) =>
  words.trees
    .filter((one) => tree === ALL || one.id === tree)
    .map((one) => ({ ...one, steps: steps.filter((step) => step.tree === one.id && (!openOnly || step.state === 'open' || step.state === 'atSigning')) }))
    .filter((one) => one.steps.length > 0);
