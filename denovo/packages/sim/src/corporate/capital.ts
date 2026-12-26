/** HC-R. The parent owns the common equity. Only external claims survive. */
import { itemPart } from '../businesses/community-book';
import { groupConfig } from '@denovo/config';
import { conservationBuffer, regulatoryBase, type CapitalBasis, type CapitalPosition, type CapitalTarget } from '../bank/capital';
import { periodRecord, type Ledger } from '../accounting/ledger';
import { totalAssets } from '../bank/measures';
import { createCalendar, MONTHS_PER_YEAR } from '../core/time';
import { monthIndex } from '../core/ids';
import type { Catalog } from '../bank/catalog';
import { BASIS_QUARTERS, coveredBits, hasBit } from '../bank/thresholds';
import type { groupStatements } from './books';

const r = groupConfig.supervision;
export type Books = ReturnType<typeof groupStatements>;
export type Targets = Record<CapitalTarget, number>;
export type Category = 'I' | 'II' | 'III' | 'IV' | null;

export function sizeRules(catalog: Catalog, december: number, quarters: readonly number[], wholesale: number, bucket = 0) {
  // Measurements in cents. A designation requires a supplied supervisory bucket,
  // never a guess from asset size, brand or rank.
  const bits = coveredBits(catalog.thresholds, quarters.map(a => a / 100), quarters.length, december / 100);
  const over = (id: string) => {
    const i = catalog.thresholds.findIndex(t => t.id === id);
    if (i < 0) throw new Error('Missing size threshold ' + id);
    return hasBit(bits,i);
  };
  const surcharge = bucket === 0 ? 0 : r.surcharges[bucket-1];
  if (surcharge === undefined || !Number.isInteger(bucket)) throw new Error('Invalid systemic designation');
  const high = wholesale >= r.highWholesale * 100;
  const category: Category = bucket ? 'I' : over('categoryTwo') ? 'II' :
    over('categoryThree') || (over('categoryFour') && high) ? 'III' : over('categoryFour') ? 'IV' : null;
  const liquidityFloor = category === null ? null : category === 'IV' ?
    (wholesale >= r.shortWholesale * 100 ? r.reducedIV : null) : category === 'III' && !high ? r.reducedIII : 1;
  return { small: !category && !over('midsize'), large: over('large'), resolutionPlan: over('resolutionPlan'),
    category, surcharge, liquidityFloor, stressInterval: category ? r.stressMonths * (category === 'IV' ? 2 : 1) : null };
}

export interface Window {
  december: number;
  quarters: number[];
  short: number[];
}

export function predecessorWindow(catalog: Catalog, ledger: Ledger, month: number): Window {
  const calendar = createCalendar(catalog.config.game.startDate);
  const quarters: number[] = [];
  let december = 0;
  for (let m = month-1; m >= Math.max(0,month-MONTHS_PER_YEAR); m--) {
    if (!calendar.isQuarterEnd(monthIndex(m))) continue;
    const assets = totalAssets(catalog,periodRecord(ledger,m).closing);
    quarters.push(assets);
    if (calendar.isYearEnd(monthIndex(m))) december = assets;
  }
  return { quarters, december: december || totalAssets(catalog,periodRecord(ledger,month-1).closing), short: [] };
}

export function nextWindow(previous: Window, assets: number, wholesale: number, quarterEnd: boolean, yearEnd: boolean): Window {
  const append = (rows: number[], value: number) => quarterEnd ? [value, ...rows].slice(0, BASIS_QUARTERS) : rows;
  return { december: yearEnd ? assets : previous.december, quarters: append(previous.quarters, assets), short: append(previous.short, wholesale) };
}

export function requirements(catalog: Catalog, window: Window) {
  const average = window.short.reduce((v,n) => v+n, 0) / Math.max(1,window.short.length);
  return sizeRules(catalog, window.december, window.quarters, average);
}

/**
 * The capital the states require of the group's insurers covers policyholders and nobody else, so the
 * group does not count it (the owner, 23 December 2026: 9.29). Half comes out of Tier 1, all of it common
 * equity, and half out of Tier 2; what Tier 2 cannot give comes out of Tier 1. An odd cent is Tier 1's.
 */
export function insuranceDeduction(required: number, tier2: number) {
  const second = Math.max(0, Math.min(Math.floor(required / 2), tier2));
  return { required, tier1: required - second, tier2: second };
}

