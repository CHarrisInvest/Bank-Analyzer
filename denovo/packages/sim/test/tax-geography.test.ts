import { describe, expect, it } from 'vitest';
import { money } from '../src/index';
import { engine } from './deposit-experiment';

const setup = { seed: 'location', bankName: 'Test', countyDeposits: 1e9, homeCounty: 1,
  commonStock: money.fromDollars(3e6), surplus: money.fromDollars(27e6), preOpeningCosts: money.fromDollars(1.5e6) };

describe('location-neutral player tax', () => {
  it.each(['CA', 'WY', 'NV', 'PR'])('keeps headquarters in %s independent of the standard rate', homeState => {
    const game = engine.newGame({ ...setup, homeState });
    expect(game.bank.tax).toMatchObject({ rate: 0.27, valuationAllowance: 40_500_000 });
    const projected = engine.forecast(game, { months: 12 });
    expect(projected.months.map(m => m.taxRate)).toEqual(Array(12).fill(0.27));
    engine.advanceMonth(game);
    expect(game.bank.tax.rate).toBe(0.27);
  });

  it('still requires a modeled location for foreclosure', () => {
    expect(() => engine.newGame({ ...setup, homeState: 'ZZ' })).toThrow(/unknown home state/);
  });
});
