/** The month's securities orders, the deposits raised in Treasury, what is borrowed in the wholesale markets, and the funding of the bank once everything else has moved its cash. */
import { accrueCashInterest } from '../../bank/bank';
import { advanceLimit, advancesOwed, beginBorrowingMonth, homeLoanBankOpen, joinHomeLoanBank, payDividend, settleStock, takeAdvance } from '../../bank/borrowing';
import { fundBank, type FundingPlan } from '../../bank/funding';
import { totalAssets, totalDeposits } from '../../bank/measures';
import { collateralPosition } from '../../bank/pledging';
import { accrueSecuritiesInterest, buySecurities, classMarketValue, markSecurities, sellSecurities } from '../../bank/securities-book';
import { brokeredAllowed, planWholesale } from '../../bank/wholesale';
import { roundHalfAway } from '../../core/money';
import { productWeights } from '../franchise';
import { fundingStandingOf } from '../sales';
import { type ChangeReason, type GameState } from '../state';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function treasurySteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar } = parts;
  const action = (state: GameState, area: 'securities' | 'funding', control: string, amount: number, automated: boolean, reason?: ChangeReason['code']) => {
    const mode = automated ? decisionsOf(state).modes[area] : 'manual';
    state.changes.push({ month: state.meta.monthIndex, area, mode, kind: 'action', control, to: amount, unit: 'cents', ...(reason && mode !== 'manual' ? { reason: { code: reason } } : {}) });
  };
  const weights = new Float64Array(catalog.deposits.length);
  return {
    clearing: [
      // What is raised in Treasury joins the month's deposit plan once the bank's own customers' flows are in it (08 §6).
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        const collateral = collateralPosition(catalog, bank, state.rates);
        productWeights(catalog, bank.deposits, state.rates, state.franchise?.survey ?? {}, decisions.depositOffered, weights);
        // Securities already held by the bank's lenders secure no deposit.
        const lent = collateral.pledged.repurchase + collateral.pledged.advances + collateral.pledged.discountWindow;
        const outcome = planWholesale(catalog, bank, decisions.wholesale, decisions.depositOrders, work.depositPlan, { brokeredAllowed: brokeredAllowed(catalog, bank.capital), wellCapitalized: bank.capital ? bank.capital.wellCapitalized : true, collateralValue: Math.max(0, collateral.availableForSale + collateral.heldToMaturity - lent), totalAssets: totalAssets(catalog, bank.ledger.balances) }, weights);
        catalog.certificates.forEach(({ terms }, c) => {
          if ((outcome.sold[c] as number) > 0) action(state, 'funding', `deposits.sold.${terms.product}`, outcome.sold[c] as number, false);
        });
        if (outcome.refused > 0) state.alerts.push({ kind: 'brokeredRefused', severity: 'amber', month: ctx.month, amount: outcome.refused });
        if (outcome.unsecured > 0) state.alerts.push({ kind: 'depositsUnsecured', severity: 'amber', month: ctx.month, amount: outcome.unsecured });
      },
    ],
    originations: [
      // The Home Loan Bank (08 §6): advances that come due are repaid, the bank joins where it has decided to, and the advances it asked for are taken, as far as its collateral and the lender's limit go.
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        const book = bank.borrowings;
        beginBorrowingMonth(catalog, bank, ctx.month);
        const open = homeLoanBankOpen(catalog, fundingStandingOf(catalog, bank, state.macro));
        if (decisions.homeLoanBank && !book.member && open) action(state, 'funding', 'funding.joinedHomeLoanBank', joinHomeLoanBank(catalog, bank, ctx.month), false);
        let refused = 0;
        for (const order of decisions.advanceOrders) {
          const most = book.member && open ? Math.min(Math.max(0, advanceLimit(catalog, bank) - advancesOwed(book)), collateralPosition(catalog, bank, state.rates).room.advances) : 0;
          const amount = Math.min(order.amount, most);
          if (amount > 0) {
            takeAdvance(catalog, bank, ctx.month, state.rates, amount, order.termMonths);
            action(state, 'funding', 'funding.advanceTaken', amount, false);
          }
          refused += order.amount - amount;
        }
        settleStock(catalog, bank, ctx.month);
        if (refused > 0) state.alerts.push({ kind: 'advanceRefused', severity: 'amber', month: ctx.month, amount: refused });
      },
    ],
    securities: [
      (state, ctx) => {
        const { bank } = state;
        for (const order of decisionsOf(state).orders) {
          const id = catalog.securities[order.classIndex]?.id ?? '';
          if (order.kind === 'buy') {
            buySecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order);
            action(state, 'securities', `securities.bought.${id}`, order.amount, false);
          } else {
            // What is pledged is not sold: an order is filled as far as the rest allows.
            const held = classMarketValue(catalog, bank.securities, state.rates, order.classIndex, 'afs');
            const share = held > 0 ? Math.min(order.share, collateralPosition(catalog, bank, state.rates).freeToSell / held) : order.share;
            action(state, 'securities', `securities.sold.${id}`, sellSecurities(catalog, bank.securities, bank.ledger, ctx.month, state.rates, order.classIndex, share), false);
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
        const monthOfYear = calendar.monthOfYear(ctx.month);
        // The Home Loan Bank's dividend, and at the year's end the stock its membership requires, before the month's cash is counted.
        if (bank.borrowings.member) {
          if (monthOfYear % catalog.config.borrowing.homeLoanBank.dividend.everyMonths === 0) payDividend(catalog, bank, ctx.month, state.rates);
          if (calendar.isYearEnd(ctx.month)) settleStock(catalog, bank, ctx.month, true);
        }
        const minimumCash = roundHalfAway(totalDeposits(catalog, balances) * decisions.minimumCashShareOfDeposits);
        const policy = decisions.autoInvest;
        const plan: FundingPlan = {
          minimumCash,
          steps: decisions.waterfall,
          advanceMonths: decisions.fundingTerms.advanceMonths,
          brokeredMonths: decisions.fundingTerms.brokeredMonths,
          spareCash: decisions.spareCash,
          targetCash: roundHalfAway(totalAssets(catalog, balances) * (policy ? policy.targetCashShareOfAssets : decisions.cashTargetShareOfAssets)),
          autoInvest: policy ? { classIndex: policy.classIndex, designation: policy.designation, maturityMonths: policy.maturityMonths } : null,
        };
        const funding = (work.funding = fundBank(catalog, bank, ctx.month, state.rates, fundingStandingOf(catalog, bank, state.macro), plan));
        // What the waterfall did, source by source: borrowed where cash was short, repaid where it was to spare.
        const moved = (control: string, change: number) => {
          if (change > 0) action(state, 'funding', `funding.borrowed${control}`, change, true, 'cashBelowMinimum');
          if (change < 0) action(state, 'funding', `funding.repaid${control}`, -change, true, 'cashToSpare');
        };
        moved('', funding.borrowedChange);
        moved('.homeLoanBank', funding.advancesChange);
        moved('.repurchase', funding.repurchaseChange);
        moved('.discountWindow', funding.discountWindowChange);
        if (funding.soldProceeds > 0) action(state, 'funding', 'funding.securitiesSold', funding.soldProceeds, true, 'cashBelowMinimum');
        if (funding.advanceTaken > 0) action(state, 'funding', 'funding.advanceTaken', funding.advanceTaken, true, 'cashBelowMinimum');
        if (funding.certificatesSold > 0) action(state, 'funding', 'funding.certificatesSold', funding.certificatesSold, true, 'cashBelowMinimum');
        if (funding.fedFundsSoldChange > 0) action(state, 'funding', 'funding.lentOvernight', funding.fedFundsSoldChange, true, 'cashAboveTarget');
        if (funding.fedFundsSoldChange < 0) action(state, 'funding', 'funding.lentOvernightReturned', -funding.fedFundsSoldChange, true, 'cashBelowMinimum');
        if (funding.billsBought > 0) action(state, 'funding', 'funding.billsBought', funding.billsBought, true, 'cashAboveTarget');
        if (funding.invested > 0) action(state, 'securities', 'securities.invested', funding.invested, true, 'cashAboveTarget');
        // Holdings are final for the month only now: purchases and sales made here earn half a month, like any other.
        accrueSecuritiesInterest(catalog, bank.securities, bank.ledger, ctx.month);
        accrueCashInterest(catalog, bank, ctx.month, state.rates.iorb);
      },
    ],
  };
}
