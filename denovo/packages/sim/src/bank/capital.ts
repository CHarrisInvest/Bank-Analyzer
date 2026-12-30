import {instruments} from '@denovo/config';
import {riskWeight} from '../businesses/capital-markets-book';
/**
 * Regulatory capital at a month end (10_capital_and_regulation.md §2-§5): capital components,
 * risk-weighted assets on and off the balance sheet, the four ratios, the prompt corrective
 * action category, the capital conservation buffer, the community bank leverage ratio framework
 * and the de novo leverage condition.
 */
import type { CapitalConfig, PcaCategory } from '@denovo/config';
import { periodRecord } from '../accounting/ledger';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { MarketRates } from './market-rates';
import { classMarketValue } from './securities-book';
import type { PlayerBank } from './bank';
import { securityLadder, type Catalog } from './catalog';
import { undrawnByProduct } from '../credit/draws';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { hedgeTotals, type HedgeBook } from './hedges';
import { loanBalances, titledLoans } from './loan-book';
import { totalAssets } from './measures';

export interface RiskWeightedItem {
  readonly id: string;
  /** Exposure, cents: for an item off the balance sheet, what it counts as on it (its credit equivalent). */
  readonly exposure: number;
  readonly weight: number;
  readonly grossInvestment?: number;
  /** Set on what is off the balance sheet: unused commitments, and what hedges might come to be worth. */
  readonly offBalance?: true;
}

export type CblrStatus = 'notElected' | 'qualifying' | 'grace' | 'notQualifying';

export interface CapitalPosition {
  readonly mandatoryOci?: true;
  /** The closed month this describes. */
  readonly period: number;
  /** Inputs carried so the position can be recomputed. */
  readonly monthsIntoQuarter: number;
  readonly monthsOpen: number;
  readonly cblrElected: boolean;
  readonly cblrGraceQuartersUsed: number;
  /** Quarter ends spent in the framework's grace, one bit each, the latest lowest. */
  readonly cblrGraceHistory: number;
  /** Unused commitments to lend, cents: what the framework's test of what is off the balance sheet reads. */
  readonly offBalanceSheet: number;
  /** Under an order to keep a set level of capital (a consent order's capital directive): at best adequately capitalized, whatever its ratios (10 §4.1). */
  readonly directive: boolean;
  /** Components, cents. */
  readonly commonStockAndSurplus: number;
  readonly retainedEarnings: number;
  readonly accumulatedOci: number;
  readonly accumulatedOciIncluded: number;
  readonly deductedLossCarryforwardDta: number;
  readonly deductedTimingDta: number;
  readonly deductedInvestments?: number;
  readonly cet1: number;
  readonly tier1: number;
  readonly tier2: number;
  readonly totalCapital: number;
  readonly items: readonly RiskWeightedItem[];
  readonly riskWeightedAssets: number;
  readonly totalAssets: number;
  /** Average assets of the quarter so far, less amounts deducted from Tier 1. */
  readonly leverageAssets: number;
  /** What companies the bank owns owe others, which the bank's balance sheet leaves out: cents at this close, weighed with its other assets and counted in the assets tangible equity is measured against, and the sum over the quarter's closes so far, which the average assets take in. The allowance on their loans is weighed too, and in neither: total assets are after an allowance. Absent where there is none. */
  readonly companyDebts?: CompanyDebts;
  readonly tangibleEquity: number;
  /** Ratios, decimal. */
  readonly cet1Ratio: number;
  readonly tier1Ratio: number;
  readonly totalRatio: number;
  readonly leverageRatio: number;
  readonly tangibleEquityRatio: number;
  /** The category under the risk-based rules. */
  readonly category: PcaCategory;
  readonly cblr: CblrStatus;
  /** Well capitalized under whichever framework applies. */
  readonly wellCapitalized: boolean;
  /**
   * The capital conservation buffer (10 §4.2): the least of the three risk-based ratios over their
   * minimums, decimal; null where it does not apply (the leverage framework applies, or nothing is
   * at risk). The most of its eligible retained income the bank may pay out with it, 1 for no limit.
   */
  readonly buffer: number | null;
  readonly maxPayoutShare: number;
  /** True when the bank is inside its de novo period with a leverage ratio below the condition of its deposit insurance. */
  readonly deNovoLeverageShortfall: boolean;
  /**
   * Capital all in (09 §3): with the marks that regulatory capital leaves out, on securities and on
   * cash-flow hedges (the latter are in accumulated other comprehensive income with the rest). What
   * the securities held to maturity would fetch over what they are carried at (below zero for a
   * loss), cents, and the tax rate it is taken after; common equity tier 1 with accumulated other
   * comprehensive income and that gain or loss after tax, over the same risk-weighted assets; and
   * tangible equity with it, over assets marked the same way.
   */
  readonly heldToMaturityGain: number;
  readonly taxRate: number;
  readonly cet1AllIn: number;
  readonly cet1AllInRatio: number;
  readonly tangibleEquityAllIn: number;
  readonly tangibleEquityAllInRatio: number;
}

export interface CompanyDebts {
  readonly owed: number;
  readonly quarter: number;
  /** The allowance on their loans, no part of `owed`: it counts in Tier 2 beside the bank's own, both under the one limit (10 §2). Absent where there is none. */
  readonly allowance?: number;
}

