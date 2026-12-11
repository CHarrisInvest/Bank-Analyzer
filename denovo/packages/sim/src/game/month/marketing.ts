/**
 * Marketing through the month (11_customers_satisfaction_marketing.md §4, §5): as decisions are
 * locked, the other banks set their budgets (in a game alone); as the markets are sized, the bank's
 * own marketing is spent, priced and answered, ahead of the clearing that draws its new customers;
 * it is paid with the month's costs; and at the month's end, once its customers are counted
 * (`marketingCloseSteps`), what it saw of its results is kept and its brand moves.
 */
import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { closeMarketingMonth, payMarketing, planMarketing, type MarketingParts } from '../marketing';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

/** The generator of what the bank sees of its marketing's results, on the markets stream. */
export const MARKETING_MEASURE = 0;

function marketingParts(parts: EngineParts): MarketingParts {
  return { catalog: parts.catalog, media: parts.media, markets: parts.markets, franchise: parts.franchise, incomeAreas: parts.incomeAreas };
}

export function marketingSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { config, industryMonth, industryMarketing } = parts;
  const from = ENFORCEMENT_ACTIONS.indexOf(config.enforcement.otherBanks.turnaroundFrom);
  const own = marketingParts(parts);
  return {
    lockDecisions: [
      (state) => {
        // The other banks set their budgets on what they knew at the end of last month; a replay of their past moves none.
        const banks = state.industry;
        if (!banks || !industryMarketing || work.driven) return;
        industryMarketing.step(banks, industryMonth ? industryMonth.payoutHeld : null, (b) => (banks.enforcement[b] as number) >= from);
      },
    ],
    marketSizing: [
      (state, ctx) => {
        // A forecast reads nothing of what the bank sees of its results.
        planMarketing(own, state, decisionsOf(state), ctx.month, work.marketing, ctx.mode === 'stochastic');
      },
    ],
    opex: [
      (state, ctx) => {
        payMarketing(parts.catalog, state, work.marketing, ctx.month);
      },
    ],
  };
}

export function marketingCloseSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const own = marketingParts(parts);
  return {
    reports: [
      (state, ctx) => {
        // What the bank sees of its results is drawn in the game; a projection sees what was.
        const rng = ctx.mode === 'stochastic' ? ctx.rngFor('markets', MARKETING_MEASURE) : null;
        const alerts = closeMarketingMonth(own, state, work.marketing, ctx.month, { fresh: state.customers.fresh, rng, measure: ctx.mode === 'stochastic' });
        if (ctx.mode === 'stochastic') for (const alert of alerts) state.alerts.push(alert);
      },
    ],
  };
}
