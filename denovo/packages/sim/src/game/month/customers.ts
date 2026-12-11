/**
 * The bank's customers through the month (11_customers_satisfaction_marketing.md §1): counted at
 * its end, once its books are closed and its place in its counties is read back, from what they
 * hold and the month's new money and loans; and what is sold to them for the next.
 */
import { recordCustomers } from '../customers';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function customerSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog } = parts;
  return {
    reports: [
      (state) => {
        recordCustomers(catalog, state, decisionsOf(state), { inflow: work.depositPlan.inflow, closed: work.ownClosed, prices: state.staff.prices });
      },
    ],
  };
}
