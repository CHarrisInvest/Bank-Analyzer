/**
 * Bank side of the deposit adjustment (02_data_pipeline.md §4.2-§4.4): classify each bank's
 * deposit model, cap each office at what it can plausibly hold for local customers, and send the
 * rest to where the customers are. Every bank's total is unchanged.
 */
import type { DepositChannel, DepositModel } from '@denovo/data-schema';
import type { DepositsConfig } from './config';
import { quantile } from './potential';

export interface BankFacts {
  id: number;
  offices: number;
  /** Dollars. */
  deposits: number;
  specGroup: number;
  industrial: boolean;
  /** Real names, read at build time only. */
  realName: string;
  hcRealName: string;
}

/** The office table, one entry per BranchId. */
export interface OfficeColumns {
  inst: ArrayLike<number>;
  county: ArrayLike<number>;
  serviceType: ArrayLike<number>;
  main: ArrayLike<number>;
  /** Dollars. */
  deposits: ArrayLike<number>;
}

export interface Classification {
  model: DepositModel;
  /** The rule that decided it. */
  rule: string;
}

export function classifyBanks(
  banks: readonly BankFacts[],
  offices: OfficeColumns,
  rules: DepositsConfig['classification'],
  overrides: ReadonlyMap<number, DepositModel>,
): Classification[] {
  const cyber = new Map<number, number>();
  for (let b = 0; b < offices.inst.length; b += 1) {
    if (offices.serviceType[b] === rules.cyberServiceType) cyber.set(offices.inst[b] ?? -1, (cyber.get(offices.inst[b] ?? -1) ?? 0) + 1);
  }
  return banks.map((bank): Classification => {
    const override = overrides.get(bank.id);
    if (override) return { model: override, rule: 'override file' };
    const names = ` ${bank.realName.toUpperCase()} | ${bank.hcRealName.toUpperCase()} `;
    for (const entry of rules.nameKeywords) {
      if (entry.model === 'brokerage_sweep' && bank.offices > rules.brokerageMaxOffices) continue;
      const hit = entry.keywords.find((keyword) => names.includes(keyword.toUpperCase()));
      if (hit) return { model: entry.model, rule: `name contains "${hit.trim()}"` };
    }
    if ((cyber.get(bank.id) ?? 0) / bank.offices >= rules.digitalMinCyberShare) {
      return { model: 'digital_national', rule: 'most offices are internet offices' };
    }
    if (bank.offices <= rules.custodialMaxOffices && bank.deposits >= rules.custodialMinDeposits && rules.custodialSpecGroups.includes(bank.specGroup)) {
      return { model: 'custodial_trust', rule: 'few offices, very large, international or unclassified lender' };
    }
    if (bank.specGroup === rules.cardSpecGroup) return { model: 'card_bank', rule: 'credit card specialist' };
    if (bank.industrial && bank.offices <= rules.industrialMaxOffices) return { model: 'ilc_or_captive', rule: 'industrial bank' };
    if (bank.offices <= rules.digitalMaxOffices && bank.deposits / bank.offices >= rules.digitalMinDepositsPerOffice) {
      return { model: 'digital_national', rule: 'very large deposits per office' };
    }
    if (bank.deposits >= rules.moneyCenterMinDeposits) return { model: 'money_center_wholesale', rule: 'largest banks' };
    return { model: 'branch_retail', rule: 'default' };
  });
}

export const CHANNEL_OF: Record<Exclude<DepositModel, 'branch_retail'>, DepositChannel> = {
  money_center_wholesale: 'corporate',
  digital_national: 'digital',
  card_bank: 'digital',
  ilc_or_captive: 'digital',
  brokerage_sweep: 'custodial',
  custodial_trust: 'custodial',
};

export interface Pool {
  inst: number;
  channel: DepositChannel;
  amount: number;
  /** State indices, sorted; null = national. */
  states: number[] | null;
}

export interface ReallocationInputs {
  models: readonly DepositModel[];
  offices: OfficeColumns;
  /** By county index. */
  potential: ArrayLike<number>;
  population: ArrayLike<number>;
  countyState: ArrayLike<number>;
  /** County weights of each channel. */
  weights: Record<DepositChannel, ArrayLike<number>>;
}

export interface Reallocation {
  /** Adjusted deposits per office. */
  adjusted: Float64Array;
  pools: Pool[];
  /** Office cap by county population tier. */
  tierCaps: number[];
  /** By county: deposits held away from branches, per channel and in total. */
  countyVirtual: Record<DepositChannel, Float64Array>;
  /** By bank: deposits moved between its own offices, and deposits moved to a pool. */
  movedWithinBank: Float64Array;
  pooled: Float64Array;
}

/** Add `amount`, spread over the counties of `states` (all when null) in proportion to `weights`. */
export function spreadPool(target: Float64Array, amount: number, weights: ArrayLike<number>, countyState: ArrayLike<number>, states: readonly number[] | null): void {
  const inScope = states ? new Set(states) : null;
  let total = 0;
  for (let c = 0; c < target.length; c += 1) if (!inScope || inScope.has(countyState[c] ?? -1)) total += weights[c] ?? 0;
  if (!(total > 0)) throw new Error('Deposit pool has no county weight to spread over');
  for (let c = 0; c < target.length; c += 1) {
    if (!inScope || inScope.has(countyState[c] ?? -1)) target[c] = (target[c] ?? 0) + (amount * (weights[c] ?? 0)) / total;
  }
}

