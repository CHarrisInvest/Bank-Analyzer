/**
 * The other banks' costs (13_costs_staffing_operations.md §1; 14_ai_banks_and_competition.md §2.2,
 * §4.4, §4.5; OWNER_DECISIONS.md 6.13.8, 7.P1, 7.6.13). In a game each bank's noninterest expense is
 * built from what it filed: its salaries and benefits, its premises and equipment and the rest, each
 * split as its filings show it and moving with its size in dollars of the start at the seeds' own
 * powers (its people with its offices held, and their pay), its salaries raised each January as the
 * player's people are and the rest with consumer prices; and its marketing at its budget
 * (`industry/marketing.ts`). Its technology has no tier: what it spends on platforms is in the rest.
 *
 * Its spending posture, the share of what its business calls for it spends, moves each month toward
 * what its own efficiency ratio, carried to its size, calls for on its revenue over the last year: its
 * budget tied to its earnings (14 §4.4), so that a margin that rises over a long game is spent much
 * as the industry's always has been. Its own efficiency is its peers' median at its size plus where it
 * stood against them at the start, held within a band (14 §4.5's outliers drawing back); a bank
 * turning around under a public action aims no higher than its peers' median.
 *
 * A replay of the banks' past never builds them: every bank's costs keep their share of its assets
 * as filed (`filedRate`).
 */
