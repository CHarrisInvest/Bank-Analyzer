import { corporateRecordsUi, measures, offeringSchema, ratings } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import * as tables from '../src/screens/corporate/record-tables';
import type { ReportTable } from '../src/screens/corporate/report-words';
import { need } from '../../../packages/sim/bin/company-lines';
import { review } from '../../../packages/sim/src/corporate/scorecard';
import { BUSINESS_GAMES, marketAssets } from './business-games';
import { listed, rareTables, recordTables as all } from './listed-game';

/** The records of Corporate in words (Stage 35, F1b): no figure without a name and a unit, no code of the engine's. */
let games: readonly { readonly engine: Engine; readonly game: GameState }[] = [];
beforeAll(async () => { const assets = await marketAssets(); games = [listed(assets), BUSINESS_GAMES.ownerOwes(assets), BUSINESS_GAMES.insured(assets)]; }, 100_000);

function check(table: ReportTable) {
  for (const row of table.rows) for (const [name, value] of Object.entries(row)) {
    const at = `${table.title}: ${name}: ${String(value)}`;
    expect(name, at).toMatch(/^[A-Z]/);
    expect(at).not.toMatch(/undefined|NaN|\[object|\b(?!pdf)[a-z]+[A-Z]\w*|_/);
    if (typeof value === 'number') {
      expect(Number.isFinite(value), at).toBe(true);
      // A fraction that is no share, and a sum in the tens of thousands that is no count, would be a figure without its unit.
      if (table.units[name] === undefined && !/^(Shares|Records|Volume|Asked for|Filled|Received|Shares before|Shares after)$/.test(name)) expect(Math.abs(value) < 100_000 && (Number.isInteger(value * 100) || Math.abs(value * 100 - Math.round(value * 100)) < 1e-6), at).toBe(true);
      if (table.units[name] === 'percent') expect(Math.abs(value), at).toBeLessThan(100);
    } else if (value !== null && value !== '') expect(value, at).toMatch(/^[A-Z0-9($−-]/);
  }
}
it('names every figure and code, and gives every figure of money, share and date its unit', () => {
  const filled = new Set<string>(), seen = new Set<string>();
  for (const { engine, game } of games) for (const table of all(engine, game)) {
    seen.add(table.title);
    if (table.rows.length > 0) filled.add(table.title);
    check(table);
  }
  // What none of these games has is tried below: said here so that another table that empties is seen.
  expect([...seen].filter((title) => !filled.has(title)).sort()).toEqual(['Campaigns by shareholders', 'Common orders waiting', 'Financing waiting', 'How guidance has held', 'Notes of other banks it holds', 'When the holding company’s debt must be down']);
});
it('names what is rare: a campaign, orders that wait, guidance against what came, another bank’s notes, debt over its limit', () => {
  const rare = rareTables();
  rare.forEach(check);
  const text = JSON.stringify(rare);
  for (const one of ['A review of costs', 'A further public offering', 'Buy a bank’s note', 'Within it', 'BBB', 'Down by']) expect(text).toContain(one);
});
describe('each code', () => {
  it('of an order, a listing, a measure and a factor has its words', () => {
    for (const one of offeringSchema.shape.action.options) expect(corporateRecordsUi.acts[one], one).toBeTruthy();
    for (const one of ['private', 'otc', 'national', 'premier', 'takenPrivate', ...measures, ...Object.keys(ratings.weights), 'liquidity', 'irr', 'investment', 'credit', 'concentration', 'local', 'retail', 'institution', 'director', 'community', 'employee', 'organizers', 'accredited', 'sponsor', 'unmeasured', 'accelerated', 'large', 'nonaccelerated']) expect(corporateRecordsUi.codes[one], one).toBeTruthy();
    for (const one of Object.keys(ratings.bounds)) expect(corporateRecordsUi.inputs[one], one).toBeTruthy();
  });
  it('an owner is told by its group and number', () => {
    expect([tables.owner('institution-3-0'), tables.owner('organizers-0'), tables.coded('someNewThing')]).toEqual(['Institutions 4.1', 'Organizers 1', 'Some new thing']);
  });
});
it('the other banks’ fees, kept in dollars, are told in cents like every amount', () => {
  for (const { engine, game } of games) { const { reports } = engine.valuation(game), [table] = tables.peerTables(reports); expect(table?.rows.map((row) => row['Their fees a year'])).toEqual(reports.toReversed().map((r) => Math.round(r.fees * 100))); }
});
it('what the agency read of a bank is told in the units it is kept in, under names that say what it is', () => {
  const { engine, game } = need(games[0]), r = engine.ratings(game).bank, input = need(r.current).card.input, last = need(game.summaries.findLast((one) => one.month === r.current?.through)), read = need(tables.scoreTables(r)[1]), of = (rows: ReportTable['rows'], line: string) => need(rows.find((row) => row['Line'] === line));
  // The agency's assets are in dollars, the bank's own in cents.
  expect(input.assets).toBe(last.totalAssets / 100);
  expect(of(read.rows, 'Assets')['Figure']).toBe(`$${Math.round(last.totalAssets / 100).toLocaleString('en-US')}`);
  expect(of(read.rows, 'Its largest kind of loans, of all loans')['Figure']).toBe(`${(need(input.concentration ?? undefined) * 100).toFixed(1)}%`);
  expect(of(read.rows, 'Kinds of loans it holds')['Figure']).toBe(String(input.businesses));
  expect(of(read.rows, 'Months with a profit, of the months it has')['Figure']).toMatch(/%$/);
  const scale = need(tables.methodTables()[2]).rows;
  expect(of(scale, 'Assets')).toMatchObject({ Weakest: '$100,000,000', Strongest: '$50,000,000,000' });
  expect([ratings.bounds.assets, of(scale, 'Liquid assets to money that may leave')]).toEqual([[1e8, 5e10], { Line: 'Liquid assets to money that may leave', Weakest: '0.50x', Strongest: '1.50x' }]);
  // The economy only takes points off, so it has no place on a scale from none to all of them.
  expect(scale.some((row) => row['Line'] === corporateRecordsUi.inputs['cycle'])).toBe(false);
});
it('says how a rating follows from its points, a step at a time, in the figures the agency uses', () => {
  const says = tables.ratingSays(), top = ratings.scale.findIndex(([grade]) => grade === 'BBB-'), better = top - 2;
  expect(says).not.toMatch(/[{}_]|undefined|NaN/);
  // The sentence is held to the rule itself: up one step and only after a quarter that pointed higher, down one step, or up to three from two too high or under stress.
  expect([review(top, false, better, 0).grade, review(top, true, better, 0).grade, review(better, false, better + 1, 0).grade, review(better, false, better + 5, 0).grade, review(better, false, better + 1, ratings.stress).grade - better]).toEqual([top, top - 1, better + 1, better + ratings.stressSteps, 1]);
  expect(says).toContain('It rises one step at a time and never two quarters in a row: only where the quarter before left it as it was while the agency aimed higher already. From D it goes to CCC first, without that wait. It falls one step, or up to 3 at once where it stands 2 or more too high or banks are under stress.');
  expect(says).toContain('With under 12 months of results it is BB at best.');
  expect(says).toContain('bring it to D at once');
  expect(says).toContain('up to 6 points, all of them where it stands 5% under its trend, and failures of banks up to 7.');
  expect(tables.pointsOf(88.930855)).toBe(88.9);
});
it('the steps told of a rating are the agency’s own over many quarters in a row, up and down', () => {
  const worst = ratings.scale.length - 1, at = (grade: string) => ratings.scale.findIndex(([name]) => name === grade), firsts = ratings.scale.map((_, k) => k).slice(1);
  /** The sentence of the page, read as it stands: the rating of a quarter from the one before, whether that was left as it was while the agency aimed higher, what it aims at now, and whether banks are under stress. */
  const said = (old: number, waited: boolean, aim: number, stress: boolean) => {
    if (aim === worst) return worst;
    if (old === worst) return worst - 1;
    if (aim < old) return waited ? old - 1 : old;
    return Math.min(aim, old + (aim - old >= ratings.watchGap || stress ? ratings.stressSteps : 1));
  };
  /** Plays the rule and the sentence side by side, and gives the ratings of the quarters. */
  const run = (from: number, quarters: readonly { readonly aim: number; readonly stress: boolean }[]) => {
    let last: { readonly grade: number; readonly outlook: string } = { grade: from, outlook: 'stable' }, told = from, waited = false;
    return quarters.map(({ aim, stress }, k) => {
      const before = told;
      last = review(last.grade, last.outlook === 'positive', aim, stress ? ratings.stress : 0);
      told = said(told, waited, aim, stress);
      waited = told === before && aim < told;
      expect(last.grade, JSON.stringify([from, k, quarters])).toBe(told);
      return told;
    });
  };
  const held = (from: number, aim: number, quarters: number, stress = false) => run(from, Array.from({ length: quarters }, () => ({ aim, stress })));
  // From every rating toward every other, held for as long as it takes: with calm and with stress.
  for (const from of firsts) for (const aim of firsts) for (const stress of [false, true]) expect(held(from, aim, 2 * worst + 2, stress).at(-1)).toBe(aim);
  // A step up every second quarter, never two in a row.
  expect(held(at('BBB-'), at('A'), 6)).toEqual(['BBB-', 'BBB', 'BBB', 'BBB+', 'BBB+', 'A'].map(at));
  expect(held(at('B'), at('A'), 12).indexOf(at('A'))).toBe(11);
  expect(held(at('A'), at('BB'), 3)).toEqual(['BBB-', 'BB', 'BB'].map(at));
  // And where the agency changes its mind on the way: every aim after every other, three quarters of each.
  for (const from of firsts) for (const a of firsts) for (const b of firsts) for (const stress of [false, true]) run(from, [a, b, a, a, b, b, a, a, a, b].map((aim, k) => ({ aim, stress: stress && k % 3 === 0 })));
});
it('what a value is made of adds up: earnings before and after tax, and what shareholders ask for', () => {
  for (const { engine, game } of games) {
    const [earns, asks] = tables.valueTables(engine.valuation(game).current), at = (name: string) => Number(earns?.rows.find((row) => row['Line'] === name)?.['Amount']);
    expect(at('Interest, after what its funding costs') + at('Fees') + at('Expenses') + at('Credit losses')).toBe(at('The bank before tax'));
    expect(at('The bank before tax') + at('Its tax') + at('The holding company, before tax') + at('Its tax there') + at('Preferred dividends')).toBe(at('Earnings used'));
    const rates = asks?.rows.map((row) => Number(row['Rate'])) ?? [];
    expect(rates.slice(0, -1).reduce((a, b) => a + b, 0)).toBeCloseTo(rates.at(-1) ?? 0, 10);
  }
});
/**
 * What each column of each table holds, written by hand from what its name says: a month, an amount in cents, a share, or a count, which is written
 * plainly. The tables say the same of themselves, and a wrong word there prints cents as dollars or a share as a sum (STATUS item 145).
 */
const HOLDS: Readonly<Record<string, Readonly<Partial<Record<'date' | 'money' | 'percent' | 'count', readonly string[]>>>>> = {
  'Registration and its cost by month': { date: ['Month'], money: ['Exchange', 'Filings', 'Audit', 'Counsel', 'Investor relations', 'Insurance', 'Committees', 'Officers', 'Staff', 'Attestation', 'Large filer', 'One-time', 'In all', 'Shares in public hands'], count: ['Records'] },
  'Terms and proceeds of common orders': { date: ['Settles'], money: ['Price', 'Least', 'Gross', 'Fees', 'Tax', 'Net'], count: ['Order', 'Shares', 'Asked for', 'Filled'] },
  'Who took the shares': { count: ['Order', 'Asked for', 'Received'] },
  'What each order did to a share': { money: ['Tangible book before', 'Tangible book after', 'Earnings before', 'Earnings after'], percent: ['Dilution'], count: ['Order', 'Shares before', 'Shares after'] },
  'What each order did to the owners': { date: ['Month'], money: ['Paid in'], percent: ['Held before', 'Held after', 'Change'], count: ['Shares'] },
  'Limits on older tax losses': { date: ['Since'], money: ['Owners’ value', 'Limit a year', 'Older federal losses', 'Federal used this year', 'Federal room left', 'Older state losses', 'State used this year', 'State room left'] },
  'What it earns in a normal year': { money: ['Amount'] },
  'What shareholders ask for': { percent: ['Rate'] },
  'From earnings to a value': { money: ['Amount'] },
  'Its growth': { percent: ['Rate'] },
  'Banks it is compared with': { date: ['Quarter to', 'Published'], money: ['Their fees a year'], percent: ['Return on tangible equity', 'Without the fees of the five with most', 'Median return on assets', 'Return on all their assets without those fees', 'Of them, from the five with most'], count: ['Banks', 'With usable figures'] },
  'Values by month': { date: ['Month'], money: ['Earnings used', 'Book value', 'Value of all shares', 'Value of a share'], percent: ['Asked for'] },
  'Appraisals': { date: ['Month'], money: ['Price of a share', 'Value of all shares'], percent: ['Discount'], count: ['Shares'] },
  'Owners at each change': { date: ['Month'], percent: ['Held'], count: ['Records', 'Shares'] },
  'The market in its shares by month': { date: ['Month'], money: ['Price', 'Fair value', 'Market value', 'Dividend'], percent: ['Turnover', 'Spread', 'Months’ return', 'From results', 'From guidance', 'From ratings', 'From indexes'], count: ['Shares', 'Volume'] },
  'Who may vote': { percent: ['Of the votes'], count: ['Shares'] },
  'Campaigns by shareholders': { date: ['Begun', 'Until'], percent: ['Return against banks'] },
  'Yearly meetings': { date: ['Month', 'Votes as of'], percent: ['Took part'] },
  'Guidance in force': { money: ['From, a share', 'To, a share'], percent: ['From, a year', 'To, a year'] },
  'What analysts expect': { date: ['Through'], money: ['Earnings per share'], percent: ['Net interest income', 'Expenses', 'Loans', 'Deposits'] },
  'How guidance has held': { date: ['Given'], money: ['From, a share', 'To, a share', 'Came to, a share'], percent: ['Marks', 'From, a year', 'To, a year', 'Came to, a year'] },
  'How far analysts trust it': { percent: ['Share'] },
  'Guidance given': { date: ['Month'], money: ['From, a share', 'To, a share'], percent: ['From, a year', 'To, a year'] },
  'Results as released': { date: ['Released', 'Through'], money: ['Net income', 'For common stock', 'Earnings per share', 'Expected', 'Surprise'], percent: ['Net interest income', 'Expenses', 'Loans', 'Deposits'] },
  'What the news did to the price': { date: ['Month'], percent: ['Results', 'Guidance', 'Trust in guidance'] },
  'What limits it': { money: ['Bank', 'Holding company'] },
  'Capital once it is paid': { percent: ['Bank', 'Holding company'] },
  'What each dividend was measured on': { date: ['Asked for', 'Decided', 'Good until'], money: ['Amount', 'A share', 'Earnings'], percent: ['Of earnings'], count: ['Order'] },
  'Who each dividend went to': { money: ['Amount'], count: ['Order', 'Shares'] },
  'Changes of the quarterly dividend': { date: ['Month'], money: ['A share before', 'A share since'] },
  'What shareholders were paid by year': { money: ['Earnings', 'Ordinary', 'Special', 'Paid', 'Kept', 'Ordinary, a share', 'Special, a share'], percent: ['Of earnings'] },
  'How each contract was priced': { date: ['Issued'], money: ['Asked for', 'Raised', 'Fees', 'Net'], percent: ['Benchmark', 'Spread', 'Coupon'], count: ['Contract', 'Months'] },
  'What each contract has bought back, owes and missed': { date: ['Payment missed', 'Dividend passed over', 'Last dividend'], money: ['Bought in the market', 'Bought by tender', 'Interest owed', 'Issue costs still to spread'], count: ['Contract'] },
  'Notes of other banks it holds': { date: ['Bought', 'Due'], money: ['Face', 'Cost', 'Worth now', 'Interest owed'], percent: ['Coupon', 'Yield'] },
  'Terms of each financing decision': { date: ['Asked for in'], money: ['Asked for', 'Raised', 'Fees', 'Net'], percent: ['Benchmark', 'Spread', 'Coupon'], count: ['Order', 'Months'] },
  'What happened to each contract': { date: ['Month'], count: ['Contract'] },
  'What each contract booked': { date: ['Month'], money: ['Amount'], count: ['Contract'] },
  'Behind the ratios': { money: ['Amount'] },
  'Buffers and debt': { percent: ['Share'] },
  'When the holding company’s debt must be down': { date: ['Owed since', 'Down by', 'Repaid by'] },
  'Common orders waiting': { date: ['Settles'], money: ['Price', 'Least'] },
  'Financing waiting': { date: ['Asked for in', 'Due'], money: ['Amount'] },
  'What common stock might fetch': { money: ['Price of a share', 'Value of all shares'], percent: ['Discount', 'Fees'] },
  'Points by factor': { count: ['Points', 'At most', 'Since the rating before'] },
  'What the agency read': {  },
  'The scale': { count: ['Points it takes'] },
  'What each factor counts': { count: ['Points at most'] },
  'From no points to all of them': {  },
  'Ratings asked for and paid': { date: ['Month'], money: ['Amount'] },
  'Plans the board approved': { date: ['Approved', 'From'], percent: ['Growth', 'Return on assets', 'Expenses, of assets'] },
  'Targets by quarter': { date: ['Quarter'], money: ['Assets', 'Income', 'Expenses'] },
  'What the board weighed': { money: ['Amount'] },
  'How shareholders voted': { count: ['Shares'] },
  'What the board’s confidence is made of': { date: ['Quarter'], count: ['Carried from the quarter before', 'Capital', 'Profitability', 'Shareholders’ return', 'Risk', 'Growth to plan', 'Carrying the plan out', 'No surprises', 'The holding company', 'Confidence'] },
  'Against plan and other banks': { date: ['Quarter'], money: ['Assets', 'Planned assets', 'Expenses', 'Planned expenses', 'Book value', 'Paid out'], percent: ['Return on assets of banks like it', 'Equity of banks like it'], count: ['Findings open'] },
  'Your awards by year': { date: ['Judged', 'Paid in'], money: ['Earnings', 'To beat', 'Award', 'Paid'], count: ['Months'] },
  'What the board raised': { date: ['Month'] },
};
it('gives each column the unit of what it holds, and a count none', () => {
  const played = games.flatMap(({ engine, game }) => all(engine, game)), titles = new Set(played.map((table) => table.title));
  /** Tables with a column for each payer there is: a bank without a holding company has one. */
  const payers = new Set(['What limits it', 'Capital once it is paid']);
  expect([...titles].sort()).toEqual(Object.keys(HOLDS).sort());
  for (const { title, units, rows } of played) {
    const holds = need(HOLDS[title]), { count = [], ...given } = holds;
    const want = Object.fromEntries(Object.entries(given).flatMap(([unit, names]) => names.filter((name) => !payers.has(title) || rows.length === 0 || rows.some((row) => name in row)).map((name) => [name, unit])));
    if (!payers.has(title) || rows.length > 0) expect(units, title).toEqual(want);
    // A figure without a unit is a count, and one of those named.
    const plain = new Set(rows.flatMap((row) => Object.entries(row).filter(([name, value]) => typeof value === 'number' && units[name] === undefined).map(([name]) => name)));
    for (const name of plain) expect(count, `${title}: ${name}`).toContain(name);
  }
});
