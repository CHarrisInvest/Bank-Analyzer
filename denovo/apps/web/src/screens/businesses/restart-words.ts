/** What stands against starting a stopped business again, what became of one that is over, and what a bank's past in a line means for proposing it again: the engine's own findings, months and sums in words (`stands` and `outcomes` in `ui/businesses.json`). */
import { businessesUi, businessOrdersUi } from '@denovo/config';
import type { CatalogLine, LineHeld, PayIn, Refusal, Stand } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { stopOf, why, type Stop } from '../../business-words';
import { monthOfGame } from '../../game-months';
import { nameOf, partnershipsPath } from './partnership-words';
import { dollars, licenseLink, renewLink, reviewName, verdictOf, type Business } from './words';

const { stands: words, outcomes } = businessesUi;
type Words = keyof typeof words;
/** Which words a finding takes: whether an agreement can be renewed, and who pays a bill, decide between them. */
function kindOf({ what, agreement, signed }: Stand, company: boolean): Words | null {
  if (what === 'other') return null;
  if (what === 'expired') return signed ? 'renewed' : agreement !== null ? 'renewable' : 'endedAgain';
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
    .replace('{short}', sum(Math.max(0, pay.owes - pay.holds)))
    .replace('{signed}', dollars(pay.signed))
    .replace('{payments}', count === 1 ? '1 payment' : `${String(count ?? 0)} payments`)
    .replace('{works}', monthOfGame(pay.works))
    .replace('{clears}', monthOfGame(pay.clears ?? pay.works))
    .replace('{ends}', monthOfGame(pay.ends ?? pay.works))
    .replace('{hands}', monthOfGame(pay.hands ?? pay.works))
    .replace('{later}', laterText(pay));
}
/** The payments still to come, each with its month: the next two by themselves, and the rest counted. */
function laterText({ later }: Pick<PayIn, 'later'>): string {
  const said = later.slice(0, 2).map(({ month, amount }) => `about ${dollars(amount)} in ${monthOfGame(month)}`), last = later.at(-1);
  return later.length <= 2 || !last ? said.join(', and ') : `${said.join(', ')}, and ${String(later.length - 2)} more, the last in ${monthOfGame(last.month)}`;
}
/** Of a company that winds down: what is to be paid in this month, or why nothing is. */
function moneyTexts(pay: PayIn): string[] {
  const { later, amount, hands, ends, held, owes, holds, signed } = pay, { settle, hand, lacks, waits, untold } = pay.way ?? NOTHING, needs = later.length > 0, untellable = ends === null, short = owes - holds;
  return signed > 0 ? [pays.signed]
    : amount > 0 ? [held !== null ? (held === 'board' ? pays.mostBoard : pays.mostCash) : needs || untellable || amount > short ? pays.goesOn : pays.closes, ...(holds > 0 && amount > short ? [short > 0 ? pays.ahead : pays.aheadAll] : [])]
      : owes === 0 ? (hand || (hands !== null && lacks !== 'service') || settle ? [] : [pays.nothing])
        : waits || (needs && holds < owes && held === null && !pay.busy) ? [untold === 'incident' || untold === 'run' ? (pay.tied ? pays.waitDownTied : pays.waitDown) : pay.tied ? pays.waitTied : pays.wait]
          : holds >= owes ? [needs ? pays.covered : untellable ? pays.coversNow : pays.enough]
            : [pay.busy ? pays.busy : pays.none];
}
/** What keeps its end from being told while it lasts. Of one whose policies nobody can take over, handing them on is no part of it. */
const downText = ({ tied, way }: PayIn): string[] => (way?.untold === 'incident' ? [pays.incident] : way?.untold === 'run' ? [tied ? pays.runTied : pays.run] : []);
/** Why nothing of it waits though it owes: what it owes, and the form's own words for this month. */
export function idleText(pay: PayIn): string {
  return [pays.owes, ...downText(pay), ...moneyTexts(pay)].map((text) => filled(text, pay)).join(' ');
}
/** What to do for a company that winds down, in the order it is done: what stands in the way, those it serves, the money; then what comes after, and when it is over or why that cannot be told. */
function windingTexts(pay: PayIn): string[] {
  const { later, hands, ends, works, serves } = pay, { settle, hand, lacks, untold } = pay.way ?? NOTHING;
  const those = hand === 'signed' ? [pays.handsSigned] : hands !== null && hands < works ? [pays.handsNow] : lacks === 'service' ? [pays.queued] : lacks === 'people' ? [pays.tooFew] : lacks === 'cash' ? [pays.tooDear] : [];
  return [
    ...(settle === 'now' ? [pays.settle] : settle === 'signed' ? [pays.settleSigned] : settle === 'later' ? [pays.settleLater] : []), ...downText(pay),
    ...those, ...moneyTexts(pay), ...(later.length > 0 ? [pays.more] : []),
    ...(hands !== null && hands >= works ? (lacks === 'service' ? [] : [pays.hands]) : serves && ends !== null && hands === null && hand === null ? [pays.leave] : []),
    ...(pay.tied ? [pays.tied] : ends !== null ? [pays.ends] : untold === 'far' || untold === 'owner' ? [pays[untold]] : []),
  ].map((text) => filled(text, pay));
}
const NOTHING: NonNullable<PayIn['way']> = { settle: null, hand: null, lacks: null, waits: false, untold: null };
/** When the money has done its work, and whether the business may then start again. `stopped`: whether it is stopped now. */
const thenText = (pay: PayIn, stopped: boolean): string | null =>
  pay.clears === null ? null : filled(stopped ? (pay.restarts ? pays.again : pays.others) : pay.restarts ? pays.stopsFirst : pays.clear, pay);