export interface CapitalInputs {
  readonly mandatoryOci?: true;
  readonly rates?: MarketRates;
  /** 1, 2 or 3: how many months of the quarter have closed, this one included. */
  readonly monthsIntoQuarter: number;
  readonly monthsOpen: number;
  /** Unused commitments to lend, cents; nothing where left out. */
  readonly offBalanceSheet?: number;
  /** What the securities held to maturity would fetch over what they are carried at, cents, and the tax rate a gain or loss on them would meet: nothing where left out. */
  readonly heldToMaturityGain?: number;
  readonly taxRate?: number;
  /** Under an order to keep a set level of capital: at best adequately capitalized. None where left out. */
  readonly directive?: boolean;
  /** Where the leverage framework stood at the close before; a stored position measured again gives its own, which says the same of whether it was in grace. Not in it where left out. */
  readonly cblr?: CblrStatus;
}

/** The assets tangible equity is measured against (10 §4.1), cents: the bank's own, with what the companies it owns owe, as the leverage ratio's average has it. */
export const measuredAssets = (position: Pick<CapitalPosition, 'totalAssets' | 'companyDebts'>): number => position.totalAssets + (position.companyDebts?.owed ?? 0);

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);

/** The ratios the bank sets its own targets for (10 §4.5). */
export const CAPITAL_TARGETS = ['leverage', 'cet1', 'total'] as const;
export type CapitalTarget = (typeof CAPITAL_TARGETS)[number];

/** A target's ratio as the position stands. */
export function targetRatio(position: CapitalPosition, target: CapitalTarget): number {
  return target === 'leverage' ? position.leverageRatio : target === 'cet1' ? position.cet1Ratio : position.totalRatio;
}

/** The targets the position stands under. A risk-based target is not judged while nothing is at risk. */
export function targetsMissed(position: CapitalPosition, targets: Readonly<Record<CapitalTarget, number>>): CapitalTarget[] {
  return CAPITAL_TARGETS.filter((target) => (target === 'leverage' || position.riskWeightedAssets > 0) && targetRatio(position, target) < targets[target]);
}

/**
 * How much the bank could grow before a target binds, cents (below zero: how far it stands
 * under): for the leverage target, average assets; for a risk-based one, risk-weighted assets.
 * `assets` is the least of them in assets, a risk-based room turned into assets at the bank's
 * risk density as it stands.
 */
export function capitalRoom(position: CapitalPosition, targets: Readonly<Record<CapitalTarget, number>>): { readonly byTarget: Readonly<Record<CapitalTarget, number>>; readonly assets: number } {
  const byTarget: Record<CapitalTarget, number> = {
    leverage: Math.round(position.tier1 / targets.leverage - position.leverageAssets),
    cet1: Math.round(position.cet1 / targets.cet1 - position.riskWeightedAssets),
    total: Math.round(position.totalCapital / targets.total - position.riskWeightedAssets),
  };
  const density = position.totalAssets > 0 ? position.riskWeightedAssets / position.totalAssets : 0;
  let assets = byTarget.leverage;
  if (density > 0) assets = Math.min(assets, Math.round(byTarget.cet1 / density), Math.round(byTarget.total / density));
  return { byTarget, assets };
}

/** The four tests of the community bank leverage ratio (10 §4.3) on one close, cents and shares: assets, what is off the balance sheet, trading assets and liabilities, and leverage. Every page and rule that asks whether a bank meets them asks here. */
export function cblrTests(catalog: Catalog, closing: ArrayLike<number>, position: Pick<CapitalPosition, 'totalAssets' | 'offBalanceSheet' | 'leverageRatio'>) {
  const rule = catalog.config.capital.cblr, { totalAssets: total, offBalanceSheet, leverageRatio } = position;
  const leaf = (code: string) => closing[catalog.chart.leafByCode.get(code) as number] as number;
  const trading = leaf('1340') + leaf('1345') + leaf('1350') - leaf('2375');
  return {
    assets: { value: total, limit: rule.maxTotalAssets * 100, pass: total < rule.maxTotalAssets * 100 },
    offBalance: { value: offBalanceSheet, limit: rule.maxOffBalanceShareOfAssets * total, pass: offBalanceSheet <= rule.maxOffBalanceShareOfAssets * total },
    trading: { value: trading, limit: catalog.config.securitization.tradingLimit * total, pass: trading <= catalog.config.securitization.tradingLimit * total },
    leverage: { value: leverageRatio, limit: rule.minLeverage, pass: leverageRatio > rule.minLeverage },
  };
}
export type CblrTest = keyof ReturnType<typeof cblrTests>;
const failed = (tests: ReturnType<typeof cblrTests>) => (Object.keys(tests) as CblrTest[]).filter((id) => !tests[id].pass);

const inFramework = (status: CblrStatus | undefined): boolean => status === 'qualifying' || status === 'grace';

/**
 * Where a bank stands with the framework at a close, `before` being where it stood at the one before. One that meets all four tests
 * qualifies. One the framework held that slips on any of them keeps it for a few quarters, and no more than so many in any window,
 * while its leverage is above the grace line; at or under that line it is out at once. One that is out, or has yet to qualify, is not in
 * grace: it comes in by meeting all four (the owner, 9.R.1).
 */
