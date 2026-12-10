/**
 * The bank's operations through the month (13_costs_staffing_operations.md): its staff are set as
 * the month opens, before its loans close, since what its lenders can close bounds what does; and
 * paid with the month's other costs.
 */
import { openStaffMonth, payStaff, wageIndexes } from '../staffing';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function operationSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, markets } = parts;
  return {
    marketSizing: [
      (state, ctx) => {
        const decided = decisionsOf(state);
        openStaffMonth(catalog, state, decided, decided.staffing, calendar.monthOfYear(ctx.month), wageIndexes(catalog.config.staffing, markets, state));
      },
    ],
    opex: [
      (state, ctx) => {
        payStaff(catalog, state, ctx.month, work.commission, wageIndexes(catalog.config.staffing, markets, state));
      },
    ],
  };
}
