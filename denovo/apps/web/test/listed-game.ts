import { bankConfig } from '@denovo/config';
import { createEngine, money, type DecisionPatch, type Engine, type EngineAssets, type GameState } from '@denovo/sim';
import { need } from '../../../packages/sim/bin/company-lines';
import * as tables from '../src/screens/corporate/record-tables';
import type { ReportTable } from '../src/screens/corporate/report-words';
import type { Played } from './business-games';

/** A bank listed on an exchange that gives guidance, pays a dividend, borrows and is rated. */
export function listed(assets: EngineAssets): Played {
  const engine = createEngine(bankConfig, { assets, checkInvariants: true });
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

/** Every table of the records behind Corporate's pages. */
export const recordTables = (engine: Engine, s: GameState): ReportTable[] => {
  const c = engine.common(s), v = engine.valuation(s), t = engine.trading(s), d = engine.distributions(s), f = engine.instruments(s), g = engine.governance(s), r = engine.ratings(s), p = engine.capitalPlanning(s, 12);
  return [
    ...tables.accessTables(c.access), ...tables.orderTables(c), ...tables.lossTables(c.bankLimits, c.parentLimits), ...tables.valueTables(v.current), ...tables.peerTables(v.reports), ...tables.pastValueTables(v), ...tables.registerTables(c.registers), ...tables.marketTables(t.rows), ...tables.votingTables(t),
    ...tables.expectationTables(t), ...tables.disclosureTables(t), ...tables.releaseTables(t), ...d.mandates.flatMap(tables.mandateTables), ...tables.limitTables(d.limits), ...tables.limitTables(engine.distributions(s, 100_000_00).limits), ...tables.payoutTables(d.orders), ...tables.changeTables(d.bank.events), ...tables.holderTables(d.company),
    ...tables.issueTables(f.issues), ...tables.holdingTables(f.holdings), ...tables.decisionTables(f.orders), ...tables.serviceTables(f.events), ...tables.journalTables(f.postings), ...(p?.current ? tables.bridgeTables(p.current) : []), ...(p ? [...tables.pendingTables(p.options), ...tables.indicationTables(p.options.common)] : []),
    ...tables.scoreTables(r.bank), ...tables.methodTables(), ...tables.coverageTables(r.bank.events), ...tables.planTables(g), ...g.minutes.flatMap(tables.ballotTables), ...tables.quarterTables(g.quarters), ...tables.awardTables(g.evaluations), ...tables.noticeTables(g.events),
  ];
};
/** What no game of the tests has: a campaign, orders that wait, guidance against what came, another bank's notes, debt over its limit. */
export const rareTables = (): ReportTable[] => {
  const as = <T,>(value: unknown) => value as T;
  return [
    tables.campaignTable(as([{ month: 20, until: 26, issuer: 1, demand: 'cost review', relative: -0.2, supporters: 0.3 }])),
    ...tables.pendingTables(as({ authorized: [{ terms: { action: 'followOn', issuer: 2, shares: 1000, price: 500, minimum: 1, settle: 9 }, clearance: 'pending', reason: 'Awaiting review' }], instruments: [{ id: 1, command: { action: 'buyBond', entity: 1, amount: 100_000_00 }, filed: 3, due: 5, status: 'pending', reason: 'Awaiting review' }] })),
    ...tables.expectationTables(as({ guidance: null, latest: { consensus: null, credibility: { trust: 0.5, adjustment: 0, scores: [{ issued: 4, results: [{ measure: 'eps', lo: 25, hi: 32, actual: 30, inRange: true, score: 1 }, { measure: 'loans', lo: 0.01, hi: 0.02, actual: 0.03, inRange: false, score: 0 }] }] } } })),
    ...tables.holdingTables(as([{ id: 1, issuer: 3, name: 'Nearby bank 4', failed: false, bought: 3, due: 123, par: 100_000_00, cost: 98_000_00, mark: 97_000_00, accrued: 100, grade: 5, coupon: 0.05, yield: 0.055, duration: 7.1234, convexity: 0.6 }])),
    ...tables.bridgeTables(as({ assets: 1, capital: 1, oci: 1, deducted: 1, groupCapital: 1, bank: { buffer: 0.1, requiredBuffer: 0.025 }, group: null, debt: { since: 3, reduceBy: 100, retireBy: 200, excessive: true, late: false, debt: 5, debtToEquity: 1.2, headroom: 0 } })),
  ].filter((table) => table.rows.length > 0);
};