/** Where no payment does it: what does, as things stand. */
function waysText(pay: PayIn): string[] {
  const { ways } = pays, verdict = verdictOf(pay);
  return verdict === 'soon' ? [ways.soon] : verdict === 'close' ? [ways.close] : verdict === 'shut' ? [ways.shut] : verdict === 'owner' ? [pay.held === 'board' ? ways.board : ways[pay.owner], ...(pay.closes === false ? [ways.closing] : [])] : [];
}
/** How what it lacks may be paid in, and what follows: the least that does it, or why one payment, or any, cannot. */
export function howPaid(pay: PayIn, stopped: boolean): string[] {
  if (pay.winding) return windingTexts(pay);
  const { payments, held, clears } = pay, never = pay.next === false;
  const shut = pay.shut === null ? [] : [why(pay.shut)];
  const how = pay.signed > 0 ? [clears !== null ? pays.signed : never ? pays.signedNever : pay.nextMonth ? pays.signedShort : pays.signedPart, ...shut]
    : payments === 0 ? [pay.holds < pay.owes ? pays.earns : pays.enough]
      : pay.busy ? never ? [pays.busyNever, ...shut] : [pays.busy, ...(pay.nextMonth ? [pays.busyNext] : []), ...shut]
        : pay.shut !== null ? [pays.shut, ...shut]
        : pay.amount === 0 ? [pays.none]
          : clears === null ? [pays.never]
            : [payments === 1 ? pays.one : held === 'cash' ? pays.cash : pays.board];
  const then = thenText(pay, stopped);
  return [...how.map((text) => filled(text, pay)), ...waysText(pay), ...(then ? [then] : [])];
}
/** What stands on the order to pay a company's lack in: what it owes, holds and costs, when money works, the sum and what follows. */
export function payTexts(pay: PayIn, stopped: boolean): string[] {
  const facts = [...(pay.winding && pay.owes === 0 ? [] : [filled(pay.owes > 0 ? pays.owes : pays.under, pay)]), ...(pay.winding && pay.owes > 0 ? [pays.winding] : []), ...(pay.burns > 0 ? [filled(pays.burns, pay)] : []), ...(pay.owes > 0 && !pay.busy && (!pay.winding || pay.amount > 0) ? [filled(pays.works, pay)] : [])];
  return [...facts, ...howPaid(pay, stopped), ...(pay.payments === 1 && !pay.busy && !pay.winding ? [...(pay.burns > 0 ? [filled(pays.after, pay)] : []), ...(pay.proposed > pay.amount ? [pays.over] : [])] : [])];
}

/** One thing that stands against a restart, with the way to mend it and where that is done. `pay`: what its owner may pay in, where it is a company short of money. */
export function standStop(stand: Stand, business: Pick<Business, 'entity' | 'standing'> & Partial<Pick<Business, 'id' | 'terms'>>, pay: PayIn | null = null): Stop {
  const kind = kindOf(stand, Boolean(business.entity));
  if (kind === null) return stopOf(stand.why);
  const { says: known, mend, to } = words[kind] as { readonly says: string; readonly mend: string; readonly to?: string }, says = stand.due ? known.replace('has run out', 'ends this month') : known;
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
  // One that no outside company is part of is made longer on the business's own page.
  if (to === 'agreement' && agreement?.endsWith('.own') && business.id !== undefined) return { says: fill(says), mend: fill(mend), to: renewLink(business.id) };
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

/** Whether the line may be proposed now, by the catalog's own answer: a sentence where the game would take a proposal, or else the first thing that stops one. `open`: what is said where it may. */
const lineTexts = (line: Pick<CatalogLine, 'open' | 'held' | 'bars'>, open: string): string[] => {
  const bar = line.held?.why ?? line.bars[0];
  return line.open ? [open] : bar === undefined ? [] : [outcomes.not.replace('{why}', stopOf(bar).says)];
};
/** What became of a business that is over, and whether its line may be proposed again. `since`: whether it has been already. `line`: the line in the catalog; while it is not known, only what happened is told. */
export function outcomeTexts(business: Pick<Business, 'status' | 'terms' | 'standing'> & Partial<Pick<Business, 'entity'>>, now: number, since: boolean, line: Pick<CatalogLine, 'open' | 'held' | 'bars'> | null = null): string[] {
  const { status, standing: { refusal } } = business, next = (open: string): string[] => (since ? [outcomes.since] : line ? lineTexts(line, open) : []);
  if (refusal) return [...refusedTexts(business.terms.line, refusal), ...(!since && refusal.again > now ? [againText(refusal, now)] : next(outcomes.now))];
  if (status === 'cancelled') return [outcomes.withdrawn, ...next(outcomes.now)];
  const { cash = 0, distributionBar: bar = '' } = business.entity ?? {};
  return [business.standing.seized ? outcomes.seized : cash > 0 ? outcomes.left.replace('{cash}', exactly(cash)) : outcomes.over, ...(cash > 0 && bar && !business.standing.seized ? [outcomes.kept.replace('{why}', why(bar))] : []), ...next(outcomes.again)];
}

/** How a line stands that the bank cannot propose because of its past in it: the heading, and everything there is to say of it. */
export function heldTexts(held: LineHeld, now: number): { readonly title: string; readonly says: readonly string[] } {
  const { what, line, refusal } = held;
  if (what === 'refused' && refusal) return { title: `Closed to the bank until ${monthOfGame(refusal.again)}.`, says: [...refusedTexts(line, refusal), againText(refusal, now)] };
  return { title: 'Closed to the bank now.', says: [stopOf(held.why).says] };
}
