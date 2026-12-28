/**
 * What the Businesses screens say of a line of business and of one the bank has: the engine's keys, reasons and dates in
 * words (`ui/businesses.json`). No key, number of a case or code of the engine passes through here: one with no word of
 * its own gets the plain sentence for the rest.
 */
import { addOnsUi, agencyUi, businessCatalogUi, businessesUi, homeUi, partnershipsUi } from '@denovo/config';
import type { PayIn } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui/format';
import type { EngineApi } from '../../engine/api';
import { sectionOf } from '../../sections';
import { monthOfGame } from '../../game-months';

export type BusinessesView = ReturnType<EngineApi['businesses']>;
export type Business = BusinessesView['cases'][number];
export type Line = BusinessesView['profiles'][number];

const words = businessesUi;
/** Money of the businesses comes in cents. */
export const dollars = (cents: number): string => formatMoneyFull(cents / 100, { cents: false });

export const catalogPath = '/play/businesses/catalog';
export const addOnsPath = '/play/businesses/add-ons';
export const activePath = '/play/businesses/active';
export const pagePath = '/play/businesses/line';
/** The link to a line in the catalog, to a step of the trees of add-ons, and to a business's own page. */
export const catalogLink = (line: string): string => `#${catalogPath}?line=${line}`;
export const stepLink = (step: string): string => `#${addOnsPath}?step=${step}`;
export const pageLink = (id: number): string => `#${pagePath}/${id}`;
/** On the page of an agency, its order for a new license. */
export const licenseLink = (id: number): string => `${pageLink(id)}?order=license`;
/** On the page of a business whose agreement no outside company is part of, the order that makes it longer. */
export const renewLink = (id: number): string => `${pageLink(id)}?order=renew`;
/** The steps by which a line is started, opened on one of its ways. */
export const startPath = '/play/businesses/start';
export const startLink = (line: string, way?: Line['modes'][number]): string => `#${startPath}/${line}${way ? `?way=${way}` : ''}`;
/** The page a link leads to, by name: a line of the catalog, a step of the trees of add-ons, or a tab with its section. */
export function placeOf(link: string): string {
  const [path = '', query] = link.replace(/^#/, '').split('?');
  if (path === catalogPath && query) return lineName(query.replace(/^line=/, ''));
  if (path === addOnsPath && query) return stepName(query.replace(/^step=/, ''));
  if (path.startsWith(`${pagePath}/`) && query === 'order=license') return `“${agencyUi.orders.license.name}”`;
  if (path.startsWith(`${pagePath}/`) && query === 'order=renew') return `“${partnershipsUi.own.title}”`;
  const section = sectionOf(path), tab = section?.tabs.find((one) => one.to === path);
  return section && tab ? (section.tabs.length > 1 && tab.label !== section.label ? `${tab.label} under ${section.label}` : section.label) : 'that page';
}

export const lineName = (line: string): string => words.lines[line]?.name ?? 'Another line of business';
/** A company of the group; two of one line are told apart by when they were formed, as Reports does. */
export function companyName(cases: readonly Pick<Business, 'id' | 'terms' | 'entity'>[], { id, line }: { readonly id: number; readonly line: string }): string {
  const own = cases.filter((one) => one.terms.line === line && one.entity), since = own.find((one) => one.id === id)?.entity?.since;
  return since === undefined || own.length < 2 ? lineName(line) : `${lineName(line)}, formed in ${monthOfGame(since)}`;
}
/** A step of the trees of add-ons: a line of business under its own name, anything else under the one it has there. */
export const stepName = (step: string): string => addOnsUi.steps[step]?.name ?? lineName(step);
/** The line of the catalog that opens a product, where nothing else does. */
export const lineOfProduct = (product: string): string | null => words.products[product] ?? null;

/** Whether it is a proposal to buy a business, which is never completed in this game: the bank owns nothing of it, whatever it has approved. */
export const isPurchase = (c: Business): boolean => c.terms.route.mode === 'buy';
/** Whether it is no more than a proposal yet, approved or not: nothing of it is set up. */
export const isForming = (c: Business): boolean => ['queued', 'review', 'building', 'expired', 'marketplace'].includes(c.status) || (c.status === 'effective' && !c.standing.opened);
/** Whether the bank has a business in its line, is closing one, or has no more than proposed to start or to buy one. */
export const hasText = (c: Business): string => (isPurchase(c) ? words.purchase.has : isForming(c) ? 'The bank has proposed this business' : c.status === 'runoff' ? 'The bank is closing this business' : 'The bank has this business');
/** Of a service whose business was closed or handed over without it: one the bank has never starts again and is to be closed (`left`), a proposal never opens and is to be withdrawn (`never`); null for any other. */
export const leftAs = ({ status, standing: { bars } }: Pick<Business, 'status' | 'standing'>): 'left' | 'never' | null =>
  bars.some((bar) => bar.startsWith(NEVER)) ? 'never' : status === 'suspended' && bars.some((bar) => bar.startsWith(ENDED)) ? 'left' : null;
/** The line a proposed service waits for, as a sentence names it: the business it is to be part of is not at work yet, and until it is no renewal is taken; null for any other. */
export const awaited = (c: Business): string | null => (isForming(c) && !c.standing.opened && c.effective === null ? c.standing.bars.flatMap((bar) => lineNeeded(bar) ?? []).map(inSentence)[0] ?? null : null);
const inSentence = (line: string): string => words.inSentence[line] ?? lineName(line);
/** Where a business stands, in a word and in a sentence. */
export function stageOf(c: Business): { readonly name: string; readonly says: string } {
  if (c.standing.seized) return words.seized;
  if (c.status === 'runoff' && c.standing.finished) return words.finished;
  const left = leftAs(c);
  if (left) return words[left];
  // A closed service of the trust department keeps its clients there, whatever becomes of the department.
  if (c.status === 'runoff' && c.standing.opened && c.standing.host !== null) return { ...words.stages.runoff, says: words.outlasts };
  if (isPurchase(c) && (c.status === 'building' || c.status === 'expired')) return words.purchase[c.status];
  return c.standing.opened || (c.status !== 'effective' && c.status !== 'suspended') ? words.stages[c.status] : c.status === 'effective' ? words.unopened : words.unstarted;
}

/** Who owns a line, or would: the catalog gives each line one owner. */
export const ownerOf = (view: Pick<BusinessesView, 'profiles'>, line: string): Line['entity'] => view.profiles.find((profile) => profile.id === line)?.entity ?? 'bank';

export interface Dated {
  readonly what: string;
  /** The month of the game it falls in; null where it has no date. */
  readonly month: number | null;
}

/** What a review is of: a license by what it allows, where it is no plain one. */
export const reviewName = (line: string, kind: keyof typeof words.reviews): string => (kind === 'license' ? businessCatalogUi.registrations[line] : undefined) ?? words.reviews[kind];

/** The next date of a business, as "It may open" and its month. */
export function nextOf(c: Business, now: number): Dated | null {
  const { next, refusal } = c.standing;
  if (refusal && refusal.again > now) return { what: 'The wait after its refusal ends', month: refusal.again };
  // A company its state winds up has no date of its own any more: its license may run out, and nothing hangs on it.
  if (!next || c.standing.seized) return null;
  if (next.what === 'review') return { what: next.review ? reviewName(c.terms.line, next.review) : words.stages.review.name, month: next.month };
  // What has run out is no date to come: it is told without one. In the month it ends in, it has not yet.
  if (next.month <= now && (next.what === 'license' || next.what === 'agreement')) return next.month < now ? { what: words.past[next.what], month: null } : { what: words.ending[next.what], month: now };
  if (next.what !== 'opening') return { what: words.next[next.what], month: next.month };
  // A service of a business that is closed never opens; one whose next business is still to open waits for that.
  const line = awaited(c);
  return leftAs(c) ? null : { what: isPurchase(c) ? words.purchase.next : line === null ? words.next.opening : words.awaits.opening.replace('{line}', line), month: next.month };
}

const NEEDS = 'Requires active ';
/** The line another waits for, by the bar the engine gives; null where the bar is of another kind. */
export const lineNeeded = (bar: string): string | null => (bar.startsWith(NEEDS) && words.lines[bar.slice(NEEDS.length)] ? bar.slice(NEEDS.length) : null);
const ENDED = 'Worked through a closed ', NEVER = 'Was to work through a closed ';
/** The line a service worked through, or was to, that the bank closed or handed over: null where the bar is of another kind. */
export function lineClosed(bar: string): { readonly line: string; readonly as: 'left' | 'never' } | null {
  const as = bar.startsWith(ENDED) ? 'left' : bar.startsWith(NEVER) ? 'never' : null, line = as && bar.slice((as === 'left' ? ENDED : NEVER).length);
  return as && line && words.lines[line] ? { line, as } : null;
}
/** A bar of the engine's in words, or null where it is none the game knows. */
export function barKnown(bar: string): string | null {
  const known = words.bars.find((entry) => entry.code === bar);
  if (known) return known.says;
  const closed = lineClosed(bar), line = closed?.line ?? lineNeeded(bar);
  return line ? (closed ? (closed.as === 'left' ? words.closedLine : words.neverLine) : words.needsLine).replace('{line}', inSentence(line)) : null;
}
export const barText = (bar: string): string => barKnown(bar) ?? words.unknownBar;
/** What bars a business, each thing once. An open one is stopped by the end of its agreement or license as that month is played, and until then has it. */
export function barsOf(c: Business): string[] {
  const said = (bar: string) => { const ends = c.status === 'effective' ? words.bars.find((entry) => entry.code === bar)?.ends : undefined; return ends ? `${words.ending[ends]}.` : barText(bar); };
  return c.standing.finished ? [] : [...new Set([...c.standing.bars, ...c.bars].map(said))];
}

const reasonOf = (reason: string): { readonly says: string; readonly about: 'people' | 'work' | 'room' } | null =>
  reason === '' ? null : (words.reasons.find((entry) => entry.code === reason) ?? { says: reason in words.stages ? 'It was not open during that month.' : words.unknownReason, about: 'work' });
/** Why it took nothing new in the month last closed, or nothing where it was free to. */
export const reasonText = (reason: string): string | null => reasonOf(reason)?.says ?? null;
/** The same of a business's last month: an insurer's officers are there before anybody who brings in customers, and an open business that is held is held for what the engine names. */
export function lastReason(c: Pick<Business, 'standing' | 'status'>): string | null {
  const { close, joins } = c.standing, holds = shutBy(c);
  // One that is on its way out, or in its state's hands, takes nothing new for that alone, and its page says so.
  if (!close || c.status === 'runoff' || c.standing.seized) return null;
  const reason = reasonOf(close.reason);
  if (reason?.about === 'people' && close.people > 0) return NO_TEAM;
  if (reason?.about === 'people' && joins !== null) return `Its first people start in ${monthOfGame(joins)}.`;
  return reason && holds.length > 0 && reason.about === 'room' ? holds.map((hold) => words.holds[hold].says).join(' ') : (reason?.says ?? null);
}
const NO_TEAM = 'Nobody who brings in new customers worked there.';
/** Cents a company owes past its date: bills of however many months, and tax. */
export const owedBy = (c: Pick<Business, 'entity' | 'standing'>): number => Math.max(c.standing.close?.unpaid ?? 0, c.entity?.support?.lacks ?? 0);
/** What of that a company winding down or stopped does not hold itself, so that a payment that waits in it for the month is not asked for again. */
export const lacking = (c: Pick<Business, 'entity' | 'standing'>): number => Math.max(0, owedBy(c) - (c.entity?.support?.holds ?? 0));

export interface AnswerRow {
  readonly asks: 'Allowed' | 'Funded' | 'Staffed' | 'Working' | 'Room for more';
  readonly answer: 'Yes' | 'No' | 'Not yet';
  readonly why: string;
}

/** People of full-time equivalent, as a sentence's subject. */
export const peopleText = (people: number): string => (people === 1 ? '1 person' : `${Number(people.toFixed(1)).toLocaleString('en-US')} people`);

/** What keeps an open business from taking on anything new: with room and nobody asking, nothing does. */
export const shutBy = ({ standing }: Pick<Business, 'standing'>) => standing.holds.filter((hold): hold is Exclude<typeof standing.holds[number], 'nobody' | 'cleared'> => hold !== 'nobody' && hold !== 'cleared');
/** Whether nothing new can ever be signed under its agreement, started again or not: its swap dealer has failed. */
export const isSpent = ({ standing }: Pick<Business, 'standing'>): boolean => standing.holds.includes('dealer');
/** The five questions of a business at work, each with its reason: may it, is it paid for, is it staffed, does it run, can it take more. */
export function answersOf(view: Pick<BusinessesView, 'cases' | 'profiles'>, c: Business): AnswerRow[] {
  const { standing } = c, left = leftAs(c);
  if (standing.finished) return [];
  const { close, opened } = standing, joins = close?.people ? null : standing.joins;
  // An add-on has no people or books of its own: it stands as the desk it is part of does.
  const host = view.cases.find((other) => other.id === standing.host);
  const held = host && opened ? host.constraints : c.constraints;
  const reason = reasonOf(close?.reason ?? ''), holds = shutBy(c);
  const row = (asks: AnswerRow['asks'], answer: AnswerRow['answer'] | boolean, why: string): AnswerRow => ({ asks, answer: answer === true ? 'Yes' : answer === false ? 'No' : answer, why });

  const allowed = (): AnswerRow => {
    if (standing.seized) return row('Allowed', false, words.seized.says);
    const bars = barsOf(c);
    if (c.status === 'effective') {
      if (bars.length) return row('Allowed', false, bars.join(' '));
      return c.pending ? row('Allowed', false, words.pending[c.pending]) : row('Allowed', true, holds.length > 0 ? 'Every approval is in hand.' : 'Every approval is in hand, and nothing bars it.');
    }
    // Cleared is what the game itself would start again, and nothing less. What stands is listed under this with where each is mended.
    if (c.status === 'suspended') return row('Allowed', false, c.pending ? words.pending[c.pending] : standing.restart?.open ? (isSpent(c) ? 'It may be started again, and could then sign nothing new.' : 'What stopped it is cleared. It waits to be restarted.') : left ? 'It is stopped, and cannot be started again.' : 'It is stopped, and cannot be started again yet.');
    // What would bar a launch says nothing of one that is on its way out.
    if (c.status === 'runoff') return row('Allowed', false, stageOf(c).says);
    return row('Allowed', c.status === 'marketplace' ? false : 'Not yet', [stageOf(c).says, ...bars].join(' '));
  };
  const funded = (): AnswerRow => {
    if (!opened)
      return row('Funded', 'Not yet', `${c.exposure > 0 ? `Setting it up costs ${dollars(c.exposure)}, which has not been paid.` : 'Its owner has not set it up.'}${ownerOf(view, c.terms.line) !== 'bank' && !c.entity ? ' The company has no capital yet.' : ''}`);
    if (standing.seized) return row('Funded', false, 'Its state holds what it has.');
    if (owedBy(c) > 0) {
      const owes = `It has not paid ${dollars(owedBy(c))} that is past its date`, short = lacking(c);
      if (short === 0) return row('Funded', 'Not yet', `${owes}, and holds enough to pay it.`);
      return row('Funded', false, short < owedBy(c) ? `${owes}, and lacks ${dollars(short)} of it.` : `${owes}.`);
    }
    // Set up and with no month played yet, it has every payment it was to have: its lines read their cash from a month's close.
    if (!close && !host) return row('Funded', true, 'It is set up and paid for.');
    return held.funding ? row('Funded', true, close ? 'It is set up, and its bills are paid.' : 'It is set up and paid for.') : row('Funded', false, 'It has less cash than its work calls for.');
  };
  const staffed = (): AnswerRow => {
    if (!opened) return row('Staffed', 'Not yet', c.terms.trust?.engagement === 'qualified' && !host ? 'Its trust officer is hired while the approval is awaited, and the others once it is set up.' : 'It hires once it is set up.');
    if (host) return row('Staffed', held.staffing, held.staffing ? `It shares the people of the business it is part of, ${lineName(host.terms.line)}.` : `It shares the people of the business it is part of, ${lineName(host.terms.line)}, which has too few.`);
    if (!close) return row('Staffed', 'Not yet', 'Its first month has not been played.');
    // One that winds down needs whom it serves with, and nobody who brings in customers.
    if (c.status === 'runoff' && close.people > 0) return row('Staffed', true, `${peopleText(close.people)} worked there in the month last closed, for what is left to serve.`);
    if (held.staffing) return row('Staffed', true, close.people > 0 ? `${peopleText(close.people)} worked there in the month last closed.` : 'The outside company brings the people.');
    if (joins !== null) return row('Staffed', 'Not yet', `Its first people start in ${monthOfGame(joins)}.`);
    if (reason?.about === 'people') return row('Staffed', false, close.people > 0 ? `${peopleText(close.people)} worked there in the month last closed. ${NO_TEAM}` : reason.says);
    return row('Staffed', false, close.people > 0 ? `${peopleText(close.people)} worked there in the month last closed, fewer than it needs.` : c.status === 'runoff' ? 'Its people have left.' : 'Nobody works there.');
  };
  const working = (): AnswerRow => {
    if (!opened) return row('Working', 'Not yet', 'It starts once it is set up.');
    // One sentence for every line: what is left to serve is on the page of its family.
    if (c.status === 'runoff') return row('Working', false, 'It is winding down.');
    if (standing.interrupted) return row('Working', false, standing.down.length ? `${standing.down.join(' and ')}, on which it relies, ${standing.down.length === 1 ? 'is' : 'are'} down.` : standing.away ? words.headOffice.still : 'An incident at the bank interrupted its work.');
    if (standing.seized) return row('Working', false, 'Its state winds it up.');
    if (!close) return row('Working', 'Not yet', 'Its first month has not been played.');
    if (joins !== null && c.status === 'effective') return row('Working', 'Not yet', 'It starts work when its first people do.');
    if (reason?.about === 'work') return row('Working', false, reason.says);
    if (held.operational || (reason?.about === 'room' && (held.staffing || close.people > 0))) return row('Working', true, 'It runs, and nothing interrupts it.');
    if (close.systems === false) return row('Working', false, 'The bank’s digital platform is below the tier it needs.');
    if (close.compliance === false) return row('Working', false, 'The bank’s compliance programs are too weak for it.');
    if (c.status === 'suspended') return row('Working', false, 'It serves the customers it has and takes nothing new.');
    if (close.halted) return row('Working', false, words.halted[close.halted]);
    return row('Working', false, reason || !held.staffing ? 'It cannot work until its people start.' : words.unknownReason);
  };
  // The bank never comes to own a purchase, so none of the rest is still to come.
  if (isPurchase(c)) return [allowed(), row('Funded', false, words.purchase.funded), row('Staffed', false, words.purchase.staffed), row('Working', false, words.purchase.working), row('Room for more', false, words.purchase.room)];
  // A service goes with the desk it worked at, whatever that one's people still do; a proposal of one comes to nothing.
  if (left === 'left') return [allowed(), standing.opened ? funded() : row('Funded', false, words.never.gone), row('Staffed', false, words.left.gone), row('Working', false, words.left.gone), row('Room for more', false, 'It takes nothing new.')];
  if (left === 'never') return [row('Allowed', false, stageOf(c).says), ...(['Funded', 'Staffed', 'Working', 'Room for more'] as const).map((asks) => row(asks, false, words.never.gone))];
  const before = [allowed(), funded(), staffed(), working()];
  const room = (): AnswerRow => {
    if (c.status === 'runoff' || standing.seized) return row('Room for more', false, 'It takes nothing new.');
    if (!opened) return row('Room for more', 'Not yet', 'It takes customers once it is set up.');
    // What the engine names stands before what the last month recorded: that may have passed.
    if (holds.length > 0) return row('Room for more', false, 'It takes on nothing new as things stand.');
    if (reason?.about === 'room') return row('Room for more', false, reason.says);
    if (standing.holds.includes('nobody')) return row('Room for more', true, 'It has room, and nobody asked it for new business in the month last closed.');
    if (standing.holds.includes('cleared')) return row('Room for more', true, 'What was in the way last month is cleared.');
    const missing = before.filter((entry) => entry.answer !== 'Yes');
    if (missing.length) return row('Room for more', missing.some((entry) => entry.answer === 'No') ? false : 'Not yet', 'It takes nothing new until every answer above is yes.');
    if (host ? held.intake : c.constraints.intake) return row('Room for more', true, 'It can take on more business.');
    return row('Room for more', 'Not yet', 'It took all it had room for in the month last closed. It takes more as its people have time for it.');
  };
  return [...before, room()];
}

type Served = { readonly stock?: number; readonly payroll?: number; readonly merchant?: { readonly carry: { readonly held?: boolean } } };
/**
 * Of a company that winds down: the cents it owes past their date, while its page has something for its owner to do; null where
 * there is nothing. Told from its last close alone, for Home: which month asks for what is found by playing the closing forward,
 * and that only its page does. It has something to do for as long as it owes, serves clients an order can hand on, or holds too
 * little for the last pay of those who still work there.
 */
export function closingOwes(c: Pick<Business, 'status' | 'terms' | 'entity' | 'desk' | 'standing'>): number | null {
  const { entity, standing, terms, desk } = c, last = desk?.history.at(-1) as Served | undefined;
  if (c.status !== 'runoff' || !entity || standing.finished || standing.seized) return null;
  const owes = entity.support?.lacks ?? 0, handed = Boolean(terms.wealth ?? terms.merchant ?? (terms.agency && !terms.agency.loans));
  const leaving = (standing.close?.people ?? 0) > 0 && entity.cash < standing.severance * (last?.payroll ?? 0);
  return owes > 0 || (handed && (Boolean(last?.stock) || Boolean(last?.merchant?.carry.held) || leaving)) ? owes : null;
}
/** What can be done for a company short of money: nothing is needed; one payment does it, or several; one next month does, this month's orders being signed; some do later, none being taken now or no cash there; closing it does; its owner needs more money before either; or no payment is taken as things stand. */
export type Verdict = 'enough' | 'once' | 'months' | 'later' | 'soon' | 'close' | 'owner' | 'shut';
/** The one judgment of it, by the engine's play forward (`payIn`): Home, its page and the order to pay in all tell this. */
export function verdictOf({ payments, nextMonth, next, closes, shut }: Pick<PayIn, 'payments' | 'nextMonth' | 'next' | 'closes' | 'shut'>): Verdict {
  if (payments === 0) return 'enough';
  if (payments !== null) return payments === 1 ? 'once' : 'months';
  if (nextMonth) return 'later';
  if (next) return 'soon';
  return closes ? 'close' : shut !== null ? 'shut' : 'owner';
}
/**
 * What waits for its owner to decide in a company's money, in a sentence with no sum: bills past their date that it cannot pay, or
 * what is left in it to be sent home. Null where neither waits. `here`: on its own page. `pay`: what can be done about the bills; where that is not known yet, only that they are there.
 */
export function askedText({ entity }: Pick<Business, 'entity'>, here = false, pay: PayIn | null = null): string | null {
  const asked = entity?.asked, { waits } = homeUi;
  if (!asked) return null;
  if (asked.what === 'send') return asked.busy ? waits.leftLater : waits.left;
  const verdict = pay && verdictOf(pay);
  if (verdict === 'enough') return null;
  if (verdict === 'once') return here ? waits.unpaidHere : waits.unpaid;
  return verdict === 'later' ? waits.unpaidLater : waits[verdict ?? 'bills'].replace('{by}', here ? waits.by.here : waits.by.page);
}
/** What a business waits for, the dated things first. `asks`: whether what its owner is to do for one that winds down is among them; Home leaves that to its page. */
export function waitsOf(view: Pick<BusinessesView, 'profiles'>, c: Business, now: number, pay: PayIn | null = null, asks = true): Dated[] {
  const { standing } = c, left = leftAs(c);
  if (standing.finished) return [];
  const list: Dated[] = [];
  if (c.pending) list.push({ what: words.pending[c.pending], month: now });
  if (left === 'never') return c.pending ? list : [{ what: words.never.waits, month: null }];
  if (c.status === 'review') for (const review of c.reviews) if (review.granted === null) list.push({ what: reviewName(c.terms.line, review.kind), month: review.due });
  const filed = c.relicensing?.at(-1);
  if (filed?.granted === null) list.push({ what: 'The renewal of its license', month: filed.due });
  const next = nextOf(c, now), line = awaited(c);
  if (next && standing.next?.what !== 'review') list.push(next);
  if (c.status === 'effective' && !standing.opened && !c.pending) list.push({ what: c.entity ? `The company is to pay ${dollars(c.exposure)} to set it up` : ownerOf(view, c.terms.line) !== 'bank' ? `Its owner is to form the company, which then pays ${dollars(c.exposure)} to set it up` : `The bank is to pay ${dollars(c.exposure)} to set it up`, month: null });
  if (standing.seized) return [{ what: 'Its state winds it up', month: null }];
  // Nothing starts one again whose agreement has run out and cannot be renewed.
  if (isSpent(c) && !c.pending) list.push({ what: 'It is to be closed: nothing new can be signed under its agreement, started again or not', month: null });
  else if (c.status === 'suspended' && !c.pending) list.push({ what: standing.restart?.stands.some((stand) => stand.what === 'expired' && stand.agreement === null && !stand.signed) || left ? words.left.waits : 'It is to be restarted, or wound down', month: null });
  // What its page has its owner do, and no more than that: a payment that waits in it for the month is not asked for again.
  if (c.status === 'runoff' && asks) {
    const way = pay?.way, asked = pay?.winding ? pay.amount : (c.entity?.support?.lacks ?? 0) > 0 ? lacking(c) : 0, later = pay?.winding ? pay.later : [], due = pay?.winding ? now : null, more = asked - lacking(c);
    if (way?.settle) list.push({ what: way.settle === 'signed' ? 'The processor’s statement is settled as this month is played' : 'The processor’s statement is to be settled', month: way.settle === 'later' ? null : now });
    if (way?.hand === 'signed') list.push({ what: 'Those it still serves are handed to a successor as this month is played', month: now });
    if (asked > 0) list.push({ what: `Its owner is to pay in ${asked === owedBy(c) ? `the ${dollars(asked)} it owes` : `${dollars(asked)}`}: it cannot finish winding down before${!pay?.winding || more <= 0 || lacking(c) >= owedBy(c) ? '' : lacking(c) > 0 ? `. It lacks ${dollars(lacking(c))} of that now, and the rest is for bills to come` : '. What it holds pays what it owes now: this is for bills to come'}`, month: due });
    for (const { month, amount } of later.slice(0, 2)) list.push({ what: `Its owner is to pay in about ${dollars(amount)}${asked > 0 || month !== later[0]?.month ? ' more' : ''}`, month });
    if (pay?.hands !== null && pay?.hands !== undefined) list.push(way?.lacks === 'service' ? { what: 'Those it still serves can be handed to a successor once no customer waits to be served', month: null } : { what: pay.hands <= now ? 'Those it still serves are to be handed to a successor' : 'Those it still serves can be handed to a successor', month: pay.hands });
  }
  const unpaid = askedText(c, asks, pay);
  if (unpaid !== null && !c.pending) list.push({ what: unpaid, month: null });
  if (isPurchase(c) && (c.status === 'expired' || c.status === 'marketplace') && !c.pending) list.push({ what: words.purchase.waits, month: null });
  else if (c.status === 'expired' && !c.pending) list.push({ what: line === null ? 'Its approval is to be renewed, or the proposal withdrawn' : words.awaits.renewal.replace('{line}', line), month: null });
  return list.sort((a, b) => (a.month ?? Infinity) - (b.month ?? Infinity));
}
