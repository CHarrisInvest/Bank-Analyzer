import { closeTrading } from '../../corporate/trading';
import type { EngineParts, MonthSteps } from './parts';
// Dedicated monthly substreams within markets. Marketing uses entity 0.
const LIQUIDITY = 1,
  ISSUER = 2;
export function tradingSteps({ catalog, calendar }: EngineParts): MonthSteps {
  return {
    reports: [
      (s, ctx) => {
        if (!s.access.length) return;
        const draw = (key: number) => (ctx.mode === 'stochastic' ? ctx.rngFor('markets', key) : null);
        closeTrading(catalog, s, calendar, ctx.month, draw(LIQUIDITY), draw(ISSUER));
      },
    ],
  };
}
