/** The records behind Corporate's pages as tables, every figure with its name and unit (`ui/corporate-records.json`; Stage 35, F1b). They took the place of the engine's data printed as it is kept, in cents. Pure: the amounts are the engine's. */
import { companyText } from '../../business-words';
import { coaConfig, corporateRecordsUi, ratings, trading } from '@denovo/config';
import type { Engine } from '@denovo/sim';
import { formatMoneyFull, formatMultiple } from '@denovo/ui';
import type { EngineApi } from '../../engine/api';
import { share } from '../../figures';
import type { ReportTable, Unit } from './report-words';

type Of<K extends keyof EngineApi> = ReturnType<EngineApi[K]>;
type Common = Of<'common'>;
type Trading = Of<'trading'>;
type Valuation = Of<'valuation'>;
type Payouts = Of<'distributions'>;
type Finance = Of<'instruments'>;
type Governance = Of<'governance'>;
type Rating = NonNullable<Of<'ratings'>['bank']>;
type Plan = NonNullable<ReturnType<Engine['capitalPlanning']>>;
const { acts, codes, inputs } = corporateRecordsUi;
export const { notes } = corporateRecordsUi;

/** A code in words: by the config, or its own words apart. */
export const coded = (code: string): string => codes[code] ?? code.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').toLowerCase().replace(/^./, (x) => x.toUpperCase());
/** What is done with common stock. */
export const act = (code: string): string => acts[code] ?? coded(code);
const yes = (value: boolean): string => (value ? 'Yes' : 'No');
const who = (entity: number): string => (entity === 1 ? 'Bank' : 'Holding company');
const units = (unit: Unit, ...names: string[]): Record<string, Unit> => Object.fromEntries(names.map((name) => [name, unit]));
type Line = readonly [string, number | null | undefined];
/** Two columns: a name and its amount, or its share. */
const lines = (title: string, unit: 'money' | 'percent', column: string, rows: readonly Line[]): ReportTable => ({ title, units: units(unit, column), rows: rows.map(([Line, value]) => ({ Line, [column]: value ?? null })) });

/* Capital actions */
export const accessTables = (rows: Common['access']): ReportTable[] => {
  const charges = { venue: 'Exchange', filing: 'Filings', audit: 'Audit', counsel: 'Counsel', relations: 'Investor relations', insurance: 'Insurance', committees: 'Committees', executive: 'Officers', staff: 'Staff', attestation: 'Attestation', largeSupplement: 'Large filer' } as const;
  return [{
    title: 'Registration and its cost by month', units: { Month: 'date', ...units('money', ...Object.values(charges), 'One-time', 'In all', 'Shares in public hands') }, wide: { 'Shares in public hands': 205 },
    rows: rows.toReversed().map((r) => ({ Month: r.month, Listing: coded(r.listing), Filer: coded(r.filer), Registered: yes(r.registered), Records: r.records, 'Shares in public hands': r.evidence.float, ...Object.fromEntries(Object.entries(charges).map(([key, name]) => [name, r.charges[key as keyof typeof charges]])), 'One-time': r.fixed + r.entry, 'In all': r.total })),
  }];
};
export const orderTables = ({ orders, effects }: Pick<Common, 'orders' | 'effects'>): ReportTable[] => {
  const all = orders.toReversed(), group = (rows: readonly { readonly holder: string; readonly requested: number; readonly allocated: number }[]) => {
    const sums = new Map<string, { requested: number; allocated: number }>();
    for (const row of rows) { const sum = sums.get(row.holder) ?? { requested: 0, allocated: 0 }; sums.set(row.holder, { requested: sum.requested + row.requested, allocated: sum.allocated + row.allocated }); }
    return [...sums];
  };
  return [
    {
      title: 'Terms and proceeds of common orders', units: { ...units('date', 'Settles'), ...units('money', 'Price', 'Least', 'Gross', 'Fees', 'Tax', 'Net') },
      rows: all.map((o) => { const q = o.final ?? o.quote; return { Order: o.id, Action: act(o.terms.action), Issuer: who(o.terms.issuer), Shares: o.terms.shares, Price: o.terms.price, Least: o.terms.minimum, Settles: o.terms.settle, 'Asked for': q.requested, Filled: q.filled, Gross: q.gross, Fees: q.fees, Tax: q.tax, Net: q.net }; }),
    },
    {
      title: 'Who took the shares', units: {},
      rows: all.flatMap((o) => group((o.final ?? o.quote).allocations).map(([holder, sum]) => ({ Order: o.id, Holders: coded(holder), 'Asked for': sum.requested, Received: sum.allocated }))),
    },
    {
      title: 'What each order did to a share', units: { ...units('percent', 'Dilution'), ...units('money', 'Tangible book before', 'Tangible book after', 'Earnings before', 'Earnings after') },
      rows: all.flatMap((o) => (o.result ? [{ Order: o.id, 'Shares before': o.result.before, 'Shares after': o.result.after, Dilution: o.result.dilution, 'Tangible book before': o.result.tbvps, 'Tangible book after': o.result.proFormaTbvps, 'Earnings before': o.result.forwardEps, 'Earnings after': o.result.proFormaEps }] : [])),
    },
    {
      title: 'What each order did to the owners', units: { ...units('date', 'Month'), ...units('percent', 'Held before', 'Held after', 'Change'), ...units('money', 'Paid in') },
      rows: effects.toReversed().flatMap((e) => (e ? e.holders.map((h) => ({ Month: e.month, Owner: owner(h.id), Shares: h.shares, 'Held before': h.before, 'Held after': h.ownership, Change: h.change, 'Paid in': h.consideration })) : [])),
    },
  ];
};
/** An owner by its group and its number in it: `institution-3-0` is an institution. */
export const owner = (id: string): string => { const [group = '', ...rest] = id.split('-'), at = rest.map(Number).filter((n) => Number.isInteger(n)).map((n) => n + 1); return at.length > 0 ? `${coded(group)} ${at.join('.')}` : coded(group); };
type Losses = Common['bankLimits'][number]['federal'];
/** Losses from before the change, before what the year uses of them: those the year opened with and those it made up to the change. */
const oldLosses = (x: Losses): number => x.opening + x.deficit;
/** What this limit still lets the year use: its room, with what earlier years left of theirs, less what was used since the change. */
const roomLeft = (available: number, x: Losses): number => Math.max(0, available + x.carry - Math.max(0, x.used - x.priorUse));
export const lossTables = (bank: Common['bankLimits'], parent: Common['parentLimits']): ReportTable[] => [{
  title: 'Limits on older tax losses', units: { ...units('date', 'Since'), ...units('money', 'Owners’ value', 'Limit a year', 'Older federal losses', 'Federal used this year', 'Federal room left', 'Older state losses', 'State used this year', 'State room left') }, wide: { 'Federal used this year': 200 },
  rows: ([['Bank', bank], ['Holding company', parent]] as const).flatMap(([Issuer, all]) => all.map((x) => ({ Issuer, Since: x.month, 'Owners’ value': x.value, 'Limit a year': x.annual, 'Older federal losses': oldLosses(x.federal), 'Federal used this year': x.federal.used, 'Federal room left': roomLeft(x.available, x.federal), 'Older state losses': oldLosses(x.state), 'State used this year': x.state.used, 'State room left': roomLeft(x.available, x.state) }))),
}];

