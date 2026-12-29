/** What the screens of the trust department and its services say (`ui/families/trust.json`; Stage 35, E7). Pure, so that each is tested. */
import { bankConfig, endOf, launchForm, trustUi, type BusinessTerms } from '@denovo/config';
import type { MonthRef, TrustTeam, TrustView } from '@denovo/sim';
import { monthNameAt, share } from '../../../figures';
import { headsText, clientsText, short } from './clients-words';
import { dollars } from '../words';

const words = trustUi;
export const kindName = (kind: TrustView['clients'][number]['kind']): string => words.kinds[kind].name;
export const kindSays = ({ kind, members }: Pick<TrustView['clients'][number], 'kind' | 'members'>): string => words.kinds[kind].says.replace('{members}', clientsText(members));
/** What the assets are, and what of all this is the bank's. */
export const apartText = ({ owed }: Pick<TrustView, 'owed'>): string => words.apart.replace('{owed}', dollars(owed));
/** What clients pay: the schedule signed, and the price that new ones sign at where that is not the usual. */
export const feesText = ({ terms, price }: Pick<TrustView, 'terms' | 'price'>): string => `${words.schedules[terms.schedule]}${price === 1 ? '' : ` ${words.prices.replace('{price}', share(price))}`}`;
export function officerText({ there, left, joins }: TrustView['officer'], now: MonthRef, winding = false): string {
  if (winding && !there) return words.officer.gone;
  const next = joins === null ? '' : ` ${words.officer.joins.replace('{month}', monthNameAt(now, joins))}`;
  return there ? words.officer.there : left !== null ? `${words.officer.left.replace('{month}', monthNameAt(now, left))}${next}` : next.trim() || words.officer.none;
}
export const reviewText = ({ examiner, review }: Pick<TrustView, 'examiner' | 'review'>): string => words.examiners[examiner].replace('{cost}', dollars(review.cost));
export const serviceText = ({ working, since }: TrustView['services'][number], now: MonthRef): string => (working ? words.services.working.replace('{month}', monthNameAt(now, since)) : words.services.stopped);
/** What the end of an agreement means for the line, as the game's own rules have it. */
export const endingText = (terms: BusinessTerms): string | null => { const ending = endOf(terms)?.ending; return ending ? launchForm.endings[ending] : null; };

/** What the people of a launch cost and can do, or what a service adds to the department: a sentence each. */
export function trustTeamTexts({ module, officers, people, payroll, running, capacity, part }: TrustTeam, partner: boolean): string[] {
  const { launch } = words, { unit } = bankConfig.trust.team;
  if (module) return [launch.service.replace('{running}', short(running)), module === 'collective' ? launch.funds : launch.part.replace('{part}', share(part))];
  return [
    launch.people.replace('{officers}', headsText(officers, 'trust officer')).replace('{support}', headsText(people - officers, 'other', 'others')).replace('{payroll}', short(payroll)),
    ...(partner ? [launch.partner] : []), launch.officer, launch.running.replace('{running}', short(running)), launch.capacity.replace('{capacity}', clientsText(capacity)).replace('{unit}', dollars(unit * 100)),
  ];
}
