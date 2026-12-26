import {equipmentOffer} from '../../businesses/equipment';
import { ratings as agency } from '@denovo/config';
import { investmentGrade } from '../../corporate/scorecard';
/**
 * The markets' month: how much business there is, how the counties' deposits and loans are split
 * among their banks, and the other banks' own month.
 */
import { cycleEffects } from '../../bank/cycle';
import { holdInflow, planDeposits, planLoans, surveyedDepositRate } from '../../bank/demand';
import { shiftedLines } from '../../bank/deposit-behavior';
import { priceDeposits, segmentTerms } from '../../bank/deposit-pricing';
import { createLoanDemand, loanDemand } from '../../markets/loan-demand';
import { demandInputs } from '../credit';
import { loanParams } from '../../bank/loan-book';
import { macroSource, nationalConditions, nationalDrivers } from '../../credit/conditions';
import type { IndustryCreditEnv } from '../../industry/credit';
import { type PlayerDecisions } from '../decisions';
import { type Rng } from '../../core/rng';
import { projectGuest, type Guest } from '../../markets/guest';
import { leavingByPosition } from '../premises';
import type { FranchiseModel } from '../franchise';
import { prepareDepositContest, followPolicyRate, franchiseDepositPlan, franchiseLoanPlan, franchisePostures, franchiseSegmentRates, productWeights } from '../franchise';
import { GROWTH_AT } from '../../regional/state';
import { roundHalfAway } from '../../core/money';
import { attritionByCustomers, customerTerms, loanBring, primaryBySegment } from '../customers';
import { decidedFeeEffects, loanAppeal, segmentSatisfaction } from '../satisfaction';
import { type GameState } from '../state';
import { pullThroughByProduct } from '../technology';
import { depositAid, guestAid, incomeSwings, industryStruck, rebuilding } from '../../shocks/effects';
import { industryContest } from '../contest';
import { readTitles } from './loans';
import { decisionsOf, type EngineParts, type MonthSteps, type MonthWork } from './parts';

const CENTS = 100;

/** The economy as the other banks' credit pass reads it, in the month's shared buffers: valid until they are read into again. Draws only with `ctx`, in a game. */
export function industryCreditEnv({ industry, catalog }: Pick<EngineParts, 'industry' | 'catalog'>, work: MonthWork, state: GameState, ctx?: { readonly mode: string; rngFor(stream: 'agents', entity: number): Rng }): IndustryCreditEnv {
  const { bankConditions, bankDrivers, bankArea, bankAreaFactor } = work;
  if (!industry || !state.macro || !bankConditions || !bankDrivers || !bankAreaFactor) return {};
  const source = macroSource(industry.credit, catalog.macro, state.macro);
  const conditions = nationalConditions(industry.credit, nationalDrivers(industry.credit, source, bankDrivers), state.credit.factor, bankConditions);
  const area = state.credit.area;
  if (area && bankArea) for (let b = 0; b < industry.count; b++) bankAreaFactor[b] = (bankArea[b] as number) >= 0 ? (area[bankArea[b] as number] as number) : 0;
  // A run made to follow a given economy draws nothing, as the credit model's own factors do not.
  const drawn = ctx?.mode === 'stochastic' && !work.driven;
  return { conditions, source, historyMonths: state.macro.historyRows - 1, ...(area && bankArea ? { areaFactor: bankAreaFactor } : {}), ...(drawn ? { rng: (bank: number) => ctx.rngFor('agents', bank) } : {}) };
}