/* Shareholders and stock */
export const valueTables = (v: Valuation['current']): ReportTable[] => {
  if (!v) return [];
  const { power: p, costOfEquity: k, result: r, claim } = v, risk = { credit: 'Credit risk', concentration: 'Concentration', funding: 'Funding', volatility: 'Uneven earnings', marks: 'Securities under water', condition: 'Condition' } as const;
  return [
    lines('What it earns in a normal year', 'money', 'Amount', [['Interest, after what its funding costs', p.interest], ['Fees', p.fees], ['Expenses', -p.expense], ['Credit losses', -p.provision], ['The bank before tax', p.bankPretax], ['Its tax', -p.bankTax], ['The holding company, before tax', p.parentPretax], ['Its tax there', -p.parentTax], ['Preferred dividends', -(v.debt.bank.preferred + v.debt.parent.preferred)], ['Earnings used', p.earnings], ['Earnings as reported', p.reported]]),
    lines('What shareholders ask for', 'percent', 'Rate', [['Treasury yield', k.treasury], ['For the market’s risk', k.market], ['For its size', k.size], ...Object.entries(risk).map(([key, name]): Line => [name, k.premiums[key as keyof typeof risk]]), ['Raised to the least for its rating', Math.max(0, k.floor - k.direct)], ['Less its franchise', -k.franchise], ['In all', k.coe]]),
    lines('From earnings to a value', 'money', 'Amount', [['Book value of common stock', claim.book], ['Book value with securities at market', claim.economic], ['Value of all shares', r.value], ['Value of a share', r.price], ['Checked another way, a share', r.checkPrice]]),
    lines('Its growth', 'percent', 'Rate', [['Earnings kept, of book value', v.growth && claim.book > 0 ? v.growth.retained / claim.book : null], ['Growth its capital carries', v.growth?.capacity], ['Growth its funding carries', v.growth?.funding], ['Growth used', claim.growth]]),
  ];
};
/** The other banks' amounts are in dollars. */
export const peerTables = (reports: Valuation['reports']): ReportTable[] => [{
  title: 'Banks it is compared with', units: { ...units('date', 'Quarter to', 'Published'), ...units('percent', 'Return on tangible equity', 'Without the fees of the five with most', 'Median return on assets', 'Return on all their assets without those fees', 'Of them, from the five with most'), ...units('money', 'Their fees a year') },
  wide: { 'With usable figures': 175, 'Return on tangible equity': 225, 'Without the fees of the five with most': 310, 'Median return on assets': 215, 'Return on all their assets without those fees': 355, 'Of them, from the five with most': 270 },
  rows: reports.toReversed().map((r) => ({ 'Quarter to': r.through, Published: r.published, Banks: r.count, 'With usable figures': r.usable, 'Return on tangible equity': r.rotce, 'Without the fees of the five with most': r.withoutTop, 'Median return on assets': r.medianRoa, 'Return on all their assets without those fees': r.stressedRoa, 'Their fees a year': Math.round(r.fees * 100), 'Of them, from the five with most': r.topShare })),
}];
export const pastValueTables = ({ history, appraisals }: Pick<Valuation, 'history' | 'appraisals'>): ReportTable[] => [
  { title: 'Values by month', units: { ...units('date', 'Month'), ...units('money', 'Earnings used', 'Book value', 'Value of all shares', 'Value of a share'), ...units('percent', 'Asked for') }, rows: history.toReversed().map((v) => ({ Month: v.claim.month, 'Earnings used': v.power.earnings, 'Book value': v.claim.book, 'Asked for': v.costOfEquity.coe, 'Value of all shares': v.result.value, 'Value of a share': v.result.price })) },
  { title: 'Appraisals', units: { ...units('date', 'Month'), ...units('percent', 'Discount'), ...units('money', 'Price of a share', 'Value of all shares') }, rows: appraisals.toReversed().map((a) => ({ Month: a.month, Issuer: who(a.issuer), Shares: a.shares, Discount: a.discount, 'Price of a share': a.price, 'Value of all shares': a.amount })) },
];
export const registerTables = (registers: Common['registers']): ReportTable[] => [{
  title: 'Owners at each change', units: { ...units('date', 'Month'), ...units('percent', 'Held') },
  rows: registers.toReversed().flatMap((r) => [...new Set(r.positions.map((p) => p.holder))].map((holder) => { const own = r.positions.filter((p) => p.holder === holder), shares = own.reduce((n, p) => n + p.shares, 0); return { Month: r.month, Owners: coded(holder), Records: own.reduce((n, p) => n + (p.records ?? 1), 0), Shares: shares, Held: shares / r.shares, 'A change of owners for tax': yes(r.change) }; })),
}];
/** The indexes its shares are in, by name: the engine keeps their places in the list. */
export const indexNames = (members: readonly number[]): string => members.map((at) => trading.market.names[at]).join(', ') || 'None';
export const marketTables = (rows: Trading['rows']): ReportTable[] => [{
  title: 'The market in its shares by month', units: { ...units('date', 'Month'), ...units('money', 'Price', 'Fair value', 'Market value', 'Dividend'), ...units('percent', 'Turnover', 'Spread', 'Months’ return', 'From results', 'From guidance', 'From ratings', 'From indexes') }, wide: { 'Months’ return': 155, 'From guidance': 155 },
  rows: rows.toReversed().map((r) => ({ Month: r.month, Price: r.price, 'Fair value': r.fair, 'Market value': r.cap, Shares: r.shares, Volume: r.volume, Turnover: r.liquidity?.turnover ?? null, Spread: r.liquidity?.spread ?? null, 'Months’ return': r.tsr, Dividend: r.cash, 'From results': r.earningsEffect ?? null, 'From guidance': r.guidanceEffect ?? null, 'From ratings': r.ratingEffect ?? null, 'From indexes': r.index.premium, Indexes: indexNames(r.index.members) })),
}];
export const campaignTable = (campaigns: Trading['campaigns']): ReportTable => ({
  title: 'Campaigns by shareholders', units: { ...units('date', 'Begun', 'Until'), ...units('percent', 'Return against banks') }, wide: { 'Return against banks': 200 },
  rows: campaigns.toReversed().map((x) => ({ Begun: x.month, Until: x.until, Demand: coded(x.demand), 'Return against banks': x.relative, 'Shares behind it': x.supporters })),
});
export const votingTables = ({ votes, campaigns, meetings }: Pick<Trading, 'votes' | 'campaigns' | 'meetings'>): ReportTable[] => [
  { title: 'Who may vote', units: units('percent', 'Of the votes'), rows: votes ? Object.entries(votes.groups).map(([key, shares]) => ({ Owners: coded(key), Shares: shares, 'Of the votes': votes.eligible > 0 ? shares / votes.eligible : null })) : [] },
  campaignTable(campaigns),
  {
    title: 'Yearly meetings', units: { ...units('date', 'Month', 'Votes as of'), ...units('percent', 'Took part') },
    rows: meetings.toReversed().map((x) => ({ Month: x.month, 'Votes as of': x.recordDate, 'Took part': x.record.eligible > 0 ? x.result.participation / x.record.eligible : null, Valid: yes(x.result.quorum), 'Directors elected': `${x.result.directors.filter((d) => d.passed).length} of ${x.result.directors.length}`, 'Officers’ pay': x.result.sayOnPay ? (x.result.sayOnPay.passed ? 'Approved' : 'Turned down') : 'No vote', Demand: x.result.proposal ? `${coded(x.result.proposal.demand)}: ${x.result.proposal.passed ? 'carried' : 'lost'}` : 'None' })),
  },
];

