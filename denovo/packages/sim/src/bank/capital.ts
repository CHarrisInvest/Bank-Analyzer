/**
 * Regulatory capital at a month end (10_capital_and_regulation.md §2-§5): capital components,
 * risk-weighted assets, the four ratios, the prompt corrective action category, the community
 * bank leverage ratio framework and the de novo leverage condition.
 */
import type { PcaCategory } from '@denovo/config';
import { periodRecord } from '../accounting/ledger';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { PlayerBank } from './bank';
import { securityLadder, type Catalog } from './catalog';
import { hedgeTotals } from './hedges';
import { loanBalances } from './loan-book';
import { totalAssets } from './measures';

export interface RiskWeightedItem {
  readonly id: string;
  /** Exposure, cents. */
  readonly exposure: number;
  readonly weight: number;
}

export type CblrStatus = 'notElected' | 'qualifying' | 'grace' | 'notQualifying';

export interface CapitalPosition {
  /** The closed month this describes. */
  readonly period: number;
  /** Inputs carried so the position can be recomputed. */
  readonly monthsIntoQuarter: number;
  readonly monthsOpen: number;
  readonly cblrElected: boolean;
  readonly cblrGraceQuartersUsed: number;
  /** Components, cents. */
  readonly commonStockAndSurplus: number;
  readonly retainedEarnings: number;
  readonly accumulatedOci: number;
  readonly accumulatedOciIncluded: number;
  readonly deductedLossCarryforwardDta: number;
  readonly deductedTimingDta: number;
  readonly cet1: number;
  readonly tier1: number;
  readonly tier2: number;
  readonly totalCapital: number;
  readonly items: readonly RiskWeightedItem[];
  readonly riskWeightedAssets: number;
  readonly totalAssets: number;
  /** Average assets of the quarter so far, less amounts deducted from Tier 1. */
  readonly leverageAssets: number;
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

export interface CapitalInputs {
  /** 1, 2 or 3: how many months of the quarter have closed, this one included. */
  readonly monthsIntoQuarter: number;
  readonly monthsOpen: number;
  /** What the securities held to maturity would fetch over what they are carried at, cents, and the tax rate a gain or loss on them would meet: nothing where left out. */
  readonly heldToMaturityGain?: number;
  readonly taxRate?: number;
}

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);

function pcaCategory(catalog: Catalog, r: { cet1: number; tier1: number; total: number; leverage: number; tangible: number }): PcaCategory {
  const rules = catalog.config.capital;
  if (r.tangible <= rules.criticallyUndercapitalizedTangibleEquityRatio) return 'criticallyUndercapitalized';
  for (const row of rules.pca) {
    if (r.cet1 >= (row.cet1 ?? -Infinity) && r.tier1 >= (row.tier1 ?? -Infinity) && r.total >= (row.total ?? -Infinity) && r.leverage >= (row.leverage ?? -Infinity)) return row.category;
  }
  return (rules.pca[rules.pca.length - 1] as (typeof rules.pca)[number]).category;
}

/**
 * The exposures behind risk-weighted assets, from the bank's books as they stand. Take them
 * right after the month closes, before the books move again.
 */
