import type { GameState } from '../src/index';

// Test only, 2026-12-19. Project inactive v81 onto v80 without changing
// any prior data. Target 9 precedes the retained own-customer column.
export function beforeCards(state: GameState) {
  const old = structuredClone(state),
    market = old.marketing;
  for (const key of ['holders', 'fresh', 'sold'] as const)
    old.customers[key] = old.customers[key].filter((_, i) => i % 10 !== 9);
  for (const key of ['adstock', 'spend'] as const)
    market[key] = market[key].filter((_, i) => i < 13 * 11 && i % 11 !== 9);
  for (const key of ['won', 'observed'] as const)
    market[key] = market[key].filter((_, i) => i < 130 && i % 10 !== 9);
  for (const key of ['marginal', 'organic'] as const) market[key] = market[key].slice(0, 9);
  for (const key of ['yearWon', 'yearOrganic', 'yearSpend', 'yearObserved'] as const)
    market[key] = market[key].slice(0, 108);
  market.prices = market.prices.filter((_, i) => i % 15 < 13);
  market.creative = market.creative.slice(0, 13);
  old.automation.marketingTilt = old.automation.marketingTilt.slice(0, 9);
  if (old.decisions)
    old.decisions = { ...old.decisions, marketingTilt: old.decisions.marketingTilt.slice(0, 9) };
  return old;
}