import type { IndustryBusinesses } from './businesses';
import { bankYear } from './selectors';
import type { IndustryCostsConfig } from '@denovo/config';
import { exp, log } from '../core/dmath';
import type { IndustryModel } from './model';
import { COST_INDEX_AT, INDUSTRY_COST_PARTS, RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

const P = INDUSTRY_COST_PARTS.length;
const R = RESULT_LINES.length;

/** What the economy tells the banks' costs as a month opens. */
export interface IndustryEconomy {
  /** The consumer price index as the last month ended; 0 where there is no economy, and prices then hold where they started. */
  readonly priceIndex: number;
  /** The raise pay takes this month (January's, `staffing.raises`); nothing in the other months. */
  readonly raise: number;
}

export interface IndustryCosts {
  /** By bank: its noninterest expense a year over its assets as filed, at the state's precision: what a replay of the banks' past spends. */
  readonly filedRate: Float32Array;
  /** By bank: its efficiency ratio as filed, noninterest expense over revenue; NaN where it cannot show a year of either. */
  readonly filedEfficiency: Float64Array;
  /** By bank: how far its efficiency ratio as filed stood from its peers' median at its size, held within the band; nothing for a bank without a year of filings. */
  readonly own: Float64Array;
  /** The median efficiency ratio as filed of banks of `assets` dollars of the start: the peer groups' medians, between their median assets in the logarithm of assets. */
  peerEfficiency(assets: number): number;
  /**
   * Before a month of a game: the costs built from what each bank filed where they have not been, pay
   * raised in January, prices read, and each open bank's posture moved toward what its efficiency calls
   * for on its revenue over the last year. A bank for which `turned` is true aims no higher than its
   * peers' median and closes the gap at least at `turnaroundPace` a month.
   */
  decide(state: IndustryState, economy: IndustryEconomy, turned: ((bank: number) => boolean) | null, turnaroundPace: number): void;
  /** A bank's noninterest expense a year at `assets` dollars, as built: its parts at its posture and its marketing. Deposit insurance, a special assessment and the thresholds' costs are the month's to add. */
  yearly(state: IndustryState, bank: number, assets: number): number;
}

/** Each part's power of the bank's size in dollars of the start, in `INDUSTRY_COST_PARTS` order: salaries are its people and their pay. */
function powers(config: IndustryCostsConfig): readonly number[] {
  return [config.scale.staff + config.scale.pay, config.scale.premises, config.scale.other];
}

/** The index each part moves with, in `INDUSTRY_COST_PARTS` order: pay for salaries, consumer prices for the rest. */
function indexOf(state: IndustryState, part: number): number {
  return state.costIndex[part === 0 ? COST_INDEX_AT.pay : COST_INDEX_AT.prices] as number;
}

/** A bank's size in dollars of the start over the size its costs were set at, as a logarithm; 0 where either is nothing. */
function sizeLog(state: IndustryState, bank: number, assets: number): number {
  const size = state.costSize[bank] as number;
  const real = assets / (state.costIndex[COST_INDEX_AT.prices] as number);
  return size > 0 && real > 0 ? log(real / size) : 0;
}

/** True once a game has built the banks' costs. */
export function costsBuilt(state: IndustryState): boolean {
  return (state.costIndex[COST_INDEX_AT.months] as number) > 0;
}

/**
 * What a bank's parts cost a year at `assets` dollars, before its posture, into `out` in `INDUSTRY_COST_PARTS` order; returns its people
 * at that size, before its posture. Nothing where its costs have not been built.
 */
export function costParts(config: IndustryCostsConfig, state: IndustryState, bank: number, assets: number, out: Float64Array): number {
  const lr = sizeLog(state, bank, assets);
  const scale = powers(config);
  for (let k = 0; k < P; k++) out[k] = (state.costBase[bank * P + k] as number) * (lr === 0 ? 1 : exp((scale[k] as number) * lr)) * indexOf(state, k);
  return (state.staffBase[bank] as number) * (lr === 0 ? 1 : exp(config.scale.staff * lr));
}

export function createIndustryCosts(model: IndustryModel, config: IndustryCostsConfig): IndustryCosts {
  const n = model.count;
  const { sheet } = model;
  const L = sheet.count;
  const { income } = model.config;
  const sumOf = (names: readonly string[]) => {
    const columns = names.map(model.column);
    return (b: number) => columns.reduce((total, values) => total + (values[b] as number), 0);
  };
  const costsFiled = sumOf(income.noninterestExpense);
  const interestIncome = sumOf(income.interestIncome);
  const interestExpense = sumOf(income.interestExpense);
  const fees = sumOf(income.noninterestIncome);
  const average = model.column(income.averageAssets);
  const salaries = model.column(config.columns.salaries);
  const premises = model.column(config.columns.premises);
  const others = sumOf(config.columns.other);
  const employees = model.column(config.columns.employees);
  const assetsAtStart = Float64Array.from({ length: n }, (_, b) => {
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (model.column(sheet.columns[line] as string)[b] as number);
    return assets;
  });
  const filed = (b: number) => model.filed[b] === 1 && model.established[b] === 1;

  // ---- Each bank's efficiency as filed, and its peers' at each size ----
  const efficiency = Float64Array.from({ length: n }, (_, b) => {
    const revenue = (interestIncome(b) as number) - (interestExpense(b) as number) + (fees(b) as number);
    return filed(b) && revenue > 0 && costsFiled(b) > 0 ? costsFiled(b) / revenue : Number.NaN;
  });
  const middle = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  };
  /** The peer groups' median log assets and median efficiency, by size. */
  const nodes = model.peerGroups
    .map((_, g) => {
      const sizes: number[] = [];
      const ratios: number[] = [];
      for (let b = 0; b < n; b++) {
        if ((model.peerGroup[b] as number) !== g || !Number.isFinite(efficiency[b]) || !((assetsAtStart[b] as number) > 0)) continue;
        sizes.push(log(assetsAtStart[b] as number));
        ratios.push(efficiency[b] as number);
      }
      return sizes.length > 0 ? { size: middle(sizes), ratio: middle(ratios) } : null;
    })
    .filter((node): node is { size: number; ratio: number } => node !== null)
    .sort((a, b) => a.size - b.size);
  function peerEfficiency(assets: number): number {
    const first = nodes[0];
    if (!first) return (config.efficiency.lowest + config.efficiency.highest) / 2;
    if (!(assets > 0)) return first.ratio;
    const at = log(assets);
    if (at <= first.size) return first.ratio;
    for (let i = 1; i < nodes.length; i++) {
      const high = nodes[i] as { size: number; ratio: number };
      if (at > high.size) continue;
      const low = nodes[i - 1] as { size: number; ratio: number };
      return low.ratio + ((high.ratio - low.ratio) * (at - low.size)) / (high.size - low.size);
    }
    return (nodes[nodes.length - 1] as { size: number; ratio: number }).ratio;
  }
  const { band } = config.efficiency;
  const own = Float64Array.from({ length: n }, (_, b) => (Number.isFinite(efficiency[b]) ? Math.min(band, Math.max(-band, (efficiency[b] as number) - peerEfficiency(assetsAtStart[b] as number))) : 0));

  // ---- How each bank's costs but marketing split, as it filed them or as its peers' median does ----
  const split = new Float64Array(n * P);
  const staffPerDollar = new Float64Array(n).fill(Number.NaN);
  for (let b = 0; b < n; b++) {
    if (!filed(b)) continue;
    const parts = [salaries[b] as number, premises[b] as number, Math.max(0, others(b) - (model.marketingRate[b] as number) * (average[b] as number))];
    const total = parts.reduce((sum, value) => sum + value, 0);
    if (!(total > 0) || parts.some((value) => !(value >= 0))) continue;
    for (let k = 0; k < P; k++) split[b * P + k] = (parts[k] as number) / total;
    if ((employees[b] as number) > 0 && (assetsAtStart[b] as number) > 0) staffPerDollar[b] = (employees[b] as number) / (assetsAtStart[b] as number);
  }
  const peerSplit = model.peerGroups.map((_, g) => {
    const shares = INDUSTRY_COST_PARTS.map((__, k) => {
      const values: number[] = [];
      for (let b = 0; b < n; b++) if ((model.peerGroup[b] as number) === g && (split[b * P] as number) + (split[b * P + 1] as number) + (split[b * P + 2] as number) > 0) values.push(split[b * P + k] as number);
      return values.length > 0 ? middle(values) : 1 / P;
    });
    const total = shares.reduce((sum, value) => sum + value, 0);
    const staff: number[] = [];
    for (let b = 0; b < n; b++) if ((model.peerGroup[b] as number) === g && Number.isFinite(staffPerDollar[b])) staff.push(staffPerDollar[b] as number);
    return { shares: shares.map((value) => value / total), staff: staff.length > 0 ? middle(staff) : 0 };
  });
  for (let b = 0; b < n; b++) {
    const peers = peerSplit[model.peerGroup[b] as number];
    if ((split[b * P] as number) + (split[b * P + 1] as number) + (split[b * P + 2] as number) > 0 || !peers) continue;
    for (let k = 0; k < P; k++) split[b * P + k] = peers.shares[k] as number;
  }

  const filedRate = Float32Array.from(model.rates.noninterestExpense);
  const scale = powers(config);
  const { lowest, highest, monthsToClose } = config.posture;

  /** The first month of a game: each bank's parts at its size and its share of assets as filed, its marketing apart. */
  function build(state: IndustryState, priceIndex: number): void {
    const last = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
    for (let b = 0; b < n; b++) {
      const assets = Math.max(0, state.results[(last * n + b) * R + RESULT_AT.assets] as number);
      state.costSize[b] = assets;
      const total = Math.max(0, ((filedRate[b] as number) - (model.marketingRate[b] as number)) * assets);
      for (let k = 0; k < P; k++) state.costBase[b * P + k] = total * (split[b * P + k] as number);
      const perDollar = Number.isFinite(staffPerDollar[b]) ? (staffPerDollar[b] as number) : (peerSplit[model.peerGroup[b] as number]?.staff ?? 0);
      state.staffBase[b] = perDollar * assets;
      state.costPosture[b] = 1;
    }
    state.costIndex[COST_INDEX_AT.pay] = 1;
    state.costIndex[COST_INDEX_AT.prices] = 1;
    state.costIndex[COST_INDEX_AT.reference] = priceIndex > 0 ? priceIndex : 0;
  }

  function decide(state: IndustryState, economy: IndustryEconomy, turned: ((bank: number) => boolean) | null, turnaroundPace: number): void {
    if (!costsBuilt(state)) build(state, economy.priceIndex);
    const index = state.costIndex;
    if (economy.raise !== 0) index[COST_INDEX_AT.pay] = (index[COST_INDEX_AT.pay] as number) * (1 + economy.raise);
    const reference = index[COST_INDEX_AT.reference] as number;
    index[COST_INDEX_AT.prices] = reference > 0 && economy.priceIndex > 0 ? economy.priceIndex / reference : 1;
    index[COST_INDEX_AT.months] = (index[COST_INDEX_AT.months] as number) + 1;
    const prices = index[COST_INDEX_AT.prices] as number;
    const last = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
    for (let b = 0; b < n; b++) {
      if ((state.closed[b] as number) >= 0 || !((state.costSize[b] as number) > 0)) continue;
      // Its revenue and its costs over the last year: its efficiency ratio as it would report it.
      let revenue = 0;
      let now = 0;
      for (let m = 0; m < RESULT_MONTHS; m++) {
        const at = (m * n + b) * R;
        revenue += (state.results[at + RESULT_AT.interestIncome] as number) - (state.results[at + RESULT_AT.interestExpense] as number) + (state.results[at + RESULT_AT.noninterestIncome] as number);
        now += state.results[at + RESULT_AT.noninterestExpense] as number;
      }
      const assets = state.results[(last * n + b) * R + RESULT_AT.assets] as number;
      if (!(now > 0) || !(assets > 0)) continue;
      // What its own efficiency at its size calls for; no more than its peers' median for a bank turning around.
      const peers = peerEfficiency(assets / prices);
      let aim = Math.min(config.efficiency.highest, Math.max(config.efficiency.lowest, peers + (own[b] as number)));
      let pace = 1 / monthsToClose;
      if (turned?.(b)) {
        aim = Math.min(aim, peers);
        pace = Math.max(pace, turnaroundPace);
      }
      const gap = revenue > 0 ? Math.min(1, Math.max(-1, (aim * revenue) / now - 1)) : -1;
      state.costPosture[b] = Math.min(highest, Math.max(lowest, (state.costPosture[b] as number) * (1 + gap * pace)));
    }
  }

  function yearly(state: IndustryState, bank: number, assets: number): number {
    const marketing = (state.marketingRate[bank] as number) * assets;
    const lr = sizeLog(state, bank, assets);
    const at = bank * P;
    let built = 0;
    for (let k = 0; k < P; k++) built += (state.costBase[at + k] as number) * (lr === 0 ? 1 : exp((scale[k] as number) * lr)) * indexOf(state, k);
    return built * (state.costPosture[bank] as number) + marketing;
  }

  return { filedRate, filedEfficiency: efficiency, own, peerEfficiency, decide, yearly };
}

