import {equipmentOffer} from '../../businesses/equipment';
/**
 * The bank's customers through the month (11_customers_satisfaction_marketing.md §1, §2): counted
 * at its end, once its books are closed and its place in its counties is read back, from what they
 * hold and the month's new money and loans; what is sold to them for the next; and how satisfied
 * they are, measured once they are counted. The other banks' satisfaction moves with what can be
 * seen of them, in a game alone.
 */
import { developmentLevel } from '../cra';
import { primaryBySegment, recordCustomers } from '../customers';
import { decidedFeeEffects, stepOtherBanks, stepSatisfaction } from '../satisfaction';
import { technologyEffects } from '../technology';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function customerSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, markets } = parts;
  return {
    reports: [
      (state, ctx) => {
        const decided = decisionsOf(state);
        recordCustomers(catalog, state, state.entityBooks?.leases?{...decided,loanOffered:equipmentOffer(catalog,state,decided.loanOffered)}:decided, { inflow: work.depositPlan.inflow, closed: work.ownClosed, prices: state.staff.prices, crossSell: work.marketing.crossSell * technologyEffects(catalog, state.technology).crossSell });
        work.fees = decidedFeeEffects(catalog, state, decided, primaryBySegment(catalog, state.customers), work.fees ?? undefined);
        const alerts = stepSatisfaction(catalog, markets, state, { schedules: decided.feeSchedules, features: decided.features, reinvestment: { ...decided.communityReinvestment, development: developmentLevel(catalog, state, decided.communityReinvestment.development) }, monthsOpen: ctx.month + 1 }, work.fees, ctx.month);
        for (const alert of alerts) state.alerts.push(alert);
        // A replay of the banks' past moves nobody's satisfaction.
        if (state.industry && !work.driven) stepOtherBanks(catalog.config.satisfaction, state.industry);
      },
    ],
  };
}
