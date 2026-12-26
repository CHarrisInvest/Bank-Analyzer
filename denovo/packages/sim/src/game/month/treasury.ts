/** The month's securities orders and hedges, the deposits raised in Treasury, what is borrowed in the wholesale markets, and the funding of the bank once everything else has moved its cash. */
import { HEDGED_ITEMS } from '@denovo/config';
import { accrueCashInterest } from '../../bank/bank';
import { advanceLimit, advancesOwed, beginBorrowingMonth, homeLoanBankOpen, joinHomeLoanBank, payDividend, settleStock, takeAdvance } from '../../bank/borrowing';
import { fundBank, type FundingPlan } from '../../bank/funding';
import { totalAssets, totalDeposits } from '../../bank/measures';
import { collateralPosition } from '../../bank/pledging';
import type { SecurityDesignation } from '../../bank/catalog';
import { investmentBreaches, investmentLimitIds, investmentMeasure, ladderPurchases, ladderRungs, portfolioMeasures, portfolioValue } from '../../bank/investing';
import { accrueSecuritiesInterest, buySecurities, heldToMaturityOpen, lotsMarketValue, markSecurities, securitiesCost, sellSecurities, taintHeldToMaturity, taintsHeldToMaturity, transferToHeldToMaturity } from '../../bank/securities-book';
import { fallingDue } from '../../businesses/community';
import { brokeredAllowed, planWholesale } from '../../bank/wholesale';
import { closeHedge, HEDGE_ITEM, hedgeTotals, hedgingOpen, markHedges, openHedge, settleCollateral, settleHedges, undesignateHedges } from '../../bank/hedges';
import { hedgedItems, ratePositions } from '../../bank/rate-positions';
import { ASSUMPTIONS, checkAssumptions, rateLimitIds, rateRiskStanding } from '../../bank/rate-risk';
import { ownedPositions } from '../../businesses/owned-rates';
import { roundHalfAway } from '../../core/money';
import { payReserveDividend, settleReserveStock } from '../charter';
import { productWeights } from '../franchise';
import { waiverHeld } from '../applications';
import { fundingStandingOf } from '../sales';
import { type ChangeReason, type GameState } from '../state';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function treasurySteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar } = parts;
  const action = (state: GameState, area: 'securities' | 'funding' | 'rateRisk', control: string, amount: number, automated: boolean, reason?: ChangeReason['code'] | ChangeReason | null) => {
    const mode = automated ? decisionsOf(state).modes[area] : 'manual';
    state.changes.push({ month: state.meta.monthIndex, area, mode, kind: 'action', control, to: amount, unit: 'cents', ...(reason && mode !== 'manual' ? { reason: typeof reason === 'string' ? { code: reason } : reason } : {}) });
  };

  const weights = new Float64Array(catalog.deposits.length);
  const lot = Math.max(1, Math.round(catalog.config.liquidity.waterfall.lot * 100));
  const limitIds = investmentLimitIds(catalog);
  const rateLimits = rateLimitIds(catalog);
  return {
    clearing: [
      // What is raised in Treasury joins the month's deposit plan once the bank's own customers' flows are in it (08 §6).
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        // What there is to hedge is read from the books as last month left them, before the month's cash comes and goes.
        work.hedgeable = decisions.hedgeOrders.some((order) => order.kind === 'open') || decisions.ruledHedgeOrders.some((order) => order.kind === 'open') ? hedgedItems(catalog, bank, ratePositions(catalog, bank, state.rates, ctx.month, decisions.depositAssumptions, decisions.autoInvest?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths)).amounts : null;
        const collateral = collateralPosition(catalog, bank, state.rates);
        productWeights(catalog, bank.deposits, state.rates, state.franchise?.survey ?? {}, decisions.depositOffered, weights);
        // Securities already held by the bank's lenders secure no deposit.
        const lent = collateral.pledged.repurchase + collateral.pledged.advances + collateral.pledged.discountWindow;
        const outcome = planWholesale(catalog, bank, decisions.wholesale, [...decisions.depositOrders, ...decisions.ruledDepositOrders], work.depositPlan, { brokeredAllowed: brokeredAllowed(catalog, bank.capital, waiverHeld(state, ctx.month)), wellCapitalized: bank.capital ? bank.capital.wellCapitalized : true, collateralValue: Math.max(0, collateral.availableForSale + collateral.heldToMaturity - lent), totalAssets: totalAssets(catalog, bank.ledger.balances), room: Math.min(work.hold.borrowRoom, work.hold.termRoom) }, weights);
        // What was sold is spent from what the month's hold leaves to raise and borrow.
        const raised = outcome.sold.reduce((sum, amount) => sum + amount, 0);
        work.hold.borrowRoom = Math.max(0, work.hold.borrowRoom - raised);
        work.hold.termRoom = Math.max(0, work.hold.termRoom - raised);
        catalog.certificates.forEach(({ terms }, c) => {
          // What the rule asked for is its own doing, as far as it was sold; the rest is the player's order.
          const sold = outcome.sold[c] as number;
          let ruled = 0;
          for (const order of decisions.ruledDepositOrders) if (order.product === terms.product) ruled += order.amount;
          let asked = 0;
          for (const order of decisions.depositOrders) if (order.product === terms.product) asked += order.amount;
          const own = Math.min(sold, asked);
          if (own > 0) action(state, 'funding', `deposits.sold.${terms.product}`, own, false);
          if (sold - own > 0 && ruled > 0) action(state, 'funding', `deposits.sold.${terms.product}`, sold - own, true, decisions.ruledFundingReason);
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
        const open = homeLoanBankOpen(catalog, fundingStandingOf(catalog, state));
        // The bank joins once its application has been granted: the rule's doing where it was the rule that applied.
        const applied = state.applications;
        if (decisions.homeLoanBank && !book.member && open && applied.membership === 1) {
          const by = applied.membershipBy;
          action(state, 'funding', 'funding.joinedHomeLoanBank', joinHomeLoanBank(catalog, bank, ctx.month), by !== null && by.mode !== 'manual', by?.reason ?? null);
          applied.membership = 0;
          applied.membershipBy = null;
        }
        let refused = 0;
        for (const order of decisions.advanceOrders) {
          const most = book.member && open ? Math.min(Math.max(0, advanceLimit(catalog, bank) - advancesOwed(book)), collateralPosition(catalog, bank, state.rates).room.advances) : 0;
          // Where the bank's growth is held, no further than the month's hold leaves.
          const amount = Math.min(order.amount, most, Math.floor(Math.min(work.hold.borrowRoom, work.hold.termRoom)));
          if (amount > 0) {
            work.hold.borrowRoom -= amount;
            work.hold.termRoom -= amount;
            takeAdvance(catalog, bank, ctx.month, state.rates, amount, order.termMonths);
            action(state, 'funding', 'funding.advanceTaken', amount, false);
          }
          refused += order.amount - amount;
        }
        // What the funding rule takes for a term, to bring liquid assets back to the least the board allows: as far as the lender and the bank's collateral go, and no alert where they fall short.
        if (decisions.ruledAdvance > 0 && book.member && open) {
          const amount = Math.min(decisions.ruledAdvance, Math.max(0, advanceLimit(catalog, bank) - advancesOwed(book)), collateralPosition(catalog, bank, state.rates).room.advances, work.hold.borrowRoom, work.hold.termRoom);
          const whole = Math.floor(amount / lot) * lot;
          if (whole > 0) {
            work.hold.borrowRoom -= whole;
            work.hold.termRoom -= whole;
            takeAdvance(catalog, bank, ctx.month, state.rates, whole, decisions.fundingTerms.advanceMonths);
            action(state, 'funding', 'funding.advanceTaken', whole, true, decisions.ruledFundingReason);
          }
        }
        settleStock(catalog, bank, ctx.month);
        // A member of the Federal Reserve holds the Reserve Bank stock its charter calls for: bought as it opens or converts to such a charter, redeemed as it leaves one.
        settleReserveStock(catalog, bank, ctx.month, state.setup.charter);
        if (refused > 0) state.alerts.push({ kind: 'advanceRefused', severity: 'amber', month: ctx.month, amount: refused });
      },
    ],
    securities: [
      (state, ctx) => {
        const { bank } = state;
        const book = bank.securities;
        // A sale or a transfer out of held to maturity moves all of it to available for sale, and closes it to the bank for a time (09 §2).
        const taint = () => {
          const moved = taintHeldToMaturity(catalog, book, bank.ledger, ctx.month);
          action(state, 'securities', 'securities.reclassified', moved, false);
          state.alerts.push({ kind: 'heldToMaturityTainted', severity: 'amber', month: ctx.month, amount: moved });
        };
        // What the bank would hold to maturity while it may not is bought for sale.
        const designated = (designation: SecurityDesignation): SecurityDesignation => (designation === 'htm' && !heldToMaturityOpen(book, ctx.month) ? 'afs' : designation);
        for (const order of decisionsOf(state).orders) {
          if (order.kind === 'transfer' && order.to === 'afs') {
            if (securitiesCost(catalog, book).htm > 0) taint();
            continue;
          }
          const id = catalog.securities[order.classIndex]?.id ?? '';
          if (order.kind === 'buy') {
            buySecurities(catalog, book, bank.ledger, ctx.month, state.rates, { ...order, designation: designated(order.designation) });
            action(state, 'securities', `securities.bought.${id}`, order.amount, false);
          } else if (order.kind === 'ladder') {
            for (const purchase of ladderPurchases(catalog, book, order.classIndex, designated(order.designation), ladderRungs(catalog, order.classIndex, order.stepMonths, order.longestMonths), order.amount)) buySecurities(catalog, book, bank.ledger, ctx.month, state.rates, purchase);
            action(state, 'securities', `securities.bought.${id}`, order.amount, false);
          } else if (order.kind === 'transfer') {
            const moved = heldToMaturityOpen(book, ctx.month) ? transferToHeldToMaturity(catalog, book, bank.ledger, ctx.month, state.rates, order.classIndex, order.share, order) : 0;
            if (moved > 0) action(state, 'securities', `securities.transferred.${id}`, moved, false);
          } else {
            // A sale out of held to maturity of anything not about to come due taints the rest: what was to be sold is then sold from what is for sale.
            let from: SecurityDesignation = order.designation ?? 'afs';
            if (from === 'htm' && taintsHeldToMaturity(catalog, book, ctx.month, order.classIndex, { ...order, designation: 'htm' })) {
              taint();
              from = 'afs';
            }
            // What is pledged is not sold: an order is filled as far as the rest allows.
            const lots = { ...(order.dueFrom !== undefined ? { dueFrom: order.dueFrom } : {}), ...(order.dueTo !== undefined ? { dueTo: order.dueTo } : {}), designation: from };
            const held = lotsMarketValue(catalog, book, state.rates, ctx.month, order.classIndex, lots);
            const position = collateralPosition(catalog, bank, state.rates);
            const free = from === 'afs' ? position.freeToSell : Math.max(0, position.spare);
            const share = held > 0 ? Math.min(order.share, free / held) : order.share;
            const proceeds = sellSecurities(catalog, book, bank.ledger, ctx.month, state.rates, order.classIndex, share, lots);
            if (proceeds > 0 || order.designation === undefined) action(state, 'securities', `securities.sold.${id}`, proceeds, false);
          }
        }
        markSecurities(catalog, book, bank.ledger, ctx.month, state.rates);
      },
      // Hedges (09 §6): those held settle the month's interest, the month's orders are filled, and every hedge is marked to what it is worth, with the cash its dealer holds brought to what that requires.
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        settleHedges(catalog, bank, ctx.month, state.rates);
        let refused = 0;
        // The player's own orders, then the rule's: a rule's order is its doing, with its reason, and one it could not fill is no news.
        const orders = [...decisions.hedgeOrders.map((order) => ({ order, ruled: false })), ...decisions.ruledHedgeOrders.map((order) => ({ order, ruled: true }))];
        for (const { order, ruled } of orders) {
          if (order.kind !== 'close') continue;
          const hedge = bank.hedges.held.find((held) => held.id === order.hedge);
          if (hedge && closeHedge(catalog, bank, ctx.month, state.rates, order.hedge) !== null) action(state, 'rateRisk', `hedges.closed.${hedge.instrument}`, hedge.notional, ruled, decisions.ruledHedgeReason);
        }
        const items = work.hedgeable;
        if (items) {
          // A hedge is written against something to hedge, as far as that goes, and for a bank a dealer will face.
          const open = hedgingOpen(catalog, fundingStandingOf(catalog, state));
          const used = [...hedgeTotals(bank.hedges).notional];
          for (const { order, ruled } of orders) {
            if (order.kind !== 'open') continue;
            const item = HEDGED_ITEMS.indexOf(HEDGE_ITEM[order.instrument]);
            const written = openHedge(catalog, bank, ctx.month, state.rates, order, open ? (items[item] as number) - (used[item] as number) : 0);
            used[item] = (used[item] as number) + written;
            if (written > 0) action(state, 'rateRisk', `hedges.opened.${order.instrument}`, written, ruled, decisions.ruledHedgeReason);
            if (!ruled) refused += order.notional - written;
          }
        }
        if (refused > 0) state.alerts.push({ kind: 'hedgeRefused', severity: 'amber', month: ctx.month, amount: refused });
        markHedges(catalog, bank, ctx.month, state.rates);
        // What outgrew what it hedges at the last month end is no longer accounted for as a hedge.
        undesignateHedges(catalog, bank, ctx.month);
        settleCollateral(catalog, bank, ctx.month, state.rates);
      },
    ],
    funding: [
      (state, ctx) => {
        const { bank } = state;
        const decisions = decisionsOf(state);
        const balances = bank.ledger.balances;
        const monthOfYear = calendar.monthOfYear(ctx.month);
        // The Reserve Bank stock's dividend, the Home Loan Bank's, and at the year's end the stock its membership requires, before the month's cash is counted.
        payReserveDividend(catalog, bank, ctx.month, state.rates);
        if (bank.borrowings.member) {
          if (monthOfYear % catalog.config.borrowing.homeLoanBank.dividend.everyMonths === 0) payDividend(catalog, bank, ctx.month, state.rates);
          if (calendar.isYearEnd(ctx.month)) settleStock(catalog, bank, ctx.month, true);
        }
        const minimumCash = roundHalfAway(totalDeposits(catalog, balances) * decisions.minimumCashShareOfDeposits)
          + (bank.loans.grid.interbank?.earmarked??0)+(bank.loans.grid.ndfi?.pending??0)+(bank.loans.grid.abl?.pending??0)+(bank.loans.grid.warehouse?.pending??0);
        const policy = decisions.autoInvest;
        const plan: FundingPlan = {
          minimumCash,
          steps: decisions.waterfall,
          advanceMonths: decisions.fundingTerms.advanceMonths,
          brokeredMonths: decisions.fundingTerms.brokeredMonths,
          spareCash: decisions.spareCash,
          // What the bank has promised and must soon pay out is no spare cash: it stays beside the cash the bank means to keep.
          targetCash: Math.max(minimumCash, roundHalfAway(totalAssets(catalog, balances) * (policy ? policy.targetCashShareOfAssets : decisions.cashTargetShareOfAssets))) + fallingDue(catalog, state, ctx.month),
          autoInvest: policy,
          // What the rule buys is held to the investment policy, and to the size the portfolio is meant to be (26 §2).
          ...(policy ? { investmentLimits: decisions.investmentLimits } : {}),
          ...(policy && policy.targetShareOfAssets < 1 ? { investMost: Math.max(0, Math.floor(totalAssets(catalog, balances) * policy.targetShareOfAssets - portfolioValue(catalog, bank.securities, state.rates)-bank.finance.holdings.reduce((v,h)=>v+h.cost+h.mark,0))) } : {}),
        };
        const funding = (work.funding = fundBank(catalog, bank, ctx.month, state.rates, fundingStandingOf(catalog, state), plan));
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
    riskChecks: [
      // The investment policy (09 §2): the player is told in the month the portfolio goes outside one of its limits; and when the losses on securities that regulatory capital leaves out grow large beside it (09 §3).
      (state, ctx) => {
        // A forecast reads no alert, and so measures nothing for one.
        if (ctx.mode !== 'stochastic') return;
        const { bank } = state;
        const book = bank.securities;
        const measures = portfolioMeasures(catalog, book, state.rates,bank.finance.holdings);
        investmentBreaches(catalog, measures, decisionsOf(state).investmentLimits).forEach((outside, at) => {
          if (outside && !book.breached[at]) state.alerts.push({ kind: 'investmentPolicyBreached', severity: 'amber', month: ctx.month, policy: limitIds[at] ?? '', ratio: investmentMeasure(catalog, measures, at) });
          book.breached[at] = outside ? 1 : 0;
        });
        const capital = bank.capital;
        if (!capital) return;
        const loss = capital.cet1 - capital.cet1AllIn;
        const large = capital.cet1 > 0 && loss > capital.cet1 * catalog.config.investment.unrealizedLossAlertShareOfCapital;
        if (large && !book.lossesFlagged) state.alerts.push({ kind: 'unrealizedLossesLarge', severity: 'amber', month: ctx.month, amount: loss, ratio: loss / capital.cet1 });
        book.lossesFlagged = large ? 1 : 0;
      },
      // Interest-rate risk (09 §5): the player is told in the month the bank goes outside one of the board's limits, and when what it assumes of its deposits without a term is no longer what they do (09 §4).
      (state, ctx) => {
        if (ctx.mode !== 'stochastic') return;
        const { bank } = state;
        const decisions = decisionsOf(state);
        const positions = ratePositions(catalog, bank, state.rates, ctx.month + 1, decisions.depositAssumptions, decisions.autoInvest?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths);
        const standing = rateRiskStanding(catalog, bank, [...positions, ...ownedPositions(catalog, state, ctx.month + 1)], state.rates, decisions.rateRiskLimits,state.entityBooks?.servicing);
        standing.outside.forEach((outside, at) => {
          if (outside && !bank.rateRisk.breached[at]) state.alerts.push({ kind: 'rateRiskLimitBreached', severity: 'amber', month: ctx.month, policy: rateLimits[at] ?? '', ratio: standing.change[at] ?? 0 });
          bank.rateRisk.breached[at] = outside ? 1 : 0;
        });
        const check = checkAssumptions(catalog, bank, positions, state.rates.fedFunds);
        check.off.forEach((off, at) => {
          const kind = ASSUMPTIONS[at] as (typeof ASSUMPTIONS)[number];
          if (off && !bank.rateRisk.flagged[at]) state.alerts.push({ kind: 'rateAssumptionOff', severity: 'amber', month: ctx.month, policy: kind, ratio: (kind === 'beta' ? check.realizedBeta : check.realizedDecay) ?? 0, assumed: kind === 'beta' ? check.assumedBeta : check.assumedDecay });
          bank.rateRisk.flagged[at] = off ? 1 : 0;
        });
        // A hedge is one only while there is something to hedge: the player is told when the hedges set against a kind of balance come to more than it, and what is accounted for as a hedge beyond it is taken out of hedge accounting at the next mark.
        if (bank.hedges.held.length > 0 || bank.hedges.beyond.some((flag) => flag !== 0)) {
          const items = hedgedItems(catalog, bank, positions).amounts;
          const totals = hedgeTotals(bank.hedges);
          HEDGED_ITEMS.forEach((item, at) => {
            const over = (totals.notional[at] as number) - (items[at] as number);
            const outgrown = Math.max(0, Math.floor((totals.designated[at] as number) - (items[at] as number)));
            bank.hedges.outgrown[at] = outgrown;
            if (over > 0 && !bank.hedges.beyond[at]) state.alerts.push(outgrown > 0 ? { kind: 'hedgesUndesignated', severity: 'amber', month: ctx.month, policy: item, amount: outgrown } : { kind: 'hedgesBeyondHedged', severity: 'amber', month: ctx.month, policy: item, amount: over });
            bank.hedges.beyond[at] = over > 0 ? 1 : 0;
          });
        }
      },
    ],
  };
}
