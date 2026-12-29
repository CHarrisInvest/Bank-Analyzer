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

it('bounds the tape by a whole number of cents and of listings', () => {
  for (const bad of [
    { smallestCents: 0 }, { smallestCents: 1.5 }, { smallestCents: -1 }, { smallestCents: 2 ** 53 }, { smallestCents: undefined },
    { mostListings: 0 }, { mostListings: 1.5 }, { mostListings: 1001 }, { mostListings: Infinity }, { mostListings: undefined },
  ]) expect(loanMarketSchema.safeParse({ ...loanMarket, ...bad }).success).toBe(false);
  expect(loanMarketSchema.safeParse({ ...loanMarket, smallestCents: 1, mostListings: 1 }).success).toBe(true);
});