export function riskWeightedItems(catalog: Catalog, bank: PlayerBank, deductedDta: number, timingDtaKept: number): RiskWeightedItem[] {
  const rules = catalog.config.capital;
  const closing = bank.ledger.balances;
  const leaf = (code: string) => closing[catalog.chart.leafByCode.get(code) as number] as number;
  const items: RiskWeightedItem[] = [];
  const cash = leaf(catalog.roles.cash);
  items.push({ id: 'cash', exposure: cash, weight: rules.riskWeights.cash });
  let listed = cash;
  const loans = new Float64Array(catalog.loans.length);
  loanBalances(bank.loans, loans);
  catalog.loans.forEach((p, i) => {
    // A loan is carried net of the fees taken on it and not yet earned, and with what was paid a partner for it and not yet expensed.
    const carried = (loans[i] as number) - (bank.loans.deferredFees[i] as number) + (bank.loans.sales.deferredCosts[i] as number);
    items.push({ id: `loan:${p.id}`, exposure: carried, weight: catalog.loanRiskWeight[i] as number });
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
      for (let i = start, end = start + (ladder.months[l] as number); i < end; i++) cost += ladder.balance[i] as number;
    }
    items.push({ id: `security:${c.id}`, exposure: cost, weight: c.riskWeight });
    listed += cost;
  });
  // Federal funds sold are a claim on another bank; the Home Loan Bank's stock has a weight of its own.
  const { fedFundsSold, membershipStock, activityStock } = bank.borrowings;
  items.push({ id: 'fedFundsSold', exposure: fedFundsSold, weight: catalog.config.borrowing.fedFundsSold.riskWeight });
  items.push({ id: 'homeLoanBankStock', exposure: membershipStock + activityStock, weight: catalog.config.borrowing.homeLoanBank.stockRiskWeight });
  listed += fedFundsSold + membershipStock + activityStock;
  // What a dealer owes the bank on its hedges, and the cash posted with it: claims on a bank.
  const dealer = hedgeTotals(bank.hedges).gains + bank.hedges.collateral;
  items.push({ id: 'hedges', exposure: dealer, weight: catalog.config.hedges.riskWeight });
  listed += dealer;
  items.push({ id: 'deferredTaxAssets', exposure: timingDtaKept, weight: rules.riskWeights.deferredTaxAssets });
  // Everything else on the balance sheet, with loans before the allowance and securities at cost
  // when accumulated OCI is left out of capital.
  const tax = bank.tax;
  const allowance = -leaf(catalog.roles.allowance);
  const unrealized = rules.aociOptOut ? bank.securities.unrealized + bank.securities.frozenTotal : 0;
  const ociDta = rules.aociOptOut ? tax.dtaUnrealizedLosses : 0;
  const other = totalAssets(catalog, closing) + allowance - unrealized - ociDta - deductedDta - timingDtaKept - listed;
  items.push({ id: 'otherAssets', exposure: other, weight: rules.riskWeights.otherAssets });
  return items;
}

/** Builds the position from its inputs and exposures; the invariant re-runs this to check what is stored. */
export function capitalFrom(
  catalog: Catalog,
  bank: PlayerBank,
  period: number,
  inputs: CapitalInputs & { cblrElected: boolean; cblrGraceQuartersUsed: number },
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
  const accumulatedOciIncluded = rules.aociOptOut ? 0 : accumulatedOci;

  // Deferred tax assets, net of the valuation allowance: carryforwards come out of capital in
  // full, timing differences only above a share of CET1.
  const before = commonStockAndSurplus + retainedEarnings + accumulatedOciIncluded - dta.lossCarryforward;
  const deductedTimingDta = Math.max(0, dta.timing - Math.max(0, Math.round(before * rules.deferredTaxThresholdShareOfCet1)));
  const cet1 = before - deductedTimingDta;
  const tier1 = cet1;
  const deducted = dta.lossCarryforward + deductedTimingDta;
  const items = itemsFor(deducted, dta.timing - deductedTimingDta);
  let riskWeightedAssets = 0;
  for (const item of items) riskWeightedAssets += item.exposure * item.weight;
  const tier2 = Math.max(0, Math.min(allowance, Math.round(riskWeightedAssets * rules.tier2AllowanceCapShareOfRwa)));
  const totalCapital = tier1 + tier2;

  let assets = 0;
  for (let p = period, n = 0; n < inputs.monthsIntoQuarter; p--, n++) assets += totalAssets(catalog, periodRecord(bank.ledger, p).closing);
  const leverageAssets = assets / inputs.monthsIntoQuarter - deducted;
  const total = totalAssets(catalog, record.closing);
  const tangibleEquity = commonStockAndSurplus + retainedEarnings + accumulatedOci;

  const cet1Ratio = ratio(cet1, riskWeightedAssets);
  const tier1Ratio = ratio(tier1, riskWeightedAssets);
  const totalRatio = ratio(totalCapital, riskWeightedAssets);
  const leverageRatio = ratio(tier1, leverageAssets);
  const tangibleEquityRatio = ratio(tangibleEquity, total);
  // With nothing at risk the risk-based ratios have no denominator; the leverage ratio decides.
  const riskBased = riskWeightedAssets > 0 ? { cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio } : { cet1: Infinity, tier1: Infinity, total: Infinity };
  const category = pcaCategory(catalog, { ...riskBased, leverage: leverageRatio, tangible: tangibleEquityRatio });

  // All in: the marks regulatory capital leaves out, after tax.
  const heldToMaturityGain = inputs.heldToMaturityGain ?? 0;
  const taxRate = inputs.taxRate ?? 0;
  const afterTax = Math.round(heldToMaturityGain * (1 - taxRate)) + 0;
  const cet1AllIn = cet1 + (accumulatedOci - accumulatedOciIncluded) + afterTax;
  const tangibleEquityAllIn = tangibleEquity + afterTax;

  let cblr: CblrStatus = 'notElected';
  if (inputs.cblrElected) {
    const small = total < rules.cblr.maxTotalAssets * 100;
    if (small && leverageRatio > rules.cblr.minLeverage) cblr = 'qualifying';
    else if (small && leverageRatio > rules.cblr.graceMinLeverage && inputs.cblrGraceQuartersUsed < rules.cblr.graceQuarters) cblr = 'grace';
    else cblr = 'notQualifying';
  }
  return {
    period,
    monthsIntoQuarter: inputs.monthsIntoQuarter,
    monthsOpen: inputs.monthsOpen,
    cblrElected: inputs.cblrElected,
    cblrGraceQuartersUsed: inputs.cblrGraceQuartersUsed,
    commonStockAndSurplus,
    retainedEarnings,
    accumulatedOci,
    accumulatedOciIncluded,
    deductedLossCarryforwardDta: dta.lossCarryforward,
    deductedTimingDta,
    cet1,
    tier1,
    tier2,
    totalCapital,
    items,
    riskWeightedAssets,
    totalAssets: total,
    leverageAssets,
    tangibleEquity,
    cet1Ratio,
    tier1Ratio,
    totalRatio,
    leverageRatio,
    tangibleEquityRatio,
    category,
    cblr,
    wellCapitalized: cblr === 'qualifying' || cblr === 'grace' || category === 'wellCapitalized',
    deNovoLeverageShortfall: inputs.monthsOpen < rules.deNovo.months && leverageRatio < rules.deNovo.minLeverage,
    heldToMaturityGain,
    taxRate,
    cet1AllIn,
    cet1AllInRatio: ratio(cet1AllIn, riskWeightedAssets),
    tangibleEquityAllIn,
    tangibleEquityAllInRatio: ratio(tangibleEquityAllIn, total + afterTax),
  };
}