/* Guidance and analysts */
type Ranges = Readonly<Partial<Record<string, readonly number[] | undefined>>>;
/** Earnings are dollars a share and the rest are rates, so each has columns of its own. */
const rangeRows = (ranges: Ranges | undefined, more: Readonly<Record<string, string | number>>) => Object.entries(ranges ?? {}).flatMap(([key, range]) => (range ? [{ ...more, Measure: coded(key), 'From, a share': key === 'eps' ? (range[0] ?? null) : null, 'To, a share': key === 'eps' ? (range[1] ?? null) : null, 'From, a year': key === 'eps' ? null : (range[0] ?? null), 'To, a year': key === 'eps' ? null : (range[1] ?? null) }] : []));
const RANGES = { ...units('money', 'From, a share', 'To, a share'), ...units('percent', 'From, a year', 'To, a year') };
const rangesOf = (command: object | undefined): Ranges | undefined => (command && 'ranges' in command ? (command.ranges as Ranges) : undefined);
export const expectationTables = ({ guidance, latest }: Pick<Trading, 'guidance' | 'latest'>): ReportTable[] => {
  const x = latest?.consensus, trust = latest?.credibility;
  return [
    { title: 'Guidance in force', units: RANGES, rows: rangeRows(rangesOf(guidance?.command), {}) },
    {
      title: 'What analysts expect', units: { ...units('date', 'Through'), ...units('money', 'Earnings per share'), ...units('percent', 'Net interest income', 'Expenses', 'Loans', 'Deposits') }, wide: { 'Net interest income': 190 },
      rows: x ? ([['Next quarter', x.quarter], ['The year', x.annual]] as const).map(([Period, y]) => ({ Period, Through: y.through, 'Earnings per share': y.eps, 'Net interest income': y.growth.nii, Expenses: y.growth.expense, Loans: y.growth.loans, Deposits: y.growth.deposits })) : [],
    },
    {
      title: 'How guidance has held', units: { ...units('date', 'Given'), ...units('percent', 'Marks'), ...RANGES, ...units('money', 'Came to, a share'), ...units('percent', 'Came to, a year') }, wide: { 'Came to, a year': 160 },
      rows: (trust?.scores ?? []).flatMap((s) => s.results.map((r) => { const [row] = rangeRows({ [r.measure]: [r.lo, r.hi] }, { Given: s.issued }); return { ...row, 'Came to, a share': r.measure === 'eps' ? r.actual : null, 'Came to, a year': r.measure === 'eps' ? null : r.actual, 'Within it': yes(r.inRange), Marks: r.score }; })),
    },
    lines('How far analysts trust it', 'percent', 'Share', trust ? [['Weight they give its guidance', trust.trust], ['Taken off it for guidance changed in the month', trust.adjustment]] : []),
  ];
};
export const disclosureTables = ({ instructions, campaigns }: Pick<Trading, 'instructions' | 'campaigns'>): ReportTable[] => [
  { title: 'Guidance given', units: { Month: 'date', ...RANGES }, rows: instructions.toReversed().flatMap(({ month, command }) => { const about = { Month: month, Instruction: coded(command.action), Year: 'year' in command ? String(command.year) : '' }, rows = rangeRows(rangesOf(command), about); return rows.length > 0 ? rows : [{ ...about, Measure: 'response' in command ? coded(command.response) : '', 'From, a share': null, 'To, a share': null, 'From, a year': null, 'To, a year': null }]; }) },
  campaignTable(campaigns),
];
export const releaseTables = ({ releases, rows }: Pick<Trading, 'releases' | 'rows'>): ReportTable[] => [
  {
    title: 'Results as released', units: { ...units('date', 'Released', 'Through'), ...units('money', 'Net income', 'For common stock', 'Earnings per share', 'Expected', 'Surprise'), ...units('percent', 'Net interest income', 'Expenses', 'Loans', 'Deposits') }, wide: { 'Net interest income': 190 },
    rows: releases.toReversed().flatMap((r) => ([['Quarter', r.quarter], ['Year', r.annual]] as const).flatMap(([Period, x]) => (x ? [{ Released: r.month, Through: r.through, Period, 'Net income': x.reported, 'For common stock': x.common, 'Earnings per share': x.eps, Expected: x.prior?.eps ?? null, Surprise: x.surprise, 'Net interest income': x.nii, Expenses: x.expense, Loans: x.loans, Deposits: x.deposits }] : []))),
  },
  { title: 'What the news did to the price', units: { Month: 'date', ...units('percent', 'Results', 'Guidance', 'Trust in guidance') }, wide: { 'Trust in guidance': 175 }, rows: rows.toReversed().map((x) => ({ Month: x.month, Results: x.earningsEffect ?? null, Guidance: x.guidanceEffect ?? null, 'Trust in guidance': x.credibility?.trust ?? null })) },
];

