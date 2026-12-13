/**
 * The bank's operations through the month (13_costs_staffing_operations.md): space leased earlier
 * is ready as the month opens; its staff are set before its loans close, since what its lenders
 * can close bounds what does, with the people the compliance programs, the thresholds and the back
 * office call for, the head office as crowded as it was and what its platforms let each person carry; the head office's space follows its
 * people; and its people, premises and vendors are paid after the bank's other costs.
 */
import { openOperationsMonth, operationsStaff, payOperations, planHeadOffice } from '../operations';
import { openStaffMonth, payStaff, wageIndexes } from '../staffing';
import { technologyEffects } from '../technology';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function operationSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, markets } = parts;
  const { productivity } = catalog.config.operations.headquarters.crowding;
  return {
    marketSizing: [
      (state, ctx) => {
        const decided = decisionsOf(state);
        const crowded = openOperationsMonth(catalog, state, ctx.month);
        let employees = 0;
        for (const value of state.staff.headcount) employees += value;
        for (const value of state.staff.lenders) employees += value;
        const extra = (volumes: { readonly assets: number; readonly loans: ArrayLike<number> }) => {
          let loans = 0;
          for (let f = 0; f < volumes.loans.length; f++) loans += volumes.loans[f] as number;
          return operationsStaff(catalog, state, decided, ctx.month, { assets: volumes.assets, loans, employees });
        };
        // What the platforms and the upgrades live do to what each function's work calls for, and to what a lender closes.
        const tech = technologyEffects(catalog, state.technology);
        openStaffMonth(catalog, state, decided, decided.staffing, calendar.monthOfYear(ctx.month), wageIndexes(catalog.config.staffing, markets, state), { extra, crowding: 1 + productivity * crowded, scale: tech.staff, productivity: tech.lenders });
        planHeadOffice(catalog, markets, state, decided, ctx.month);
      },
    ],
    opex: [
      (state, ctx) => {
        payStaff(catalog, state, ctx.month, work.commission, wageIndexes(catalog.config.staffing, markets, state));
        payOperations(catalog, markets, state, decisionsOf(state), ctx.month);
      },
    ],
  };
}
