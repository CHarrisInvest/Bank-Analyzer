/**
 * What the bank's policies and department heads read before a month's decisions are made
 * (26_automation_and_delegation.md §10): figures of the bank as the last month left it, which
 * is what the player would have had.
 */
import type { PolicySignals } from '../agents/assemble';
import { decideAutoInvest, rateRiskRuleOf, returnFloorOf, waterfallOf } from '../agents/assemble';
import type { FundingSignals } from '../agents/funding-policy';
import type { RateRiskSignals } from '../agents/rate-risk-policy';
import type { ComplianceSignals } from '../agents/compliance-policy';
import { partnerYear } from './compliance';
import { advanceLimit, advancesOwed, homeLoanBankOpen } from '../bank/borrowing';
import type { Catalog } from '../bank/catalog';
import { hedgeTotals, hedgingOpen, isSwap } from '../bank/hedges';
import { limitMeasure, liquidityMeasures, survivalShortfall } from '../bank/liquidity';
import { totalAssets } from '../bank/measures';
import { capitalRoom } from '../bank/capital';
import { collateralPosition } from '../bank/pledging';
import { hedgedItems, ratePositions } from '../bank/rate-positions';
import { rateRiskStanding, swapEffects } from '../bank/rate-risk';
import { brokeredAllowed, certificateDepth } from '../bank/wholesale';
import { RATE_RISK_MEASURES } from '@denovo/config';
import type { Calendar } from '../core/time';
import { lateIn } from '../kernels/loan-grid';
import type { RegionalModel } from '../regional/model';
import type { FranchiseModel } from './franchise';
import { newLoanReturns } from './lending-views';
import { lendingCapacityOf } from './network';
import { fundingStandingOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;
const NOTHING = { base: 0, up: [], down: [] };
const NO_SWAP_EFFECTS: RateRiskSignals['perCent'] = { payFixedSwap: { netInterestIncome: NOTHING, economicValue: NOTHING }, receiveFixedSwap: { netInterestIncome: NOTHING, economicValue: NOTHING } };

/**
 * Where the bank's liquidity stands against the board's limits, as the funding rule reads it
 * (26 §2; 08 §7.2): the measures of `bank/liquidity.ts` on the waterfall the coming month will
 * run, and what the bank could still raise for a term inside its limits on wholesale funding.
 */
export function fundingSignals(catalog: Catalog, state: GameState): FundingSignals {
  const { bank, settings } = state;
  const standing = fundingStandingOf(catalog, state);
  const limits = settings.liquidityLimits;
  const position = collateralPosition(catalog, bank, state.rates, undefined, standing.facility === true);
  const measures = liquidityMeasures(catalog, bank, state.rates, standing, waterfallOf(catalog, settings.modes.funding, settings), true, position);
  const book = bank.borrowings;
  const lenderOpen = homeLoanBankOpen(catalog, standing);
  const wellCapitalized = bank.capital ? bank.capital.wellCapitalized : true;
  // What the limits on the mix of funding leave to be raised: nothing holds a bank whose deposits are no more than its equity.
  const within = (limit: number, held: number, of: number) => (!measures.mixJudged ? Number.POSITIVE_INFINITY : limit < 1 ? Math.max(0, (limit * of - held) / (1 - limit)) : Number.POSITIVE_INFINITY);
  const wholesaleRoom = within(limits.wholesale, measures.wholesaleFunding, measures.liabilities);
  const c = catalog.brokeredCertificate;
  const entry = catalog.certificates[c];
  // The brokered certificates that come due in the coming month: the first rung of their ladder.
  const ladder = entry ? (catalog.ladderOf[entry.product] as number) : -1;
  const due = ladder >= 0 ? (bank.deposits.ladder.balance[bank.deposits.ladder.offsets[ladder] as number] as number) : 0;
  const floor = limits.liquidity;
  return {
    liquidityRatio: measures.liquidityRatio,
    liquidityFloor: floor,
    liquidShort: Math.max(0, Math.ceil(floor * measures.totalAssets - measures.liquidAssets)),
    liquidShortOnceDue: due > 0 ? Math.max(0, Math.ceil(floor * (measures.totalAssets - due) - (measures.liquidAssets - due))) : 0,
    survivalDays: measures.survivalDays,
    survivalLimit: limits.survivalDays,
    survivalShort: survivalShortfall(measures, limits.survivalDays),
    concentration: limitMeasure(measures, 'concentration'),
    concentrationLimit: limits.concentration,
    borrowedOvernight: bank.borrowed + book.overnightAdvances + book.repurchase + book.discountWindow,
    member: book.member,
    lenderOpen,
    networkOpen: catalog.reciprocal >= 0 && (wellCapitalized || brokeredAllowed(catalog, bank.capital, standing.waiver)),
    inNetwork: settings.wholesale.reciprocal,
    advanceRoom: book.member && lenderOpen ? Math.max(0, Math.min(advanceLimit(catalog, bank) - advancesOwed(book), position.room.advances, wholesaleRoom)) : 0,
    certificateRoom: entry && brokeredAllowed(catalog, bank.capital, standing.waiver) ? Math.max(0, Math.min(certificateDepth(catalog, c, measures.totalAssets), wholesaleRoom, within(limits.brokered, measures.brokered, measures.deposits))) : 0,
  };
}

/**
 * Where the bank stands against the board's limits on interest-rate risk, as its rule reads it
 * (26 §2; 09 §5): the two figures with rates unmoved and after each move the limits are set for,
 * on the balance sheet held as it is; what a new swap either way would add to each; and what
 * there is to hedge beside what is hedged.
 */
export function rateRiskSignals(catalog: Catalog, state: GameState, month: number): RateRiskSignals {
  const { bank, settings } = state;
  const { limits, shocks } = { limits: settings.rateRiskLimits, shocks: catalog.config.rateRisk.limits.shocks };
  const reinvest = decideAutoInvest(catalog, settings.modes.securities, settings)?.maturityMonths ?? catalog.config.player.securitiesPolicy.maturityMonths;
  const positions = ratePositions(catalog, bank, state.rates, month, settings.depositAssumptions, reinvest);
  const standing = rateRiskStanding(catalog, bank, positions, state.rates, limits);
  const assets = totalAssets(catalog, bank.ledger.balances);
  const rule = rateRiskRuleOf(catalog, settings.modes.rateRisk, settings);
  const term = rule.swapMonths;
  const writes = standing.judged && (standing.outside.some(Boolean) || rule.hedgeBand.low > 0);
  const S = shocks.length;
  const figure = (m: number, base: number) => ({ base, up: standing.up.slice(m * S, (m + 1) * S), down: standing.down.slice(m * S, (m + 1) * S) });
  const config = catalog.config.hedges;
  return {
    judged: standing.judged,
    open: hedgingOpen(catalog, fundingStandingOf(catalog, state)),
    figures: { netInterestIncome: figure(RATE_RISK_MEASURES.indexOf('netInterestIncome'), standing.income), economicValue: figure(RATE_RISK_MEASURES.indexOf('economicValue'), standing.value) },
    limits: { netInterestIncome: [...limits.netInterestIncome], economicValue: [...limits.economicValue] },
    shocksBp: shocks.map((shock) => Math.round(shock * 10_000)),
    // What a swap would do is reckoned only where the rule could write one: outside a limit, or short of the standing hedge its band asks for.
    perCent: writes ? { payFixedSwap: swapEffects(catalog, state.rates, assets, 'payFixedSwap', term), receiveFixedSwap: swapEffects(catalog, state.rates, assets, 'receiveFixedSwap', term) } : NO_SWAP_EFFECTS,
    hedgeable: hedgedItems(catalog, bank, positions).amounts,
    hedged: [...hedgeTotals(bank.hedges).notional],
    swaps: bank.hedges.held.filter((hedge) => isSwap(hedge.instrument)).map((hedge) => ({ id: hedge.id, instrument: hedge.instrument, notional: hedge.notional, opened: hedge.opened })),
    smallest: Math.round(config.smallestNotional * CENTS),
    slots: config.mostHedges - bank.hedges.held.length,
  };
}

/**
 * Where the bank's compliance programs stand, as their rule reads them (26 §2; 10 §12): each
 * program's standing, and the level of third-party risk at which what it oversees covers a year's
 * lending through partners (the most a program may be run at where the bank has no tier 1 capital).
 */
export function complianceSignals(catalog: Catalog, state: GameState): ComplianceSignals {
  const config = catalog.config.compliance;
  const year = partnerYear(state);
  const oversees = Math.max(0, state.bank.capital?.tier1 ?? 0) * config.partnerOversight.ofTier1;
  return { strength: Array.from(state.compliance.strength), partnerCover: year > 0 ? (oversees > 0 ? year / oversees : config.level.highest) : 0 };
}

/** By kind of loan, and for all loans: the share of what is owed that is 30 days late or more. */
export function lateShares(catalog: Catalog, state: GameState): { readonly byFamily: number[]; readonly all: number } {
  const { grid } = state.bank.loans;
  const { tiers, buckets, late, balance } = grid;
  const owed = new Array<number>(catalog.families.length).fill(0);
  const behind = new Array<number>(catalog.families.length).fill(0);
  catalog.loans.forEach((_, i) => {
    const f = catalog.loanFamily[i] as number;
    for (let cell = i * tiers * buckets, end = cell + tiers * buckets; cell < end; cell++) {
      const held = balance[cell] as number;
      if (held === 0) continue;
      owed[f] = (owed[f] as number) + held;
      if (late) behind[f] = (behind[f] as number) + lateIn(late, cell);
    }
  });
  const total = owed.reduce((sum, value) => sum + value, 0);
  return { byFamily: owed.map((value, f) => (value > 0 ? (behind[f] as number) / value : 0)), all: total > 0 ? behind.reduce((sum, value) => sum + value, 0) / total : 0 };
}

/** By kind of loan: approved loans waiting past the month they were due to close, in months of what the bank's offices close. */
export function waitingMonths(catalog: Catalog, state: GameState): number[] {
  const { pipeline } = state.bank.loans;
  const T = catalog.tiers;
  const slots = catalog.pipelineSlots;
  const waiting = new Array<number>(catalog.families.length).fill(0);
  catalog.loans.forEach((_, i) => {
    const f = catalog.loanFamily[i] as number;
    for (let t = 0; t < T; t++) {
      const base = (i * T + t) * slots;
      for (let s = catalog.pipelineDue; s < slots; s++) waiting[f] = (waiting[f] as number) + (pipeline.volume[base + s] as number);
    }
  });
  const capacity = lendingCapacityOf(catalog, state.franchise);
  return waiting.map((value, f) => ((capacity[f] as number) > 0 ? value / (capacity[f] as number) : 0));
}

/** The mortgages the bank holds that it could have made to be sold, as a share of its assets. */
export function saleableMortgageShare(catalog: Catalog, state: GameState): number {
  const { grid } = state.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  let held = 0;
  catalog.loans.forEach((_, i) => {
    if (!catalog.loanSale[i]) return;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) held += grid.balance[cell] as number;
  });
  const assets = totalAssets(catalog, state.bank.ledger.balances);
  return assets > 0 ? held / assets : 0;
}