/* Dividends */
type Mandate = Payouts['mandates'][number];
export const mandateTables = (mandate: Mandate | undefined): ReportTable[] => {
  if (!mandate) return [];
  const { command: c, holders } = mandate, policy = c.action === 'policy' ? c.policy : null, all = holders.reduce((n, h) => n + h.shares, 0);
  return [
    lines('The most and the amounts signed', 'money', 'Amount', [...(c.action === 'policy' ? [['The most in a quarter', c.limit] as const] : []), ...('amount' in c ? [['Amount', c.amount] as const] : []), ...(policy && 'cents' in policy ? [['A share, each quarter', policy.cents] as const] : []), ...(policy && 'growth' in policy && policy.growth && 'cents' in policy.growth ? [['Raised each year by, a share', policy.growth.cents] as const] : [])]),
    lines('The shares signed', 'percent', 'Share', [...(policy && 'rate' in policy ? [['Of earnings', policy.rate] as const] : []), ...(policy && 'growth' in policy && policy.growth && 'rate' in policy.growth ? [['Raised each year by', policy.growth.rate] as const] : [])]),
    { title: 'Blocks of shares it is paid on', units: units('percent', 'Held'), rows: holders.map((h) => ({ Owners: blockName(h.holder), Shares: h.shares, Held: all > 0 ? h.shares / all : null })) },
  ];
};
const blockName = (holder: string | number): string => (typeof holder === 'number' ? 'The holding company' : coded(holder));
type Limit = Payouts['limits'][number];
/** What the limits on a dividend are reckoned from, for each payer: some rows are limits of their own, some only parts of one (`notes.limits`). */
export const limitTables = (limits: readonly Omit<Limit, 'ordinaryLimit' | 'measured'>[]): ReportTable[] => {
  const payers = limits.map((l) => who(l.entity)), row = (Line: string, f: (l: (typeof limits)[number]) => number | null | undefined) => ({ Line, ...Object.fromEntries(limits.map((l, i) => [payers[i] ?? '', f(l) ?? null])) });
  return [
    { title: 'What limits it', units: units('money', ...payers), rows: [row('Earned in the last four quarters', (l) => l.window?.income), row('Paid out in them', (l) => l.window?.previous), row('Left of them, a quarter at the least', (l) => l.window?.eligible), row('Paid out this quarter', (l) => l.window?.used), row('By law', (l) => l.statutory), row('Earnings kept', (l) => l.retained), row('Cash', (l) => l.cash), row('Bills due', (l) => l.bills), row('Declared and not paid yet', (l) => l.payable), row('By its capital buffer', (l) => l.allowance), row('By the board', (l) => l.board), row('Cash it could pay with', (l) => l.available)] },
    // Told only where an amount is tried: there is no capital after a payment nobody asked for.
    { title: 'Capital once it is paid', units: units('percent', ...payers), rows: ([['Common equity ratio', 'cet1Ratio'], ['Tier 1 ratio', 'tier1Ratio'], ['Total capital ratio', 'totalRatio'], ['Leverage ratio', 'leverageRatio'], ['Buffer over the minimums', 'buffer']] as const).map(([Line, key]) => row(Line, (l) => (l.entity === 1 ? l.after?.cap : l.after?.group?.capital)?.[key])).filter((one) => limits.length > 0 && payers.some((payer) => (one as Readonly<Record<string, unknown>>)[payer] !== null)) },
  ];
};
export const payoutTables = (orders: Payouts['orders']): ReportTable[] => [
  { title: 'What each dividend was measured on', units: { ...units('date', 'Asked for', 'Decided', 'Good until'), ...units('money', 'Amount', 'A share', 'Earnings'), ...units('percent', 'Of earnings') }, rows: orders.toReversed().map((o) => ({ Order: o.id, 'Asked for': o.requested, Decided: o.review?.decides ?? null, 'Good until': o.review?.expires ?? null, Amount: o.amount, 'A share': o.dps, Earnings: o.earnings, 'Of earnings': o.payout, 'Regulator’s consent': o.review ? 'Needed' : o.declared === null ? '' : 'Not needed' })) },
  { title: 'Who each dividend went to', units: units('money', 'Amount'), rows: orders.toReversed().flatMap((o) => o.allocations.map((a) => ({ Order: o.id, Owners: blockName(a.holder), Shares: a.shares, Amount: a.amount }))) },
];
export const changeTables = (events: Payouts['bank']['events']): ReportTable[] => [{ title: 'Changes of the quarterly dividend', units: { Month: 'date', ...units('money', 'A share before', 'A share since') }, rows: events.toReversed().map((e) => ({ Month: e.month, Change: coded(e.kind), 'A share before': e.previous, 'A share since': e.dps })) }];
export const holderTables = ({ years, events }: Payouts['company']): ReportTable[] => [
  { title: 'What shareholders were paid by year', units: { ...units('money', 'Earnings', 'Ordinary', 'Special', 'Paid', 'Kept', 'Ordinary, a share', 'Special, a share'), ...units('percent', 'Of earnings') }, rows: years.map((y) => ({ Year: `${y.year}${y.partial ? ' to date' : ''}`, Earnings: y.earnings, Ordinary: y.ordinary, Special: y.special, Paid: y.paid, Kept: y.retained, 'Of earnings': y.payout, 'Ordinary, a share': y.regularDps, 'Special, a share': y.specialDps })) },
  ...changeTables(events),
];

