/**
 * What the game writes of a business, in the player's words: the news the engine logs (alerts, Home, the briefing), the
 * lines of the month's change list, and why an order was refused. The engine keeps its sentences as they were written,
 * amounts in cents, months by number and businesses by "treasury #1"; a saved sentence is never reworded, so it is read
 * here and said again. A sentence that is always the same is in `ui/businesses.json` (`events`); one with figures in it is
 * a rule of `RULES`. One that no rule knows is shown as it stands, with its amounts, months and names put right.
 *
 * A family of businesses adds a sentence of its own here, with a line in `test/business-words.test.ts`, which reads the
 * engine's code for every sentence it can write and fails where one is not told.
 */
import { businessesUi, companyName, poolsUi, programsConfig, swapsUi, syndicationsUi, tiersConfig } from '@denovo/config';
import type { ChangeEntry, ValidationResult } from '@denovo/sim';
import { formatMoney, formatMoneyFull, formatPercent, formatShareSet } from '@denovo/ui/format';
import { corporateSays, entriesOf } from './corporate-words';
import { askedIn, monthOfGame } from './game-months';
import { barKnown, barText, catalogLink, lineClosed, lineName, lineNeeded, reasonText } from './screens/businesses/words';

const words = businessesUi;
/** An outside company as the engine writes it in a sentence: one it keeps by a key is told by its name. */
const named = (company: string): string => (/^[a-z]+[A-Z\d]/.test(company) ? companyName(company) : company);
/** A sentence, what it is about where it does not begin with the business (a line of the catalog or a subject of the config, or the part of the sentence that names it), and what the player reads. */
type Rule = readonly [sentence: RegExp, subject: string | ((...parts: string[]) => string) | null, says: (...parts: string[]) => string];

/** An amount as the engine writes it, in cents. One of less than a dollar keeps its cents: it is not nothing. */
const money = (cents: string | number): string => { const dollars = Number(cents) / 100; return dollars !== 0 && Math.abs(dollars) < 1 ? formatMoneyFull(dollars) : formatMoney(dollars); };
/** A share of the business’s own terms, as it was set. */
const percent = (share: string): string => formatShareSet(Number(share));
/** A count that may be of parts: customers of a month, people of half a post. */
const count = (value: string): string => (some(value) && Math.abs(Number(value)) < 0.05 ? 'fewer than 0.1' : (Math.abs(Number(value)) >= 10 ? Math.round(Number(value)) : Number(Number(value).toFixed(1))).toLocaleString('en-US'));
/** Whether there is any of it: a sentence leaves out what came to nothing, or says so in a word, and never writes "0". */
const some = (value: string | undefined): boolean => Number(value ?? 0) !== 0;
const many = (value: string, one: string, more = `${one}s`): string => `${count(value)} ${count(value) === '1' ? one : more}`;
const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());
const lower = (text: string): string => text.replace(/^./, (first) => first.toLowerCase());
const ended = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

export { monthOfGame };

/** The parts of a month's tally that came to something: "blocked $1.2M, late $40K". */
const tally = (parts: readonly (readonly [amount: string, says: (amount: string) => string])[], none = 'Nothing moved.'): string => {
  const told = parts.filter(([amount]) => some(amount)).map(([amount, says]) => says(amount));
  return told.length > 0 ? ended(capital(told.join(', '))) : none;
};
/** Several tallies, each a sentence of its own; those with nothing in them are left out. */
const tallies = (none: string, ...all: readonly (readonly (readonly [amount: string, says: (amount: string) => string])[])[]): string => all.map((parts) => tally(parts, '')).filter(Boolean).join(' ') || none;
const sum = (what: string) => (cents: string) => `${money(cents)} ${what}`;

/** A list the engine joined with commas, some of whose entries hold a comma of their own. */
const entries = (text: string, known: readonly string[]): string[] => entriesOf(text, [...known].sort((a, b) => b.length - a.length));
const BARS = words.bars.map((bar) => bar.code);
const barsText = (text: string): string => entries(text, BARS).map((bar) => barKnown(bar) ?? ended(capital(plain(bar)))).join(' ');

/** Why a desk took nothing, or left a piece of work, or why an order for money came to nothing: the engine's word in words, or as it stands. */
export const why = (reason: string): string => (reason === 'suspended' ? 'It is stopped.' : Object.hasOwn(REFUSED, reason) ? (REFUSED[reason] ?? '') : words.reasons.some((entry) => entry.code === reason) || reason in words.stages ? (reasonText(reason) ?? '') : (refusalOf(reason) ?? ended(capital(plain(reason)))));

/** Why a swap was not signed or an issue not sold, as the pages of those businesses say it. */
const REFUSED: Readonly<Record<string, string>> = { ...swapsUi.refused, ...poolsUi.refused };
/** The reasons with words of their own, the longest first: the engine writes one and a name after it with a space between. */
const REASONS = words.reasons.map((entry) => entry.code).concat('suspended').sort((a, b) => b.length - a.length);
/** What the board said, where the engine tells that money waits for it. */
const boardSaid = (reason: string): string => /^The board does not consent: (.+)\.$/.exec(reason)?.[1] ?? reason;
/** A refusal's own word, a bar of the business, or nothing where neither list has it. */
const refusalOf = (reason: string): string | null => words.refusals.find((entry) => entry.code === boardSaid(reason))?.says ?? barKnown(reason);

const PRICES: Readonly<Record<string, string>> = { discount: 'discounted', standard: 'usual', premium: 'premium' };
const priced = (price: string): string => PRICES[price] ?? price;
export const CHANNELS: Readonly<Record<string, string>> = { retail: 'Its own offices', direct: 'Direct to borrowers', broker: 'Brokers', correspondent: 'Other lenders' };
const DELIVERIES: Readonly<Record<string, string>> = { aggregator: 'sold to an investor', cash: 'sold to an agency for cash', swap: 'swapped with an agency for securities', ginnie: 'pooled into Ginnie Mae securities' };
const PROGRAM_ORDERS: Readonly<Record<string, string>> = { search: 'Its search for programs', bid: 'Your bid', decline: 'The offer', renew: 'The renewal', verify: 'The check of its records', transfer: 'The transfer', discrepancy: 'Records', failure: 'The provider', withdrawal: 'The withdrawal', terminate: 'The end of the agreement' };
const by = (who: string): string => (who === 'order' ? 'your order' : 'the rule');

/** The engine's review of what came to sign a new kind of holding: "Signed bond client 4 for 100 cents (policy), ...". */
const signed = (text: string): string => text.replace(/ for (\d+) cents \((\w+)\)/g, (_, cents: string, who: string) => ` for ${money(cents)} (${by(who)})`);
/** What was left of what was asked, by the reasons, with no client's number. */
function left(text: string | undefined): string {
  if (!text) return '';
  const reasons = [...text.matchAll(/(\d+): (.*?)(?=, \d+: |$)/g)].map((match) => why(match[2] ?? ''));
  return ` Left ${many(String(reasons.length), 'other')}: ${lower([...new Set(reasons)].join(' '))}`;
}
/** How a desk stands as its month opens: free, held by your bounds, or stopped. */
const standing = (text: string): string => (text === 'Inside the player’s bounds' ? 'It works inside your bounds.' : text === 'Staff and policy' || text === 'Team and utilization' ? 'As its people and your policy allow.' : text === 'Open exposure' ? 'Held down while a swap stands open on one side.' : text === 'Prior risk review' ? 'Held down after its last issue lost ground.' : why(text));