/**
 * The month's signals. What a new loan returns is reckoned only where loan pricing is not by
 * hand and has a floor to meet, in the months pricing is reviewed against it; the bank's
 * interest-rate risk only where it is not run by hand, in the months it is reviewed, and never in
 * a forecast (`reviews` false), which holds the bank's hedges as they stand: they are the costly
 * figures here.
 */
export function policySignals(catalog: Catalog, calendar: Calendar, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState, month: number, reviews = true): PolicySignals {
  const { settings } = state;
  const late = lateShares(catalog, state);
  const economy = state.macro?.values ?? null;
  const tightening = catalog.families.map((_, f) => {
    const product = catalog.loanFamily.indexOf(f);
    return economy && product >= 0 ? (economy[catalog.loanTighteningAt[product] as number] as number) : 0;
  });
  const floor = returnFloorOf(catalog, settings.modes.loanPricing, settings);
  const none = catalog.loans.map(() => null);
  let returns: (number | null)[] = none;
  let returnsOneCheaper: (number | null)[] = none;
  const reviewed = floor > 0 && state.decisions !== null && month % catalog.config.policies.lending.returnFloor.everyMonths === 0;
  if (reviewed && state.decisions) {
    const inForce = state.decisions.loanPricingLevel;
    const { pricingLevels } = catalog.config.tiers;
    const perLevel = catalog.config.standin.loans.rateDispersion;
    const reckoned = newLoanReturns(catalog, calendar, regional, franchise, state);
    returns = reckoned.map((entry) => entry?.returnOnCapital ?? null);
    // A level cheaper gives up the rate between the two levels and nothing else: who applies at the lower rate is left out of this figure.
    returnsOneCheaper = reckoned.map((entry, i) => {
      const level = inForce[i] as number;
      const here = pricingLevels[level - 1];
      const below = pricingLevels[level - 2];
      if (!entry || !here || !below || !(entry.capital > 0)) return null;
      return entry.returnOnCapital - ((here.dispersions - below.dispersions) * perLevel) / entry.capital;
    });
  }
  // The treasury's rules read the bank only where they run: liquidity each month, interest-rate risk in the months its position is reviewed. Without `reviews` (a forecast) the position is not reviewed: a review values the whole balance sheet fourteen times over.
  const funding = settings.modes.funding === 'manual' ? null : fundingSignals(catalog, state);
  const rateRisk = reviews && settings.modes.rateRisk !== 'manual' && state.decisions !== null && month % catalog.config.policies.rateRisk.everyMonths === 0 ? rateRiskSignals(catalog, state, month) : null;
  const compliance = settings.modes.compliance === 'manual' ? null : complianceSignals(catalog, state);
  const room = state.bank.capital ? capitalRoom(state.bank.capital, settings.capitalTargets).byTarget : null;
  return { month, delinquency: late.byFamily, delinquencyAll: late.all, tightening, waitingMonths: waitingMonths(catalog, state), returnsReckoned: reviewed, returns, returnsOneCheaper, mortgagesHeld: saleableMortgageShare(catalog, state), material: state.bank.loans.material.loans, funding, rateRisk, compliance, capitalRoom: room };
}
