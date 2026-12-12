/**
 * Technology through the month (13_costs_staffing_operations.md §4): as decisions are locked, a
 * conversion or refresh done puts its platform's tier in force, the other platforms age a month,
 * upgrades whose months have passed go live, and what the month orders is begun, its one-time cost
 * paid with the month's costs (`operations.ts`). Before the markets are sized and the staff set, so
 * that what goes live this month works this month.
 */
import { openTechnologyMonth } from '../technology';
import { decisionsOf, type EngineParts, type MonthSteps } from './parts';

export function technologySteps(parts: EngineParts): MonthSteps {
  const { catalog } = parts;
  return {
    lockDecisions: [
      (state, ctx) => {
        const alerts = openTechnologyMonth(catalog, state, decisionsOf(state), ctx.month);
        if (ctx.mode === 'stochastic') for (const alert of alerts) state.alerts.push(alert);
      },
    ],
  };
}