/**
 * A buyer takes over a failed bank's people and what they cost, at `share` of them (all of them with the whole bank; with
 * its deposits alone, the share of its assets they came to): the buyer's parts are set so that at its size after the deal
 * they cost what its own and the failed bank's share did, before either's posture, and its posture is what the two spent
 * over that. Assets are each bank's before the deal and the buyer's after it. Nothing where the costs have not been built.
 */
export function mergeCosts(config: IndustryCostsConfig, state: IndustryState, failed: number, buyer: number, share: number, assets: { readonly failed: number; readonly buyer: number; readonly after: number }): void {
  if (!costsBuilt(state) || !(assets.after > 0) || !(share > 0)) return;
  const mine = new Float64Array(P);
  const theirs = new Float64Array(P);
  const staffMine = costParts(config, state, buyer, assets.buyer, mine);
  const staffTheirs = costParts(config, state, failed, assets.failed, theirs);
  const postureMine = state.costPosture[buyer] as number;
  const postureTheirs = state.costPosture[failed] as number;
  if (!((state.costSize[buyer] as number) > 0)) state.costSize[buyer] = assets.after / (state.costIndex[COST_INDEX_AT.prices] as number);
  const lr = sizeLog(state, buyer, assets.after);
  const scale = powers(config);
  let spent = 0;
  let needed = 0;
  for (let k = 0; k < P; k++) {
    const part = (mine[k] as number) + share * (theirs[k] as number);
    spent += (mine[k] as number) * postureMine + share * (theirs[k] as number) * postureTheirs;
    needed += part;
    state.costBase[buyer * P + k] = part / ((lr === 0 ? 1 : exp((scale[k] as number) * lr)) * indexOf(state, k));
  }
  state.staffBase[buyer] = (staffMine + share * staffTheirs) / (lr === 0 ? 1 : exp(config.scale.staff * lr));
  if (needed > 0) state.costPosture[buyer] = Math.min(config.posture.highest, Math.max(config.posture.lowest, spent / needed));
}