export function cblrStatus(catalog: Catalog, closing: ArrayLike<number>, position: Pick<CapitalPosition, 'cblrElected' | 'cblrGraceQuartersUsed' | 'cblrGraceHistory' | 'totalAssets' | 'offBalanceSheet' | 'leverageRatio'>, before: CblrStatus | undefined): CblrStatus {
  if (!position.cblrElected) return 'notElected';
  if (!failed(cblrTests(catalog, closing, position)).length) return 'qualifying';
  const rule = catalog.config.capital.cblr;
  const graceLeft = position.cblrGraceQuartersUsed < rule.graceQuarters && bitsSet(position.cblrGraceHistory) < rule.graceQuartersInWindow;
  return inFramework(before) && position.leverageRatio > rule.graceMinLeverage && graceLeft ? 'grace' : 'notQualifying';
}

/** The tests a bank missed at its last close. */
export const cblrMissed = (catalog: Catalog, bank: PlayerBank): CblrTest[] => bank.capital ? failed(cblrTests(catalog, periodRecord(bank.ledger, bank.capital.period).closing, bank.capital)) : [];

/** The tests that keep a bank from electing the framework, by its last close. None for one whose election was in force at that close, which may be taken back and made again within the month, nor for a new bank with no close yet: its first one says. */
export function cblrBars(catalog: Catalog, bank: PlayerBank): CblrTest[] {
  if (!bank.capital || bank.capital.cblrElected) return [];
  return cblrMissed(catalog, bank);
}

/** Bits set in a whole number. */
function bitsSet(value: number): number {
  let count = 0;
  for (let rest = value >>> 0; rest > 0; rest >>>= 1) count += rest & 1;
  return count;
}

/** The most of its eligible retained income a bank may pay out with a buffer of `buffer` (10 §4.2); null is no limit. */
export function maxPayoutShare(capital: CapitalConfig, buffer: number | null): number {
  if (buffer === null) return 1;
  const rules = capital.buffer;
  for (const row of rules.payout) if (buffer > row.above) return row.share;
  return rules.lowestShare;
}

/** The buffer over the minimums of the three risk-based ratios, the minimums being the adequately capitalized row's. */
export function conservationBuffer(capital: CapitalConfig, ratios: { readonly cet1: number; readonly tier1: number; readonly total: number }): number {
  const minimum = capital.pca.find((row) => row.category === 'adequatelyCapitalized');
  return Math.min(ratios.cet1 - (minimum?.cet1 ?? 0), ratios.tier1 - (minimum?.tier1 ?? 0), ratios.total - (minimum?.total ?? 0));
}

/** What a hedge might come to be worth, as a share of its notional, with `left` months to run (the current exposure method's add-on). */
export function derivativeAddOn(capital: CapitalConfig, left: number): number {
  for (const row of capital.derivatives.addOn) if (row.upToMonths === null || left <= row.upToMonths) return row.share;
  return 0;
}

/** The add-on of every hedge the bank holds, cents. */
export function hedgeAddOns(capital: CapitalConfig, hedges: HedgeBook): number {
  let total = 0;
  for (const hedge of hedges.held) total += Math.round(hedge.notional * derivativeAddOn(capital, hedge.left));
  return total;
}

/** A bank under a capital directive is not well capitalized (12 CFR 324.403(b)(1)(v)). */
const atBest = (category: PcaCategory, directive: boolean): PcaCategory => (directive && category === 'wellCapitalized' ? 'adequatelyCapitalized' : category);

function pcaCategory(catalog: Catalog, r: { cet1: number; tier1: number; total: number; leverage: number; tangible: number }): PcaCategory {
  const rules = catalog.config.capital;
  if (r.tangible <= rules.criticallyUndercapitalizedTangibleEquityRatio) return 'criticallyUndercapitalized';
  for (const row of rules.pca) {
    if (r.cet1 >= (row.cet1 ?? -Infinity) && r.tier1 >= (row.tier1 ?? -Infinity) && r.total >= (row.total ?? -Infinity) && r.leverage >= (row.leverage ?? -Infinity)) return row.category;
  }
  return (rules.pca[rules.pca.length - 1] as (typeof rules.pca)[number]).category;
}

/** By loan product, cents: what is 90 days past due or no longer accruing, from the loans' stages of lateness. `held`, where given, is what the bank holds of each: a product it holds none of is passed over. */
export function pastDueByProduct(catalog: Catalog, bank: PlayerBank, held?: ArrayLike<number>): Float64Array {
  const out = new Float64Array(catalog.loans.length);
  const { grid } = bank.loans;
  const { late } = grid;
  if (!late) return out;
  const perProduct = grid.tiers * grid.buckets;
  for (let i = 0; i < catalog.loans.length; i++) {
    if (held && (held[i] as number) === 0) continue;
    let behind = 0;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) behind += (late[cell * LATE_SLOTS + LATE.days90] as number) + (late[cell * LATE_SLOTS + LATE.liquidation] as number);
    out[i] = behind + titledLoans(bank.loans, i).late + (bank.loans.equipment&&catalog.loans[i]?.id==='equipment_lease'?bank.loans.equipment.late:0);
  }
  // The desks for funds, asset-based lending, warehouse lines and other banks keep their loans outside the cohorts.
  for (const desk of [grid.ndfi, grid.abl, grid.warehouse, grid.interbank]) if (desk) out[desk.product] = (out[desk.product] as number) + desk.positions.reduce((n, p) => n + (p.performing ? 0 : p.amount), 0);
  return out;
}