/** What a stored position was measured from, kept so it can be recomputed. */
export interface CapitalBasis {
  readonly dta: { readonly lossCarryforward: number; readonly timing: number };
  readonly allowance: number;
  /** Unrealized securities gains and their deferred tax, left out of exposures when accumulated OCI is left out of capital. */
  readonly excludedFromAssets: number;
}

/** Deferred tax assets net of the valuation allowance, which is all or nothing. */
function netDta(bank: PlayerBank): { lossCarryforward: number; timing: number } {
  const { tax } = bank;
  return tax.valuationAllowanceInPlace ? { lossCarryforward: 0, timing: 0 } : { lossCarryforward: tax.dtaLossCarryforward, timing: tax.dtaTimingDifferences };
}

function allowanceOf(bank: PlayerBank): number {
  let total = 0;
  for (let i = 0; i < bank.loans.allowance.length; i++) total += bank.loans.allowance[i] as number;
  return total;
}

/** Measures capital for the month just closed and stores it on the bank. Call right after the close. */
export function measureCapital(catalog: Catalog, bank: PlayerBank, period: number, inputs: CapitalInputs): CapitalPosition {
  const position = capitalFrom(catalog, bank, period, { ...inputs, cblrElected: bank.cblrElected, cblrGraceQuartersUsed: bank.cblrGraceQuartersUsed }, netDta(bank), allowanceOf(bank), (deducted, kept) =>
    riskWeightedItems(catalog, bank, deducted, kept),
  );
  // A quarter spent in the grace range counts against the grace period; a quarter back above the line resets it.
  if (inputs.monthsIntoQuarter === MONTHS_PER_QUARTER) {
    if (position.cblr === 'grace') bank.cblrGraceQuartersUsed += 1;
    else if (position.cblr === 'qualifying') bank.cblrGraceQuartersUsed = 0;
  }
  bank.capital = position;
  const optOut = catalog.config.capital.aociOptOut;
  bank.capitalBasis = { dta: netDta(bank), allowance: allowanceOf(bank), excludedFromAssets: optOut ? bank.securities.unrealized + bank.securities.frozenTotal + bank.tax.dtaUnrealizedLosses : 0 };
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
  let exposures = 0;
  for (const item of stored.items) exposures += item.exposure;
  const expected = stored.totalAssets + basis.allowance - basis.excludedFromAssets - stored.deductedLossCarryforwardDta - stored.deductedTimingDta;
  if (exposures !== expected) failures.push(`${bank.name}: risk-weighted exposures add to ${exposures} cents, but the balance sheet gives ${expected}`);
  return failures;
}
