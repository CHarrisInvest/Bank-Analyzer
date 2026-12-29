/**
 * What Businesses > Performance says of a part of the company and of each of its figures (`ui/performance.json`): the management
 * accounts' names in words, how a figure is reckoned with the amounts that went into it, and why one is missing. Every amount is
 * the accounts' own, in cents; the sums written out here are those the engine did, shown and not done again.
 */
import { performanceUi, type PerformanceUi } from '@denovo/config';
import type { MonthRef, OfficeWork, PerformanceBooks, PerformanceCut, PerformanceFigures, PerformanceGap, PerformanceRow, PerformanceSpan, PerformanceView } from '@denovo/sim';
import { formatMoneyFull, formatNumber, formatPercent } from '@denovo/ui';
import { CHANNELS } from '../../business-words';
import { monthAt, monthNameAt, termText } from '../../figures';
import { SEGMENT_NAMES } from '../../labels';
import { nameOf as productName } from '../../names';
import { nameOf as companyOf } from './partnership-words';
import { lineName } from './words';

const words: PerformanceUi = performanceUi;
export const performancePath = '/play/businesses/performance';
/** A line of the catalog, or a book every bank has. */
const bookName = (line: string): string => words.lines[line] ?? lineName(line);

/** A company of the group; two of one line are told apart by when they were formed. */
export function booksName(one: Pick<PerformanceBooks, 'entity' | 'line' | 'since'>, all: readonly PerformanceBooks[], now: MonthRef): string {
  if (one.line === null) return one.entity === 1 ? words.books.bank : bookName('parent');
  const twin = all.some((other) => other.line === one.line && other.entity !== one.entity);
  return twin ? `${lineName(one.line)}, formed in ${monthNameAt(now, one.since)}` : lineName(one.line);
}

export function rowName(row: PerformanceRow, { cut, companies }: Pick<PerformanceView, 'cut' | 'companies'>, now: MonthRef): string {
  const { kind, key, line } = row;
  switch (kind) {
    case 'eliminated': return words.eliminated;
    case 'company': return row.entity === null ? bookName('parent') : booksName({ entity: row.entity, line, since: row.since ?? 0 }, companies, now);
    case 'segment': return words.segments[key] ?? SEGMENT_NAMES[key] ?? words.unknown;
    case 'channel': return CHANNELS[key] ?? words.unknown;
    case 'partner': return row.counterparty === null || line === null ? words.unknown : `${companyOf(row.counterparty)}, ${lineName(line)}`;
    case 'shared': return (words.pools as Readonly<Record<string, string>>)[key] ?? bookName(key);
    case 'unassigned': return cut === 'channel' || cut === 'partner' ? words.rest[cut] : (words.lines[key] ?? words.unknown);
    case 'product': {
      const name = productName(key);
      return name === key ? words.unknown : name;
    }
    case 'business': case 'book': {
      if (row.part !== null) return words.parts[row.part].replace('{line}', line === null ? words.unknown : lineName(line));
      return line === null ? words.unknown : (words.products[key] ?? bookName(line));
    }
  }
}
const ORDER = ['First', 'Second', 'Third'];
/** Every row's name. A line proposed again is two businesses of one name: they are told apart by which of all the bank proposed in it each is, before the name, since a list cuts a long one at its end. */
export function rowNames(view: Pick<PerformanceView, 'cut' | 'companies' | 'rows'>, now: MonthRef): string[] {
  const names = view.rows.map((row) => rowName(row, view, now));
  return names.map((name, i) => {
    const rank = view.rows[i]?.rank ?? null;
    return rank !== null && names.filter((other) => other === name).length > 1 ? `${ORDER[rank - 1] ?? `Number ${String(rank)}`}: ${name}` : name;
  });
}
/** What a row is, in a few words: a line that serves no one kind of customer is there because it has to be somewhere. */
export const kindText = ({ kind }: Pick<PerformanceRow, 'kind'>, cut: PerformanceCut): string =>
  cut === 'segment' && (kind === 'business' || kind === 'book') ? words.unsplit : words.kinds[kind];

type RatioKey = 'roe' | 'raroc' | 'spread' | 'realizedRate' | 'price';
/** Why a ratio is missing: what it would be divided by, or measured against, is not there. */
export function missingText(key: RatioKey, { raroc, capital }: Pick<PerformanceFigures, 'raroc' | 'capital'>): string {
  const { missing } = words;
  if (key === 'spread' && raroc !== null) return missing.noCoe;
  if (key === 'roe' && capital > 0) return missing.mishaps;
  return key === 'realizedRate' ? missing.noBalance : key === 'price' ? missing.noCount : missing.noCapital;
}
export const exact = (cents: number): string => formatMoneyFull(cents / 100);
const percent = (value: number): string => formatPercent(value, { kind: 'ratio' });
/** A price of a cent or less is told to the hundredth of a cent. */
export const priceText = (cents: number): string => (Math.abs(cents) < 100 && cents !== 0 ? `${cents < 0 ? '−' : ''}$${Math.abs(cents / 100).toFixed(4)}` : formatMoneyFull(cents / 100));
export const countText = (value: number): string => formatNumber(value, { decimals: value % 1 === 0 || value >= 1000 ? 0 : 1 });
export const ratioText = (value: number | null, missing: string): string => (value === null ? missing : percent(value));
/** A return beyond the cost of equity, in points. */
export const pointsText = (value: number): string => `${formatNumber(value * 100, { decimals: 1, signed: true })} points`;
/** A return in the list: one on next to no capital says nothing by its size, and is told in full with the row. */
export const returnText = (value: number, text: (value: number) => string = percent): string => (Math.abs(value) <= 10 ? text(value) : value < 0 ? 'Under −1,000%' : 'Over 1,000%');