/** Unused commitments to lend, cents: every product's, whatever it counts as on the balance sheet. `undrawn`, where given, is what may still be drawn of each product. */
export function unusedCommitments(catalog: Catalog, bank: PlayerBank, undrawn: ArrayLike<number> = undrawnByProduct(bank.loans.grid, 0, new Float64Array(catalog.loans.length))): number {
  let total = 0;
  for (let i = 0; i < undrawn.length; i++) total += undrawn[i] as number;
  return Math.round(total);
}

/**
 * The exposures behind risk-weighted assets, from the bank's books as they stand. Take them
 * right after the month closes, before the books move again.
 */
export function riskWeightedItems(catalog: Catalog, bank: PlayerBank, deductedDta: number, timingDtaKept: number, undrawn: ArrayLike<number> = undrawnByProduct(bank.loans.grid, 0, new Float64Array(catalog.loans.length)), optOut = catalog.config.capital.aociOptOut, rates?: MarketRates, companyDebts = 0): RiskWeightedItem[] {
  const rules = catalog.config.capital;
  const closing = bank.ledger.balances;
  const leaf = (code: string) => closing[catalog.chart.leafByCode.get(code) as number] as number;
  const items: RiskWeightedItem[] = [];
  const cash = leaf(catalog.roles.cash);
  items.push({ id: 'cash', exposure: cash, weight: rules.riskWeights.cash });
  let listed = cash;
  for(const x of bank.trustPositions??[]){
    items.push({id:'trust:'+x.id+':'+x.issued,exposure:x.balance||x.rwa,weight:x.balance?x.rwa/x.balance:1,...(!x.balance?{offBalance:true}:{})});
    listed+=x.balance;
  }
  const placement=leaf(catalog.config.correspondent.asset);
  if(placement){
    items.push({id:'dueFrom',exposure:placement,weight:catalog.config.correspondent.weight});
    listed+=placement;
  }
  const loans = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, loans);
  if(bank.loans.equipment)loans[catalog.loans.findIndex(x=>x.id==='equipment_lease')]=bank.loans.equipment.investment;
  const pastDue = pastDueByProduct(catalog, bank, loans);
  const respondent=bank.loans.grid.interbank;
  if(respondent?.receivable){
    items.push({id:'interbankInterest',exposure:respondent.receivable,weight:catalog.config.correspondent.weight});
    listed+=respondent.receivable;
  }
  const { ndfi, abl } = bank.loans.grid;
  catalog.loans.forEach((p, i) => {
    // A loan is carried net of the fees taken on it and not yet earned, and with what was paid a partner for it and not yet expensed.
    const m = bank.loans.matched?.products[i];
    const ordinary = Number(loans[i]) - (m?.face ?? 0) - Number(bank.loans.deferredFees[i]) + Number(bank.loans.sales.deferredCosts[i]);
    const carried = ordinary + (m ? m.face + m.premium - m.discount : 0);
    // What is 90 days past due or no longer accruing weighs more (10 §3).
    // A binding ABL fee can precede the first draw or survive a sweep, and a large loan sold
    // leaves its kind's fees behind. Show the excess contra-asset separately. It creates no
    // negative credit exposure and never discounts the undrawn commitment, nor what is held by title.
    const committed = ndfi?.product === i || abl?.product === i, contra = Math.min(0, committed ? carried : ordinary);
    if (contra) items.push({ id: !committed ? `deferredFees:${p.id}` : ndfi?.product === i ? 'deferredCommitmentFee:ndfi' : 'deferredCommitmentFee:abl', exposure: contra, weight: 0 });
    // Each matched basis remains with its own late or current right.
    const late = Math.min(ordinary - contra, Number(pastDue[i]) - (m?.pastDue ?? 0)) + (m ? m.pastDue + m.lateBasis : 0);
    const parts=p.id==='sba_7a'?bank.loans.sba:undefined;
    const insured=parts?.reduce((v,x)=>v+x.guarantee,0)??0;
    const bad=parts?.reduce((v,x)=>v+x.liquidGuarantee+Math.round((x.guarantee-x.liquidGuarantee)*(x.nonaccrual-x.liquidating)/Math.max(1,x.held-x.liquidating)),0)??0;
    const weight=(ordinary:number,residual:number,share:number)=>!parts?.length||!p.guarantee?ordinary:share*p.guarantee.riskWeight+(1-share)*residual;
    items.push({ id: `loan:${p.id}`, exposure: carried - contra - late, weight: weight(bank.loans.grid.securedLine?.product===i&&!bank.loans.grid.securedLine.qualified?rules.riskWeights.otherAssets:Number(catalog.loanRiskWeight[i]),p.riskWeight,Math.min(1,(insured-bad)/Math.max(1,Number(loans[i])-late))) });
    if (late > 0) items.push({ id: `pastDue:${p.id}`, exposure: late, weight: weight(Number(catalog.loanPastDueWeight[i]),Math.max(p.riskWeight,rules.riskWeights.pastDue),Math.min(1,bad/late)) });
    listed += carried;
  });
  // Loans held for sale take their product's weight.
  catalog.loans.forEach((p, i) => {
    if (!catalog.loanSale[i]) return;
    const held = (bank.loans.sales.cost[i] as number) - (bank.loans.sales.writtenDown[i] as number);
    items.push({ id: `sale:${p.id}`, exposure: held, weight: catalog.loanRiskWeight[i] as number });
    listed += held;
  });
  const { ladder } = bank.securities;
  catalog.securities.forEach((c, classIndex) => {
    let cost = 0;
    for (const designation of ['afs', 'htm'] as const) {
      const l = securityLadder(classIndex, designation);
      const start = ladder.offsets[l] as number;
      // With mandatory AOCI the mark belongs to the underlying class,
      // including zero-weight Treasuries, not to miscellaneous assets.
      if (!optOut && rates && designation === 'afs') {
        cost += classMarketValue(catalog, bank.securities, rates, classIndex, designation);
        continue;
      }
      for (let i = start, end = start + (ladder.months[l] as number); i < end; i++) {
        cost += ladder.balance[i] as number;
        if (!optOut && designation === 'htm') cost += bank.securities.frozen[i] as number;
      }
    }
    items.push({ id: `security:${c.id}`, exposure: cost, weight: c.riskWeight });
    listed += cost;
  });
  const notes=leaf('1330')+(optOut?0:leaf('1335'));
  if(notes)items.push({id:'security:sub_debt_banks',exposure:notes,weight:catalog.config.instruments.riskWeight});
  listed+=notes;
  // Federal funds sold are a claim on another bank; the Home Loan Bank's stock has a weight of its own.
  const { fedFundsSold, membershipStock, activityStock } = bank.borrowings;
  items.push({ id: 'fedFundsSold', exposure: fedFundsSold, weight: catalog.config.borrowing.fedFundsSold.riskWeight });
  items.push({ id: 'homeLoanBankStock', exposure: membershipStock + activityStock, weight: catalog.config.borrowing.homeLoanBank.stockRiskWeight });
  listed += fedFundsSold + membershipStock + activityStock;
  // A member of the Federal Reserve's Reserve Bank stock weighs nothing (12 CFR 324.52(b)(1)).
  const reserveStock = leaf(catalog.roles.reserveBankStock);
  if (reserveStock > 0) items.push({ id: 'reserveBankStock', exposure: reserveStock, weight: catalog.config.charters.reserveBankStock.riskWeight });
  listed += reserveStock;
  // What a dealer owes the bank on its hedges, and the cash posted with it: claims on a bank.
  const dealer = hedgeTotals(bank.hedges).gains + bank.hedges.collateral;
  items.push({ id: 'hedges', exposure: dealer, weight: catalog.config.hedges.riskWeight });
  // Clients' bonds a dealer department has not sold, at the weight of their class.
  for(const x of bank.underwriting?.positions??[]){
    items.push({id:'underwriting:'+x.issuer,exposure:x.value,weight:riskWeight(catalog,x)});
    listed+=x.value;
  }
  // Community development: the bank's own loans and deposits, and those of its corporations, whose money stands among the other assets.
  if(bank.community){
    items.push(...bank.community.items);
    listed+=bank.community.loans+bank.community.deposits+bank.community.funds+bank.community.below;
  }
  for(const {pair,value:v} of bank.clientSwaps??[]){
    if(!v)throw Error('Missing client valuation');
    const key='swap:'+pair.ticket.loan+':';
    for(const [side,exposure,addon,weight] of [
      ['customer',v.customer-v.cva,v.addon,catalog.config.swaps.creditWeight],
      ['dealer',v.bank-v.dealerCva,v.potential,catalog.config.hedges.riskWeight],
    ] as const){
      items.push({id:key+side,exposure,weight});
      if(addon)items.push({id:key+side+':addOn',exposure:addon,weight,offBalance:true});
    }
    // Remove only actual GAAP assets from the residual bucket.
    const secured=Math.max(0,v.dealer)-v.bank+v.posted;
    if(secured)items.push({id:key+'secured',exposure:secured,weight:0});
    listed+=v.assets+v.posted;
  }
  listed += dealer;
  items.push({ id: 'deferredTaxAssets', exposure: timingDtaKept, weight: rules.riskWeights.deferredTaxAssets });
  // Off the balance sheet: what borrowers may still draw, at what it counts as on it, and what the hedges might come to be worth.
  catalog.loans.forEach((p, i) => {
    const equivalent = Math.round((undrawn[i] as number) * (catalog.loanCommitmentConversion[i] as number));
    if (equivalent > 0) items.push({ id: `commitment:${p.id}`, exposure: equivalent, weight: catalog.loanRiskWeight[i] as number, offBalance: true });
  });
  const addOn = hedgeAddOns(rules, bank.hedges);
  if (addOn > 0) items.push({ id: 'hedgeAddOn', exposure: addOn, weight: catalog.config.hedges.riskWeight, offBalance: true });
  // Everything else on the balance sheet, with loans before the allowance and securities at cost
  // when accumulated OCI is left out of capital.
  const tax = bank.tax;
  const allowance = -leaf(catalog.roles.allowance);
  const unrealized = optOut ? bank.finance.holdings.reduce((v,h)=>v+h.mark,0)+bank.securities.unrealized + bank.securities.frozenTotal : 0;
  const ociDta = optOut ? tax.dtaUnrealizedLosses : 0;
  const operating = bank.operatingCash ?? 0;
  if (operating) items.push({ id: "operatingCash", exposure: operating, weight: rules.riskWeights.cash });
  const financial = bank.financialInvestment ?? 0;
  if (financial) items.push({ id: "financialSubsidiaries", exposure: 0, weight: 0, grossInvestment: financial });
  const rights=(bank.msr??0)+(bank.trustPositions?.reduce((n,x)=>n+x.msr,0)??0);
  if(rights)items.push({id:'mortgageServicingRights',grossInvestment:rights,exposure:rights,weight:rules.riskWeights.deferredTaxAssets});
  const other = totalAssets(catalog, closing) - rights + allowance - unrealized - ociDta - deductedDta - timingDtaKept - listed - financial - operating + companyDebts;
  items.push({ id: 'otherAssets', exposure: other, weight: rules.riskWeights.otherAssets });
  return items;
}

