import { heldApart } from '../../businesses/held-apart';
import {postNdfi} from '../../businesses/ndfi';
import {postAbl} from '../../businesses/abl';
import {postWarehouse} from '../../businesses/warehouse';
import {settleTreasury} from '../../businesses/treasury';
import type {FeeMonth} from '../../bank/fees';
import { bankPickup } from '../../businesses/books';
/**
 * The bank's own books through the month: opened, their interest accrued, costs and tax paid,
 * closed and measured, and the month's summary written.
 */
import { workoutCosts } from '../../bank/workouts';
import { ratePositions } from '../../bank/rate-positions';
import { currentIncome } from '../../bank/rate-risk';
import { roundHalfAway } from '../../core/money';
import { incomeTotals } from '../../accounting/selectors';
import { closePeriod, periodRecord } from '../../accounting/ledger';
import { LIQUIDITY_LIMITS } from '@denovo/config';
import { beginBankMonth, cashBalance, ledgerBalance } from '../../bank/bank';
import { borrowedMoney } from '../../bank/borrowing';
import { requirements } from '../../corporate/capital';
import { limitMeasure, limitsBreached, liquidityMeasures } from '../../bank/liquidity';
import { cblrMissed, measureCapital, targetRatio, targetsMissed, type CapitalPosition, type CapitalTarget } from '../../bank/capital';
import { recordDepositDecay } from '../../bank/rate-risk';
import { shiftedLines } from '../../bank/deposit-behavior';
import { accrueDepositInterest, applyDepositFlows, beginDepositMonth, recordDepositCosts, shiftDeposits } from '../../bank/deposit-book';
import { cardEconomy, collectFees, stepInterchangeCoverage } from '../../bank/fees';
import { openFollowed } from '../../industry/followed-parts';
import { primaryOpening } from '../primary-loans';
import { accrueLoanInterest, beginLoanMonth, closeLoanQuarter, settleLoanFees, type BankLoanParams } from '../../bank/loan-book';
import { accrueHeldForSale, markHeldForSale } from '../../bank/sales';
import { fundingStandingOf, saleMarketOf } from '../sales';
import { programCosts } from '../programs';
import { grossLoans, netAssets, totalAssets, totalDeposits } from '../../bank/measures';
import { accrueDepositInsurance, addCosts, payOperatingExpenses, type AddedCosts } from '../../bank/opex';
import { beginSecuritiesMonth, heldToMaturityGain, securitiesCost } from '../../bank/securities-book';
import { accrueIncomeTax, payIncomeTax } from '../../bank/tax';
import type { MonthIndex } from '../../core/ids';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../../core/time';
import { officeCosts } from '../network';
import { examCosts } from '../supervision';
import { underCapitalDirective } from '../enforcement';
import { complianceCosts, guidanceStanding, payPenalties } from '../compliance';
import { creditFlows, lossesAhead } from '../../businesses/community';
import { craCosts } from '../cra';
import { applicationCosts } from '../applications';
import { charterCosts } from '../charter';
import { thresholdCosts } from '../thresholds';
import { specialAssessmentDue } from '../assessments';
import { remediatedThisMonth } from '../findings';
import { reconcileFranchise } from '../franchise';
import { primaryBySegment, primaryCardSpending } from '../customers';
import { depositAccountCount } from '../staffing';
import { priceLevel } from '../compliance';
import { type Alert, type GameState, type MonthSummary } from '../state';
import { openSelldowns } from './loans';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function bankSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, markets, franchise } = parts;
  const { chart } = catalog;
  const { loanPlan, depositPlan } = work;
  const quarterStart = (month: MonthIndex) => (calendar.monthOfYear(month) - 1) % MONTHS_PER_QUARTER === 0;

  /** Independent of tax and of the outer scenario's future draws. Reprice today's
   * positions at unchanged market rates. Repeat the latest year's net operating
   * costs and provision, excluding securities realizations and tax benefits. */
  function taxOutlook(state: GameState, month: MonthIndex) {
    const decisions = decisionsOf(state);
    const positions = ratePositions(catalog, state.bank, state.rates, month + 1, decisions.depositAssumptions,
      decisions.autoInvest?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths);
    const span = catalog.config.tax.valuationAllowance.forecastMonths;
    const { interest, exempt } = currentIncome(catalog, positions, state.rates, span);
    const { ledger } = state.bank;
    const observed = Math.min(month + 1, MONTHS_PER_YEAR);
    let other = 0;
    for (let i = 0; i < observed; i++) {
      const result = incomeTotals(chart, i === 0 ? ledger.balances : periodRecord(ledger, month - i).activity);
      other += result.noninterestIncome - result.noninterestExpense - result.provision;
      if (i && state.entityBooks) other -= bankPickup(state.entityBooks,month-i);
    }
    // A write-off of the year stays in the expense repeated, like any other cost that comes once.
    return { pretax: roundHalfAway(interest + other * span / observed), exempt: roundHalfAway(exempt),
      ...(state.entityBooks?.communities ? { passed: lossesAhead(catalog, state, month, span) } : {}) };
  }
  /** What the bank's tax credit funds bring its return this month, where they bring anything. */
  function fundsBring(state: GameState, month: MonthIndex) {
    const credits = creditFlows(state, month);
    return credits ? { credits } : {};
  }

  function summarize(state: GameState, month: MonthIndex): MonthSummary {
    const { bank } = state;
    const closing = bank.ledger.balances;
    const income = incomeTotals(chart, periodRecord(bank.ledger, month).activity);
    const securities = securitiesCost(catalog, bank.securities);
    const capital = bank.capital;
    if (!capital) throw new Error('the month summary is written after capital is measured');
    return {
      month,
      totalAssets: totalAssets(catalog, closing),
      cash: ledgerBalance(catalog, bank.ledger, catalog.roles.cash),
      loans: grossLoans(catalog, closing),
      securities: bank.finance.holdings.reduce((v,h)=>v+h.cost+h.mark,0)+securities.afs + securities.htm + bank.securities.unrealized + bank.securities.frozenTotal,
      deposits: totalDeposits(catalog, closing),
      borrowed: borrowedMoney(bank),
      equity: netAssets(catalog, closing),
      taxRate: bank.tax.rate,
      netInterestIncome: income.netInterestIncome,
      provision: income.provision,
      noninterestExpense: income.noninterestExpense,
      pretaxIncome: income.pretaxIncome,
      netIncome: income.netIncome,
      leverageRatio: capital.leverageRatio,
      category: capital.category,
      wellCapitalized: capital.wellCapitalized,
      cet1Ratio: capital.cet1Ratio,
      totalRatio: capital.totalRatio,
      netChargeOffs: bank.loans.chargedOff.reduce((total, value) => total + value, 0) - bank.loans.recovered.reduce((total, value) => total + value, 0) + (bank.community ? bank.community.chargedOff - bank.community.recovered : 0) + heldApart(catalog, state, month).reduce((total, x) => total + x.chargedOff - x.recovered, 0),
    };
  }

  /** A bank on the community bank leverage ratio files no risk-based schedule (10 §4.3): judged on where it stood at the last month end. */
  function frameworkSaving(state: GameState): AddedCosts | undefined {
    const status = state.bank.capital?.cblr;
    if (status !== 'qualifying' && status !== 'grace') return undefined;
    const { annual, line } = catalog.config.capital.cblr.reportingSaving;
    return { annual: { [line]: -annual }, oneTime: {} };
  }

  /**
   * What the month's capital tells the player that no category does (10 §4.3, §4.5): when the
   * bank first stands under one of its own targets, and when the leverage framework's grace
   * begins or the framework no longer holds it.
   */
  function capitalChecks(state: GameState, month: MonthIndex, before: CapitalPosition | null): void {
    const { bank } = state;
    const capital = bank.capital;
    if (!capital) return;
    const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month });
    const missed = targetsMissed(capital, decisionsOf(state).capitalTargets);
    if (missed.length > 0 && !bank.targetsFlagged) alert({ kind: 'capitalBelowTarget', severity: 'amber', policy: missed.join(','), ratio: targetRatio(capital, missed[0] as CapitalTarget) });
    bank.targetsFlagged = missed.length > 0 ? 1 : 0;
    const was = before?.cblr ?? 'notElected';
    if (capital.cblr === 'grace' && was !== 'grace') alert({ kind: 'cblrGrace', severity: 'amber', ratio: capital.leverageRatio });
    if (capital.cblr === 'notQualifying' && (was === 'qualifying' || was === 'grace')) alert({ kind: 'cblrLeft', severity: 'red', ratio: capital.leverageRatio });
    // An election that came to nothing: a test was missed at its first month end.
    if (capital.cblr === 'notQualifying' && was === 'notElected') alert({ kind: 'cblrLeft', severity: 'amber', policy: cblrMissed(catalog, bank).join(','), ratio: capital.leverageRatio });
  }

  /**
   * What the month's deposits and interest tell the player that no limit does (08 §2, §3.4): when
   * net interest income first turns below zero; when much of the deposits came for the rate; and
   * when what leaves in a month for money market funds first comes to a part of the deposits
   * worth telling of.
   */
  function depositChecks(state: GameState, month: MonthIndex): void {
    const { bank } = state;
    const book = bank.deposits;
    const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month });
    const interest = incomeTotals(chart, periodRecord(bank.ledger, month).activity).netInterestIncome;
    const before = state.summaries[state.summaries.length - 1];
    if (interest < 0 && (!before || before.netInterestIncome >= 0)) alert({ kind: 'netInterestNegative', severity: 'red', amount: -interest });
    let held = 0;
    let forRate = 0;
    catalog.deposits.forEach((p, i) => {
      if (p.source !== 'customers') return;
      held += book.balance[i] as number;
      for (let s = 0; s < catalog.depositSegments.length; s++) forRate += book.rateBalance[i * catalog.depositSegments.length + s] as number;
    });
    const many = held > 0 && forRate > held * catalog.config.depositBehavior.rateMoney.alertShare;
    if (many && !book.forRateFlagged) alert({ kind: 'depositsForRate', severity: 'amber', amount: forRate, ratio: forRate / held });
    book.forRateFlagged = many ? 1 : 0;
    const toFunds = book.toMoneyFunds.reduce((sum, amount) => sum + amount, 0);
    const leaving = held > 0 && toFunds >= held * catalog.config.depositBehavior.moneyFunds.alertShare;
    if (leaving && !book.fundsFlagged) alert({ kind: 'moneyFundsDrawing', severity: 'amber', amount: toFunds, ratio: toFunds / held });
    // Told once while money keeps leaving for the funds, however much: again only after it has stopped.
    book.fundsFlagged = leaving || (book.fundsFlagged && toFunds > 0) ? 1 : 0;
  }

  return {
    originations: [
      (state, ctx) => {
        const { bank } = state;
        beginBankMonth(catalog, bank);
        // The player is told in the month the cap on debit interchange first covers the bank (08 §5).
        const covered = bank.fees.covered;
        stepInterchangeCoverage(catalog, bank.fees, calendar.monthOfYear(ctx.month));
        if (bank.fees.covered && !covered) state.alerts.push({ kind: 'interchangeCapped', severity: 'amber', month: ctx.month, amount: bank.fees.yearEndAssets });
        // A balloon refinanced with the bank takes the rate the bank quotes this month.
        if (!openSelldowns(catalog, work, state, ctx, quarterStart(ctx.month)))
          beginLoanMonth(catalog, bank.loans, bank.ledger, ctx.month, quarterStart(ctx.month), work.params as BankLoanParams, loanPlan);
        // What is sold off the market this month is followed from here to its delivery.
        work.loans.trade?.attempt.rollSales(ctx);
        work.loans.followed = openFollowed(state);
        if (work.loans.trade || work.loans.driven || (!state.industry && state.entityBooks?.syndications))
          work.loans.opening = primaryOpening(state);
        beginDepositMonth(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.renewalShare, { rateRenewalShare: depositPlan.rateRenewalShare, breakRate: depositPlan.breakRate, breakStays: depositPlan.renewalShare },state.entityBooks?.services?.desks.findLast(d=>d.pool==='correspondent'&&!d.completed)?.history.at(-1)?.interbank?.paidExpense);
        beginSecuritiesMonth(catalog, bank.securities, bank.ledger, ctx.month, { rates: state.rates, economy: state.macro?.values ?? null, monthOfYear: calendar.monthOfYear(ctx.month) });
        const terms = decisionsOf(state).depositTerms;
        applyDepositFlows(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.inflow, depositPlan.outflow, { rateIn: depositPlan.inflowRate, rateOut: depositPlan.outflowRate, promoAdd: terms.promoAdd, promoMonths: terms.promoMonths });
        // What its owners move between the bank's own kinds of account as rates move.
        shiftDeposits(catalog, bank.deposits, bank.ledger, ctx.month, depositPlan.shiftOut, depositPlan.shiftInto, depositPlan.shiftSteps);
      },
    ],
    feesAndCustomers: [
      // Service charges on the fee schedules in force, and what debit cards earn and cost, on the accounts the month's balances come to (08 §5, 11 §3); what the bank gives back and the features it buys.
      (state, ctx) => {
        const { bank } = state;
        const decided = decisionsOf(state);
        // Customers for whom the bank is the primary bank spend more on its cards (`game/customers.ts`).
        const economy = cardEconomy(catalog, bank.fees, state.macro?.values ?? null);
        // New accounts come with the relationship money that came into checking.
        const S = catalog.depositSegments.length;
        const newChecking = new Float64Array(S);
        for (let i = 0; i < catalog.deposits.length; i++) {
          if (!catalog.depositChecking[i]) continue;
          for (let s = 0; s < S; s++) newChecking[s] = (newChecking[s] as number) + Math.max(0, (depositPlan.inflow[i * S + s] as number) - (depositPlan.inflowRate[i * S + s] as number));
        }
        const users = depositAccountCount(catalog, state, state.staff.prices) * catalog.config.operations.platforms.usersPerAccount;
        const billing:FeeMonth={
          schedules: decided.feeSchedules,
          features: decided.features,
          lines: shiftedLines(catalog, bank.deposits, work.depositLines),
          economy: { ...economy, purchasesPerCard: economy.purchasesPerCard * primaryCardSpending(catalog, state.customers) },
          policyRate: state.rates.fedFunds,
          primary: primaryBySegment(catalog, state.customers),
          newChecking,
          users,
          growth: priceLevel(catalog, ctx.month),
        };
        if(state.entityBooks?.services)settleTreasury(catalog,state,billing);
        collectFees(catalog, bank.fees, bank.deposits, bank.ledger, ctx.month,billing);
      },
    ],
    accrual: [
      (state, ctx) => {
        const { bank } = state;
        const sbaYield = state.entityBooks?.sba?.reduce((v, d) => v + (d.history.at(-1)?.accreted ?? 0), 0);
        accrueLoanInterest(catalog, bank.loans, bank.ledger, ctx.month, sbaYield);
        if(bank.loans.grid.ndfi)postNdfi(catalog,state,'accrual');
        if(bank.loans.grid.abl)postAbl(catalog,state,'accrual');
        if(bank.loans.grid.warehouse)postWarehouse(catalog,state,'accrual');
        const correspondent=bank.loans.grid.interbank;
        if(correspondent)bank.loans.interest[correspondent.product]=correspondent.interest;
        // Loans held for sale earn their interest and are carried at no more than they would bring; guarantors are paid, and the banks the bank services loans for pay it.
        accrueHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month);
        markHeldForSale(catalog, bank.loans.sales, bank.ledger, ctx.month, state.rates, saleMarketOf(catalog, state.macro));
        settleLoanFees(catalog, bank.loans, bank.ledger, ctx.month);
        if (calendar.isQuarterEnd(ctx.month)) closeLoanQuarter(bank.loans);
        accrueDepositInterest(catalog, bank.deposits, bank.ledger, ctx.month);
        recordDepositCosts(catalog, bank.deposits, state.rates.fedFunds, ctx.month);
        recordDepositDecay(catalog, bank.rateRisk, bank.deposits);
        // Securities interest is accrued in the funding step, once its trades are done.
      },
    ],
    opex: [
      (state, ctx) => {
        const compliance = complianceCosts(catalog, state, decisionsOf(state).compliancePrograms, ctx.month, remediatedThisMonth(state, ctx.month), guidanceStanding(catalog, state).past);
        // Outreach and community development under the Community Reinvestment Act, beyond what the lines hold.
        const reinvestment = craCosts(catalog, state, decisionsOf(state).communityReinvestment, ctx.month);
        // What applications filed this month cost to prepare, what the charter's supervisor assesses beyond the lines, and what the size thresholds the bank stands over cost it (10 §9).
        const regulatory = addCosts(addCosts(applicationCosts(catalog, state, ctx.month), charterCosts(catalog, state, ctx.month)), thresholdCosts(catalog, state));
        // A threshold's one-time cost is spent in the month it falls due.
        state.thresholds.due = 0;
        payOperatingExpenses(catalog, state.bank, ctx.month, addCosts(addCosts(markets ? officeCosts(catalog, markets, state, ctx.month) : undefined, addCosts(programCosts(catalog, state.programs, decisionsOf(state).partners.development, ctx.month), workoutCosts(catalog, state.bank.loans.workouts, decisionsOf(state).workouts))), addCosts(addCosts(addCosts(frameworkSaving(state), examCosts(catalog, state, ctx.month)), addCosts(compliance, reinvestment)), regulatory)));
        // Civil money penalties assessed, apart from the operating costs: they are not deductible.
        payPenalties(catalog, state, ctx.month);
        // Deposit insurance at the rate the FDIC priced the bank at for the quarter (10 §8): what the fund takes in from it.
        state.insurance.monthAssessed = accrueDepositInsurance(catalog, state.bank, ctx.month, state.insurance.rate, quarterStart(ctx.month), specialAssessmentDue(state));
        // Paid here, ahead of funding, so the funding step finds the cash for it.
        const fed = state.organization.cases.at(-1);
        if (quarterStart(ctx.month) && !state.organization.parent && !(fed?.status === 'approved' && fed.effective === ctx.month))
          payIncomeTax(catalog, state.bank, ctx.month);
      },
    ],
    tax: [
      (state, ctx) => {
        // After funding (including brokered money), before tax. Forecasts have the
        // same customer books and fixed geography even without the industry state.
        if (state.franchise && franchise) reconcileFranchise(catalog, franchise, state.franchise, state.bank.deposits, state.bank.loans, state.markets,
          state.entityBooks?.leases?.reduce((sum,d)=>sum+(state.entityBooks?.children.some(x=>x.scope===d.id)?d.history.at(-1)?.stock??0:0),0));
        work.bankReturn = accrueIncomeTax(catalog, state.bank, ctx.month, {
          quarterEnd: calendar.isQuarterEnd(ctx.month),
          yearEnd: calendar.isYearEnd(ctx.month),
          nondeductible: state.compliance.penaltyPaid,
          ...(state.entityBooks?.communities ? fundsBring(state, ctx.month) : {}),
          ...(state.entityBooks ? {pickup:(m:number)=>bankPickup(state.entityBooks,m)} : {}),
          outlook: () => taxOutlook(state, ctx.month),
        });
      },
    ],
    postingAndCapital: [
      (state, ctx) => {
        closePeriod(chart, state.bank.ledger);
        // The cap on debit interchange turns on the bank's assets each December 31.
        if (calendar.isYearEnd(ctx.month)) state.bank.fees.yearEndAssets = totalAssets(catalog, state.bank.ledger.balances);
        const before = state.bank.capital;
        const size = state.organization.parent?.review?.window;
        const category = size ? requirements(catalog,size).category : null;
        const mandatory = category === 'II' || category === 'I' ||
          (state.thresholds.covered & (1 << catalog.thresholds.findIndex(t => t.id === 'categoryTwo'))) !== 0;
        measureCapital(catalog, state.bank, ctx.month, { ...(mandatory ? { mandatoryOci: true, rates: state.rates } : {}), monthsIntoQuarter: ((calendar.monthOfYear(ctx.month) - 1) % MONTHS_PER_QUARTER) + 1, monthsOpen: ctx.month, heldToMaturityGain: heldToMaturityGain(catalog, state.bank.securities, state.rates), taxRate: state.bank.tax.rate, directive: underCapitalDirective(catalog, state) });
        // A forecast reads no alert.
        if (ctx.mode === 'stochastic') capitalChecks(state, ctx.month, before);
      },
    ],
    riskChecks: [
      (state, ctx) => {
        const { bank } = state;
        const month = ctx.month;
        const capital = bank.capital;
        const result = work.funding;
        if (!capital || !result) throw new Error('risk checks run after funding and capital');
        const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month });
        // What is owed overnight to other banks, the Home Loan Bank and under repurchase agreements; the discount window is news of its own.
        const overnight = bank.borrowed + bank.borrowings.overnightAdvances + bank.borrowings.repurchase;
        if (overnight > 0) alert({ kind: 'borrowedFunds', severity: 'amber', amount: overnight });
        if (result.soldProceeds > 0) alert({ kind: 'securitiesSoldForCash', severity: 'amber', amount: result.soldProceeds });
        if (result.linesCut > 0) alert({ kind: 'fedFundsLinesCut', severity: 'amber', amount: result.linesCut });
        if (bank.borrowings.discountWindow > 0) alert({ kind: 'discountWindowUsed', severity: 'amber', amount: bank.borrowings.discountWindow });
        if (result.collateralShort > 0) alert({ kind: 'collateralShort', severity: 'amber', amount: result.collateralShort });
        // The board's limits on liquidity (08 §7.2): the player is told in the month the bank goes outside one. A forecast reads no alert, and so measures nothing for one.
        if (ctx.mode === 'stochastic') {
          const measures = liquidityMeasures(catalog, bank, state.rates, fundingStandingOf(catalog, state), decisionsOf(state).waterfall);
          limitsBreached(measures, decisionsOf(state).liquidityLimits).forEach((outside, at) => {
            const limit = LIQUIDITY_LIMITS[at] as (typeof LIQUIDITY_LIMITS)[number];
            if (outside && !bank.borrowings.breached[at]) alert({ kind: 'liquidityLimitBreached', severity: 'amber', limit, ratio: limitMeasure(measures, limit) ?? 0 });
            bank.borrowings.breached[at] = outside ? 1 : 0;
          });
          depositChecks(state, month);
        }
        const gap=bank.loans.grid.interbank?.shortfall??0;
        const cash = gap ? -gap : cashBalance(catalog, bank);
        if (cash < 0) alert({ kind: 'liquidityFailure', severity: 'red', amount: cash });
        else if (result.shortfall > 0) alert({ kind: 'cashBelowMinimum', severity: 'amber', amount: result.shortfall });
        if (capital.deNovoLeverageShortfall) alert({ kind: 'deNovoLeverageShortfall', severity: 'red', ratio: capital.leverageRatio });
        determineFailure(state, month, capital, cash, catalog.config.player.failure.criticallyUndercapitalizedMonths, alert);
      },
    ],
    reports: [
      (state, ctx) => {
        state.summaries.push(summarize(state, ctx.month));
        const keep = catalog.config.player.summaryMonths;
        if (state.summaries.length > keep) state.summaries.splice(0, state.summaries.length - keep);
      },
    ],
  };
}

