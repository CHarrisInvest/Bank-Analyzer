/**
 * Every line of a business's month that carries a word of the engine's for how it stands, in every state it can carry
 * (Stage 35, correction 2 of parts F to H): `business-sentences.ts` has one example of each sentence, and this has each
 * with every word that can stand in it, together with what else the engine writes beside that word. The words are those the
 * engine's own code can put there, read one by one.
 */
const OUT = ['suspended', 'runoff'] as const, HELD = 'Supplier down or head office shut', INCIDENT = 'Service interruption';
const joined = (parts: readonly string[]) => parts.join('');
const each = <A, B>(as: readonly A[], bs: readonly B[], says: (a: A, b: B) => string): string[] => as.flatMap((a) => bs.map((b) => says(a, b)));

const DEALER = ['Documentation', 'Hiring', 'Funding interruption', 'Supervisory hold', 'Pre-action capital or supervision', ...OUT], INSIDE = 'Inside the player’s bounds';
const TURNED = ['Outside the line’s authority', 'Revenue issue needs a well capitalized bank', 'Not bank-eligible', 'Team capacity', 'Below one denomination', 'Capital limit for one issue', 'Capital limit for all issues', 'Net capital', 'Cash', 'No market', 'Mandate withdrawn or changed', 'Placements and advice left out', 'Over the largest commitment', 'Over the inventory limit', 'Under the least spread', 'Revenue issues left out', 'Share issues left out', 'Stressed market', 'House pace'];
const PASSED = ['Team capacity', 'Below one lot', 'Lending limit for one borrower', 'Public welfare limit', 'Cash', 'Offer withdrawn or changed', 'Kind left out', 'Over the most of one holding', 'Over the most held', 'Under the least spread', 'Failures more likely than usual'];
const CLIENTS = ['', '. Contracts sent for clients 3', '. Contracts sent for clients 3, 5'], TOLD = ['', '. Notice to clients 1', '. Notice to clients 1, 2'];
const NEWS = ['gave notice after an outage', 'gave notice for work left undone', 'does not renew', 'gave notice in the downturn', 'failed, bills lost', 'was given notice', 'was given notice as the business closes', 'conversion given up, deposit refunded', 'is live, conversion cost', 'bill lost', 'conversion slipped a month'];
const PROCESSOR = ['Open to clients', 'Hiring', HELD, INCIDENT, 'Supervisory hold', 'Pre-action capital or supervision', ...OUT];
const MORTGAGE = ['Product closed', 'Capital or run', HELD, INCIDENT, 'Waiting for processing', 'Dated purchase and sale authority required', 'Cash unavailable', 'Prior delivery', 'Clearing earlier applications', ...OUT];
const SERVICER = ['Awaiting team', 'Capital or run', 'Advance liquidity', 'Capacity', 'Prior credit losses', 'Delivery exceeds remaining capacity', 'Government servicing and issuer approval required', 'Delivery value, cash or capital', HELD, INCIDENT, ...OUT];
const GUARANTEED = ['Commercial lending', 'Awaiting team', 'Capital or run', 'Liquidity', 'Capacity', 'Prior losses', HELD, INCIDENT, ...OUT];
const LEASES = ['Hiring', 'Oversight', 'Service interruption', 'Capital or house limit', 'Material review required', 'Prior losses', 'Vendor withdrawn', 'Capacity', ...OUT];
const SWAPS = ['Documentation', 'Hiring', 'Funding interruption', 'Capital', ...OUT], POOLS = ['External approval', 'Hiring', 'Funding interruption', 'Capital', ...OUT], LEADS = ['Documentation', 'Hiring', 'Paused', 'Funding interruption', 'Capital', ...OUT];
const POSTS = ['', '. Agency #3 places 40% of its new policies here', '. Agency #3’s appointment ended', '. Keeps 1.5 times its required minimum when it pays a dividend'];
const HOLDS = ['the player’s bound', 'its surplus', 'its teams', 'the capital its state requires', 'Nothing may be written'];
const CLOSERS = ['', ', 0 closers', ', 2 closers, no one hired before it is open again', ', 1 closers, 1 from month 40'];