export function tierOf(population: number, tiers: readonly number[]): number {
  const index = tiers.findIndex((limit) => population < limit);
  return index === -1 ? tiers.length : index;
}

export function reallocateDeposits(inputs: ReallocationInputs, config: Pick<DepositsConfig, 'split' | 'reallocation'>): Reallocation {
  const { models, offices, potential, population, countyState } = inputs;
  const count = offices.inst.length;
  const counties = potential.length;
  const { split } = config;
  const modelOf = (b: number): DepositModel => models[offices.inst[b] ?? -1] ?? 'branch_retail';

  // Office cap of each population tier: a high quantile of ordinary branches.
  const byTier: number[][] = Array.from({ length: split.populationTiers.length + 1 }, () => []);
  const depositOffices = new Float64Array(counties);
  for (let b = 0; b < count; b += 1) {
    const deposits = offices.deposits[b] ?? 0;
    const county = offices.county[b] ?? -1;
    if (deposits <= 0) continue;
    depositOffices[county] = (depositOffices[county] ?? 0) + 1;
    if (modelOf(b) === 'branch_retail' && !offices.main[b] && offices.serviceType[b] === split.fullServiceType) {
      byTier[tierOf(population[county] ?? 0, split.populationTiers)]?.push(deposits);
    }
  }
  const tierCaps = byTier.map((values) => quantile(values, split.capQuantile));

  // Local part of each office; the rest is relocatable.
  const adjusted = new Float64Array(count);
  const excess = new Map<number, number>();
  for (let b = 0; b < count; b += 1) {
    const deposits = offices.deposits[b] ?? 0;
    const county = offices.county[b] ?? -1;
    const model = modelOf(b);
    const p = potential[county] ?? 0;
    const cap =
      model === 'branch_retail' || model === 'money_center_wholesale'
        ? Math.max(tierCaps[tierOf(population[county] ?? 0, split.populationTiers)] ?? 0, (p * split.kLocal) / Math.max(1, depositOffices[county] ?? 0))
        : split.nonBranchLocalShare * p;
    const local = Math.min(deposits, cap);
    adjusted[b] = local;
    if (deposits > local) excess.set(offices.inst[b] ?? -1, (excess.get(offices.inst[b] ?? -1) ?? 0) + deposits - local);
  }

  const officesOf = new Map<number, number[]>();
  for (let b = 0; b < count; b += 1) {
    const inst = offices.inst[b] ?? -1;
    const list = officesOf.get(inst);
    if (list) list.push(b);
    else officesOf.set(inst, [b]);
  }

  const pools: Pool[] = [];
  const movedWithinBank = new Float64Array(models.length);
  const pooled = new Float64Array(models.length);
  const countyVirtual: Reallocation['countyVirtual'] = {
    corporate: new Float64Array(counties),
    digital: new Float64Array(counties),
    custodial: new Float64Array(counties),
  };
  for (const inst of [...excess.keys()].sort((a, b) => a - b)) {
    const amount = excess.get(inst) ?? 0;
    const own = officesOf.get(inst) ?? [];
    const model = models[inst] ?? 'branch_retail';
    if (model !== 'branch_retail') {
      const channel = CHANNEL_OF[model];
      let states: number[] | null = null;
      if (model === 'money_center_wholesale') {
        const footprint = [...new Set(own.map((b) => countyState[offices.county[b] ?? -1] ?? -1))].sort((a, b) => a - b);
        if (footprint.length < config.reallocation.nationalFootprintStates) states = footprint;
      }
      spreadPool(countyVirtual[channel], amount, inputs.weights[channel], countyState, states);
      pools.push({ inst, channel, amount, states });
      pooled[inst] = amount;
      continue;
    }
    // Head-office excess of a branch bank goes to its own branch counties by offices x potential.
    const officesIn = new Map<number, number[]>();
    for (const b of own) {
      const county = offices.county[b] ?? -1;
      const list = officesIn.get(county);
      if (list) list.push(b);
      else officesIn.set(county, [b]);
    }
    const entries = [...officesIn].sort((a, b) => a[0] - b[0]);
    let weightTotal = entries.reduce((sum, [county, list]) => sum + list.length * (potential[county] ?? 0), 0);
    const weightOf = (county: number, list: number[]) => (weightTotal > 0 ? list.length * (potential[county] ?? 0) : list.length);
    if (!(weightTotal > 0)) weightTotal = own.length;
    const before = own.map((b) => adjusted[b] ?? 0);
    for (const [county, list] of entries) {
      const share = (amount * weightOf(county, list)) / weightTotal;
      const local = list.reduce((sum, b) => sum + (adjusted[b] ?? 0), 0);
      for (const b of list) adjusted[b] = (adjusted[b] ?? 0) + (local > 0 ? (share * (adjusted[b] ?? 0)) / local : share / list.length);
    }
    // Deposits that ended at a different office than the one that reported them.
    movedWithinBank[inst] = own.reduce((sum, b, k) => sum + Math.max(0, (adjusted[b] ?? 0) - (before[k] ?? 0) - Math.max(0, (offices.deposits[b] ?? 0) - (before[k] ?? 0))), 0);
  }
  return { adjusted, pools, tierCaps, countyVirtual, movedWithinBank, pooled };
}