/* Debt and preferred */
type Quoted = Finance['issues'][number]['quote'];
const PRICED = { ...units('percent', 'Benchmark', 'Spread', 'Coupon'), ...units('money', 'Asked for', 'Raised', 'Fees', 'Net') };
const priced = (q: Quoted | null | undefined) => ({ Rating: q?.grade ?? null, Benchmark: q?.benchmark ?? null, Spread: q?.spread ?? null, Coupon: q?.coupon ?? null, Raised: q?.proceeds ?? null, Fees: q ? q.underwriting + q.legal : null, Net: q?.net ?? null });
export const issueTables = (issues: Finance['issues']): ReportTable[] => [
  { title: 'How each contract was priced', units: { Issued: 'date', ...PRICED }, rows: issues.map((i) => ({ Contract: i.id, Kind: coded(i.terms.kind), Rate: coded(i.terms.rate), Months: i.terms.months, Issued: i.start, 'Asked for': i.terms.amount, ...priced(i.quote), 'May be called': yes(i.terms.callable ?? i.terms.kind === 'preferred') })) },
  { title: 'What each contract has bought back, owes and missed', units: { ...units('money', 'Bought in the market', 'Bought by tender', 'Interest owed', 'Issue costs still to spread'), ...units('date', 'Payment missed', 'Dividend passed over', 'Last dividend') }, wide: { 'Issue costs still to spread': 225, 'Dividend passed over': 185 }, rows: issues.map((i) => ({ Contract: i.id, 'Bought in the market': i.purchased, 'Bought by tender': i.tendered, 'Interest owed': i.accrued, 'Issue costs still to spread': i.adjustment, 'Payment missed': i.missed, 'Dividend passed over': i.skipped, 'Last dividend': i.declared })) },
];
const gradeName = (grade: number): string => ratings.scale[grade]?.[0] ?? '';
export const holdingTables = (holdings: Finance['holdings']): ReportTable[] => [{
  title: 'Notes of other banks it holds', units: { ...units('date', 'Bought', 'Due'), ...units('money', 'Face', 'Cost', 'Worth now', 'Interest owed'), ...units('percent', 'Coupon', 'Yield') },
  rows: holdings.map((h) => ({ Bank: h.name, Rating: gradeName(h.grade), Bought: h.bought, Due: h.due, Face: h.par, Cost: h.cost, 'Worth now': h.cost + h.mark, 'Interest owed': h.accrued, Coupon: h.coupon, Yield: h.yield, 'Duration, years': Math.round(h.duration * 100) / 100, Convexity: Math.round(h.convexity * 100) / 100, 'Issuer failed': yes(h.failed) })),
}];
export const decisionTables = (orders: Finance['orders']): ReportTable[] => [{
  title: 'Terms of each financing decision', units: { ...units('date', 'Asked for in'), ...PRICED },
  rows: orders.toReversed().map((o) => ({ Order: o.id, Instruction: coded(o.command.action), Kind: 'kind' in o.command ? coded(o.command.kind) : '', Rate: 'rate' in o.command ? coded(o.command.rate) : '', Months: 'months' in o.command ? o.command.months : null, 'Asked for in': o.filed, 'Asked for': o.command.amount, ...priced(o.quote), 'Other bank': o.bond?.name ?? '' })),
}];
export const serviceTables = (events: Finance['events']): ReportTable[] => [{ title: 'What happened to each contract', units: { Month: 'date' }, wide: { What: 480 }, rows: events.toReversed().map((e) => ({ Month: e.month, Contract: e.id, What: companyText(e.detail) })) }];
const ACCOUNTS = new Map(coaConfig.accounts.map((a) => [a.code, a.name]));
const accountName = (code: string): string => ACCOUNTS.get(code) ?? code;
export const journalTables = (rows: Finance['postings']): ReportTable[] => [{ title: 'What each contract booked', units: { Month: 'date', Amount: 'money' }, rows: rows.toReversed().map((p) => ({ Month: p.month, Contract: p.id, 'Debited to': accountName(p.debit), 'Credited to': accountName(p.credit), Amount: p.amount })) }];