/** Lines of the change list: the control, and what it now is. */
export const DESK_LINES: readonly (readonly [control: string, to: string])[] = [
  ...PROCESSOR.flatMap((state) => each(CLIENTS, TOLD, (sent, told) => joined([state, sent, told]))).map((to) => ['business.processing.4', to] as const),
  ...['Platform step ordered', 'Platform step ordered, platform nearly spoken for'].flatMap((step) => ['. ', '. People 1 → 2, accounts live or close to it'].map((people) => ['business.processing.4.capacity', `${step}${people}`] as const)),
  ...each(['1 → 0', '0 → 2', '3 → 2.5'], ['fewer accounts than people', 'work waiting', 'accounts live or close to it'], (moves, why) => `People ${moves}, ${why}`).map((to) => ['business.processing.4.capacity', to] as const),
  ...[INSIDE, ...DEALER].flatMap((state) => ['', 'municipal issuer 12003 for 300000000 cents (order)', 'municipal issuer 12003 for 300000000 cents (policy), municipal issuer 12004 for 100000000 cents (delegated)'].flatMap((deals) => ['', ...TURNED.map((why) => `. Left 12005: ${why}`), `. Left 12005: ${state === INSIDE ? 'House pace' : state}, 12006: ${state === INSIDE ? 'Cash' : state}`].map((left) => ['business.underwriting.1', `${state}. Signed ${deals}${left}`] as const))),
  ...[INSIDE, ...DEALER].flatMap((state) => ['nothing', 'community development fund 14001 for 50000000 cents (order)'].flatMap((deals) => ['', ...PASSED.map((why) => `. Left 12005: ${why}`), `. Left 12005: ${state === INSIDE ? 'Cash' : state}, 12006: ${state === INSIDE ? 'Team capacity' : state}`].map((left) => ['business.community.7', `${state}. Signed ${deals}${left}`] as const))),
  ...each(['Staff and policy', 'Open exposure', ...SWAPS], ['true', 'false'], (state, review) => `${state} capacity ${/^(?:Staff|Open)/.test(state) ? 250000000 : 0} cents, review ${review}`).map((to) => ['business.swaps.1', to] as const),
  ...each(['', 'Signed issue. '], ['Prior risk review', 'Team and utilization', ...POOLS], (issue, state) => `${issue}${state} capacity ${/^(?:Prior|Team)/.test(state) ? 9000000000 : 0} cents`).map((to) => ['business.trust.2', to] as const),
  ...['Leading', ...LEADS].map((state) => ['business.syndications.9', `${state}, hold 0.5 of the legal limit, fee 0.01, ${state === 'Leading' ? 2 : 0} credits this month`] as const),
  ...LEADS.map((state) => ['business.syndications.9.purchases', `The rule proposes nothing: ${state}. Proposes 0 of 6 parts on offer for 0 cents. The player signed 0, of which 0 outside the rule. The rule advises: nothing is bought without the player’s order, and the player’s order is carried out as signed.`] as const),
  ...each(['Hiring', ...OUT], CLOSERS, (state, closers) => `No new files: ${state}${closers}`).map((to) => ['business.titleCompany.8', to] as const),
  ...each(['Hiring', ...OUT], POSTS, (state, posts) => `No new policies: ${state}${posts}`).map((to) => ['business.insurer.4', to] as const),
  ...POSTS.map((posts) => ['business.insurer.4', `Open for policies${posts}`] as const),
  ...HOLDS.map((held) => ['business.insurer.4', `Open for policies at standard rates. Room for 0 cents of premium, held by ${held}`] as const),
  ...['retail', 'direct', 'broker', 'correspondent'].flatMap((channel) => ['aggregator', 'cash', 'swap', 'ginnie'].flatMap((sold) => ['ready', ...MORTGAGE].map((state) => ['business.mortgage.3', `${channel} / ${sold} / ${state} / ${state === 'ready' ? 1200000000 : 0} cents / 0.8 hedge`] as const))),
  ...each(['surrender', 'retain', 'release'], ['ready', ...SERVICER], (choice, state) => `${choice} / ${state} / ${state === 'ready' ? 5000000000 : 0} cents available / 0 contract cents`).map((to) => ['business.servicing.4', to] as const),
  ...SERVICER.map((state) => ['business.servicing.4', `Released / ${state}`] as const),
  ...each(['SBA lender approval required', 'PLP', 'standard review', ...GUARANTEED], ['', 'transfer requested'], (state, moves) => `${state} 12 prior files ${GUARANTEED.includes(state) ? 0 : 3} slots 0 sale share 0.01 fee ${moves}`).map((to) => ['business.sba.4', to] as const),
  ...each(['12 slots', ...LEASES], ['', 'Outside servicer 2'], (state, successor) => `Equipment 6 ${state} ${successor}`).map((to) => ['business.lease.6', to] as const),
  ...['service backlog', 'cash short', 'intake stopped', 'controls pending', 'hiring', 'staff and utilization limits'].flatMap((cause) => each(['discount', 'standard', 'premium'], ['0.00', '1.00', '12.34'], (price, room) => `ria ${cause} → 2 producers, ${price}, intake room ${room}`)).map((to) => ['business.ria.service', to] as const),
  ...['Approved. Onboarding', 'Bid refused', 'Declined', 'Independent records verified', 'Provider failed. Verify owner file', 'Records differ. Settlement held', 'Renewed', 'Renewal refused', 'Transfer settled', ''].flatMap((result) => ['search', 'bid', 'decline', 'renew', 'verify', 'transfer', 'discrepancy', 'failure', 'withdrawal', 'terminate'].map((order) => ['business.baas_sponsor.program', `${order} ${result}, digital cents 0`] as const)),
];
/** Sentences of the news that carry such a word, or a number of one the player knows by another name. */
export const DESK_NEWS: readonly string[] = [
  ...NEWS.flatMap((news) => ['', ' 4300000 cents'].map((sum) => `processing #4 Client bank 3 ${news}${sum}`)),
  ...['Platform capacity', 'Cash for the conversion', ...PROCESSOR.slice(1)].map((why) => `processing #4 Client bank 5 refused: ${why}`),
  'processing #4 Client bank 3 signed for 1200 accounts. Client bank 5 signed for 1 accounts. Client bank 2 bill lost 100000 cents',
  'processing #4 Outage of 6 hours, credits 120000 cents, repair 0. 400 accounts waited for people',
  'processing #4 Outage of 1 hours, credits 0 cents, repair 2000000. 1 accounts waited for platform',
  ...each(['0', '5000000'], ['0', '2000000'], (unpaid, owed) => `processing #4 Bills unpaid ${unpaid} cents, owed to the bank ${owed}${unpaid === '0' && owed === '0' ? ', taken back by the bank 100000 neither paid nor covered' : ''}. No new clients, and no more of the bank’s people, until it can pay.`),
  ...each(['Hiring', ...OUT, 'Commercial lending', 'Capital or run', HELD, INCIDENT, 'SBA lender approval required', 'PLP', 'standard review'], ['', 'transfer requested'], (state, moves) => `${state} 0 prior files 0 slots 0 sale share 0.01 fee ${moves}`),
  ...['claim', 'arrears', 'repaid'].map((why) => `SBA servicing transfer refused for ${why}`),
  ...LEASES.map((state) => `Equipment 6 ${state} `),
  ...['Collateral changed', 'Missing lease owner', 'Interrupted', 'Pre-funding or capital', 'Mortgage servicing capacity', 'No recoverable servicing value', 'Funded limits', 'Structure', 'Rating', 'Transfer failed', 'Rated cash shortfall', 'Investor declined', 'Capacity', ...POOLS].map((why) => `securitization #2 ${why}`),
  ...['Capital', 'Post-trade capital', 'Supervision or interruption', 'Expired', 'Unfunded obligations', 'Documentation', 'Dealer default', 'Customer default', 'Registration review', 'Dealer concentration', 'Credit', 'Cash or margin', 'Loan changed', 'Interrupted quote', 'Price', 'Capacity', 'Hiring', 'Funding interruption', ...OUT].map((why) => `customerSwaps #1 Swap exceptions ${why}, ${why} margin short 0 unpaid 0 loss 0`),
  ...['Cash', 'Public welfare limit', 'Funding interruption', 'suspended', 'Offer withdrawn or changed'].map((why) => `communityDesk #7 New holdings not taken: ${why}.`),
  ...[...HOLDS, 'Hiring', ...OUT].map((cause) => `insurer #4 Offered 90000000 cents of premium, room for 0 held by ${cause}. 0 wait a month, 90000000 refused.`),
  // What a broker-dealer could not take over from the outside company.
  ...['No effective two-sided permission', 'No matching portable election', 'Open liens, obligations or nonportable products', 'Defer custody transfer during a deposit run', 'Ticket mix or signed prices differ', 'No portable units or available capacity', 'Settle sales first. Resubmit after a trading pause'],
];