/** An office of the holding company in the middle of a sentence. */
const officeName = (line: string): string => lineName(line).replace(/^./, (letter) => letter.toLowerCase());
/** Where the result of an office's work stands, which the bank books. */
export const officeOwnText = ({ line, row }: Pick<OfficeWork, 'line' | 'row'>): string => words.offices.own.replace('{office}', officeName(line)).replace('{row}', lineName(row));
function broughtText({ fees, interest, direct, left }: OfficeWork): string {
  const income = fees + interest, { brought, lost } = words.offices;
  return (income < 0 ? lost.replace('{loss}', exact(-income)).replace('{left}', exact(-left)) : brought.replace('{income}', exact(income)).replace('{left}', exact(left))).replace('{direct}', exact(direct));
}
/** The offices whose work a row of the bank's has in it. */
export const officesIn = (row: Pick<PerformanceRow, 'key'>, { cut, offices }: Pick<PerformanceView, 'cut' | 'offices'>): readonly OfficeWork[] => (cut === 'line' ? offices.filter((one) => one.row === row.key) : []);
/** What a row is told of the offices whose work the bank books: of an office's own row where its result is, of the bank's row whose work it has in it. */
export function officeTexts(row: Pick<PerformanceRow, 'key' | 'business' | 'line' | 'part'>, { cut, offices, rows }: Pick<PerformanceView, 'cut' | 'offices' | 'rows'>): string[] {
  const { shared, alone, holds } = words.offices;
  const sharing = (one: OfficeWork) => shared.replace('{others}', one.others.map(({ line }) => lineName(line)).join(', '));
  const own = offices.filter((one) => row.part === null && (row.business === null ? row.line === one.line : row.business === one.id));
  return [
    ...own.flatMap((one) => {
      const bank = cut === 'line' ? rows.find((other) => other.key === one.row) : undefined;
      return [officeOwnText(one), broughtText(one), ...(one.others.length > 0 ? [sharing(one)] : bank ? [alone.replace('{pretax}', exact(bank.figures.pretax))] : [])];
    }),
    ...officesIn(row, { cut, offices }).flatMap((one) => [holds.replace('{office}', officeName(one.line)), ...(one.others.length > 0 ? [broughtText(one), sharing(one)] : [])]),
  ];
}