/* Capital plan */
type Path = NonNullable<Plan['current']>;
export const bridgeTables = (row: Path): ReportTable[] => [
  lines('Behind the ratios', 'money', 'Amount', [['Assets', row.assets], ['Common equity the ratios count', row.capital], ['Of it, securities marked to market', row.oci], ['Taken off for the ratios', row.deducted], ['The group’s common equity', row.groupCapital], ...(row.debt ? [['The holding company’s debt', row.debt.debt] as const, ['Room for more of it', row.debt.headroom] as const] : [])]),
  lines('Buffers and debt', 'percent', 'Share', [['The bank’s buffer', row.bank.buffer], ['Buffer it needs to pay out freely', row.bank.requiredBuffer], ...(row.group ? [['The group’s buffer', row.group.buffer] as const, ['Buffer the group needs', row.group.requiredBuffer] as const] : []), ...(row.debt ? [['Debt to equity', row.debt.debtToEquity] as const] : [])]),
  { title: 'When the holding company’s debt must be down', units: units('date', 'Owed since', 'Down by', 'Repaid by'), rows: row.debt && (row.debt.excessive || row.debt.late) ? [{ 'Owed since': row.debt.since, 'Down by': row.debt.reduceBy, 'Repaid by': row.debt.retireBy, Late: yes(row.debt.late) }] : [] },
];
export const pendingTables = ({ authorized, instruments }: Pick<Plan['options'], 'authorized' | 'instruments'>): ReportTable[] => [
  { title: 'Common orders waiting', wide: { Reason: 420 }, units: { Settles: 'date', ...units('money', 'Price', 'Least') }, rows: authorized.map((o) => ({ Action: act(o.terms.action), Issuer: who(o.terms.issuer), Shares: o.terms.shares, Price: o.terms.price, Least: o.terms.minimum, Settles: o.terms.settle, Review: o.clearance === null ? '' : coded(o.clearance), Reason: companyText(o.reason) })) },
  { title: 'Financing waiting', wide: { Reason: 420 }, units: { ...units('date', 'Asked for in', 'Due'), ...units('money', 'Amount') }, rows: instruments.map((o) => ({ Order: o.id, Instruction: coded(o.command.action), Issuer: who(o.command.entity), 'Asked for in': o.filed, Due: o.due, Amount: o.command.amount, Status: coded(o.status), Reason: companyText(o.reason) })) },
];
export const indicationTables = (common: Plan['options']['common']): ReportTable[] => [{
  title: 'What common stock might fetch', units: { ...units('money', 'Price of a share', 'Value of all shares'), ...units('percent', 'Discount', 'Fees') },
  rows: common.map(({ action, quote: q }) => ({ Action: act(action), Open: q ? yes(q.available) : 'No', 'Price of a share': q?.price ?? null, 'Value of all shares': q?.value ?? null, Discount: q?.discount ?? null, Fees: q?.fee ?? null })),
}];