/** Shared standardized calculation on the legal or eliminated balances. */
export function regulatoryBase(rules: CapitalConfig, common: number,
  dta: { lossCarryforward: number; timing: number }, allowance: number,
  itemsFor: (deducted: number, kept: number) => readonly RiskWeightedItem[], preferred=0, subordinated=0, limit=instruments.aggregate) {
  // Deferred tax assets, net of the valuation allowance: carryforwards come out of capital in
  // full, timing differences only above a share of CET1.
  const before = common - dta.lossCarryforward;
  const deductedTimingDta = Math.max(0, dta.timing - Math.max(0, Math.round(before * rules.deferredTaxThresholdShareOfCet1)));
  const taxDeduction = dta.lossCarryforward + deductedTimingDta;
  let items=itemsFor(taxDeduction,dta.timing-deductedTimingDta);
  // Reapply the threshold independently to gross holdings at each scope,
  // including a breach caused by a fall in capital after the purchase.
  let deductedInvestments=items.find(i=>i.id==="financialSubsidiaries")?.grossInvestment??0;
  // The bank and group each re-test the gross servicing asset. Only the
  // undeducted amount remains in the 250% bucket (same weight as timing DTA).
  const rights=items.find(i=>i.id==='mortgageServicingRights');
  if(rights){
    const gross=rights.grossInvestment??rights.exposure;
    const exposure=Math.min(gross,Math.max(0,Math.floor(before*rules.deferredTaxThresholdShareOfCet1)));
    deductedInvestments+=gross-exposure;
    items=items.map(i=>i===rights?{...i,exposure}:i);
  }
  const held=items.find(i=>i.id==='security:sub_debt_banks');
  if(held){
    const grossInvestment=held.grossInvestment??held.exposure;
    const exposure=Math.min(grossInvestment,Math.max(0,Math.floor(before*limit)));
    deductedInvestments+=grossInvestment-exposure;
    items=items.map(i=>i===held?{...i,grossInvestment,exposure}:i);
  }
  const cet1 = before - deductedTimingDta - deductedInvestments;
  const tier1 = cet1 + preferred;
  const deducted=taxDeduction+deductedInvestments;
  let riskWeightedAssets = 0;
  for (const item of items) riskWeightedAssets += item.exposure * item.weight;
  const tier2 = subordinated + Math.max(0, Math.min(allowance, Math.round(riskWeightedAssets * rules.tier2AllowanceCapShareOfRwa)));
  const totalCapital = tier1 + tier2;

  return { deductedInvestments,deductedTimingDta, cet1, tier1, deducted, items, riskWeightedAssets, tier2, totalCapital };
}

