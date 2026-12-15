import { bankConfig } from '@denovo/config';
import { createEngine, houseWaterfall, money } from '@denovo/sim';
import { fixtureAssets } from '../../../packages/sim/test/macro-fixture';

/** Controlled funding shortage using ordinary costs. $4.5M runs out in month
 * twelve at the opening rates. With money market accounts at 4.50% it lasts longer. */
export function boundaryBank(capital = 4_500_000, rate?: number, assets = fixtureAssets()) {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets });
  const game = engine.newGame({
    seed: 'OAK-7', bankName: 'Boundary Bank', homeState: 'CA', countyDeposits: 50_000_000, style: 'handsOn',
    commonStock: money.fromDollars(capital / 10), surplus: money.fromDollars(capital * 9 / 10), preOpeningCosts: money.fromDollars(1_500_000),
  });
  const waterfall = houseWaterfall(engine.catalog).map(({ step }) => ({ step, use: step === 'fedFunds' || step === 'sellSecurities' }));
  const patch = rate === undefined ? {} : { depositRates: { mmda: rate } };
  if (!engine.submitDecisions(game, { waterfall, ...patch }).ok) throw new Error('Invalid boundary bank');
  return { engine, game };
}
