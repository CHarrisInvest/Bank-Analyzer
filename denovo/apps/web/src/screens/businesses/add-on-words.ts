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
export const stateName = (step: Pick<AddonStep, 'state' | 'gone'>): string => words.states[step.gone ? 'gone' : step.state];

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
      return step.kind === 'held' ? 'The bank does it already.' : ['signed', 'order', 'either'].includes(step.kind) ? `It is at work, as a part of ${line}.` : 'The bank has it, and it is at work.';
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
    case 'after':
      return `It begins with the step before it: ${step.on.map((on) => stepName(on.step)).join(', ')}. Once that is at work, its agreement may be raised to this one.`;
    case 'atSigning':
      return `It comes with the agreement that starts a business the bank could propose this month: ${line}.`;
    case 'leftOut':
      return `The business was signed without it, and cannot take it up any more: ${line}.`;
    case 'closed':
      if (step.gone) return 'The bank cannot take it up any more.';
      return `The bank cannot take it up now. ${step.missing.length > 1 ? 'Each of these must be mended first.' : 'This must be mended first.'}`;
  }
}

/** The bank's record towards a standing it earns: "2 of 6 loans closed in the last year, 3 of 6 months on trial". */
export const recordText = ({ files, asked, months, trial }: NonNullable<AddonStep['record']>): string => `${String(files)} of ${String(asked)} loans closed in the last year, and ${String(months)} of ${String(trial)} months at work`;

const settled = (step: AddonStep): boolean => ['atWork', 'stopped', 'passed', 'leftOut'].includes(step.state);
const spanText = ({ least, most }: { readonly least: number; readonly most: number }, say: (value: number) => string): string => (least === most ? say(least) : `${say(least)} to ${say(most)}`);
export function costText(step: AddonStep): string {
  if (step.cost) return spanText(step.cost, dollars);
  return step.kind === 'signed' || step.kind === 'either' ? 'Nothing beyond its agreement' : 'Nothing by itself';
}
/** What its cost is called: past for a step the bank has or is closing, to come for one ahead or on its way; none for one it does from its first day, never took up or can no longer. */
export const costLabel = (step: AddonStep): string | null =>
  step.kind === 'held' || step.gone || step.state === 'leftOut' || step.state === 'passed' ? null : step.state === 'atWork' || step.state === 'stopped' ? 'It cost to start' : 'To start it';
/** Months: "5 to 8 months", counted from its signing or from the opening of what it is part of. */
export function timeText(step: AddonStep): string {
  if (step.kind === 'earned') return 'As the bank’s record grows';
  if (step.months) {
    const { least, most, from } = step.months;
    const months = least === most ? monthsText(least) : `${String(least)} to ${monthsText(most)}`;
    return from === 'opening' ? `${months} after the business opens` : `${months} from its signing`;
  }
  return step.kind === 'signed' || (step.kind === 'either' && step.business === null) ? 'At once, as the business opens' : 'At once, as the month is played';
}
/** Whether its cost and its time are still ahead of the bank. */
export const isAhead = (step: AddonStep): boolean => !settled(step) && !step.gone && step.state !== 'coming';
/** The same in the list, in a few words. */
export const aheadShort = (step: AddonStep): readonly string[] =>
  isAhead(step) ? [...(step.cost ? [costText(step)] : []), step.kind === 'earned' ? 'By its record' : step.months ? timeText(step).replace(/ (from|after) .*$/, '') : 'At once'] : [];

type On = AddonStep['on'][number];
/** How a step stands to one it stands on: in place, or what its not being there means. */
export const standText = (on: On): string => (on.met ? 'In place' : words.bonds[on.gone && on.asks !== 'usual' ? 'gone' : on.asks].says);
/** The same in the list, in a few words; of a step the bank has or has left, only what it lies idle for. */
export function standsShort(step: AddonStep): string {
  if (!step.on.length) return 'Nothing';
  return step.on.map((on) => `${stepName(on.step)}${on.met || (settled(step) && on.asks !== 'work') ? '' : ` (${words.bonds[on.gone && on.asks !== 'usual' ? 'gone' : on.asks].short})`}`).join(', ');
}
/** What a step would do nothing without, or does nothing without now: said wherever it is open, on its way or at work. */
export function idleText(step: AddonStep): string | null {
  const idle = step.on.filter((on) => on.asks === 'work' && !on.met).map((on) => stepName(on.step));
  return idle.length && ['open', 'coming', 'atWork'].includes(step.state) ? `It ${step.state === 'atWork' ? 'does' : 'would do'} nothing until this is there too: ${idle.join(', ')}.` : null;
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
  if (state === 'after') return step.on.map((on) => ({ says: `Start with ${stepName(on.step)}`, href: stepLink(on.step) }));
  if (business !== null) return [{ says: `Go to ${lineName(line)}`, href: pageLink(business) }];
  // A part of an agreement leads into its launch where the form of the launch asks for it.
  if ((kind === 'signed' || kind === 'either') && !launchForm.fields.some((field) => field.path === step.term || (field.elects && field.path.endsWith(`.brokerage.${step.term ?? ''}`)))) return [{ says: `See ${lineName(line)} in the catalog`, href: catalogLink(line) }];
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
