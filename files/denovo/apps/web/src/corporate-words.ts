/**
 * What the engine writes of the company, its board, its stock and its debt, in the player's words, for Corporate, Home, the alerts and the change list.
 * As with a business (`business-words.ts`), the engine keeps its sentences as they were written and they are said again here: one that is always the
 * same, and every reason it gives for an order, is in `ui/corporate-records.json` (`reasons`); one with figures in it is a rule of `RULES`.
 * `test/corporate-words.test.ts` reads the engine's code for every sentence it can write there, and fails where one is not told.
 */
import { corporateRecordsUi, homeUi } from '@denovo/config';
import { formatMoneyFull, formatPercent } from '@denovo/ui/format';
import { monthOfGame } from './game-months';

const { acts, codes, words } = corporateRecordsUi;
/** The reasons of the board are Home’s too (`ui/home.json`), and have the same words here. */
const SAYS: ReadonlyMap<string, string> = new Map([...homeUi.board.reasons.filter(({ says }) => says !== ''), ...corporateRecordsUi.reasons].map(({ code, says }) => [code, says]));
const CODES = [...SAYS.keys()].sort((a, b) => b.length - a.length);
const lower = (text: string): string => text.replace(/^./, (first) => first.toLowerCase());
/** A sum of cents that may have parts of one. */
const perShare = (cents: string): string => formatMoneyFull(Math.abs(Number(cents)) / 100);
/** Whether it is shown as nothing. */
const none = (cents: string): boolean => perShare(cents) === perShare('0');

/** A list the engine joined with commas, some of whose entries hold a comma of their own. `known`: the entries there are, the longest first. */
export function entriesOf(text: string, known: readonly string[]): string[] {
  const out: string[] = [];
  for (let rest = text; rest !== ''; ) {
    const whole = known.find((code) => rest === code || rest.startsWith(`${code}, `)) ?? rest.split(', ')[0] ?? rest;
    out.push(whole);
    rest = rest.slice(whole.length).replace(/^, /, '');
  }
  return out;
}
/** Every reason of a list, each a sentence; null where one of them is unknown. */
function reasons(text: string): string | null {
  const all = [...new Set(entriesOf(text, CODES).map((code) => SAYS.get(code)))];
  return all.length > 0 && all.every((says) => says !== undefined) ? all.join(' ') : null;
}
/** A reason after what it is a reason for; nothing where there is none, and the reason as it stands where it is unknown. */
const because = (text: string | undefined): string => (text ? ` ${corporateSays(text) ?? text}` : '');