/** One size of bank's costs now beside its peers' as filed. */
export interface IndustryCostGroup {
  readonly label: string;
  /** Open banks of this size now, by their assets at the last month end. */
  readonly banks: number;
  /** Medians: noninterest expense over revenue over the last year, and over average assets; and the same of the group's banks as filed. */
  readonly efficiency: number | null;
  readonly filedEfficiency: number | null;
  readonly costRatio: number | null;
  readonly filedCostRatio: number | null;
  /** Medians, where the costs are built: employees for each $1 million of assets, pay and benefits for each a year (dollars), and the spending posture. */
  readonly staffPerMillion: number | null;
  readonly payEach: number | null;
  readonly posture: number | null;
}

/** The other banks' costs (13 §8): by size beside their peers as filed, and the industry's lines a year at its last month's size. */
export interface IndustryCostsView {
  /** True once a game has built them; a replay of the banks' past keeps them as filed and has no parts. */
  readonly built: boolean;
  readonly groups: readonly IndustryCostGroup[];
  /** Every open bank together, dollars a year at its last month's size: its parts at its posture, its marketing, and its people. */
  readonly salaries: number;
  readonly premises: number;
  readonly other: number;
  readonly marketing: number;
  readonly employees: number;
  /** Pay since the start (its raises) and consumer prices since the start. */
  readonly pay: number;
  readonly prices: number;
}

