/** H5 paired paths. Four invented incumbents in the same three counties as H2.
 * Every intervention uses the ordinary founding, approval and decision APIs. */
import { bankConfig } from '@denovo/config';
import { createEngine, money, scenarioPath, type DecisionPatch, type MacroPath } from '../src/index';
import { earnings, industryTrace, opening, playerClose } from '../bin/earnings';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';
import { markets } from './deposit-experiment';

export const cycles = ['game', 'flat', 'consensus', 'ratesUp', 'ratesDown', 'adverse', 'severelyAdverse'] as const;
export const strategies = ['consumer', 'conservative', 'growth', 'commercial', 'buyer', 'manual', 'above'] as const;
type Cycle = typeof cycles[number];
type Strategy = typeof strategies[number];

export function experiment(observe = true) {
  const trace = industryTrace();
  const engine = createEngine(bankConfig, { checkInvariants: true, ...(observe && { observeIndustry: trace.observe }),
    assets: { ...fixtureAssets(), industry: industryFixture(), markets } });
  function start(seed: string, strategy: Strategy, cycle: Cycle, months: number) {
    const game = engine.newGame({ seed, bankName: 'Earnings Bank', homeState: 'CA', homeCounty: 0,
      countyDeposits: markets.depositTam.table.columns.tamDeposits?.[0] as number,
      commonStock: money.fromDollars(3e6), surplus: money.fromDollars(27e6), preOpeningCosts: money.fromDollars(1.5e6),
      businessModel: strategy === 'buyer' || strategy === 'commercial' ? 'commercial' : 'consumer' });
    const submit = (patch: DecisionPatch) => {
      const result = engine.submitDecisions(game, patch);
      if (!result.ok) throw Error(JSON.stringify(result.issues));
    };
    if (strategy === 'conservative') submit({ lendingPolicy: { appetite: 'conservative' } });
    if (strategy === 'buyer' || strategy === 'above') submit({ depositPolicy: { posture: {
      ib_transaction: 'above', savings: 'above', mmda: 'above', time: 'above',
    } } });
    if (strategy === 'manual') submit({ modes: { depositPricing: 'manual' } });
    const { macro } = game;
    if (!macro) throw Error('Missing fixture macro');
    let path: MacroPath | null = null;
    if (cycle === 'flat') {
      const values = new Float64Array(months * macro.values.length);
      for (let i = 0; i < months; i++) values.set(macro.values, i * macro.values.length);
      path = { start: 0, months, values, inRecession: new Uint8Array(months) };
    } else if (cycle !== 'game') {
      path = scenarioPath(engine.catalog.macro, macro, { month: 0, monthOfYear: engine.calendar.monthOfYear(game.meta.monthIndex) }, months, cycle);
    }
    return { game, path };
  }

  function play({ game, path }: ReturnType<typeof start>, strategy: Strategy, months: number) {
    const player = [];
    const rivals = [];
    const orders = [];
    const model = engine.industry;
    if (!model || !game.industry) throw Error('Missing fixture banks');
    for (let i = 0; i < months && game.status === 'active'; i++) {
      if (strategy === 'growth' && game.meta.monthIndex === 36) {
        orders.push(engine.submitDecisions(game, { offices: [{ county: 1, kind: 'branch' }] }));
      }
      const before = opening(game);
      if (path) engine.playAlong(game, path, 1, { failures: true });
      else engine.advanceMonth(game);
      player.push(playerClose(engine, game, before));
      rivals.push(trace.close(model, game.industry));
    }
    return { player, rivals, orders, status: game.status, removed: game.governance.removed, failure: game.failure, closures: game.industry.failures.length,
      bank: earnings(player), industry: earnings(rivals) };
  }
  return { engine, start, play };
}
