/** What stands against starting a stopped business again, what became of one that is over, and what a bank's past in a line means for proposing it again: the engine's own findings, months and sums in words (`stands` and `outcomes` in `ui/businesses.json`). */
import { businessesUi, businessOrdersUi } from '@denovo/config';
import type { LineHeld, PayIn, Refusal, Stand } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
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

const pays = businessOrdersUi.payIn;
/** To the cent where there are cents: a company that winds down is given what it owes and not a cent more. */
export const exactly = (cents: number): string => formatMoneyFull(cents / 100, { cents: cents % 100 !== 0 });
/** What the engine found of the money a company lacks, put into a sentence of `payIn`. */
export function filled(text: string, pay: PayIn): string {
  const { payments: count, winding } = pay, sum = winding ? exactly : dollars;
  return text
    .replace('{owes}', sum(pay.owes))
    .replace('{holds}', dollars(pay.holds))
    .replace('{burns}', dollars(pay.burns))
    .replace('{amount}', sum(pay.amount))
    .replace('{signed}', dollars(pay.signed))
    .replace('{payments}', count === 1 ? '1 payment' : `${String(count ?? 0)} payments`)
    .replace('{works}', monthOfGame(pay.works))
    .replace('{clears}', monthOfGame(pay.clears ?? pay.works))
    .replace('{ends}', monthOfGame(pay.ends ?? pay.works));
}
/** When the money has done its work, and whether the business may then start again. `stopped`: whether it is stopped now. */
const thenText = (pay: PayIn, stopped: boolean): string | null =>
  pay.clears === null ? null : pay.winding ? [filled(pays.clear, pay), pay.ends === null ? pays.slow : filled(pays.ends, pay)].join(' ') : filled(stopped ? (pay.restarts ? pays.again : pays.others) : pay.restarts ? pays.stopsFirst : pays.clear, pay);
/** How what it lacks may be paid in, and what follows: the least that does it, or why one payment, or any, cannot. */
export function howPaid(pay: PayIn, stopped: boolean): string[] {
  const { payments, held, clears } = pay;
  const how = pay.signed > 0 ? [clears === null ? pays.signedShort : pays.signed]
    : payments === 0 ? [pays.enough]
      : pay.busy ? [pays.busy]
        : pay.amount === 0 ? [pays.none]
          : clears === null ? [pays.never]
            : [pay.winding && held === null ? (payments === 1 ? pays.closes : pays.goesOn) : payments === 1 ? pays.one : held === 'cash' ? pays.cash : pays.board];
  const then = thenText(pay, stopped);
  return [...how.map((text) => filled(text, pay)), ...(then ? [then] : [])];
}
/** What stands on the order to pay a company's lack in: what it owes, holds and costs, when money works, the sum and what follows. */
export function payTexts(pay: PayIn, stopped: boolean): string[] {
  const facts = [filled(pay.owes > 0 ? pays.owes : pays.under, pay), ...(pay.winding ? [pays.winding] : []), ...(pay.burns > 0 ? [filled(pays.burns, pay)] : []), ...(pay.owes > 0 && !pay.busy ? [filled(pays.works, pay)] : [])];
  return [...facts, ...howPaid(pay, stopped), ...(pay.payments === 1 && !pay.busy && !pay.winding ? [...(pay.burns > 0 ? [filled(pays.after, pay)] : []), ...(pay.proposed > pay.amount ? [pays.over] : [])] : [])];
}

/** One thing that stands against a restart, with the way to mend it and where that is done. `pay`: what its owner may pay in, where it is a company short of money. */
export function standStop(stand: Stand, business: Pick<Business, 'entity' | 'standing'> & Partial<Pick<Business, 'id' | 'terms'>>, pay: PayIn | null = null): Stop {
  const kind = kindOf(stand, Boolean(business.entity), business.standing.again);
  if (kind === null) return stopOf(stand.why);
  const { says, mend, to } = words[kind] as { readonly says: string; readonly mend: string; readonly to?: string };
  const { companies, until, owed, agreement } = stand;
  const fill = (text: string) =>
    text
      .replace('{companies}, on which it relies, is down', companies.length > 1 ? `${joined(companies.map(nameOf))}, on which it relies, are down` : `${joined(companies.map(nameOf))}, on which it relies, is down`)
      .replace('{month}', until === null ? 'a later month' : monthOfGame(until))
      .replace('{amount}', owed > 0 ? dollars(owed) : 'all')
      .replace('{holds}', dollars(stand.holds));
  if (kind === 'unpaidCompany' && pay) return { says: filled(pays.owes, pay), mend: howPaid(pay, true).join(' '), to: null };
  // An agency files for a new license by an order of its own, further down its page.
  if (kind === 'license' && business.terms?.agency && business.id !== undefined) return { says: fill(says), mend: fill(mend), to: licenseLink(business.id) };
  return { says: fill(says), mend: fill(mend), to: to === undefined ? null : to === 'agreement' ? `#${partnershipsPath}?with=${agreement ?? ''}` : `#${to}` };
}
/** Everything that stands against starting a business again; nothing where it is not stopped, may be started now, or has an order of its own signed, which is told by itself. */
export const standsOf = (business: Parameters<typeof standStop>[1] & Pick<Business, 'pending'>, pay: PayIn | null = null): Stop[] => (business.pending || business.standing.seized ? [] : (business.standing.restart?.stands ?? []).map((stand) => standStop(stand, business, pay)));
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
export function outcomeTexts(business: Pick<Business, 'status' | 'terms' | 'standing'> & Partial<Pick<Business, 'entity'>>, now: number, since: boolean): string[] {
  const { status, standing: { refusal, again }, terms: { line } } = business;
  if (refusal) return [...refusedTexts(line, refusal), since ? outcomes.since : againText(refusal, now)];
  if (status === 'cancelled') return [since ? `${outcomes.withdrawn.split('. ')[0] ?? ''}. ${outcomes.since}` : outcomes.withdrawn];
  const { cash = 0, distributionBar: why = '' } = business.entity ?? {};
  return [business.standing.seized ? outcomes.seized : cash > 0 ? outcomes.left.replace('{cash}', exactly(cash)) : outcomes.over, ...(cash > 0 && why && !business.standing.seized ? [outcomes.kept.replace('{why}', why)] : []), since ? outcomes.since : again ? outcomes.again : outcomes.once];
}

/** How a line stands that the bank cannot propose because of its past in it: the heading, and everything there is to say of it. */
export function heldTexts(held: LineHeld, now: number): { readonly title: string; readonly says: readonly string[] } {
  const { what, line, refusal } = held;
  if (what === 'refused' && refusal) return { title: `Closed to the bank until ${monthOfGame(refusal.again)}.`, says: [...refusedTexts(line, refusal), againText(refusal, now)] };
  return { title: what === 'once' ? 'Closed to the bank for good.' : 'Closed to the bank now.', says: [stopOf(held.why).says] };
}
