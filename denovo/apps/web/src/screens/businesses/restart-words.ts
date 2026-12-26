/** What stands against starting a stopped business again, what became of one that is over, and what a bank's past in a line means for proposing it again: the engine's own findings, months and sums in words (`stands` and `outcomes` in `ui/businesses.json`). */
import { businessesUi } from '@denovo/config';
import type { LineHeld, Refusal, Stand } from '@denovo/sim';
import { stopOf, type Stop } from '../../business-words';
import { monthOfGame } from '../../game-months';
import { nameOf, partnershipsPath } from './partnership-words';
import { dollars, licenseLink, reviewName, type Business } from './words';

const { stands: words, outcomes } = businessesUi;
type Words = keyof typeof words;
/** Which words a finding takes: whether an agreement can be renewed, and who pays a bill, decide between them. */
function kindOf({ what, agreement, signed }: Stand, company: boolean, again: boolean): Words | null {
  if (what === 'other') return null;
  if (what === 'expired') return signed ? 'renewed' : agreement !== null ? 'renewable' : again ? 'endedAgain' : 'endedOnce';
  if (what === 'unpaid') return company ? 'unpaidCompany' : 'unpaidDesk';
  return what === 'interrupted' ? 'incident' : what;
}
const joined = (names: readonly string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`);

/** One thing that stands against a restart, with the way to mend it and where that is done. */
export function standStop(stand: Stand, business: Pick<Business, 'entity' | 'standing'> & Partial<Pick<Business, 'id' | 'terms'>>): Stop {
  const kind = kindOf(stand, Boolean(business.entity), business.standing.again);
  if (kind === null) return stopOf(stand.why);
  const { says, mend, to } = words[kind] as { readonly says: string; readonly mend: string; readonly to?: string };
  const { companies, until, owed, agreement } = stand;
  const fill = (text: string) =>
    text
      .replace('{companies}, on which it relies, is down', companies.length > 1 ? `${joined(companies.map(nameOf))}, on which it relies, are down` : `${joined(companies.map(nameOf))}, on which it relies, is down`)
      .replace('{month}', until === null ? 'a later month' : monthOfGame(until))
      .replace('{amount}', owed > 0 ? dollars(owed) : 'all');
  // An agency files for a new license by an order of its own, further down its page.
  if (kind === 'license' && business.terms?.agency && business.id !== undefined) return { says: fill(says), mend: fill(mend), to: licenseLink(business.id) };
  return { says: fill(says), mend: fill(mend), to: to === undefined ? null : to === 'agreement' ? `#${partnershipsPath}?with=${agreement ?? ''}` : `#${to}` };
}
/** Everything that stands against starting a business again; nothing where it is not stopped, or may be started now. */
export const standsOf = (business: Parameters<typeof standStop>[1]): Stop[] => (business.standing.restart?.stands ?? []).map((stand) => standStop(stand, business));
/** Whether money its owner pays in would mend something of it: a company short of what it owes, or of the capital it must hold. */
const SHORT = new Set<Stand['what']>(['unpaid', 'failed', 'missed', 'gap', 'arrears']);
export const wantsCapital = (business: Pick<Business, 'entity' | 'standing'>): number | null => {
  const stands = business.entity ? (business.standing.restart?.stands ?? []).filter((stand) => SHORT.has(stand.what) || /capital/i.test(stand.why)) : [];
  return stands.length > 0 ? Math.max(...stands.map((stand) => stand.owed)) : null;
};

/** Who turned a proposal down and when, and what filing it cost. */
export function refusedTexts(line: string, { reviews, cost }: Refusal): string[] {
  return [
    ...(reviews.length ? reviews.map(({ kind, month }) => outcomes.reviewed.replace('{review}', reviewName(line, kind)).replace('{month}', monthOfGame(month))) : [outcomes.declined]),
    ...(cost > 0 ? [outcomes.cost.replace('{amount}', dollars(cost))] : []),
  ];
}
/** From when a refused line may be proposed again. */
export const againText = ({ again }: Refusal, now: number): string => (again > now ? outcomes.later.replace('{month}', monthOfGame(again)) : outcomes.now);

/** What became of a business that is over, and whether its line may be proposed again. `since`: whether it has been already. */
export function outcomeTexts(business: Pick<Business, 'status' | 'terms' | 'standing'>, now: number, since: boolean): string[] {
  const { status, standing: { refusal, again }, terms: { line } } = business;
  if (refusal) return [...refusedTexts(line, refusal), since ? outcomes.since : againText(refusal, now)];
  if (status === 'cancelled') return [since ? `${outcomes.withdrawn.split('. ')[0] ?? ''}. ${outcomes.since}` : outcomes.withdrawn];
  return [again ? outcomes.again : outcomes.once];
}

/** How a line stands that the bank cannot propose because of its past in it: the heading, and everything there is to say of it. */
export function heldTexts(held: LineHeld, now: number): { readonly title: string; readonly says: readonly string[] } {
  const { what, line, refusal } = held;
  if (what === 'refused' && refusal) return { title: `Closed to the bank until ${monthOfGame(refusal.again)}.`, says: [...refusedTexts(line, refusal), againText(refusal, now)] };
  return { title: what === 'once' ? 'Closed to the bank for good.' : 'Closed to the bank now.', says: [stopOf(held.why).says] };
}