/* Ratings */
/** Each figure the agency reads is of its own kind, so it is written with its unit. Its assets are in dollars, as the agency's own scale has them, and not in cents. */
const inputText = (key: string, value: number | null | undefined): string => (value === null || value === undefined ? '' : key === 'assets' ? formatMoneyFull(value, { cents: false }) : key === 'coverage' ? formatMultiple(value) : ['counties', 'businesses', 'parentCashYears'].includes(key) ? String(Math.round(value * 100) / 100) : share(value, 1));
const inputName = (key: string): string => inputs[key] ?? coded(key);
export const scoreTables = ({ current, movement }: Pick<Rating, 'current' | 'movement'>): ReportTable[] => {
  if (!current) return [];
  const { input, factors } = current.card, moved = new Map(movement.map((m) => [m.factor, m.delta])), most = ratings.weights as Readonly<Record<string, number>>, round = pointsOf;
  const figures = input as unknown as Readonly<Record<string, unknown>>;
  return [
    { title: 'Points by factor', units: {}, wide: { 'Since the rating before': 195 }, rows: Object.entries(factors).map(([key, value]) => ({ Factor: coded(key), Points: round(value), 'At most': most[key] ?? 0, 'Since the rating before': round(moved.get(key) ?? 0) })) },
    { title: 'What the agency read', units: {}, rows: [...Object.keys(ratings.bounds), 'profitable'].flatMap((key) => { const value = key === 'parentCashYears' ? input.parent?.cashYears : figures[key]; return typeof value === 'number' ? [{ Line: inputName(key), Figure: inputText(key, value) }] : []; }) },
  ];
};
export const pointsOf = (score: number): number => Math.round(score * 10) / 10;
/** How a rating follows from its points, in the agency's own figures. */
export const ratingSays = (): string => {
  const { stressSteps, watchGap, shortMonths, cashPenalty, macroPoints, sectorPoints, bounds, scale } = ratings, value: Readonly<Record<string, string>> = {
    steps: String(stressSteps), gap: String(watchGap), months: String(shortMonths), short: 'BB', penalty: String(cashPenalty), worst: scale.at(-1)?.[0] ?? '', distress: scale.at(-2)?.[0] ?? '', economy: String(macroPoints), sector: String(sectorPoints), trend: share(Math.abs(bounds.cycle[1]), 0),
  };
  return `${notes.rating} ${notes.points}`.replace(/\{(\w+)\}/g, (all, key: string) => value[key] ?? all);
};
export const methodTables = (): ReportTable[] => [
  { title: 'The scale', units: {}, rows: ratings.scale.filter(([, least]) => least >= 0 && least <= 100).map(([grade, least]) => ({ Rating: grade, 'Points it takes': least })) },
  { title: 'What each factor counts', units: {}, rows: Object.entries(ratings.weights).map(([key, weight]) => ({ Factor: coded(key), 'Points at most': weight })) },
  { title: 'From no points to all of them', units: {}, // The economy gives no points: it takes some off, which the note over the tables says.
    rows: Object.entries(ratings.bounds).filter(([key]) => key !== 'cycle').map(([key, [weakest, strongest]]) => ({ Line: inputName(key), Weakest: inputText(key, weakest), Strongest: inputText(key, strongest) })) },
];
export const coverageTables = (events: Rating['events']): ReportTable[] => [{ title: 'Ratings asked for and paid', units: { Month: 'date', Amount: 'money' }, rows: events.toReversed().map((e) => ({ Month: e.month, What: coded(e.action), Amount: e.cents })) }];

