import { bankConfig, corporateRecordsUi, measures, offeringSchema, ratings } from '@denovo/config';
import { createEngine, money, type DecisionPatch, type Engine, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import * as tables from '../src/screens/corporate/record-tables';
import type { ReportTable } from '../src/screens/corporate/report-words';
import { need } from '../../../packages/sim/bin/company-lines';
import { review } from '../../../packages/sim/src/corporate/scorecard';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** The records of Corporate in words (Stage 35, F1b): no figure without a name and a unit, no code of the engine's. */
/** A bank listed on an exchange that gives guidance, pays a dividend, borrows and is rated. */
async function listed() {
  const engine = createEngine(bankConfig, { assets: await marketAssets(), checkInvariants: true });
  const game = engine.newGame({ seed: 'APPLICATIONS-1', bankName: 'Orchard Valley Community Bank', homeState: 'CA', countyDeposits: 2e9, commonStock: money.fromDollars(10e6), surplus: money.fromDollars(230e6), preOpeningCosts: money.fromDollars(1.5e6) });
  const give = (patch: DecisionPatch) => { const result = engine.submitDecisions(game, patch); if (!result.ok) throw new Error(JSON.stringify([Object.keys(patch), game.meta.monthIndex, result.issues])); };
  const play = (months: number) => engine.advance(game, { target: { months }, stopOn: [] });
  play(3);
  give({ common: { action: 'list', authorized: true, issuer: 1, tier: 'national', price: 0, shares: 0, minimum: 0, settle: 5 } });
  give({ rating: { action: 'request', entity: 1, authorized: true } });
  play(2);
  const wanted: readonly (readonly [number, DecisionPatch])[] = [
    [5, { instrument: { action: 'issue', entity: 1, authorized: true, kind: 'sub', rate: 'hybrid', months: 120, amount: money.fromDollars(10e6), callable: true, minimum: 100 } }],
    [6, { dividend: { action: 'policy', entity: 1, authorized: true, lag: 0, seekExcess: true, mode: 'policy', policy: { kind: 'fixed', cents: 1 }, limit: money.fromDollars(100_000) } }],
    [18, { disclosure: { issuer: 1, action: 'issue', year: 2028, authorized: true, ranges: { eps: [25, 32], expense: [0.01, 0.06] } } }],
    [17, { budget: { growth: 0.05, roa: 0.002, expenseRatio: 0.05 } }],
  ];
  const refused: string[] = [];
  while (game.meta.monthIndex < 27) {
    for (const [month, patch] of wanted) if (month === game.meta.monthIndex) try { give(patch); } catch (error) { refused.push(String(error)); }
    if (game.meta.monthIndex === 8) give({ common: { action: 'employee', authorized: true, issuer: 1, shares: 1000, price: need(engine.common(game).prices.find((one) => one.action === 'employee')?.quote).price, minimum: 1, settle: 10 } });
    play(1);
  }
  if (refused.length > 0) throw new Error(refused.join(' '));
  return { engine, game };
}
const all = (engine: Engine, s: GameState): ReportTable[] => {
  const c = engine.common(s), v = engine.valuation(s), t = engine.trading(s), d = engine.distributions(s), f = engine.instruments(s), g = engine.governance(s), r = engine.ratings(s), p = engine.capitalPlanning(s, 12);
  return [
    ...tables.accessTables(c.access), ...tables.orderTables(c), ...tables.lossTables(c.bankLimits, c.parentLimits), ...tables.valueTables(v.current), ...tables.peerTables(v.reports), ...tables.pastValueTables(v), ...tables.registerTables(c.registers), ...tables.marketTables(t.rows), ...tables.votingTables(t),
    ...tables.expectationTables(t), ...tables.disclosureTables(t), ...tables.releaseTables(t), ...d.mandates.flatMap(tables.mandateTables), ...tables.limitTables(d.limits), ...tables.limitTables(engine.distributions(s, 100_000_00).limits), ...tables.payoutTables(d.orders), ...tables.changeTables(d.bank.events), ...tables.holderTables(d.company),
    ...tables.issueTables(f.issues), ...tables.holdingTables(f.holdings), ...tables.decisionTables(f.orders), ...tables.serviceTables(f.events), ...tables.journalTables(f.postings), ...(p?.current ? tables.bridgeTables(p.current) : []), ...(p ? [...tables.pendingTables(p.options), ...tables.indicationTables(p.options.common)] : []),
    ...tables.scoreTables(r.bank), ...tables.methodTables(), ...tables.coverageTables(r.bank.events), ...tables.planTables(g), ...g.minutes.flatMap(tables.ballotTables), ...tables.quarterTables(g.quarters), ...tables.awardTables(g.evaluations), ...tables.noticeTables(g.events),
  ];
};
let games: readonly { readonly engine: Engine; readonly game: GameState }[] = [];
beforeAll(async () => { const assets = await marketAssets(); games = [await listed(), BUSINESS_GAMES.ownerOwes(assets), BUSINESS_GAMES.insured(assets)]; }, 100_000);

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
  const as = <T,>(value: unknown) => value as T, rare = [
    tables.campaignTable(as([{ month: 20, until: 26, issuer: 1, demand: 'cost review', relative: -0.2, supporters: 0.3 }])),
    ...tables.pendingTables(as({ authorized: [{ terms: { action: 'followOn', issuer: 2, shares: 1000, price: 500, minimum: 1, settle: 9 }, clearance: 'pending', reason: 'Awaiting review' }], instruments: [{ id: 1, command: { action: 'buyBond', entity: 1, amount: 100_000_00 }, filed: 3, due: 5, status: 'pending', reason: 'Awaiting review' }] })),
    ...tables.expectationTables(as({ guidance: null, latest: { consensus: null, credibility: { trust: 0.5, adjustment: 0, scores: [{ issued: 4, results: [{ measure: 'eps', lo: 25, hi: 32, actual: 30, inRange: true, score: 1 }, { measure: 'loans', lo: 0.01, hi: 0.02, actual: 0.03, inRange: false, score: 0 }] }] } } })),
    ...tables.holdingTables(as([{ id: 1, issuer: 3, name: 'Nearby bank 4', failed: false, bought: 3, due: 123, par: 100_000_00, cost: 98_000_00, mark: 97_000_00, accrued: 100, grade: 5, coupon: 0.05, yield: 0.055, duration: 7.1234, convexity: 0.6 }])),
    ...tables.bridgeTables(as({ assets: 1, capital: 1, oci: 1, deducted: 1, groupCapital: 1, bank: { buffer: 0.1, requiredBuffer: 0.025 }, group: null, debt: { since: 3, reduceBy: 100, retireBy: 200, excessive: true, late: false, debt: 5, debtToEquity: 1.2, headroom: 0 } })),
  ].filter((table) => table.rows.length > 0);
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
