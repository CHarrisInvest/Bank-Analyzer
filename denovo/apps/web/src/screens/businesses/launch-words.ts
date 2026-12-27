/** What the steps of a launch say: its terms as they are typed and as they are read, and what the projection takes for granted (`ui/launch-fields.json`). */
import { agencyConfig, authority, companiesLike, companyName, launchForm, termAt, type BusinessTerms, type LaunchField, type TermValue } from '@denovo/config';
import type { LaunchReview, MonthRef, ServiceLane } from '@denovo/sim';
import { formatMoney, formatPercent } from '@denovo/ui';
import { eventText, stopOf } from '../../business-words';
import type { LaunchAnswer } from '../../engine/api';
import { monthNameAt } from '../../figures';
import { dollars, lineName, reviewName } from './words';

export type Launch = NonNullable<LaunchAnswer['launch']>;

const digits = (value: number, most = 4) => value.toLocaleString('en-US', { maximumFractionDigits: most, useGrouping: false });
/** A percent as it is typed: 0.0045 as "0.45", with no tail of a division. */
const asPercent = (share: number) => digits(share * 100);
const months = (value: number) => `${String(value)} ${value === 1 ? 'month' : 'months'}`;

/** A term as the text of its field. `now`: the month about to be played, from which an agreement's length counts. */
export function typed({ kind }: LaunchField, value: unknown, now: number): string {
  if (typeof value !== 'number') return String(value);
  if (kind === 'money') return (value / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (kind === 'percent') return asPercent(value);
  return digits(kind === 'until' ? value - now : value);
}

/** A term as it is read: "$50,000", "60%", "July 2031", "Give it back". */
export function readable({ kind, choices, decimals = 0, elects }: LaunchField, value: unknown, now: MonthRef): string {
  if (elects) return value === undefined ? 'No' : 'Yes';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  // A part of the agreement that is there or not, whatever it holds.
  if (typeof value === 'object' && value !== null) return 'Yes';
  if (choices) return choices[String(value)] ?? '';
  if (typeof value === 'string') return /^[a-z]/.test(value) ? companyName(value) : value;
  const figure = Number(value);
  switch (kind) {
    case 'money': return dollars(figure);
    case 'percent': return formatPercent(figure, { kind: 'ratio', decimals: Number.isInteger(Math.round(figure * 1e6) / 1e4) ? decimals : Math.max(1, decimals) });
    case 'bps': return `${digits(figure)} bps`;
    case 'months': return months(figure);
    case 'multiple': return figure === 1 ? 'The same' : `${digits(figure)} times`;
    case 'until': return `Until ${monthNameAt(now, figure)}`;
    default: return figure.toLocaleString('en-US');
  }
}

const bound = ({ kind }: LaunchField, value: number): string =>
  kind === 'money' ? (value < 1e8 ? dollars(value) : formatMoney(value / 100)) : kind === 'percent' ? `${asPercent(value)}%` : value.toLocaleString('en-US');
/** What may be typed: "Between 1 and 60", or with the side held at the usual and why: "From $100,000, what is usual for a team of 2, to $100M". */
export function rangeText(field: LaunchField): string {
  const { min, max, hold, because } = field;
  if (min === undefined || max === undefined) return '';
  if (!hold) return `Between ${bound(field, min)} and ${bound(field, max)}`;
  return hold === 'most' ? `From ${bound(field, min)} to ${bound(field, max)}, ${because ?? ''}` : `From ${bound(field, min)}, ${because ?? ''}, to ${bound(field, max)}`;
}
/** What stands under a field: what may be typed, and of an agreement what its end means for the line. */
export const hintText = (field: LaunchField): string => `${rangeText(field)}${field.ending ? `. ${launchForm.endings[field.ending]}` : ''}`;
export const suffixOf = ({ kind }: LaunchField): string | undefined => ({ percent: '%', months: 'months', until: 'months', multiple: 'times', bps: 'bps' } as Partial<Record<LaunchField['kind'], string>>)[kind];

/** What a field holds, as the terms write it, or what is wrong with it. */
export function readTerm(field: LaunchField, text: string, now: number): { readonly value: TermValue } | { readonly problem: string } {
  const { kind, min = -Infinity, max = Infinity } = field;
  const figure = Number(text.replace(/[\s,$%]/g, ''));
  const problem = `Enter ${kind === 'money' ? 'an amount' : ['count', 'months', 'until'].includes(kind) ? 'a whole number' : 'a figure'} ${rangeText(field).replace(/^./, (first) => first.toLowerCase())}.`;
  if (text.trim() === '' || !Number.isFinite(figure)) return { problem };
  // A percent is typed to its thousandth, and money to the cent.
  const value = kind === 'money' ? Math.round(figure * 100) : kind === 'percent' ? Math.round(figure * 1e4) / 1e6 : figure;
  if (value < min || value > max || (['count', 'months', 'until'].includes(kind) && !Number.isInteger(value))) return { problem };
  return { value: kind === 'until' ? now + value : value };
}

/** The choices of a field, with the words for each. */
export function choicesOf(field: LaunchField, terms: BusinessTerms): readonly { readonly value: string; readonly label: string }[] {
  if (field.kind === 'company') return companiesLike(String(termAt(terms, field.path)));
  return Object.entries(field.choices ?? {}).map(([value, label]) => ({ value, label }));
}
/** A choice as the terms write it: some are numbers. */
export const chosen = (value: string, was: unknown): TermValue => (typeof was === 'number' ? Number(value) : value);

/** A sentence the player states by signing, with the date, the sum or the products it is about. */
export function factText(fact: { readonly says: string; readonly value: unknown }, now: MonthRef): string {
  const { says, value } = fact;
  const mix = () => (value as readonly { readonly product: string; readonly share: number }[]).map(({ product, share }) => `${launchForm.mix[product] ?? product}${share < 1 ? ` (${formatPercent(share, { kind: 'ratio', decimals: 0 })})` : ''}`).join(' and ');
  return says
    .replace('{until}', () => monthNameAt(now, Number(value)))
    .replace('{money}', () => dollars(Number(value)))
    .replace('{percent}', () => `${asPercent(Number(value))}%`)
    .replace('{number}', () => Number(value).toLocaleString('en-US'))
    .replace('{count}', () => String((value as readonly unknown[]).length))
    .replace('{mix}', mix);
}
/** The first capital of a company as typed, or `usual` where nothing is: cents, and what is wrong with less than it may be formed on. */
export function firstCapital(text: string | null, usual: number, least: number): { readonly cents: number; readonly problem?: string } {
  const cents = text === null ? usual : text.trim() === '' ? NaN : Math.round(Number(text.replace(/[\s,$]/g, '')) * 100);
  return cents >= least ? { cents } : { cents, problem: `Enter ${dollars(least)} or more.` };
}
/** Before it is signed, of a line the bank may have once: that its closing is for good, with whatever works through it. */
export const onceText = (line: string): string => launchForm.once[authority.profiles.some((profile) => profile.addonOf === line) ? 'with' : 'alone'];
/** Of a service the treasury desk works itself, beside its people: the desk's customers, what it has room for while it still gains them, and how many so many people would serve. */
export function laneText({ customers, ready, each, needed, team }: ServiceLane, people: number): string {
  if (!each) return '';
  const { has, grows, serves, short, most } = launchForm.lane, whole = (value: number) => Math.round(value).toLocaleString('en-US');
  const now = Math.round(ready) > Math.round(customers) ? grows.replace('{ready}', whole(ready)) : has;
  const work = serves.replace('{people}', people === 1 ? 'One person' : `${people.toLocaleString('en-US')} people`).replace('{first}', whole(people * each.first)).replace('{full}', whole(people * each.full));
  return `${now.replace('{customers}', whole(customers))} ${work}${people < needed ? ` ${short}` : ''}${people < needed && needed > team && people === team ? ` ${most}` : ''}`;
}
/** Every product an agency may sell has its words. */
export const AGENCY_PRODUCTS = Object.keys(agencyConfig.products);

/** What the board answers, and what it weighs, in a sentence or two. */
export function boardText({ board, owner, setup }: LaunchReview): string {
  if (!board) return 'It does not reach the board: what stops it is told below.';
  const who = owner === 'parent' ? 'the holding company' : 'the bank';
  const weighs = `Setting it up costs ${dollars(setup)}. That is ${formatPercent(board.part, { kind: 'ratio', decimals: 1 })} of the equity of ${who}, of which the board lets no more than ${formatPercent(board.most, { kind: 'ratio', decimals: 0 })} go into one proposal, and ${who} has ${dollars(board.cash)} in cash.`;
  return board.accepted ? `The board would approve it. ${weighs}` : `The board would not approve it. ${weighs}`;
}

export interface Step {
  /** What has to happen, as a clause: "the regulator grants ...". */
  readonly what: string;
  readonly month: number;
  /** Whose word or money it is: an answer nobody can sign for, or an order the player has yet to sign. */
  readonly whose: 'answer' | 'order';
}
const entityOf = (line: string) => authority.profiles.find((profile) => profile.id === line)?.entity ?? 'bank';
/** Whether the line is a company of its own, which has capital, and who puts it in. */
export const isCompany = (line: string): boolean => entityOf(line) !== 'bank';
export const payerOf = (line: string): string => (['bhc_sub', 'fhc_sub'].includes(entityOf(line)) ? 'The holding company' : 'The bank');
/** What the projection takes for granted on the way to the opening, in the order it falls due. */
export function takenFor(launch: Launch, line: string): Step[] {
  const reviews = (launch.approval?.reviews ?? []).filter((review) => review.granted).map((review): Step => ({ what: `${reviewName(line, review.kind)} is granted`, month: review.due, whose: 'answer' }));
  const orders = launch.orders.map(({ what, month, amount }): Step => ({
    month, whose: 'order',
    what: what === 'renew' ? 'You renew the board’s approval, which has run out by then' : what === 'capital' ? `${payerOf(line)} pays ${dollars(amount)} of capital into its company` : `${isCompany(line) ? 'The company' : 'The bank'} pays ${dollars(amount)} to set it up`,
  }));
  return [...reviews, ...orders].sort((a, b) => a.month - b.month);
}
/** Where the projection leaves the business: whether it opens within its months, and what stops it. */
export function reachedText(launch: Launch, line: string, now: MonthRef): string {
  const { opens, stops, approval, refused, purchase, months: covered } = launch, name = lineName(line);
  if (approval?.ends === 'refused') return `As the bank stands, ${approval.reviews.filter((review) => !review.granted).map((review) => reviewName(line, review.kind).replace(/^./, (first) => first.toLowerCase())).join(' and ')} would be refused. ${purchase ? 'Granted or not, no purchase is completed in this game.' : 'It would not open.'}`;
  if (approval?.ends === 'marketplace') return 'It would be approved and stand as a proposal. No purchase is completed in this game, so it earns nothing.';
  // Whatever else is on its way, it is never the bank's capital or cash that keeps a purchase from being completed.
  if (purchase) return `No purchase is completed in this game, whatever capital and cash the bank has. It earns nothing: only what it costs to file is in these ${months(covered)}.`;
  if (opens === null) return refused ? `It does not open within these ${months(covered)}: an order it needs would be refused. ${stopOf(refused).says}` : `It does not open within these ${months(covered)}, so only what its approval costs is in them.`;
  const stopped = stops ? ` In ${monthNameAt(now, stops.month)} it would stop, and take nothing new until it is started again: ${eventText(stops.event).replace(`${name}: `, '')}` : '';
  return `It is set up in ${monthNameAt(now, opens)} and works from the month after.${stopped}`;
}
/** The same in a sentence, set beside the figures wherever they stand. */
export function grantedText(launch: Launch, line: string, now: MonthRef): string {
  const steps = takenFor(launch, line), answers = steps.filter((step) => step.whose === 'answer').length, orders = steps.filter((step) => step.whose === 'order');
  if (steps.length === 0) return '';
  const signed = orders.map(({ what, month }) => `in ${monthNameAt(now, month)} ${what.replace(/^(The|You)/, (word) => word.toLowerCase())}`);
  return [
    answers > 0 ? `This takes for granted that ${answers === 1 ? 'the review it waits for is' : `the ${String(answers)} reviews it waits for are`} granted.` : '',
    orders.length > 0 ? `It counts what you have yet to sign: ${signed.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}