/** Builds the position from its inputs and exposures; the invariant re-runs this to check what is stored. */
export function capitalFrom(
  catalog: Catalog,
  bank: PlayerBank,
  period: number,
  inputs: CapitalInputs & { companyDebts?: CompanyDebts; cblrElected: boolean; cblrGraceQuartersUsed: number; cblrGraceHistory: number },
  dta: { lossCarryforward: number; timing: number },
  allowance: number,
  itemsFor: (deductedDta: number, timingDtaKept: number) => readonly RiskWeightedItem[],
): CapitalPosition {
  const rules = catalog.config.capital;
  const record = periodRecord(bank.ledger, period);
  const leaf = (code: string) => record.closing[catalog.chart.leafByCode.get(code) as number] as number;
  // Subtracting from zero, so that an empty account reads 0 and never −0.
  const commonStockAndSurplus = 0 - (leaf(catalog.roles.commonStock) + leaf(catalog.roles.surplus));
  const retainedEarnings = 0 - (record.closing[catalog.chart.retainedEarnings] as number);
  const accumulatedOci = 0 - (record.closing[catalog.chart.aoci] as number);
  const accumulatedOciIncluded = rules.aociOptOut && !inputs.mandatoryOci ? 0 : accumulatedOci;

  const { deductedInvestments,deductedTimingDta, cet1, tier1, deducted, items, riskWeightedAssets, tier2, totalCapital } =
    regulatoryBase(rules, commonStockAndSurplus + retainedEarnings + accumulatedOciIncluded, dta, allowance + (inputs.companyDebts?.allowance ?? 0), itemsFor,-leaf('3130'),-leaf('2240'),catalog.config.instruments.aggregate);

  let assets = 0;
  for (let p = period, n = 0; n < inputs.monthsIntoQuarter; p--, n++) assets += totalAssets(catalog, periodRecord(bank.ledger, p).closing);
  const leverageAssets = (assets + (inputs.companyDebts?.quarter ?? 0)) / inputs.monthsIntoQuarter - deducted;
  const total = totalAssets(catalog, record.closing);
  const tangibleEquity = -leaf('3130') + commonStockAndSurplus + retainedEarnings + accumulatedOci;

  const cet1Ratio = ratio(cet1, riskWeightedAssets);
  const tier1Ratio = ratio(tier1, riskWeightedAssets);
  const totalRatio = ratio(totalCapital, riskWeightedAssets);
  const leverageRatio = ratio(tier1, leverageAssets);
  const measured = measuredAssets({ totalAssets: total, ...(inputs.companyDebts ? { companyDebts: inputs.companyDebts } : {}) });
  const tangibleEquityRatio = ratio(tangibleEquity, measured);
  // With nothing at risk the risk-based ratios have no denominator; the leverage ratio decides.
  const riskBased = riskWeightedAssets > 0 ? { cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio } : { cet1: Infinity, tier1: Infinity, total: Infinity };
  const category = pcaCategory(catalog, { ...riskBased, leverage: leverageRatio, tangible: tangibleEquityRatio });

  // All in: the marks regulatory capital leaves out, after tax.
  const heldToMaturityGain = inputs.heldToMaturityGain ?? 0;
  const taxRate = inputs.taxRate ?? 0;
  const afterTax = Math.round(heldToMaturityGain * (1 - taxRate)) + 0;
  const cet1AllIn = cet1 + (accumulatedOci - accumulatedOciIncluded) + afterTax;
  const tangibleEquityAllIn = tangibleEquity + afterTax;

  // The community bank leverage ratio (10 §4.3): a bank it holds is deemed well capitalized.
  const offBalanceSheet = inputs.offBalanceSheet ?? 0;
  const cblr = cblrStatus(catalog, record.closing, { ...inputs, totalAssets: total, offBalanceSheet, leverageRatio }, inputs.cblr);
  const framework = inFramework(cblr);
  // A bank on the framework is not held to the buffer; nor is one with nothing at risk.
  const buffer = framework || !(riskWeightedAssets > 0) ? null : conservationBuffer(rules, { cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio });
  return {
    period,
    ...(inputs.mandatoryOci ? { mandatoryOci: true as const } : {}),
    monthsIntoQuarter: inputs.monthsIntoQuarter,
    monthsOpen: inputs.monthsOpen,
    cblrElected: inputs.cblrElected,
    cblrGraceQuartersUsed: inputs.cblrGraceQuartersUsed,
    cblrGraceHistory: inputs.cblrGraceHistory,
    offBalanceSheet,
    directive: inputs.directive === true,
    commonStockAndSurplus,
    retainedEarnings,
    accumulatedOci,
    accumulatedOciIncluded,
    deductedLossCarryforwardDta: dta.lossCarryforward,
    deductedTimingDta,
    ...(deductedInvestments?{deductedInvestments}:{}),
    cet1,
    tier1,
    tier2,
    totalCapital,
    items,
    riskWeightedAssets,
    totalAssets: total,
    leverageAssets,
    ...(inputs.companyDebts ? { companyDebts: inputs.companyDebts } : {}),
    tangibleEquity,
    cet1Ratio,
    tier1Ratio,
    totalRatio,
    leverageRatio,
    tangibleEquityRatio,
    // A bank on the framework is deemed well capitalized, whatever its risk-based ratios; one under a capital directive is at best adequately capitalized.
    category: atBest(framework && category !== 'criticallyUndercapitalized' ? 'wellCapitalized' : category, inputs.directive === true),
    cblr,
    wellCapitalized: category !== 'criticallyUndercapitalized' && (framework || category === 'wellCapitalized') && inputs.directive !== true,
    buffer,
    maxPayoutShare: maxPayoutShare(rules, buffer),
    deNovoLeverageShortfall: inputs.monthsOpen < rules.deNovo.months && leverageRatio < rules.deNovo.minLeverage,
    heldToMaturityGain,
    taxRate,
    cet1AllIn,
    cet1AllInRatio: ratio(cet1AllIn, riskWeightedAssets),
    tangibleEquityAllIn,
    tangibleEquityAllInRatio: ratio(tangibleEquityAllIn, measured + afterTax),
  };
}