/** How a desk stands that takes nothing new, whatever its terms and its people would leave room for. */
const ENDS = new Set(['suspended', 'runoff']);
/** What became of a client bank of a processor in a month, by the engine's word for it: with the sum it was paid for or lost, and with none. */
const CLIENT_NEWS: Readonly<Record<string, readonly [none: string, sum: string]>> = {
  'gave notice after an outage': ['gave notice after an outage', 'gave notice after an outage and has left, owing {sum}'],
  'gave notice for work left undone': ['gave notice for work left undone', 'gave notice for work left undone and has left, owing {sum}'],
  'does not renew': ['does not renew its contract', 'has not renewed its contract and has left, owing {sum}'],
  'gave notice in the downturn': ['gave notice in the downturn', 'gave notice in the downturn and has left, owing {sum} for the months it had signed for'],
  'failed, bills lost': ['failed', 'failed, bills lost {sum}'],
  'was given notice as the business closes': ['was given notice as the business closes', 'was given notice as the business closes, and its deposit of {sum} went back'],
  'was given notice': ['was given notice', 'was given notice and has left, owing {sum}'],
  'conversion given up, deposit refunded': ['is not brought over after all', 'is not brought over after all, and its deposit of {sum} went back'],
  'is live, conversion cost': ['is served from the month after', 'is served from the month after. Bringing its accounts over cost {sum}'],
  'bill lost': ['left a bill unpaid', 'left a bill of {sum} unpaid, which is lost'],
  'conversion slipped a month': ['conversion slipped a month', 'conversion slipped a month, at a cost of {sum}'],
};
/** One clause of a processor's month: a client bank's news, an outage of the platform, or accounts that had to wait. */
function processorClause(text: string): string {
  const refused = /^(Client bank \d+) refused: (.*)$/.exec(text), signed = /^(Client bank \d+) signed for (\d+) accounts$/.exec(text), outage = /^Outage of (\d+) hours, credits (\d+) cents, repair (\d+)$/.exec(text), queue = /^(\d+) accounts waited for (people|platform)$/.exec(text);
  if (refused) return `${refused[1] ?? ''} was not taken on. ${why(refused[2] ?? '')}`;
  if (signed) return `${signed[1] ?? ''} signed for ${many(signed[2] ?? '0', 'account')}`;
  if (outage) return tally([[outage[1] ?? '0', (hours) => `its platform was down for ${many(hours, 'hour')}`], [outage[2] ?? '0', sum('given back to clients for it')], [outage[3] ?? '0', sum('spent on repair')]]);
  if (queue) return `${many(queue[1] ?? '0', 'account')} waited: ${queue[2] === 'people' ? 'its people had no time for more' : 'its platform had no room for more'}`;
  const [, bank = '', told = '', cents] = /^(Client bank \d+) (.*?)(?: (\d+) cents)?$/.exec(text) ?? [], says = CLIENT_NEWS[told];
  return says ? `${bank} ${cents === undefined ? says[0] : says[1].replace('{sum}', money(cents))}` : plain(text);
}
const processorMonth = (text: string): string => text.split('. ').map((clause) => ended(processorClause(clause))).join(' ');

/** What came of a program's order or of its month, whatever order stood beside it; the rest follows the order's own name. */
const PROGRAM_RESULTS: Readonly<Record<string, string>> = {
  'Bid refused': 'Your bid was refused',
  Declined: 'The offer was declined',
  'Independent records verified': 'An outside check found the records of its programs in order',
  'Provider failed. Verify owner file': 'The company behind a program has failed. Its list of account owners is to be checked',
  'Records differ. Settlement held': 'The records of a program differ from its own. Its settlement is held',
  Renewed: 'The agreement was renewed',
  'Renewal refused': 'The renewal was refused',
  'Transfer settled': 'The accounts were handed over',
};
/** An order for a program that wrote no result of its own: it was held up, or takes effect by itself. */
const PROGRAM_ORDERED: Readonly<Record<string, string>> = {
  verify: 'The check of a program’s records was not made',
  transfer: 'The accounts of a program were not handed over',
  withdrawal: 'The money of a program is withdrawn',
  terminate: 'The agreement of a program is ended',
};
/** What was ordered for a program and what came of it, before what is spent on the search; nothing where neither is there. */
function programText(action: string, result: string): string {
  const says = PROGRAM_RESULTS[result] ?? (result === '' ? PROGRAM_ORDERED[action] : `${PROGRAM_ORDERS[action] ?? 'Its programs'}: ${lower(result)}`);
  return says ? `${says}. ` : '';
}

/** The terms that go on by hand as a rule had them, by the engine's name for each. */
const KEPT_TERMS: Readonly<Record<string, (figure: string) => string>> = {
  growth: (most) => (some(most) ? `It may take up to ${many(most, 'new customer')} a month.` : 'The most new customers it may take a month is set to 0.'),
  posture: () => 'Its team is kept lean.',
  concession: (share) => (some(share) ? `A concession of ${percent(share)} on fees.` : 'No concession on fees.'),
  fraction: (share) => (some(share) ? `Up to ${percent(share)} of spare balances swept.` : 'No sweeps.'),
  tier: (tier) => `Cards go to customers down to ${lower(tiersConfig.consumer.names[Number(tier) - 1] ?? `tier ${tier}`)} credit.`,
  spread: (spread) => `The cards charge prime plus ${(100 * Number(spread)).toFixed(2)}%.`,
  review: (review) => (review === 'true' ? 'Its outside review goes on.' : `Credit lines are ${{ hold: 'kept', raise: 'raised', cut: 'cut' }[review] ?? 'kept'} at review.`),
  rate: (rate) => `Cash swept into deposits is paid ${formatPercent(Number(rate))}.`,
  free: (free) => `Research is ${free === 'true' ? 'free' : 'charged for'}.`,
  ltv: (ltv) => `Clients may borrow up to ${percent(ltv)} of their securities.`,
  rent: (cents) => `Boxes cost ${money(cents)} a month.`,
  price: (price) => `It charges the ${priced(price)} fee.`,
  closers: (closers) => `It is to have ${many(closers, 'closer')}.`,
  'writing.price': (price) => `It writes policies at ${priced(price)} rates.`,
  'invest.share': (share) => (some(share) ? `Up to ${percent(share)} of what it holds for policyholders goes into bonds.` : 'It puts nothing it holds for policyholders into bonds.'),
  'invest.own': (share) => (some(share) ? `Up to ${percent(share)} of its own money goes into bonds.` : 'It puts none of its own money into bonds.'),
  'invest.other': (share) => (some(share) ? `Up to ${percent(share)} of its bonds are companies’.` : 'It buys no companies’ bonds.'),
};