export function marketSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { config, catalog, calendar, regional, industry, industryMonth, markets, depositClearing, loanClearing, franchise, shocks } = parts;
  const { loanPlan, depositPlan, segmentRates, marketIds } = work;
  /** What the bank offers each segment this month: its rates as each is paid them, and what its pricing and customers add. */
  function guestOffer(state: GameState, guest: Guest, model: FranchiseModel) {
    const decisions = decisionsOf(state);
    const book = state.bank.deposits;
    const lines = shiftedLines(catalog, book, work.depositLines);
    const weights = productWeights(catalog, book, state.rates, guest.survey, decisions.depositOffered, new Float64Array(catalog.deposits.length));
    // What its fees do, then what its customers' relationships and satisfaction do, and the money they bring (`game/customers.ts`).
    const terms = customerTerms(catalog, state.customers, segmentTerms(catalog, book, decisions.depositTerms, weights, work.segmentTerms, work.fees ?? undefined), guest, state.runs.player.months > 0, work.satisfied ?? undefined, work.marketing.attrition);
    prepareDepositContest(catalog, guest, book, state.rates, depositPlan, decisions.depositOffered, weights, lines, terms);
    const municipal=terms[catalog.depositSegments.findIndex(segment=>segment.id==='publicFunds')];
    if(municipal){
      municipal.eligible=investmentGrade(state.bank.borrowings.grade??0)?1:1-agency.municipalShare;
      municipal.mandateLost=state.ratings.bank.lostAt>=0 && state.ratings.bank.lostAt+1===state.meta.monthIndex?agency.municipalShare:0;
    }
    return { rates: franchiseSegmentRates(catalog, model, guest, book, state.rates, decisions.depositOffered, segmentRates, decisions.depositTerms, lines), terms };
  }
  // What the loan origination system and automated underwriting do to the share of approved loans that close.
  const lendingOf = (decisions: PlayerDecisions, state?: GameState) => ({ pricingLevel: decisions.loanPricingLevel, standardsLevel: decisions.loanStandardsLevel, offered: state?equipmentOffer(catalog,state,decisions.loanOffered):decisions.loanOffered, terms: decisions.loanTerms, tierLimits: decisions.loanTierLimits, ...(state ? { through: pullThroughByProduct(catalog, state.technology) } : {}) });
  return {
    marketSizing: [
      (state, ctx) => {
        const decisions = decisionsOf(state);
        // What the month's fee schedules and the bank's satisfaction do to its customers, for the clearing and the month's end.
        work.satisfied = segmentSatisfaction(catalog, state.satisfaction, work.satisfied ?? undefined);
        work.fees = decidedFeeEffects(catalog, state, decisions, primaryBySegment(catalog, state.customers), work.fees ?? undefined);
        work.cycle = cycleEffects(catalog, state.macro);
        const market = { countyDeposits: state.setup.countyDeposits, monthsOpen: ctx.month, loanDemandMultiple: work.cycle.demandMultiple };
        for (let i = 0; i < decisions.depositRates.length; i++) state.bank.deposits.rate[i] = decisions.depositRates[i] as number;
        // What the month's pricing adds to the rates over each product's balances: tiers, a relationship rate, rates for new money, rates matched.
        const book = state.bank.deposits;
        book.specialTerm = decisions.depositTerms.special?.termMonths ?? 0;
        priceDeposits(catalog, book, decisions.depositTerms, (product) => surveyedDepositRate(catalog, state.rates, product, state.franchise?.survey));
        work.params = loanParams(catalog, state.rates);
        // A bank in the county markets has its month's business from them, once they clear; one that is not is given a share of its home county's.
        if (state.franchise && franchise) return;
        planDeposits(catalog, state.bank.deposits, state.rates, market, depositPlan, decisions.depositOffered);
        // Its customers' relationships slow how fast their money leaves; how satisfied they are slows or hastens it.
        const slowed = attritionByCustomers(catalog, state.customers, work.satisfied, work.marketing.attrition);
        const S = catalog.depositSegments.length;
        for (let cell = 0; cell < depositPlan.outflow.length; cell++) depositPlan.outflow[cell] = Math.min(state.bank.deposits.segmentBalance[cell] as number, roundHalfAway((depositPlan.outflow[cell] as number) * (slowed[cell % S] as number)));
        // The no-market stand-in has no split tender inventory. Apply
        // the lost mandate to existing balances on the same effective date.
        const product=catalog.publicFunds;
        if(product>=0 && state.ratings.bank.lostAt>=0 && state.ratings.bank.lostAt+1===ctx.month){
          for(let i=product*S;i<(product+1)*S;i++){
            const held=state.bank.deposits.segmentBalance[i] as number;
            const lost=depositPlan.outflow[i] as number;
            depositPlan.outflow[i]=lost+roundHalfAway((held-lost)*agency.municipalShare);
          }
        }
        // A bank whose growth is held takes no more new money than its room leaves, and borrows no more than is left of it.
        const { hold } = work;
        if (hold.room !== null) {
          const taken = holdInflow(depositPlan, hold.room);
          hold.borrowRoom = Math.min(hold.borrowRoom, Math.max(0, hold.room - taken));
        }
        planLoans(catalog, state.rates, market, lendingOf(decisions, state), loanPlan, undefined, state.macro?.values ?? null);
      },
    ],
    clearing: [
      // Deposits: every county's money in motion is split among its holders, all at once, on the rates of the month before.
      (state, ctx) => {
        if (!state.industry || !state.markets || !markets || !depositClearing) return;
        const counties = state.regional && regional && regional.count === markets.counties ? state.regional.growth.subarray(GROWTH_AT.deposits * regional.count, (GROWTH_AT.deposits + 1) * regional.count) : null;
        // A bank whose growth is held takes no more new money than its room leaves (the regulatory calendar set the month's hold).
        const leaving = leavingByPosition(state.franchise, work.premises, franchise?.segments.length ?? 0);
        const visitor = state.franchise && franchise ? { guest: state.franchise, ...guestOffer(state, state.franchise, franchise), ...(work.hold.room !== null ? { room: Math.max(0, work.hold.room) / CENTS } : {}), ...(work.marketing.county ? { county: work.marketing.county } : {}), ...(leaving ? { leaving } : {}), ...(work.premises.sold.length > 0 ? { sold: work.premises.sold } : {}) } : undefined;
        // Banks being run on lose the month's share of their deposits in every county before the rest is cleared (08 §8).
        const banks = state.industry;
        const running = industryMonth?.runs;
        const runs = running && industryMonth ? { uninsuredShare: catalog.uninsuredShare, insuredShare: config.runs.run.insuredShare, runnableShare: (bank: number) => running.runnableShare(banks, bank), brokeredLeaving: industryMonth.brokeredLeaving } : undefined;
        work.depositFactors = depositClearing.clear(state.markets, state.industry, counties, visitor, runs,work.clearPrograms, depositAid(config, state.shocks, ctx.month, markets, state.markets));
      },
      // Loans: what each county's lenders were repaid this month, with the county's growth, is lent again and split among them.
      (state, ctx) => {
        if (!state.industry || !state.markets || !markets || !industryMonth || !loanClearing) return;
        const credit = industryCreditEnv(parts, work, state, ctx);
        readTitles(parts, work, state, ctx, credit);
        const struck = shocks && industry ? industryStruck(shocks, state.shocks, ctx.month, markets, industry, state.markets, state.industry) : null;
        const { repaid, chargedOff } = industryMonth.runOff(state.industry, { rates: state.rates, cycle: work.cycle, credit: struck ? { ...credit, struck } : credit });
        const counties = state.regional && regional && regional.count === markets.counties ? state.regional.growth.subarray(GROWTH_AT.income * regional.count, (GROWTH_AT.income + 1) * regional.count) : null;
        // Neither a storm's dip in income nor the way back from it is growth to lend on.
        const swings = regional && counties ? incomeSwings(config.shocks, regional, state.shocks, ctx.month) : null;
        const steady = swings?.size && counties ? Float64Array.from(counties) : counties;
        if (steady && swings) for (const [county, swing] of swings) steady[county] = (steady[county] as number) - swing;
        const rebuilt = rebuilding(config, state.shocks, ctx.month, marketIds, markets.counties);
        const decisions = decisionsOf(state);
        const postures = franchise ? franchisePostures(catalog, franchise, lendingOf(decisions,state)) : [];
        const visitor = state.franchise && franchise ? { guest: state.franchise, postures, bring: loanBring(state.customers, franchise, state.franchise, postures), appeal: loanAppeal(catalog, state.satisfaction, franchise.familyOf), ...(work.marketing.county ? { county: work.marketing.county } : {}) } : undefined;
        // Each loan market's demand answers to the economy as it bears on that kind of loan, and to the time of year.
        const swing = config.industry.behavior.growth.cycleSwing;
        const demand = state.macro ? loanDemand(config.marketDynamics, marketIds, demandInputs(catalog, state.macro), swing, calendar.monthOfYear(ctx.month), (work.loanDemand ??= createLoanDemand(marketIds.length))) : swing * (work.cycle.demandMultiple - 1);
        work.loanOriginations = work.loans.counties
          ? work.loans.counties.clear(loanClearing, repaid, chargedOff, steady, demand, visitor, rebuilt)
          : loanClearing.clear(state.markets, state.industry, repaid, chargedOff, steady, demand, visitor, rebuilt);
      },
      // The player's bank: its month's deposits and loan applications are what the markets cleared for it.
      (state, ctx) => {
        if (!state.franchise || !franchise) {
          // No geographic supply in stand-alone book fixtures.
          if(!state.markets)work.clearPrograms?.(0);
          return;
        }
        const decisions = decisionsOf(state);
        const lending = lendingOf(decisions, state);
        // With no other banks to clear against (a projection), each county is taken as it last cleared.
        if (!state.markets) {
          // And the banks of its counties are taken to follow the policy rate as they do.
          followPolicyRate(catalog, franchise, state.franchise, work.policyMove);
          const offer = guestOffer(state, state.franchise, franchise);
          const postures = franchisePostures(catalog, franchise, lending);
          projectGuest(config.marketDynamics, franchise.segments, franchise.loanMarkets, state.franchise, offer.rates, postures, offer.terms, work.hold.room !== null ? Math.max(0, work.hold.room) / CENTS : Number.POSITIVE_INFINITY, loanBring(state.customers, franchise, state.franchise, postures), loanAppeal(catalog, state.satisfaction, franchise.familyOf), work.marketing.county ?? undefined, leavingByPosition(state.franchise, work.premises, franchise.segments.length),
            guestAid(config, state.shocks, ctx.month, franchise.segments, state.franchise), rebuilding(config, state.shocks, ctx.month, marketIds, state.franchise.counties));
        }
        if(!state.markets&&work.clearPrograms)work.clearPrograms(Math.max(0,work.hold.borrowRoom-Math.round(state.franchise.depositGained.reduce((v,r)=>v+r,0)*100)));
        franchiseDepositPlan(catalog, franchise, state.franchise, state.bank.deposits, state.rates, depositPlan, decisions.depositOffered, decisions.depositTerms, work.depositLines, work.segmentTerms);
        // What is left of the room once the new money is taken is what the bank may borrow and raise.
        const { hold } = work;
        if (hold.room !== null) {
          let taken = 0;
          for (let cell = 0; cell < depositPlan.inflow.length; cell++) taken += depositPlan.inflow[cell] as number;
          hold.borrowRoom = Math.min(hold.borrowRoom, Math.max(0, hold.room - taken));
        }
        // The borrowers its marketing brought are as strong as the channels that brought them.
        franchiseLoanPlan(catalog, franchise, state.franchise, state.rates, lending, loanPlan, state.macro?.values ?? null, { loans: work.marketing.leadLoans, quality: work.marketing.leadQuality });
      },
    ],
    originations: [
      // The other banks' month: their deposits and their lending as the markets cleared them, and the rest of each bank's own doing.
      (state, ctx) => {
        if (!state.industry || !industry || !industryMonth) return;
        const credit = industryCreditEnv(parts, work, state, ctx);
        // With no county markets the banks' loans run off only now.
        if (state.industry.creditMonths === ctx.month) readTitles(parts, work, state, ctx, credit);
        // In a game the banks' own businesses take the place of the filed yield, and of the wealth desk's replacement in it.
        const contest = industryMonth.businesses && work.driven === null ? industryContest(parts, work, state) : null;
        const env = {
          ...(work.fiduciary?{fiduciary:work.fiduciary}:{}),
          ...(contest ? { contest } : {}),
          rates: state.rates,
          cycle: work.cycle,
          credit,
          daysInMonth: calendar.daysInMonth(ctx.month),
          quarterEnd: calendar.isQuarterEnd(ctx.month),
          facility: state.runs.facilityMonths > 0,
          ...(work.depositFactors ? { depositLineFactor: work.depositFactors } : {}),
          ...(work.loanOriginations ? { loanOriginations: work.loanOriginations, loanRateDispersion: config.marketDynamics.loans.rateDispersion } : {}),
        };
        if (work.loans.trade) work.loans.trade.attempt.open(ctx, industryMonth, env);
        else if (work.loans.counties !== undefined) work.loans.driven = industryMonth.open(state.industry, env);
        else industryMonth.resolve(state.industry, env);
      },
    ],
  };
}
