import { expect, it } from 'vitest';
import { bankConfig, loanMarket, loanMarketSchema } from '../src/index';

it('registers the finite quarter limits and refuses unknown fields and versions', () => {
  expect(bankConfig.loanMarket).toBe(loanMarket);
  for (const bad of [
    { margin: -0.01 }, { margin: 1.01 }, { adjustment: 0 }, { adjustment: Number.NaN },
    { cashShare: Infinity }, { cashShare: 0 }, { cashShare: 1.01 }, { source: ' ' },
    { schemaVersion: 2 }, { limit: 1 }, { cashShare: undefined },
  ]) expect(loanMarketSchema.safeParse({ ...loanMarket, ...bad }).success).toBe(false);
});