export function consolidatedCapital(catalog: Catalog, books: Books, bank: CapitalPosition, basis: CapitalBasis,
  parentDta: CapitalBasis['dta'], averageAssets: number, targets: Targets) {
  const rules = catalog.config.capital;
  const { consolidated: group, advance } = books;
  // An insurer's bonds are treated as the bank's own are: marks on them count only where the bank's do.
  const optOut = rules.aociOptOut && !bank.mandatoryOci, bonds = books.bonds, unsettled = optOut ? bonds?.oci ?? 0 : 0, unmarked = optOut ? bonds?.marks ?? 0 : 0;
  const insured = (bonds?.items ?? []).map(({ value, ...x }) => optOut ? x : { ...x, exposure: value });
  const common = group.equity - (books.preferred??0) - bank.accumulatedOci + bank.accumulatedOciIncluded - unsettled;
  const dta = { lossCarryforward: basis.dta.lossCarryforward + parentDta.lossCarryforward, timing: basis.dta.timing + parentDta.timing };
  const cash = group.cash - books.bank.cash - (bank.items.find(i => i.id === "operatingCash")?.exposure ?? 0);
  const financial = bank.items.find(i => i.id === "financialSubsidiaries")?.grossInvestment ?? 0;
  // What the bank's own companies owe is in the difference of the balance sheets already: what the bank's other assets add for it comes off (`businesses/books.ts`, `companyDebts`).
  const other = financial + group.assets - bank.totalAssets - cash - parentDta.lossCarryforward - parentDta.timing - (bank.companyDebts?.owed ?? 0) - (bank.companyDebts?.allowance ?? 0);
  // A dealer subsidiary's unsold bonds, and an insurer's, come out of the other assets, where the difference of the balance sheets puts them.
  const unsold = [...(books.underwriting ?? []), ...insured, ...(books.community ?? [])], held = unsold.reduce((n, x) => n + ('offBalance' in x && x.offBalance ? 0 : x.exposure), 0) + unmarked;
  // The companies' allowance joins the bank's in Tier 2, and their loans are weighed before it, as the bank's are.
  const below = books.allowance ?? 0, allowance = basis.allowance + below;
  const base = regulatoryBase(rules, common, dta, allowance, (_, kept) => [...bank.items.filter(item => item.id !== "financialSubsidiaries").map(item => {
    if (item.id === 'deferredTaxAssets') return { ...item, exposure: kept };
    if (item.id === 'cash') return { ...item, exposure: item.exposure + cash };
    // The bank carried affiliate advances in other assets. The external balance
    // delta already removes the whole receivable on consolidation.
    if (item.id === 'otherAssets') return { ...item, exposure: item.exposure + other + below - held };
    return item;
  }), ...unsold],books.preferred,books.subordinated,catalog.config.instruments.aggregate);
  const { items, riskWeightedAssets: rwa, deducted, deductedTimingDta } = base;
  const insurance = insuranceDeduction(books.insurance ?? 0, base.tier2);
  const cet1 = base.cet1 - insurance.tier1, tier1 = base.tier1 - insurance.tier1, tier2 = base.tier2 - insurance.tier2, totalCapital = tier1 + tier2;
  // The insurers' own assets stay in the exposures and are weighed like any others. What leaves Tier 1 leaves the leverage ratio's assets too.
  const leverageAssets = averageAssets - deducted - insurance.tier1;
  const exposures = items.reduce((sum,i) => sum + (i.offBalance ? 0 : i.exposure),0);
  if (exposures !== group.assets + allowance - basis.excludedFromAssets - unmarked - deducted ||
      group.equity !== books.parent.equity+(books.bankPreferred??0) || advance < 0) throw new Error('HC-R does not reconcile');
  const cet1Ratio = rwa > 0 ? cet1 / rwa : null;
  const tier1Ratio = rwa > 0 ? tier1 / rwa : null;
  const totalRatio = rwa > 0 ? totalCapital / rwa : null;
  const leverageRatio = leverageAssets > 0 ? tier1 / leverageAssets : 0;
  const buffer = cet1Ratio === null || tier1Ratio === null || totalRatio === null ? null :
    conservationBuffer(rules,{ cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio });
  const minimum = rules.pca.find(row => row.category === 'adequatelyCapitalized');
  if (!minimum?.leverage) throw new Error('Missing minimum leverage');
  const missed = (Object.keys(targets) as CapitalTarget[]).filter(id =>
    (id === 'leverage' ? leverageRatio : id === 'cet1' ? cet1Ratio ?? Infinity : totalRatio ?? Infinity) < targets[id]);
  return { period: bank.period, totalAssets: group.assets, tangibleEquity: group.equity,
    tangibleEquityRatio: group.assets > 0 ? group.equity / group.assets : null, common, accumulatedOciIncluded: bank.accumulatedOciIncluded,
    deductedLossCarryforwardDta: dta.lossCarryforward, deductedTimingDta, ...(base.deductedInvestments?{deductedInvestments:base.deductedInvestments}:{}), ...(insurance.required?{insurance}:{}), ...(unsettled?{subsidiaryOci:unsettled}:{}), allowance,
    cet1, tier1, tier2, totalCapital, items, riskWeightedAssets: rwa, leverageAssets, cet1Ratio, tier1Ratio, totalRatio, leverageRatio,
    buffer, minimumMet: (buffer === null || buffer >= 0) && leverageRatio >= minimum.leverage, targets, missed };
}
type Capital = ReturnType<typeof consolidatedCapital>;
interface Stress { month: number; next: number; losses: number; trough: number | null; scb: number }