type Rule = readonly [sentence: RegExp, says: (...parts: string[]) => string | null];
const month = (number: string): string => monthOfGame(Number(number));
const order = (action: string): string => `The order “${acts[action] ?? codes[action] ?? lower(action)}”`;
const RULES: readonly Rule[] = [
  // The holding company and its supervisor (monitor.ts, organization.ts, applications.ts).
  [/^The Federal Reserve requests bank capital support\. Respond by month (\d+)\.$/, (due) => `The Federal Reserve calls on the holding company to put capital into the bank. Answer it by ${month(due)}.`],
  [/^Source of strength response (\w+)\.$/, (status) => words.support[status] ?? null],
  [/^File a parent remediation plan\. Cure by month (\d+)\.$/, (due) => `The holding company falls short of what its supervisor asks. It is to be put right by ${month(due)}.`],
  [/^Restore capital and management eligibility within (\d+) months\.$/, (months) => `A bank of the group no longer meets what a financial holding company must. Bring its capital and its rating for management back within ${months} months.`],
  [/^Financial holding company status took effect on day \d+\.$/, () => 'The holding company is a financial holding company from now on.'],
  [/^(.*) closed\. Subordinated debt is in receivership\.$/, (bank) => `${bank} was closed. The note of it that the bank held is now a claim on its receivership.`],
  [/^Board limit exceeded: (\w+)$/, (limit) => words.limits[limit] ?? null],
  [/^How will management restore (\w+) compliance\?$/, (limit) => (codes[limit] ? `The board asks how you will bring this back inside its limits: ${lower(codes[limit] ?? '')}.` : null)],
  // Dividends (dividends.ts).
  [/^Dividend (denied|arrears|omitted): (.*)$/, (status, why) => `${words.refused[status] ?? ''}${because(why)}`],
  // Common stock (common.ts, access.ts).
  [/^(\d+) shares( • ownership limitation applies)?( • board stopped remaining purchases or sales)?$/, (shares, limited, stopped) => `${Number(shares).toLocaleString('en-US')} shares.${limited ? ' The change of owners limits how much of older tax losses may be used.' : ''}${stopped ? ' The board stopped the rest.' : ''}`],
  [/^Set settlement (\d+) to (\d+) months from now\.$/, (from, to) => `It settles ${from} to ${to} months from now: choose a month between.`],
  [/^(\w+) • SEC (\w+)(?: • restore equity by month (\d+))?$/, (listing, filer, due) => { const [trades, files] = [words.listings[listing], words.filers[filer]]; return trades && files ? `${trades} ${files}${due ? ` Its equity is under what the listing asks, and is to be back by ${month(due)}.` : ''}` : null; }],
  [/^(\w+) • (.*)$/, (action, why) => (acts[action] ? `${order(action)}:${because(why)}` : null)],
  [/^(\w+) (settled|failed|expired|cancelled)\. (.*)$/, (action, status, why) => (acts[action] ? `${order(action)} ${words.orders[status] ?? ''}.${because(why)}` : null)],
  // Debt, preferred stock and notes held (instruments.ts, instrument-books.ts, bank-notes.ts).
  [/^Instrument \d+\. (.*)$/, (detail) => `Debt, preferred stock and notes:${because(detail)}`],
  [/^Contract reset to ([\d.]+)%\.$/, (rate) => `A rate that is reset every few years is now ${formatPercent(Number(rate) / 100)}.`],
  [/^Issuer downgraded to (\S+)$/, (grade) => `The bank that issued a note the bank holds is now rated ${grade}.`],
  [/^(\w+) (settled|denied)\. (.*)$/, (action, status, why) => (codes[action] ? `${order(action)} ${words.orders[status] ?? ''}.${status === 'settled' ? '' : because(why)}` : null)],
  // Ratings (ratings.ts).
  [/^(.*) (bank|parent) (\S+) to (\S+), (\w+)(, on watch)?$/, (agency, whose, from, to, outlook, watch) => `${agency} ${from === to ? `keeps ${whose === 'bank' ? 'the bank' : 'the holding company'} at ${to}` : `rates ${whose === 'bank' ? 'the bank' : 'the holding company'} ${to}${from === 'NR' ? '' : `, after ${from}`}`}. The outlook is ${outlook}.${watch ? ' It is on watch for a change.' : ''}`],
  [/^(.*) withdrew (bank|parent) coverage\.$/, (agency, whose) => `${agency} no longer rates ${whose === 'bank' ? 'the bank' : 'the holding company'}.`],
  // Shareholders and the stock (shareholders.ts, trading.ts).
  [/^Shareholder campaign seeks (.*)\. Board response requested\.$/, (demand) => (words.demands[demand] ? `Shareholders are campaigning for ${words.demands[demand] ?? ''}. They ask the board for an answer.` : null)],
  [/^Quarterly EPS (-?[\d.]+) cents\. (?:No prior consensus\.|Gap (-?[\d.]+) cents\.)$/, (earned, gap) => `The quarter ${none(earned) ? 'came to' : Number(earned) < 0 ? 'lost' : 'earned'} ${perShare(earned)} a share. ${gap === undefined ? 'Nobody had forecast it.' : Number(gap) === 0 ? 'That is what was forecast.' : none(gap) ? 'That is about what was forecast.' : `That is ${perShare(gap)} ${Number(gap) > 0 ? 'better' : 'worse'} than was forecast.`}`],
  [/^Management guidance • (\w+)$/, (action) => words.guidance[action] ?? null],
  [/^Research coverage • (\d+)$/, (analysts) => (Number(analysts) === 0 ? 'No analyst follows the stock any more.' : `${analysts} ${analysts === '1' ? 'analyst follows' : 'analysts follow'} the stock.`)],
  [/^Index membership • (.*)$/, (names) => (names === 'none' ? 'The stock is in no index now.' : `The stock is now in: ${names}.`)],
  [/^Ordinary dividend • (\w+)$/, (kind) => (words.dividend[kind] ? `The regular dividend ${words.dividend[kind] ?? ''}.` : null)],
];

/** The sentence the player reads for one of the engine's about the company; null where it is none of these. */
export function corporateSays(text: string): string | null {
  const known = SAYS.get(text) ?? reasons(text);
  if (known) return known;
  for (const [pattern, says] of RULES) {
    const parts = pattern.exec(text)?.slice(1), told = parts ? says(...parts) : null;
    if (told !== null) return told;
  }
  return null;
}