export interface FigureLine {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  /** How it is reckoned, and then with what: null where there is nothing to add to the sentence. */
  readonly how: string;
  readonly inputs: string | null;
}
/** Every figure of a part of the company, each with how it is reckoned and the amounts of these months that went into it. */
export function figureLines(f: PerformanceFigures, { coe, from, to, targets, services }: Pick<PerformanceView, 'coe' | 'from' | 'to' | 'targets' | 'services'>): FigureLine[] {
  const months = to - from + 1, { how } = words;
  const year = (cents: number) => (months === 12 ? exact(cents) : `${exact(cents)} over ${termText(months)}, as a year`);
  // A processor's line holds the bank's charge beside what clients pay (STATUS, item 96).
  const charged = services.some((part) => part.charge !== 0 && part.clients + part.charge === f.fees);
  const target = targets.length === 1 ? percent(targets[0] ?? 0) : `from ${percent(Math.min(...targets))} to ${percent(Math.max(...targets))}, as it was set each month`;
  const line = (id: string, label: string, value: string, says: string, inputs: string | null = null): FigureLine => ({ id, label, value, how: says, inputs });
  const ratio = (key: RatioKey, inputs: string): string => (f[key] === null ? `${missingText(key, f)}.` : inputs);
  return [
    line('interestIncome', 'Interest earned', exact(f.interestIncome), how.interestIncome),
    line('interestExpense', 'Interest paid', exact(f.interestExpense), how.interestExpense),
    line('fees', 'Fees', exact(f.fees), how.fees),
    line('gains', 'Gains on securities', exact(f.gains), how.gains),
    line('ftp', 'Funds transfer', exact(f.ftp), how.ftp),
    line('revenue', 'Revenue', exact(f.revenue), how.revenue, `${exact(f.interestIncome)} less ${exact(f.interestExpense)}, plus ${exact(f.fees)}, ${exact(f.gains)} and ${exact(f.ftp)}.`),
    line('provision', 'Provision', exact(f.provision), how.provision),
    line('direct', 'Direct costs', exact(f.direct), how.direct, f.payout > 0 ? `${exact(f.payout)} of it to partners and in commissions.` : null),
    line('allocated', 'Shared costs', exact(f.allocated), how.allocated),
    line('overhead', 'Overhead', exact(f.overhead), how.overhead),
    line('pretax', 'Income before tax', exact(f.pretax), how.pretax, `${exact(f.revenue)} less ${exact(f.provision)}, ${exact(f.direct)}, ${exact(f.allocated)} and ${exact(f.overhead)}.`),
    line('net', 'Net income', exact(f.net), how.net, `${exact(f.pretax)} less ${exact(f.tax)} of tax.`),
    line('capital', 'Capital', exact(f.capital), how.capital.replace('{target}', target), `${exact(f.rwa)} of risk-weighted assets. ${exact(f.operational)} of it is for mishaps.`),
    line('roe', 'Return on equity', ratioText(f.roe, missingText('roe', f)), how.roe, ratio('roe', `${year(f.net)}, over ${exact(f.capital)} less ${exact(f.operational)}.`)),
    line('raroc', 'Return on risk-adjusted capital', ratioText(f.raroc, missingText('raroc', f)), how.raroc, ratio('raroc', `${year(f.net)}, over ${exact(f.capital)}.`)),
    line('spread', 'Against the cost of equity', f.spread === null ? missingText('spread', f) : pointsText(f.spread), coe === null ? words.gaps.unvalued : how.spread.replace('{coe}', percent(coe)), ratio('spread', f.raroc === null || coe === null ? '' : `${percent(f.raroc)} less ${percent(coe)}.`)),
    line('averageBalance', 'Average balance', exact(f.averageBalance), how.averageBalance),
    line('realizedRate', 'Rate on the balance', f.realizedRate === null ? missingText('realizedRate', f) : formatPercent(f.realizedRate), how.realizedRate, ratio('realizedRate', `${exact(f.interestIncome)} less ${exact(f.interestExpense)}${months === 12 ? '' : `, as a year`}, over ${exact(f.averageBalance)}.`)),
    line('transactions', 'Work done', f.transactions === 0 ? words.missing.noCount : countText(f.transactions), how.transactions),
    line('price', 'Fees for each', f.price === null ? missingText('price', f) : priceText(f.price), how.price, ratio('price', `${exact(f.fees)} over ${countText(f.transactions)}.${charged ? ` ${words.services.price}` : ''}`)),
    line('originations', 'New loans', exact(f.originations), how.originations),
    line('expected', 'Losses to expect on them', exact(f.expected), how.expected),
  ];
}

const unit: Partial<Record<PerformanceSpan, string>> = { quarter: 'quarter', ytd: 'year', year: 'year' };
/** The months told, and why there are fewer than the period has. */
export function periodText({ from, to }: Pick<PerformanceView, 'from' | 'to'>, span: PerformanceSpan, now: MonthRef): string {
  const months = to - from + 1, last = monthAt(now, to).monthOfYear;
  const width = span === 'quarter' ? 3 : 12, gone = span === 'quarter' ? ((last - 1) % 3) + 1 : span === 'trailing' ? 12 : last;
  const short = [...(span === 'quarter' || span === 'year' ? (gone < width ? [`the ${unit[span] ?? ''} is not over by then`] : []) : []), ...(span !== 'month' && months < gone ? ['there are no earlier months'] : [])];
  const which = from === to ? monthNameAt(now, to) : `${monthNameAt(now, from)} to ${monthNameAt(now, to)}`;
  return span === 'month' ? `${which}.` : `${which}, ${months === 1 ? '1 month' : `${String(months)} months`}${short.length > 0 ? `: ${short.join(', and ')}` : ''}.`;
}
/** How long a part was there, where that is less than the months told. */
export function seenText({ seen, first }: Pick<PerformanceRow, 'seen' | 'first'>, { from, to }: Pick<PerformanceView, 'from' | 'to'>, now: MonthRef): string | null {
  const months = to - from + 1;
  if (seen >= months) return null;
  if (seen === 0 || first === null) return 'It has nothing on its books in these months.';
  return `It is on the books in ${String(seen)} of these ${String(months)} months, from ${monthNameAt(now, first)}. Its capital and balances are averaged over all ${String(months)}.`;
}
export function gapText({ why, since }: PerformanceGap, now: MonthRef): string {
  return why === 'before' ? (since === null ? words.gaps.noParent : words.gaps.before.replace('{month}', monthNameAt(now, since))) : words.gaps[why];
}
export const methodText = (methods: PerformanceView['methods']): string => (methods.length > 1 ? words.methods.both : words.methods[methods[0] ?? 'revenue']);
/** What the accounts do not tell apart; a sentence of the engine's that has no words of its own is left out here, and found by a test. */
export const unavailableText = (codes: readonly string[]): string[] => codes.flatMap((code) => words.unavailable.find((one) => one.code === code)?.says ?? []);