/** Scale the cutoffs, never the observation. Normalize only calculated
 * thresholds so 75% of a 5.3% requirement is exactly the quoted 3.975%. */
export function groupPayout(catalog: Catalog, buffer: number, required: number) {
  const rules = catalog.config.capital.buffer;
  for (const row of rules.payout) {
    const threshold = Number((required * row.above / rules.conservation).toPrecision(14));
    if (buffer > threshold) return row.share;
  }
  return rules.lowestShare;
}

/** Deterministic adverse capital plan. No future dividends, new instruments,
 * tax benefit on stress losses or replenishment assumed. */
export function capitalPlan(catalog: Catalog, size: ReturnType<typeof sizeRules>, capital: Capital, prior: Stress | null) {
  const rules = catalog.config.capital;
  const floor = rules.buffer.conservation;
  const interval = size.stressInterval;
  let stress = interval ? prior : null;
  if (interval && (!stress || capital.period >= stress.next || stress.next - stress.month !== interval)) {
    const rwa = capital.riskWeightedAssets;
    const late = capital.items.reduce((v,i) => v + (i.id.startsWith('pastDue:') || itemPart(i.id) === 'late' ? i.exposure : 0),0);
    const losses = Math.round(rwa * r.stressLoss + late * r.stressLate);
    const trough = rwa > 0 ? (capital.cet1 - losses) / (rwa * (1 + r.stressRwaGrowth)) : null;
    const decline = (capital.cet1Ratio ?? 0) - (trough ?? 0);
    stress = { month: capital.period, next: capital.period + interval, losses, trough,
      scb: Math.max(floor, Math.round(decline * 1000) / 1000) };
  }
  const required = size.small ? null : (stress?.scb ?? floor) + size.surcharge;
  const payout = required === null || capital.buffer === null ? null :
    groupPayout(catalog,capital.buffer,required);
  const total = rules.pca.find(row => row.category === 'wellCapitalized')?.total;
  const tier1 = rules.pca.find(row => row.category === 'adequatelyCapitalized')?.tier1;
  if (!total || !tier1) throw new Error('Missing holding company standards');
  const wellCapitalized = size.small || (capital.minimumMet && (capital.totalRatio ?? Infinity) >= total &&
    (capital.tier1Ratio ?? Infinity) >= tier1);
  return { stress, required, payout, wellCapitalized, deficient: !size.small && !capital.minimumMet,
    bufferShort: required !== null && capital.buffer !== null && capital.buffer < required,
    nonObjection: interval !== null };
}

/** Small BHC Policy Statement milestones measured from the first outstanding borrowing. */
export function debtGuidance(books: Books, small: boolean, month: number, prior: number | null) {
  const { equity } = books.parent;
  const debt = books.debt + books.advance;
  const since = debt > 0 ? prior ?? month : null;
  const reduceBy = since === null ? null : since + r.reduceMonths;
  const retireBy = since === null ? null : since + r.retireMonths;
  const excessive = small && (equity <= 0 || debt > equity * groupConfig.debtToEquity);
  const late = small && ((reduceBy !== null && month >= reduceBy && debt > equity * r.reduceRatio) ||
    (retireBy !== null && month >= retireBy));
  return { since, reduceBy, retireBy, excessive, late, debt, doubleLeverage: books.doubleLeverage,
    debtToEquity: equity > 0 ? debt / equity : null, headroom: small ? Math.max(0,Math.floor(equity * groupConfig.debtToEquity) - debt) : null };
}