/** What the other banks spend, by size and in all. What their businesses pay their people is among the salaries, and what they pay away among the rest. */
export function industryCostsView(model: IndustryModel, config: IndustryCostsConfig, costs: IndustryCosts, state: IndustryState, businesses?: Pick<IndustryBusinesses, 'yearly'>): IndustryCostsView {
  const n = model.count;
  const built = costsBuilt(state);
  const last = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
  const G = model.peerGroups.length;
  const groupOf = (assets: number): number => {
    let group = 0;
    model.peerGroups.forEach((entry, g) => {
      if (assets >= entry.minAssets) group = g;
    });
    return group;
  };
  const lists = Array.from({ length: G }, () => ({ efficiency: [] as number[], cost: [] as number[], staff: [] as number[], pay: [] as number[], posture: [] as number[], filedEfficiency: [] as number[], filedCost: [] as number[], banks: 0 }));
  const parts = new Float64Array(P);
  const totals = { salaries: 0, premises: 0, other: 0, marketing: 0, employees: 0 };
  for (let b = 0; b < n; b++) {
    if (model.filed[b] !== 1) continue;
    // As filed, by the group each bank filed in.
    const filedGroup = lists[model.peerGroup[b] as number];
    if (filedGroup && model.established[b] === 1) {
      filedGroup.filedCost.push(costs.filedRate[b] as number);
      if (Number.isFinite(costs.filedEfficiency[b])) filedGroup.filedEfficiency.push(costs.filedEfficiency[b] as number);
    }
    if ((state.closed[b] as number) >= 0) continue;
    const assets = state.results[(last * n + b) * R + RESULT_AT.assets] as number;
    if (!(assets > 0)) continue;
    const entry = lists[groupOf(assets)] as (typeof lists)[number];
    entry.banks += 1;
    const year = bankYear(model, state, b);
    const revenue = year.interest + year.fees;
    const spent = year.costs;
    const averageAssets = year.assets / RESULT_MONTHS;
    if (revenue > 0) entry.efficiency.push(spent / revenue);
    if (averageAssets > 0) entry.cost.push(spent / averageAssets);
    const marketing = (state.marketingRate[b] as number) * assets;
    totals.marketing += marketing;
    if (!built) continue;
    const posture = state.costPosture[b] as number;
    const people = costParts(config, state, b, assets, parts) * posture;
    const family = state.businesses && businesses ? businesses.yearly(state, b) : null;
    const salaries = (parts[0] as number) * posture + (family?.people ?? 0);
    totals.salaries += salaries;
    totals.premises += (parts[1] as number) * posture;
    totals.other += (parts[2] as number) * posture + (family?.paid ?? 0);
    totals.employees += people;
    entry.posture.push(posture);
    if (people > 0) {
      entry.staff.push(people / (assets / 1e6));
      entry.pay.push(salaries / people);
    }
  }
  const median = (values: number[]): number | null => {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  };
  return {
    built,
    groups: model.peerGroups.map((group, g) => {
      const entry = lists[g] as (typeof lists)[number];
      return {
        label: group.label,
        banks: entry.banks,
        efficiency: median(entry.efficiency),
        filedEfficiency: median(entry.filedEfficiency),
        costRatio: median(entry.cost),
        filedCostRatio: median(entry.filedCost),
        staffPerMillion: median(entry.staff),
        payEach: median(entry.pay),
        posture: median(entry.posture),
      };
    }),
    ...totals,
    pay: state.costIndex[COST_INDEX_AT.pay] as number,
    prices: state.costIndex[COST_INDEX_AT.prices] as number,
  };
}