/** What a stored position was measured from, kept so it can be recomputed. */
export interface CapitalBasis {
  readonly dta: { readonly lossCarryforward: number; readonly timing: number };
  /** On what the bank itself holds, cents. */
  readonly allowance: number;
  /** Unrealized securities gains and their deferred tax, left out of exposures when accumulated OCI is left out of capital. */
  readonly excludedFromAssets: number;
}

/** Deferred tax assets net of the return-specific valuation allowances. Losses and credits carried forward are one deduction (10 §2). */
function netDta(bank: PlayerBank, optOut: boolean): { lossCarryforward: number; timing: number } {
  const { tax } = bank;
  return { lossCarryforward: tax.recognizedLoss + (tax.credits?.support ?? 0), timing: tax.recognizedTiming + (optOut ? 0 : tax.dtaUnrealizedLosses) };
}

function allowanceOf(bank: PlayerBank): number {
  let total = (bank.trustPositions?.reduce((n,x)=>n+x.acl,0)??0)+(bank.loans.equipment?.acl??0)+(bank.community?.allowance??0);
  for (let i = 0; i < bank.loans.allowance.length; i++) total += bank.loans.allowance[i] as number;
  return total;
}

/** What the companies the bank owns owed at the close of `period`, and over the last `months` closes. A close still being tried out takes the last one's. */
function debtsFor(bank: PlayerBank, period: number, months: number): CompanyDebts | undefined {
  const { companyDebts } = bank;
  if (!companyDebts) return undefined;
  const at = (p: number) => companyDebts.owed[Math.max(0, companyDebts.through - p)] ?? 0;
  let quarter = 0;
  for (let k = 0; k < months; k++) quarter += at(period - k);
  return at(period) || quarter || companyDebts.allowance ? { owed: at(period), quarter, ...(companyDebts.allowance ? { allowance: companyDebts.allowance } : {}) } : undefined;
}