/* Board */
export const planTables = ({ plans, proposal }: Pick<Governance, 'plans' | 'proposal'>): ReportTable[] => [
  { title: 'Plans the board approved', units: { ...units('date', 'Approved', 'From'), ...units('percent', 'Growth', 'Return on assets', 'Expenses, of assets') }, wide: { 'Return on assets': 170, 'Expenses, of assets': 190 }, rows: [...(proposal ? [{ Plan: 'Proposed now', Approved: null, From: null, Growth: proposal.growth, 'Return on assets': proposal.roa, 'Expenses, of assets': proposal.expenseRatio }] : []), ...plans.toReversed().map((p) => ({ Plan: p.proposed ? 'Yours' : 'The board’s own', Approved: p.approved, From: p.from, Growth: p.budget.growth, 'Return on assets': p.budget.roa, 'Expenses, of assets': p.budget.expenseRatio }))] },
  { title: 'Targets by quarter', units: { Quarter: 'date', ...units('money', 'Assets', 'Income', 'Expenses') }, rows: plans.toReversed().flatMap((p) => p.targets.map((t) => ({ Quarter: t.month, Assets: t.assets, Income: t.income, Expenses: t.expenses }))) },
];
type Minute = Omit<Governance['minutes'][number], 'about' | 'holds'>;
export const ballotTables = (m: Minute): ReportTable[] => [
  lines('What the board weighed', 'money', 'Amount', [['What it costs', m.proposal.cost], ...(m.proposal.amount ? [['Amount asked for', m.proposal.amount] as const] : []), ['Equity then', m.equity], ['Cash then', m.cash]]),
  { title: 'How shareholders voted', units: {}, rows: (m.vote?.ballots ?? []).map((b) => ({ Owners: blockName(b.holder), Shares: b.shares, Vote: b.yes ? 'For' : 'Against' })) },
];
export const quarterTables = (quarters: Governance['quarters']): ReportTable[] => {
  const all = quarters.toReversed(), names = [...new Set(all.flatMap((q) => Object.keys(q.contributions)))], round = (n: number) => Math.round(n * 10) / 10;
  return [
    { title: 'What the board’s confidence is made of', units: { Quarter: 'date' }, wide: { 'Carried from the quarter before': 250, 'Shareholders’ return': 180, 'Carrying the plan out': 185, 'The holding company': 185 }, rows: all.map((q) => ({ Quarter: q.month, ...Object.fromEntries(names.map((key) => [coded(key), round(q.contributions[key] ?? 0)])), Confidence: round(q.sentiment) })) },
    { title: 'Against plan and other banks', units: { Quarter: 'date', ...units('money', 'Assets', 'Planned assets', 'Expenses', 'Planned expenses', 'Book value', 'Paid out'), ...units('percent', 'Return on assets of banks like it', 'Equity of banks like it') }, wide: { 'Return on assets of banks like it': 270, 'Equity of banks like it': 200 }, rows: all.map((q) => ({ Quarter: q.month, Assets: q.assets, 'Planned assets': q.target.assets, Expenses: q.expenses, 'Planned expenses': q.target.expenses, 'Book value': q.book, 'Paid out': q.distributions, 'Banks like it': q.peers?.count ?? null, 'Return on assets of banks like it': q.peers?.roa ?? null, 'Equity of banks like it': q.peers?.equity ?? null, 'Findings open': q.findings })) },
  ];
};
export const awardTables = (rows: Governance['evaluations']): ReportTable[] => [{ title: 'Your awards by year', wide: { Reason: 420 }, units: { ...units('date', 'Judged', 'Paid in'), ...units('money', 'Earnings', 'To beat', 'Award', 'Paid') }, rows: rows.toReversed().map((e) => ({ Judged: e.month, Months: e.months, Earnings: e.earnings, 'To beat': e.hurdle, Award: e.award, Paid: e.paid, 'Paid in': e.settled, Reason: companyText(e.reason) })) }];
export const noticeTables = (events: Governance['events']): ReportTable[] => [{ title: 'What the board raised', units: { Month: 'date' }, wide: { What: 480 }, rows: events.toReversed().map((e) => ({ Month: e.month, What: companyText(e.message) })) }];
