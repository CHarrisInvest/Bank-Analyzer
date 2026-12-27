/** What Businesses > Partnerships says of an agreement, an offer and a company the bank relies on (`ui/partnerships.json`): the engine's keys, dates and shares in words. */
import { companyName, partnershipsUi } from '@denovo/config';
import type { AgreementRow, MonthRef, OfferRow, ReliedRow } from '@denovo/sim';
import { formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { monthNameAt, termText } from '../../figures';
import { dollars, lineName, pageLink } from './words';

const words = partnershipsUi;
export const programsPath = '/play/lending/programs';
export const partnershipsPath = '/play/businesses/partnerships';
/** A company as it is read: some agreements keep it by a key and no name. */
export const nameOf = (company: string): string => (/^[a-z]/.test(company) ? companyName(company) : company);
const joined = (parts: readonly string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`);
export const companiesOf = ({ companies }: Pick<AgreementRow, 'companies'>): string => joined(companies.map(nameOf));
export const kindOf = ({ kind }: Pick<AgreementRow, 'kind'>) => words.kinds[kind];
/** What it is for: the business, or what a partner of a program or of the bank's lending brings. */
export const subjectOf = ({ kind, subject }: Pick<AgreementRow | OfferRow, 'kind' | 'subject'>): string | null =>
  subject === null ? null : kind === 'program' ? words.programs[subject as keyof typeof words.programs] : subject;
export const forText = (row: Pick<AgreementRow | OfferRow, 'kind' | 'subject' | 'line'>): string => (row.line === null ? 'Lending through partners' : lineName(row.line));

/** A share to as many places as it takes: 60%, 1.25%, 0.15%. */
const partText = (part: number) => formatPercent(part, { kind: 'ratio', decimals: Math.min(2, [0, 1, 2].find((places) => Math.abs(part * 100 - Number((part * 100).toFixed(places))) < 1e-9) ?? 2) });
export function shareText({ share, kind, cover }: Pick<AgreementRow, 'share' | 'kind' | 'cover'>): string {
  if (cover) return `It bears what a storm costs over ${formatMoney(cover.retention / 100)}, up to ${formatMoney(cover.limit / 100)} more, for ${dollars(cover.premium)} a year`;
  return share ? words.shares[share.of].replace('{share}', partText(share.part)) : kind === 'carrier' ? 'The agency is paid its commissions' : words.shares.none;
}

/** Where it stands in the list, in a few words: what is wrong comes first. */
export function standsShort(row: AgreementRow, now: MonthRef): string {
  if (row.back !== null) return `Down until ${monthNameAt(now, row.back)}`;
  if (row.failed) return 'The company has failed';
  if (row.succeeded) return 'Its successor serves';
  if (row.renewal.signed !== null) return 'Renewal signed';
  if (row.until !== null && row.until <= now.period && row.renewal.how !== 'atEnd' && row.stage !== 'ending') return row.until < now.period ? 'It has ended' : 'It ends this month';
  return words.stages[row.stage];
}
/** The same in full. */
export function standsText(row: AgreementRow, now: MonthRef): string {
  const { back, failed, stage, line, until } = row;
  if (back !== null) return `The company is down until ${monthNameAt(now, back)}, when another takes over its agreement on the same terms.${stage === 'stopped' && row.restarts ? ' The business is stopped until you then start it again.' : ''}`;
  if (failed) return 'Nobody takes its place under this agreement.';
  if (row.succeeded) return words.failed.successor;
  if (row.kind !== 'program' && until !== null && until < now.period && stage !== 'ending') return `It ran out in ${monthNameAt(now, until)}.`;
  const name = line === null ? '' : lineName(line);
  switch (stage) {
    case 'coming': return row.kind === 'program' || row.kind === 'lender' ? 'It is signed, and its first customers are still to come.' : `It is signed. The business is not at work yet: ${name}.`;
    case 'running': return line === null ? 'The partner sends its loans.' : row.kind === 'program' ? 'Its customers open accounts here.' : 'The business is at work.';
    case 'stopped': return row.kind === 'program' ? 'Its records and the bank’s differ. Its money is held until they are checked.' : `The business is stopped and takes nothing new: ${name}.`;
    case 'ending': return row.kind === 'program' ? 'Its accounts are leaving.' : row.kind === 'lender' ? 'It ends as the month is played.' : `The business is winding down, and the agreement ends with it: ${name}.`;
  }
}

export const untilShort = ({ until }: Pick<AgreementRow, 'until'>, now: MonthRef): string => (until === null ? 'No end' : monthNameAt(now, until));
/** Whether it goes with a business that winds down: it is then made no longer, whatever its date. */
export const closes = ({ stage, kind, business, until }: Pick<AgreementRow, 'stage' | 'kind' | 'business' | 'until'>): boolean => stage === 'ending' && business !== null && until !== null && kind !== 'program' && kind !== 'stormCover';
/** When it ends and what follows, unless it is renewed. */
export function endText(row: AgreementRow, now: MonthRef): string {
  const { until, atEnd, license, kind } = row;
  if (row.failed && kind !== 'program') return words.failed.end;
  if (until === null || atEnd === null) return kind === 'lender' ? words.ends.lender : license !== null ? words.ends.license.replace('{month}', monthNameAt(now, license)) : words.ends.business;
  if (closes(row)) return words.ends.closing;
  const { how, why, signed } = row.renewal, past = until < now.period && kind !== 'program';
  return `${past ? `It ended in ${monthNameAt(now, until)}.` : until > now.period ? `It ends in ${monthNameAt(now, until)}.` : how === 'none' || how === 'newCover' || (why !== null && signed === null) ? 'It ends this month.' : 'It ends this month, unless it is renewed.'} ${words.ends[atEnd]}`;
}
/** Whether it can be renewed, and how; and where it cannot, what the bank can do instead. */
export function renewalText(row: AgreementRow): readonly string[] {
  const { renewal, again, restarts, until, failed } = row;
  if (failed) return [words.failed.renewal, ...(again ? [words.renewals.again] : [])];
  if (closes(row)) return [];
  switch (renewal.how) {
    // Where the order would not be taken now, why it would not is told under this and no more.
    case 'order': return renewal.why === null ? [words.renewals.order, ...(restarts ? [words.renewals.started] : [])] : [];
    case 'atEnd': return [words.renewals.atEnd];
    case 'newCover': return [words.renewals.newCover];
    case 'none': return until === null ? [words.renewals.business] : [words.renewals.none, ...(again ? [words.renewals.again] : [])];
  }
}
export function noticeText({ kind, review, failure, failed }: AgreementRow, now: MonthRef): string {
  if (failed) return words.failed.notice;
  if (review) return `In ${monthNameAt(now, review.month)} the company looks at what clients hold with it. Under ${dollars(review.least)} it leaves, and the business winds down. They hold ${dollars(review.now)} now.`;
  return kind === 'program' ? words.notice.own : kind === 'lender' ? words.notice.lender : kind === 'stormCover' ? words.notice.cover : failure === 'none' ? words.notice.steady : words.notice.none;
}
/** What its failure would do, and whether the business then starts again by itself. */
export function failureText({ kind, failure, restarts, failed }: AgreementRow): readonly string[] {
  if (failed) return [words.failed.fails];
  if (failure === 'none') return [words.fails.none];
  if (failure === 'own') return [kindOf({ kind }).fails ?? words.fails.relied];
  return [words.fails.relied, restarts ? words.restarts.asks : words.restarts.itself];
}

/** What it earned, in the list: dollars, or that nothing of it is kept apart. */
export const earnedShort = ({ earned }: Pick<AgreementRow, 'earned'>, over: 'last' | 'year'): string => {
  if (!earned || earned.basis === 'lent') return '—';
  return formatMoney((over === 'last' ? earned.last : (earned.year ?? 0)) / 100);
};
export function earnedText({ earned, kind, cover }: AgreementRow): string {
  if (cover) return 'Nothing: it is a cost of the insurer’s.';
  if (!earned) return kind === 'program' || kind === 'lender' ? 'Nothing yet.' : 'Its business has closed no month of its own yet.';
  if (earned.basis === 'lent') return `The bank does not keep the income of these loans apart. ${formatMoneyFull(earned.last / 100, { cents: false })} was lent through it in the last month, and ${formatMoneyFull((earned.total ?? 0) / 100, { cents: false })} since it began.`;
  return earned.basis === 'fees' ? 'Fees of the program after the partner’s part, before the costs of the business.' : 'What the whole business earned after tax, with its share of the bank’s common costs. Two agreements of one business show the same figures.';
}

export const offerText = (offer: OfferRow): readonly string[] => {
  const { program, loans } = offer;
  if (loans) return [words.offer.lender.replace('{volume}', formatMoney(loans.volume / 100)).replace('{share}', partText(loans.fee))];
  if (!program) return [];
  return [words.offer.program, words.offer.asks.replace('{fee}', feeText(program.ceiling)).replace('{share}', partText(program.minimum)), ...(program.brokered ? [words.offer.brokered] : [])];
};
export const feeText = (cents: number): string => formatMoneyFull(cents / 100);
export const percentText = partText;
export const answeredText = ({ signed }: Pick<OfferRow, 'signed'>): string => (signed === 'taken' ? 'Accepted, as the month is played' : signed === 'declined' ? 'Declined, as the month is played' : 'Waits for your answer');

/** A month of the game some months from the one to be played, with the time it is away. */
export const runsText = (now: MonthRef, until: number): string => `It would run until ${monthNameAt(now, until)}, ${termText(until - now.period)} from now.`;

export interface Named {
  readonly id: number;
  readonly name: string;
  readonly href: string;
}
/** Businesses by number, by name, each with the link to its page. */
export const businessesOf = (ids: readonly number[], cases: readonly { readonly id: number; readonly line: string }[]): readonly Named[] =>
  ids.flatMap((id) => {
    const found = cases.find((one) => one.id === id);
    return found ? [{ id, name: lineName(found.line), href: pageLink(id) }] : [];
  });
export const reliedText = ({ platform }: Pick<ReliedRow, 'platform'>): string | null => (platform === null ? null : words.relied[platform as 'core' | 'digital' | 'origination']);
export const nowText = ({ back, failed }: Pick<ReliedRow, 'back' | 'failed'>, now: MonthRef): string => (back !== null ? `Down until ${monthNameAt(now, back)}` : failed ? words.failed.relied : 'Works');