/** Measures capital for the month just closed and stores it on the bank. Call right after the close. */
export function measureCapital(catalog: Catalog, bank: PlayerBank, period: number, inputs: CapitalInputs): CapitalPosition {
  // What borrowers may still draw, reckoned once: the framework's test reads it, and what is off the balance sheet.
  const undrawn = undrawnByProduct(bank.loans.grid, 0, new Float64Array(catalog.loans.length));
  const optOut = catalog.config.capital.aociOptOut && !inputs.mandatoryOci;
  const dta = netDta(bank, optOut);
  const companyDebts = debtsFor(bank, period, inputs.monthsIntoQuarter);
  const position = capitalFrom(
    catalog,
    bank,
    period,
    { ...inputs, ...(companyDebts ? { companyDebts } : {}), ...(bank.capital ? { cblr: bank.capital.cblr } : {}), offBalanceSheet: inputs.offBalanceSheet ?? unusedCommitments(catalog, bank, undrawn) + (bank.community ? bank.community.unfunded + bank.community.promisedBelow : 0), cblrElected: bank.cblrElected, cblrGraceQuartersUsed: bank.cblrGraceQuartersUsed, cblrGraceHistory: bank.cblrGraceHistory },
    dta,
    allowanceOf(bank),
    (deducted, kept) => riskWeightedItems(catalog, bank, deducted, kept, undrawn, optOut, inputs.rates, (companyDebts?.owed ?? 0) + (companyDebts?.allowance ?? 0)),
  );
  // A quarter spent in the grace range counts against the grace period and the window; a quarter back above the line ends the run of them.
  if (inputs.monthsIntoQuarter === MONTHS_PER_QUARTER) {
    const window = (1 << catalog.config.capital.cblr.windowQuarters) - 1;
    const grace = position.cblr === 'grace';
    bank.cblrGraceHistory = ((bank.cblrGraceHistory << 1) | (grace ? 1 : 0)) & window;
    if (grace) bank.cblrGraceQuartersUsed += 1;
    else if (position.cblr === 'qualifying') bank.cblrGraceQuartersUsed = 0;
  }
  bank.capital = position;
  bank.capitalBasis = { dta, allowance: allowanceOf(bank), excludedFromAssets: optOut ? bank.finance.holdings.reduce((v,h)=>v+h.mark,0)+bank.securities.unrealized + bank.securities.frozenTotal + bank.tax.dtaUnrealizedLosses : 0 };
  return position;
}

/** Messages for every stored capital figure that does not follow from its components. */
export function checkCapital(catalog: Catalog, bank: PlayerBank): string[] {
  const stored = bank.capital;
  const basis = bank.capitalBasis;
  if (!stored || !basis) return [];
  const again = capitalFrom(catalog, bank, stored.period, stored, basis.dta, basis.allowance, () => stored.items);
  const failures: string[] = [];
  for (const key of Object.keys(again) as (keyof CapitalPosition)[]) {
    if (key === 'items') continue;
    if (again[key] !== stored[key]) failures.push(`${bank.name}: stored ${key} ${String(stored[key])} does not reconcile with ${String(again[key])} from its components`);
  }
  const debts = debtsFor(bank, stored.period, stored.monthsIntoQuarter);
  if (debts?.owed !== stored.companyDebts?.owed || debts?.quarter !== stored.companyDebts?.quarter || debts?.allowance !== stored.companyDebts?.allowance) failures.push(`${bank.name}: what its own companies owe is not in its capital ratios as it stands in their books`);
  let exposures = 0;
  for (const item of stored.items) if (!item.offBalance) exposures += item.exposure;
  const expected = stored.totalAssets + basis.allowance - basis.excludedFromAssets - stored.deductedLossCarryforwardDta - stored.deductedTimingDta - (stored.deductedInvestments??0) + (stored.companyDebts?.owed ?? 0) + (stored.companyDebts?.allowance ?? 0);
  if (exposures !== expected) failures.push(`${bank.name}: risk-weighted exposures add to ${exposures} cents, but the balance sheet gives ${expected}`);
  return failures;
}
