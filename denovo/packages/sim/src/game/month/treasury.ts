/** The month's securities orders, and the funding of the bank once everything else has moved its cash. */
import { accrueCashInterest } from '../../bank/bank';
import { fundBank } from '../../bank/funding';
import { totalAssets, totalDeposits } from '../../bank/measures';
import { accrueSecuritiesInterest, buySecurities, markSecurities, sellSecurities } from '../../bank/securities-book';
import { roundHalfAway } from '../../core/money';
import { type ChangeReason, type GameState } from '../state';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function treasurySteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog } = parts;
  const action = (state: GameState, area: 'securities' | 'funding', control: string, amount: number, automated: boolean, reason?: ChangeReason['code']) => {
    const mode = automated ? decisionsOf(state).modes[area] : 'manual';
    state.changes.push({ month: state.meta.monthIndex, area, mode, kind: 'action', control, to: amount, unit: 'cents', ...(reason && mode !== 'manual' ? { reason: { code: reason } } : {}) });
  };
  return {
    securities: [
      (state, ctx) => {
        const { bank } = state;
        for (const order of decisionsOf(state).orders) {
          const id = catalog.securities[order.classIndex]?.id ?? '';
          if (order.kind === 'buy') {
            buySecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order);
            action(state, 'securities', `securities.bought.${id}`, order.amount, false);
          } else {
            action(state, 'securities', `securities.sold.${id}`, sellSecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order.classIndex, order.share), false);
          }
        }
        markSecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates);
      },
    ],
    funding: [
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        const balances = bank.ledger.balances;
        const minimumCash = roundHalfAway(totalDeposits(catalog, balances) * decisions.minimumCashShareOfDeposits);
        const policy = decisions.autoInvest;
        const autoInvest = policy ? { ...policy, targetCash: roundHalfAway(totalAssets(catalog, balances) * policy.targetCashShareOfAssets) } : null;
        const funding = (work.funding = fundBank(catalog, bank, ctx.month, state.rates, minimumCash, autoInvest));
        if (funding.borrowedChange > 0) action(state, 'funding', 'funding.borrowed', funding.borrowedChange, true, 'cashBelowMinimum');
        if (funding.borrowedChange < 0) action(state, 'funding', 'funding.repaid', -funding.borrowedChange, true, 'cashToSpare');
        if (funding.soldProceeds > 0) action(state, 'funding', 'funding.securitiesSold', funding.soldProceeds, true, 'cashBelowMinimum');
        if (funding.invested > 0) action(state, 'securities', 'securities.invested', funding.invested, true, 'cashAboveTarget');
        // Holdings are final for the month only now: purchases and sales made here earn half a month, like any other.
        accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, ctx.month);
        accrueCashInterest(catalog, bank, ctx.month, state.rates.iorb);
      },
    ],
  };
}