const RULES: readonly Rule[] = [
  // Every business: its filing, its opening, its money (lifecycle.ts, settle.ts, agency-license.ts).
  [/^filed (.*)$/, null, (kinds) => `Its papers are filed. It waits for ${[...new Set(kinds.split(', ').map((kind) => lower(words.reviews[kind as keyof typeof words.reviews] ?? kind)))].join(', and for ')}.`],
  [/^(\w+) (granted|refused)$/, null, (kind, answer) => `${words.reviews[kind as keyof typeof words.reviews] ?? 'Its review'}: ${answer}.`],
  // What a stopped dealer or corporation signed and left, and a stopped processor's papers, are told by their own rules further down.
  [/^suspended\. (?!Signed |Contracts sent |Notice to )(.*)$/, null, (bars) => `It is stopped and takes nothing new. ${barsText(bars)}`],
  [/^sale proposed at (\d+) cents, no buyer\. .*$/, null, (cents) => `It was offered for ${money(cents)}. Nobody bought it, and it goes on as before.`],
  [/^Provider (.*) terminated networking at the asset review\. .*$/, null, (name) => `${named(name)} has ended the agreement: too little business came. It winds down.`],
  [/^(Title insurer|Closing manager|Lead insurer|Named officers) declined the agreement$/, null, (who) => `The ${lower(who)} declined the agreement. The business does not open.`],
  [/^(Merchant processor|Processing agreement|NDFI mandate|ABL contract|Warehouse contract|Respondent agreement|Clearing provider|issuer) declined(?: the contract)?$/, null, () => 'The outside company declined the agreement. The business does not open.'],
  [/^(capitalize|commit|advance|distribute) (\d+) cents (.*)$/, null, (action, cents, result) => {
    const what = { capitalize: `${money(cents)} of capital from its owner`, commit: `${money(cents)} to set it up`, advance: `A loan of ${money(cents)} from the bank`, distribute: `${money(cents)} to be sent home` }[action] ?? money(cents);
    return result === 'settled' ? `${what}: paid.` : `${what}: not paid. ${why(result)}`;
  }],
  [/^agreement renewed to month (\d+)$/, null, (month) => `Its agreement is renewed, and runs until ${monthOfGame(Number(month))}.`],
  [/^replacement license filed, review due (\d+)$/, null, (month) => `A new license is filed for. The answer is due in ${monthOfGame(Number(month))}.`],
  // Service desks (clearing.ts, treasury.ts, cards.ts, merchant.ts, baas.ts).
  // One that is stopped, winds down or has nobody free for more aims at nothing this month, whatever its terms say.
  [/^([A-Za-z_]+) (service backlog|cash short|intake stopped) → \d+ producers, \w+, intake room 0\.00$/, (line) => line, (_, cause) => ({ 'service backlog': 'It takes nobody new: work waiting comes first.', 'cash short': 'It takes nobody new: it is short of cash.' }[cause] ?? 'It takes nothing new.')],
  [/^([A-Za-z_]+) (service backlog|cash short|intake stopped|controls pending|hiring|staff and utilization limits) → (\d+) producers, (\w+), intake room ([\d.]+)$/, (line) => line, (_, cause, people, price, room) =>
    `${some(room) ? `Room for ${many(room, 'new customer')}.` : 'No room for new customers.'} ${some(people) ? `It aims at ${many(people, 'person', 'people')} to bring in business, at the ${priced(price)} price.` : `Nobody is planned to bring in business. Its price is the ${priced(price)} one.`} ${{ 'service backlog': 'Work waiting comes first.', 'cash short': 'It is short of cash.', 'intake stopped': 'It takes nothing new.', 'controls pending': 'What it runs on is not ready for it, or not working.', hiring: 'It is hiring.' }[cause] ?? 'Its people and your limits set the room.'}`],
  // What a rule had in force, going on by hand (who-decides.ts): those terms alone, each by its name.
  [/^Kept by hand: (.*)$/, null, (terms) => `Kept as it was when you took it by hand. ${terms.split(', ').map((term) => { const [name = '', figure = ''] = term.split(' '); return KEPT_TERMS[name]?.(figure) ?? ended(capital(plain(term))); }).join(' ')}`],
  [/^([A-Za-z_]+) queue ([\d.]+), refused ([\d.]+)( — cash short)?$/, (line) => line, (_, queue, refused, short) =>
    [tally([[queue, (n) => `${many(n, 'customer')} waiting to be served`], [refused, (n) => (some(queue) ? `${count(n)} turned away` : `${many(n, 'customer')} turned away`)]], short ? '' : 'Nobody waits to be served, and nobody was turned away.'), short ? 'It is short of cash.' : ''].filter(Boolean).join(' ')],
  [/^Runoff, contract termination (\d+) cents$/, null, (cents) => `It has begun to wind down. Ending its contracts costs ${some(cents) ? money(cents) : 'nothing'}.`],
  [/^Transfer to (.*) at (\d+) cents$/, null, (name, cents) => `Its customers are handed over to ${named(name)}, at ${some(cents) ? `a cost of ${money(cents)}` : 'no cost'}.`],
  [/^No processing or item fees pending prerequisites for (.*)$/, 'treasury', (names) => `No fees come from ${names.split(', ').map((name) => lower(lineName(name))).join(', ')} until what it needs is there.`],
  [/^(Risk or queue|Service terms) → (\d+) modules, (\w+) ([\d.]+), concession ([\d.]+)$/, 'treasury', (cause, modules, sweep, fraction, concession) => `${some(modules) ? many(modules, 'service') : 'No services'} offered. ${sweep === 'off' || Number(fraction) === 0 ? 'No sweeps.' : `Up to ${percent(fraction)} of spare balances swept.`} ${Number(concession) === 0 ? 'No concession on fees.' : `A concession of ${percent(concession)} on fees.`}${cause === 'Risk or queue' ? ' Held down while work waits or the bank is under stress.' : ''}`],
  [/^Office (\d+) → (\d+) boxes at (\d+) cents, (\d+) released$/, 'boxes', (_, boxes, rent, released) => `${some(boxes) ? `${count(boxes)} boxes at ${money(rent)} a month` : 'It has no boxes there'}${Number(released) ? `, ${count(released)} given up` : ''}.`],
  [/^Issue up to tier (\d+), prime \+ ([\d.]+)%, (\w+) lines, (\w+) rewards$/, 'ownCards', (tier, spread, review, reward) => `Cards go to customers down to ${lower(tiersConfig.consumer.names[Number(tier) - 1] ?? `tier ${tier}`)} credit, at prime plus ${spread}%. Credit lines are ${{ hold: 'kept', raise: 'raised', cut: 'cut' }[review] ?? 'kept'} at review. ${{ none: 'No rewards.', premium: 'A partner’s rewards.', cash: 'Cash back.' }[reward] ?? ''}`.trim()],
  [/^Issued ([\d.]+), converted ([\d.]+)\. Partner keeps all prior receivables\.$/, 'ownCards', (won, converted) => `${some(won) ? many(won, 'card') : 'No cards'} issued${Number(converted) ? `, ${count(converted)} taken over from the agent program, whose old balances stay with its issuer` : ''}.`],
  [/^Agent cards activated ([\d.]+), compensation (-?\d+) cents$/, 'agentCards', (cards, cents) => `${some(cards) ? many(cards, 'new card') : 'No new cards'} in use.${some(cents) ? ` ${money(cents)} earned.` : ''}`],
  [/^Merchant (\w+), processing (\d+) cents, held (\d+), loss (\d+), recovery (\d+)(\. Reconcile processor statement\.)?( Transferred\.| Transfer refused\.)?$/, 'merchants', (_, volume, held, loss, recovered, reconcile, transfer) =>
    `${some(volume) ? `${money(volume)} of card sales` : 'No card sales'} processed${Number(held) ? `, ${money(held)} held back` : ''}${Number(loss) ? `, ${money(loss)} lost` : ''}${Number(recovered) ? `, ${money(recovered)} recovered` : ''}.${reconcile ? ' The processor’s statement does not agree and is to be settled.' : ''}${transfer ? (transfer.includes('refused') ? ' Its merchants were not handed over.' : ' Its merchants were handed over.') : ''}`],
  [/^([A-Za-z_]+) (Quarterly offer update|[A-Z].*?)\. (\d+) registrations, (\d+) active\.$/, (line) => line, (_, result, accounts, active) => `${result === 'Quarterly offer update' ? 'The offers of outside programs have changed' : (PROGRAM_RESULTS[result ?? ''] ?? result)}. ${some(accounts) ? `${many(accounts, 'account')}, ${some(active) ? count(active) : 'none'} in use` : 'It has no accounts'}.`],
  [/^(\w+) (.*), digital cents (\d+)$/, null, (action, result, cents) => `${programText(action, result)}${some(cents) ? `${money(cents)} a month spent` : 'Nothing is spent'} on finding customers online.`],
  // Trust, wealth, brokerage and agency (trust.ts, wealth.ts, brokerage-books.ts, dealer.ts, clearing.ts).
  [/^Trust (targeted review\. )?([\d.]+) mandates, (\d+) client cents, reversals (\d+)$/, 'trust', (review, mandates, assets, reversals) => `${review ? 'Its examiners looked at it. ' : ''}${some(mandates) ? `${many(mandates, 'client')} with ${money(assets)} in its care` : 'It has no clients'}${Number(reversals) ? `, ${money(reversals)} of fees given back` : ''}.`],
  [/^Wealth (advisor left\. )?(Service interrupted\. )?([\d.]+) mandates, score ([\d.]+), fees (-?\d+) cents$/, 'wealth', (departed, stopped, mandates, score, fees) => `${departed ? 'An adviser has left. ' : ''}${stopped ? 'Service was interrupted. ' : ''}${some(mandates) ? many(mandates, 'client') : 'It has no clients'}${some(fees) ? `, ${money(fees)} of fees` : ''}.${some(mandates) ? ` What clients think of it stands at ${Number(score).toFixed(1)} of 100.` : ''}`],
  [/^Sweep ([\d.]+), credit LTV ([\d.]+), research (free|paid)$/, null, (rate, ltv, research) => `Cash swept into deposits is paid ${formatPercent(Number(rate))}. Clients may borrow up to ${percent(ltv)} of their securities. Research is ${research === 'free' ? 'free' : 'charged for'}.`],
  [/^(\d+) cents per owner$/, null, (cents) => `${money(cents)} each`],
  [/^Brokerage (.*?)\. Sweep (\d+) cents\. Calls at bank (\d+), dealer (\d+)(\. Crypto trading halted\.)?$/, 'brokerage', (_, sweep, bank, dealer, halted) => `${some(sweep) ? `${money(sweep)} of clients’ cash is` : 'None of clients’ cash is'} swept into deposits. ${tally([[bank, sum('of calls on loans at the bank')], [dealer, sum('of calls at the dealer')]], 'No client has to add collateral.')}${halted ? ' Trading in crypto is halted.' : ''}`],
  [/^Margin charged (\d+), recovered (\d+) cents$/, 'brokerDealer', (charged, recovered) => `Loans to clients on margin: ${lower(tally([[charged, sum('written off')], [recovered, sum('recovered')]]))}`],
  [/^Delivered ([\d.]+) units\. Retain all other mandates and claims\.$/, null, (units) => `${some(units) ? many(units, 'account') : 'No accounts'} moved to the bank’s own broker-dealer. The rest stay where they are.`],
  [/^Agency placed (-?\d+) cents, renewals ([\d.]+), refunds (\d+) cents, complaints ([\d.]+)$/, 'agency', (placed, renewals, refunds, complaints) => tally([[placed, sum('of premium placed')], [renewals, (n) => many(n, 'policy renewed', 'policies renewed')], [refunds, sum('given back')], [complaints, (n) => many(n, 'complaint')]], 'No premium placed and no policy renewed.')],
  // Secured credit (abl.ts, ndfi.ts, warehouse.ts, correspondent.ts).
  [/^ABL file \d+ has no saleable collateral\. .*$/, 'abl', () => 'One failed borrower’s collateral could not be sold. The bank keeps its claim, and the sale is to be reported again.'],
  [/^ABL file \d+ is waiting for (.*)$/, 'abl', (what) => `One borrower’s file waits for ${what.startsWith('verified') ? 'its lien or its collateral to be put right' : 'its settlement'}.`],
  [/^ABL audits (\d+), new (\d+), renewals (\d+), cents blocked (\d+), deficient (\d+), late (\d+), charged (\d+), recovered (\d+), released (\d+)(, servicing transferred only)?$/, 'abl', (audits, won, renewed, blocked, short, late, charged, recovered, released, transfer) =>
    `${tally([[audits, (n) => many(n, 'field audit')], [won, (n) => many(n, 'new borrower')], [renewed, (n) => many(n, 'line renewed', 'lines renewed')], [released, (n) => many(n, 'lien released', 'liens released')], [blocked, sum('withheld')], [short, sum('short of collateral')], [late, sum('late')], [charged, sum('written off')], [recovered, sum('recovered')]])}${transfer ? ' Its servicing was handed over. The loans stay with the bank.' : ''}`],
  [/^NDFI new (\d+), renewals (\d+), cents called (\d+), collected (\d+), failed calls (\d+), blocked (\d+), deficient (\d+), late (\d+), charged (\d+), recovered (\d+), released (\d+)(, servicing transferred only)?$/, 'fund_finance', (won, renewed, called, collected, failed, blocked, short, late, charged, recovered, released, transfer) =>
    `${tally([[won, (n) => many(n, 'new fund')], [renewed, (n) => many(n, 'line renewed', 'lines renewed')], [released, (n) => many(n, 'pledge released', 'pledges released')], [called, sum('called from investors')], [collected, sum('collected')], [failed, sum('called and not paid')], [blocked, sum('withheld')], [short, sum('short of collateral')], [late, sum('late')], [charged, sum('written off')], [recovered, sum('recovered')]])}${transfer ? ' Its servicing was handed over. The loans stay with the bank.' : ''}`],
  [/^Warehouse cents pending (\d+), curtailed (\d+), queued releases (\d+), discharged (\d+), deficient (\d+), late (\d+), charged (\d+), recovered (\d+), renewals (\d+)(, successor servicing only)?$/, 'warehouse_lending', (pending, curtailed, queued, discharged, short, late, charged, recovered, renewed, transfer) =>
    `${tally([[pending, sum('of draws waiting')], [curtailed, sum('paid down on aged loans')], [queued, (n) => many(n, 'release waiting', 'releases waiting')], [discharged, (n) => many(n, 'line released', 'lines released')], [short, sum('short of collateral')], [late, sum('late')], [charged, sum('written off')], [recovered, sum('recovered')], [renewed, (n) => many(n, 'line renewed', 'lines renewed')]])}${transfer ? ' Its servicing was handed over. The loans stay with the bank.' : ''}`],
  [/^Respondents (\d+), withdrawals (\d+), drawn (\d+), pending (\d+), estate (\d+), blocked (\d+), watch or late (\d+), loss (\d+) cents$/, 'correspondent_banking', (banks, withdrawn, drawn, pending, estate, blocked, impaired, loss) =>
    `${some(banks) ? many(banks, 'client bank') : 'No client banks'}. ${tally([[withdrawn, sum('withdrawn')], [drawn, sum('drawn on its lines')], [pending, sum('of draws waiting')], [estate, sum('owed by failed banks')], [blocked, sum('withheld')], [impaired, sum('on watch or late')], [loss, sum('lost')]])}`],
  // Mortgages, servicing, guaranteed loans and leases (mortgage.ts, servicing.ts, sba.ts, equipment.ts).
  [/^(\w+) \/ (\w+) \/ (.*) \/ (\d+) cents \/ ([\d.]+) hedge$/, null, (channel, delivery, state, cents, hedge) => `${CHANNELS[channel] ?? 'Loans'}, ${DELIVERIES[delivery] ?? 'sold'}. ${state === 'ready' ? (some(cents) ? `Up to ${money(cents)} this month` : 'No room for more this month') : ended(why(state)).slice(0, -1)}. ${Number(hedge) ? `${percent(hedge)} of what is promised to borrowers is hedged.` : 'What is promised to borrowers is not hedged.'}`],
  [/^Mortgage #\d+ fallout (\d+), excess hedge (\d+), buyout (\d+) cents$/, 'mortgage', (fallout, excess, buyout) => tally([[fallout, sum('of loans given up by borrowers')], [excess, sum('hedged beyond need')], [buyout, sum('bought back')]])],
  [/^(surrender|retain|release) \/ (.*) \/ (\d+) cents available \/ (\d+) contract cents$/, null, (choice, state, room, added) => `${{ surrender: 'Its contracts are handed over.', retain: 'It keeps the servicing of loans the bank sells.', release: 'The servicing goes with the loans the bank sells.' }[choice] ?? ''} ${state === 'ready' ? (some(room) ? `Room for ${money(room)} of loans.` : 'No room for more loans.') : why(state)}${Number(added) ? ` ${money(added)} taken on for other owners.` : ''}`],
  [/^Released \/ (.*)$/, null, (reason) => `The servicing went with the loans sold. ${why(reason)}`],
  [/^Servicing #\d+ added (\d+), transferred (\d+), advances (\d+), impairment (-?\d+), unpaid (\d+) cents(?:, opening trust principal (\d+), advances (\d+) cents)?( \/ duties discharged)?$/, 'servicing', (added, moved, advances, impaired, unpaid, trust, owed, done) =>
    `${tally([[added, sum('of loans added')], [moved, sum('handed over')], [advances, sum('advanced for borrowers')], [String(Math.max(0, Number(impaired))), sum('written off its rights')], [String(Math.max(0, -Number(impaired))), sum('of earlier write-downs of its rights come back')], [unpaid, sum('of its bills unpaid')]])}${Number(trust) ? ` It opened the month with ${money(trust)} of borrowers’ payments in its care${Number(owed) ? ` and ${money(owed)} advanced` : ''}.` : ''}${done ? ' It has served its last loan and is closed.' : ''}`],
  [/^(.*?) (\d+) prior files (\d+) slots ([\d.]+) sale share ([\d.]+) fee( transfer requested| )?$/, 'sba', (state, files, slots, sold, fee, transfer) => ENDS.has(state) ? `${why(state)}${transfer?.trim() ? ' Its servicing is to be handed over.' : ''}` : `${{ PLP: 'The bank approves loans on the agency’s behalf.', 'standard review': 'The agency reviews each loan.', 'SBA lender approval required': 'It needs the agency’s approval as a lender.' }[state] ?? why(state)} ${some(slots) ? `Room for ${many(slots, 'loan')}` : 'No room for loans'} this month, after ${some(files) ? count(files) : 'none'} in the past. ${Number(sold) ? `${percent(sold)} of the guaranteed part is sold, for a servicing fee of ${formatPercent(Number(fee))}.` : 'None is sold.'}${transfer?.trim() ? ' Its servicing is to be handed over.' : ''}`],
  [/^SBA servicing transfer refused for (claim|arrears|repaid)$/, 'sba', (reason) => `Its servicing was not handed over: ${{ claim: 'a claim on the guarantee is open', arrears: 'some loans are behind', repaid: 'no loans are left' }[reason] ?? ''}.`],
  [/^SBA cents sold (\d+), remitted (\d+), claim (\d+), transferred (\d+)$/, 'sba', (sold, remitted, claim, moved) => tally([[sold, sum('of guaranteed parts sold')], [remitted, sum('passed on to their buyers')], [claim, sum('claimed from the agency')], [moved, sum('of servicing handed over')]])],
  [/^Equipment \d+ (.*?) ?(\d+) slots (.*)$/, 'equipment', (_, slots, successor) => `${some(slots) ? `Room for ${many(slots, 'new lease')}` : 'No room for new leases'} this month.${successor ? ` ${successor} serves those it has.` : ''}`],
  // The reason it takes none, and after it the name of who serves its leases, where another does.
  [new RegExp(`^Equipment \\d+ (${REASONS.join('|')}|.*?) ?((?<=(?:${REASONS.join('|')}) ).+)?$`), 'equipment', (reason, successor) => `No new leases this month. ${why(reason)}${successor ? ` ${successor} serves those it has.` : ''}`],
  // Swaps, securitization and loans led (swaps.ts, securitization.ts, syndications.ts).
  [/^(.*) capacity (\d+) cents, review (true|false)$/, null, (cause, cents, review) => (ENDS.has(cause) ? standing(cause) : `${some(cents) ? `Room for ${money(cents)} of new swaps.` : 'No room for new swaps.'} ${standing(cause)}${review === 'true' ? ' An outside reviewer checks it.' : ''}`)],
  [/^Swap exceptions (.*?) ?margin short (\d+) unpaid (\d+) loss (\d+)$/, 'customerSwaps', (reasons, short, unpaid, loss) => `${tally([[short, sum('of collateral it could not post')], [unpaid, sum('of payments not met')], [loss, sum('lost')]], '')}${reasons ? ` Refused: ${lower([...new Set(entries(reasons, words.reasons.map((entry) => entry.code)).map(why))].join(' '))}` : ''}`.trim()],
  [/^Signed (\d+) cents\. Trading result (-?\d+) cents\.$/, 'customerSwaps', (notional, result) => `${some(notional) ? `Swaps on ${money(notional)} signed.` : 'No swaps signed.'}${some(result) ? ` The month’s result on them is ${money(result)}.` : ''}`],
  [/^(Signed issue\. )?(.*) capacity (\d+) cents$/, 'securitization', (issue, cause, cents) => `${issue ? 'An issue is signed. ' : ''}${ENDS.has(cause) ? '' : (some(cents) ? `Room to sell ${money(cents)} of loans. ` : 'No room to sell loans. ')}${standing(cause)}`],
  [/^Trust (\d+) discharged after final remittance\.$/, 'securitization', (month) => `The issue of ${monthOfGame(Number(month))} has paid its last and is closed.`],
  [/^Trust (\d+) grade (\w+), senior loss (\d+) cents\.$/, 'securitization', (month, grade, loss) => `The issue of ${monthOfGame(Number(month))} is now rated ${grade}. ${Number(loss) ? `Its safest notes lost ${money(loss)}.` : 'Its safest notes lost nothing.'}`],
  [/^Closed (sale|secured funding) for (\d+) cents\.$/, 'securitization', (kind, cents) => (kind === 'sale' ? `Loans sold to a trust for ${money(cents)}.` : `${money(cents)} borrowed on loans that stay on the bank’s books.`)],
  [/^(.*), hold ([\d.]+) of the legal limit, fee ([\d.]+), (\d+) credits this month$/, 'syndications', (state, hold, fee, credits) => `${state === 'Leading' ? `It may lead ${some(credits) ? many(credits, 'loan') : 'no loans'} this month` : `It leads none this month. ${ended(why(state)).slice(0, -1)}`}. It keeps up to ${percent(hold)} of what the bank may lend one borrower, for a fee of ${percent(fee)}.`],
  [/^(?:The rule proposes nothing: (.*?)|Rule: ([\d.]+) of the legal limit a part, tier (\d+) or stronger, (\w*) look, ([\d.]+) of capital in all)\. Proposes (\d+) of (\d+) parts on offer for (\d+) cents\. The player signed (\d+), of which (\d+) outside the rule\. .*$/, 'syndications', (nothing, share, tier, look, most, proposed, offered, cents, own, outside) =>
    `${nothing ? `The rule proposes nothing. ${why(nothing)}` : `The rule: up to ${percent(share)} of what the bank may lend one borrower, credit of ${lower(tiersConfig.commercial.names[Number(tier)] ?? `tier ${tier}`)} or stronger, a ${lower(programsConfig.participations.diligence.find((level) => level.id === look)?.label ?? look)} look at each, ${percent(most)} of capital in all.`} ${some(offered) ? `It proposes ${some(proposed) ? count(proposed) : 'none'} of ${many(offered, 'part')} on offer${some(cents) ? `, for ${money(cents)}` : ''}.` : 'No parts are on offer.'} You signed for ${some(own) ? count(own) : 'none'}${Number(outside) ? `, ${count(outside)} of them outside the rule` : ''}. The rule only advises.`],
  [/^The player’s order for part \d+ \((\d+) cents\) lies outside the purchase rule in force: (.*)\. It is the player’s own and is carried out as signed\.$/, 'syndications', (cents, limit) =>
    Object.hasOwn(syndicationsUi.outside, limit) ? `Your order for a part of ${money(cents)} lies outside your purchase rule: ${lower(syndicationsUi.outside[limit as keyof typeof syndicationsUi.outside])}. It is carried out as you signed it.` : `Your purchase rule proposed nothing when you signed for a part of ${money(cents)}. ${ended(why(limit))} Your order is carried out as you signed it.`],
  [/^Order \d+ for (\d+) cents\. (.*?)\. Review (?:(\d+) cents|skipped)\. Bought (\d+) cents for (\d+) cents\.$/, 'syndications', (asked, result, review, bought, paid) =>
    `Your order for a part of ${money(asked)}: ${{ Declined: 'given up after a look at the borrower', 'Review unaffordable': 'there was no cash to look at the borrower', 'No available bid': lower(syndicationsUi.results.buy.none).replace(/\.$/, ''), 'Borrower limit': 'it would have passed the limit on one borrower', 'Insufficient funds': 'there was too little cash', 'Unavailable remainder': 'only a part of it was left', Filled: 'filled' }[result] ?? lower(result)}. ${Number(bought) ? `${money(bought)} bought for ${money(paid)}.` : result === 'No available bid' ? '' : 'Nothing was bought.'}${Number(review) ? ` Looking at the borrower cost ${money(review)}.` : ''}`],
  [/^Bought (\d+) cents of parts the player signed for, after looking for (\d+)\. Walked away from (\d+)\.$/, 'syndications', (bought, looking, declined) => `${some(bought) ? `${money(bought)} of loans` : 'No loans'} bought on your orders.${some(looking) ? ` Looking at the borrowers cost ${money(looking)}.` : ''}${Number(declined) ? ` ${many(declined, 'part')} given up after the look.` : ''}`],
  [/^Led (\d+) credits, placed (\d+) cents for a fee of (-?\d+)\. Participants lost (\d+) and took (\d+) in kind\.$/, 'syndications', (credits, placed, fee, lost, kind) => tallies('It led no loans.', [[credits, (n) => `${many(n, 'loan')} led`], [placed, sum('placed with other banks')], [fee, sum('of fees')]], [[lost, sum('lost by the other banks')], [kind, sum('of property taken by them')]])],
  [/^Paid (\d+) cents of the arrangement fee to participants that found their parts worth less than face\.$/, 'syndications', (cents) => `It paid ${money(cents)} of its fee to banks that found their parts worth less than their face.`],
  [/^Put off (\d+) cents of the arrangement fee\. It is earned with the pieces kept, as they are repaid\.$/, 'syndications', (cents) => `It put off ${money(cents)} of its fee, which the bank earns with its own pieces as they are repaid.`],
  [/^A workout wrote (\d+) cents off (.*)$/, 'syndications', (cents, rest) => `A workout wrote ${money(cents)} off ${rest}`],
  // Dealers, community development and the group's companies (capital-markets.ts, community.ts, insurer.ts, title-company.ts, data-services.ts).
  [/^(.*)\. Signed (nothing|.*? \(\w+\)|)(?:\. Left (.*))?$/, null, (state, deals, refused) => `${standing(state)} ${deals === 'nothing' || deals === '' ? 'It signed nothing new.' : `It signed ${signed(deals)}.`}${ENDS.has(state) ? '' : left(refused)}`],
  [/^Client \d+ failed while the desk still held its securities, worth (\d+) cents\. Left for the holder (\d+) cents\.$/, null, (worth, kept) => `A client failed while the desk still held ${money(worth)} of its securities. ${some(kept) ? money(kept) : 'Nothing'} came back.`],
  [/^Bonds left over were cleared at a concession: capital or cash would not carry them\. Trading (-?\d+) cents\.$/, null, (result) => `Bonds it could not place were sold at a discount: its capital or cash could not carry them.${some(result) ? ` Trading came to ${money(result)}.` : ''}`],
  [/^Worked (\d+) mandates: bought (\d+) cents, placed (\d+) as agent\. Sales closed (\d+), fallen through (\d+)\. Fees (-?\d+), kept (\d+)\. Trading (-?\d+) cents\.$/, null, (mandates, bought, placed, sales, lost, fees, kept, trading) =>
    tallies('No mandate was worked.', [[mandates, (n) => `${many(n, 'mandate')} worked`], [bought, sum('underwritten')], [placed, sum('placed for clients')]], [[sales, (n) => many(n, 'company sold', 'companies sold')], [lost, (n) => `${many(n, 'sale')} fell through`]], [[fees, sum('of fees')], [kept, sum('of securities kept')], [trading, sum('from trading')]])],
  [/^Closed (\d+) issues for (\d+) cents, fee (-?\d+), kept (\d+)\. Trading (-?\d+) cents\.$/, null, (issues, bought, fee, kept, trading) =>
    tallies('No issue was closed.', [[issues, (n) => `${many(n, 'issue')} of ${money(bought)} closed${some(fee) ? ` for ${money(fee)} of fees` : ''}`]], [[kept, sum('of bonds kept')], [trading, sum('from trading')]])],
  [/^Failed: (.*?)\. Lost on deposits (\d+) cents\.(?: Tax credit funds: (\d+) cents written off, (\d+) cents of credits taken back\.)?$/, null, (names, lost, written, taken) => `Failed: ${names}. ${tally([[lost, sum('lost on deposits')], [written ?? '0', sum('written off on tax credit funds')], [taken ?? '0', sum('of tax credits taken back')]], 'No deposit was lost.')}`],
  [/^Draws of (\d+) cents paid, (\d+) of it on the bank’s credit lines\.$/, null, (paid, borrowed) => `${money(paid)} promised earlier was paid${some(borrowed) ? `, ${money(borrowed)} of it borrowed on the bank’s credit lines` : ''}.`],
  [/^New holdings not taken: (.*)\.$/, null, (reason) => `What it had signed was not taken on. ${why(reason)}`],
  [/^No new policies: (.*?)((?:\. .*)?)$/, 'insurer', (reason, rest) => `It writes no new policies. ${why(reason)}${told(rest.replace(/^\./, ''))}`],
  [/^Open for policies( at (\w+) rates)?((?:, raised because .*?)?(?:\. .*)?)$/, 'insurer', (_, price, rest) => {
    const more = told(rest) || '.';
    // Open, and with no room for anyone: only that is told.
    return more.startsWith('. It takes on nobody') ? more.slice(2) : `It writes new policies${price ? ` at ${priced(price)} rates` : ''}${more}`;
  }],
  [/^Income tax of (\d+) cents is due and not paid: (.*)$/, 'insurer', (cents, rest) => `Income tax of ${money(cents)} is due and not paid: ${rest}`],
  [/^Taken over by its state: its surplus of (-?\d+) cents is under (\d+), (.*)$/, 'insurer', (surplus, floor, rest) => `Taken over by its state: its capital of ${money(surplus)} is under ${money(floor)}, ${rest}`],
  [/^Offered (\d+) cents of premium, room for (\d+) held by (.*?)\. (\d+) wait a month, (\d+) refused\.$/, 'insurer', (offered, room, cause, wait, refused) => asked(offered, room, cause, wait, refused)],
  [/^No new files: (.*?)(, .*)?$/, null, (reason, rest) => `It takes no new files. ${why(reason)}${closers(rest)}`],
  [/^Room for (\d+) files in (.*?) at the (\w+) fee(, raised after months at a loss)?(, .*)?$/, null, (files, states, price, raised, rest) => `${some(files) ? `Room for ${many(files, 'file')}` : 'No room for files'} this month in ${states}, at the ${priced(price)} fee${raised ? ', raised after months at a loss' : ''}.${closers(rest)}`],
  [/^License filed in (\w+), review due (\d+)$/, null, (state, month) => `A license is filed for in ${state}. The answer is due in ${monthOfGame(Number(month))}.`],
  [/^License in (\w+) (?:granted, to month (\d+)|(refused))$/, null, (state, until, refused) => (refused ? `The license in ${state} was refused.` : `The license in ${state} is granted. It runs to ${monthOfGame(Number(until))}.`)],
  [/^Platform step ordered(, platform nearly spoken for)?\. (?:People (.*?) → (.*?), (.*))?$/, 'processing', (nearly, had, now, cause) => `A larger platform is ordered${nearly ? ': the one it has is nearly full' : ''}.${now ? people(had ?? '', now, cause ?? '') : ''}`],
  [/^People (.*?) → (.*?), (.*)$/, 'processing', (had, now, cause) => people(had, now, cause).trim()],
  [/^((?:Client bank \d+|Outage of|\d+ accounts waited) .*)$/, 'processing', processorMonth],
  [/^Bills unpaid (\d+) cents, owed to the bank (\d+)(?:, taken back by the bank (\d+) neither paid nor covered)?\. No new clients, .*$/, 'processing', (unpaid, owed, taken) => `${tally([[unpaid, sum('of bills unpaid')], [owed, sum('owed to the bank')], [taken ?? '0', sum('taken back by the bank, neither paid nor covered')]])} It takes no new clients and no more of the bank’s people until it can pay.`],
];
// Last, since any plain word fits it: a processor's month as it opens, or a desk's reason alone.
const LAST: Rule = [/^(Open to clients|suspended|runoff|[A-Z][\w ,-]*?)(?:\. Contracts sent for clients ([\d, ]+))?(?:\. Notice to clients ([\d, ]+))?$/, null, (state, sent, told) =>
  `${state === 'Open to clients' ? 'It is open to new clients.' : state === 'suspended' ? 'It is stopped and takes nothing new.' : why(state)}${sent ? ` Contracts are sent to ${many(String(sent.split(', ').length), 'client bank')}.` : ''}${told ? ` Notice is given to ${many(String(told.split(', ').length), 'client bank')}.` : ''}`];
const people = (had: string, now: string, cause: string): string => ` Its people go from ${some(had) ? count(had) : 'none'} to ${some(now) ? count(now) : 'none'}: ${cause}.`;
const HOLDS = ['the player’s bound', 'its surplus', 'its teams', 'the capital its state requires'];
/** Customers an insurer had no room for: how many asked, what held its room or closed it, and what became of them. */
function asked(offered: string, room: string, cause: string, wait: string, refused: string): string {
  const had = HOLDS.includes(cause) ? `it had ${some(room) ? `room for ${money(room)}` : 'no room'}, held by ${cause.replace('the player’s bound', 'your bound')}.` : `it took on nobody: ${lower(why(cause))}`;
  const first = Number(offered) ? `Customers asked for ${money(offered)} of cover and ${had}` : capital(had);
  return `${first}${Number(wait) ? ` ${money(wait)} waits a month.` : ''}${Number(refused) ? ` ${money(refused)} that had waited already was turned away.` : ''}`;
}
/** What follows the first clause of an insurer's month: its room, what was signed with it, its bonds and its margin. */
function told(rest: string): string {
  if (rest === '') return '';
  const text = rest
    .replace(/Room for (\d+) cents of premium, held by (.*?)(?=\. |$)/, (_, cents: string, cause: string) => !HOLDS.includes(cause) ? `It takes on nobody: ${lower(why(cause)).replace(/\.$/, '')}` : `It has ${some(cents) ? `room for ${money(cents)} of premium` : 'no room for more premium'}, held by ${cause.replace('the player’s bound', 'your bound')}`)
    .replace(/Agency #\d+ places/, 'The group’s agency places')
    .replace(/Agency #\d+’s/, 'The group’s agency’s')
    .replace(/Puts ([\d.]+)%/, 'It puts $1%')
    .replace(/Keeps ([\d.]+) times/, 'It keeps $1 times');
  return ended(plain(text));
}
/** What follows the first clause of a closing company's month: its closers and those to come or go. */
function closers(rest: string | undefined): string {
  if (!rest) return '';
  const text = rest.replace(/^, (\d+) closers/, (_, n: string) => ` It has ${some(n) ? many(n, 'closer') : 'no closers'}`).replace(/, (\d+) from month (\d+)/, (_, n: string, month: string) => `, ${n} from ${monthOfGame(Number(month))}`);
  return ended(plain(text));
}

/** A sentence no rule knows, with its amounts in dollars, its months by name, and no number of a business or mark of the engine's. */
export function plain(text: string): string {
  return text
    .replace(/(-?\d+) cents\b/g, (_, cents: string) => money(cents))
    .replace(/\brepair (\d+)\b/g, (_, cents: string) => `repair ${money(cents)}`)
    .replace(/\b(\d+) accounts\b/g, (_, accounts: string) => `${count(accounts)} accounts`)
    .replace(/\b(due|to month|from month|in month) (\d+)\b/g, (_, lead: string, month: string) => `${lead.replace(' month', '')} ${monthOfGame(Number(month))}`)
    .replace(/\s*→\s*/g, ' to ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/ ?#\d+/g, '')
    .replace(/\b[a-z]+(?:[A-Z][a-z]+|_[a-z]+)+\b/g, (id) => (id in words.lines ? lineName(id) : id.replace(/_|(?=[A-Z])/g, ' ').toLowerCase()));
}

/** What a sentence is about, by name, and what it says; about nothing where it is news of the group or the bank as a whole. `desk`: a line of the change list, which may be a desk's reason alone. */
export function tell(sentence: string, desk = false): { readonly about: string | null; readonly says: string } {
  const logged = /^([A-Za-z_]+) #\d+ ([\s\S]*)$/.exec(sentence);
  const line = logged && (logged[1] ?? '') in words.lines ? (logged[1] ?? '') : null;
  const body = line ? (logged?.[2] ?? '') : sentence;
  // Whoever asked a desk is told by its kind and the month it asked in, as the desk's page names it.
  const told = (says: string, subject: string | null) => ({ about: line ? lineName(line) : subject ? (words.subjects[subject] ?? lineName(subject)) : null, says: says.replace(/\b([Mm]unicipal issuer|[Cc]lient|[Cc]ommunity development (?:fund|bank)|tax credit fund) (\d{4,})\b/g, (_, what: string, number: string) => `${what} ${askedIn(Number(number))}`) });
  const fixed = words.events.find((entry) => entry.code === body);
  if (fixed) return told(fixed.says, fixed.about ?? null);
  for (const [pattern, subject, says] of line || desk ? [...RULES, LAST] : RULES) {
    const parts = pattern.exec(body)?.slice(1);
    if (parts) return told(capital(says(...parts)), typeof subject === 'function' ? subject(...parts) : subject);
  }
  // Nothing but bars: a proposal whose time came with something in its way.
  if (line && entries(body, BARS).every((bar) => barKnown(bar) !== null)) return told(`It could not open when its time came, and is to be approved again. ${barsText(body)}`, null);
  // The rest is news of the group's own companies, of the board and of the bank as a whole.
  return told(line ? ended(capital(plain(body))) : (corporateSays(body) ?? plain(body)), null);
}

/** A sentence the engine wrote of a business, said to the player: the business by name, amounts in dollars, months by name. `line`: the business's own, where it is known; the sentence alone may say no more than its family. */
export function eventText(sentence: string, line?: string): string {
  const { about: family, says } = tell(sentence), about = line === undefined ? family : lineName(line);
  return about ? `${about}: ${says}` : says;
}

/** Whether a line of the change list is about a business, which `businessChange` then tells. */
export const isBusinessChange = (change: Pick<ChangeEntry, 'control'>): boolean => change.control.startsWith('business.');

/** What agencies of every kind sign under one name. */
const SHARED = new Set(['transfer', 'placement']);

/** The line of a business by its number; null where the screen does not know it. */
export type LineOf = (id: number) => string | null;
/** What a change of a business's month is about, and what it now is. */
export function businessChange(change: Pick<ChangeEntry, 'control' | 'from' | 'to'>, lineOf: LineOf = () => null): { readonly what: string; readonly from: string | null; readonly to: string } {
  const [, subject = '', ...rest] = change.control.split('.');
  // A securitization desk signs as a trust and is told from the trust department by its number.
  const numbered = rest.some((part) => /^\d+$/.test(part));
  // What a family signs for one of its businesses has that business's own name, as every other line about it.
  const own = subject in words.lines && subject !== 'trust' ? null : lineOf(Number(rest.find((part) => /^\d+$/.test(part)) ?? NaN));
  const name = own !== null ? lineName(own) : subject === 'trust' && numbered ? lineName('securitization') : (subject in words.lines && !SHARED.has(rest[0] ?? '') ? undefined : words.subjects[subject]) ?? lineName(subject);
  const aspect = rest.map((part) => words.aspects[part]).find((part) => part !== undefined);
  const shown = (value: ChangeEntry['to']): string => {
    const text = String(value);
    if (subject === 'allocation') return text === 'rwa' ? 'By the risk each carries' : 'By what each earns';
    if (subject === 'purchase') return money(text);
    if (rest[0] === 'files') return files(text);
    // The name is in the first column already.
    return tell(text, true).says;
  };
  return { what: aspect ? `${name}: ${aspect}` : name, from: change.from === undefined ? null : shown(change.from), to: shown(change.to) };
}
/** Orders for a lender's files, kept as the order was signed or as a list of them. */
function files(text: string): string {
  const orders = text.startsWith('{') ? ((JSON.parse(text) as { notices?: unknown[] }).notices?.length ?? 0) : text === '' ? 0 : text.split(', ').length;
  return orders > 0 ? `Orders signed for ${many(String(orders), 'file')}` : 'An order signed for its borrowers as a whole';
}

/** A reason or a sentence the engine wrote of the company, its board, its stock or its debt, as the player reads it. */
export const companyText = (text: string): string => corporateSays(text) ?? ended(capital(plain(text)));

/** What stops a launch, in a sentence; the way to mend it and the page where that is done, where there are any. */
export interface Stop {
  readonly says: string;
  readonly mend: string | null;
  readonly to: string | null;
}
export function stopOf(reason: string): Stop {
  const known = [...words.bars, ...words.refusals].find((entry) => entry.code === boardSaid(reason));
  if (known) return { says: known.says, mend: known.mend ?? null, to: known.to ? `#${known.to}` : null };
  const closed = lineClosed(reason);
  if (closed) return { says: barText(reason), mend: closed.as === 'left' ? words.mendsClosed : words.mendsNever, to: null };
  const line = lineNeeded(reason);
  if (line) return { says: barText(reason), mend: words.mendsLine, to: catalogLink(line) };
  return { says: reason ? companyText(reason) : words.unknownBar, mend: null, to: null };
}

/** Why an order was refused, in a sentence, where the engine says why; null where it does not. */
export function refusalReason(issues: ValidationResult['issues']): string | null {
  const reason = issues.find((issue) => issue.reason)?.reason;
  return reason ? (refusalOf(reason) ?? companyText(reason)) : null;
}