/** Final determination on the funded, closed bank alone (10 §10). */
export function determineFailure(
  state: Pick<GameState, 'criticalMonths' | 'status' | 'failure'>, month: MonthIndex,
  capital: CapitalPosition, cash: number, criticalLimit: number, alert: (item: Omit<Alert, 'month'>) => void,
): void {
  const critical = capital.category === 'criticallyUndercapitalized';
  state.criticalMonths = critical ? state.criticalMonths + 1 : 0;
  if (critical) alert({ kind: 'criticallyUndercapitalized', severity: 'red', ratio: capital.tangibleEquityRatio });
  else if (!capital.wellCapitalized) alert({ kind: 'notWellCapitalized', severity: capital.category === 'adequatelyCapitalized' ? 'amber' : 'red', ratio: capital.leverageRatio });
  // Failure (10_capital_and_regulation.md §10).
  const capitalFailure = capital.tangibleEquity <= 0 || state.criticalMonths >= criticalLimit;
  if (capitalFailure) alert({ kind: 'capitalFailure', severity: 'red', ratio: capital.tangibleEquityRatio });
  if (cash < 0 || capitalFailure) {
    state.status = 'failed';
    // A bank with no capital left is insolvent, whatever its cash.
    state.failure = { month, reason: capitalFailure ? 'capital' : 'liquidity' };
  }
}
