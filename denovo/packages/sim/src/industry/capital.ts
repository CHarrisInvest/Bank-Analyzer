/**
 * The other banks' regulatory capital (10_capital_and_regulation.md §2-§4): common equity tier 1,
 * tier 1 and total capital, risk-weighted assets, the four ratios, the prompt corrective action
 * category and the conservation buffer, reckoned from each bank's balance sheet as it stands and
 * what it filed at the start. Nothing is kept: every figure follows from the state.
 *
 * A bank's capital moves with its retained earnings from what it filed (and, at the largest
 * banks, whose accumulated other comprehensive income counts, with the marks on its securities for
 * sale). Its risk-weighted assets are its balance sheet lines weighted as `regulation/capital.json`
 * has them, loans past due weighing more, times its ratio of what it filed to that sum at the
 * start; a bank on the community bank leverage ratio filed none and takes its peer group's middle
 * ratio. Such a bank is deemed well capitalized while its leverage holds the framework; the grace
 * is not counted for the other banks: any bank above the grace line keeps it.
 */
import { PCA_CATEGORIES, type CapitalConfig, type PcaCategory } from '@denovo/config';
import { conservationBuffer, maxPayoutShare } from '../bank/capital';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import type { IndustryModel } from './model';
import { titledBooks, type IndustryState } from './state';

/** One bank's capital as its balance sheet stands. Dollars; ratios decimal. */
export interface BankCapital {
  /** False for a bank that files no capital (an insured branch of a foreign bank): it is taken as well capitalized. */
  readonly reported: boolean;
  readonly cet1: number;
  readonly tier1: number;
  readonly totalCapital: number;
  readonly riskWeightedAssets: number;
  readonly totalAssets: number;
  readonly leverageAssets: number;
  readonly cet1Ratio: number;
  readonly tier1Ratio: number;
  readonly totalRatio: number;
  readonly leverageRatio: number;
  /** Tier 1 over total assets: what the critically undercapitalized line is drawn on. */
  readonly tangibleEquityRatio: number;
  /** Tier 1 with the marks on securities that it leaves out, after tax (capital all in, 09 §3), dollars; and over assets marked the same way. */
  readonly tier1AllIn: number;
  readonly tangibleEquityAllInRatio: number;
  /** Loans 90 days past due or not accruing, and the allowance, dollars. */
  readonly pastDue: number;
  readonly allowance: number;
  readonly category: PcaCategory;
  /** True where the bank elected the community bank leverage ratio and its leverage keeps it there. */
  readonly framework: boolean;
  /** The conservation buffer, null where it does not apply; the most of its earnings the bank may pay out. */
  readonly buffer: number | null;
  readonly maxPayoutShare: number;
}

export interface IndustryCapital {
  /**
   * A bank's capital as its balance sheet stands. `assets`, where given, are the assets its
   * leverage is measured on (a bank about to borrow measures on what it will hold).
   */
  measure(state: IndustryState, bank: number, assets?: number): BankCapital;
  /** Its category alone. */
  category(state: IndustryState, bank: number, assets?: number): PcaCategory;
  /** By bank: its leverage ratio as it filed at the start; nothing for a bank that files no capital. */
  readonly filedLeverage: Float64Array;
  /** The category these ratios put a bank in, the community bank leverage framework aside (a buyer's after a deal, say). */
  categoryOf(ratios: CapitalRatios): PcaCategory;
}

/** The ratios a prompt corrective action category is read from, decimal. */
export interface CapitalRatios {
  readonly cet1: number;
  readonly tier1: number;
  readonly total: number;
  readonly leverage: number;
  /** Tier 1 over total assets. */
  readonly tangible: number;
}

const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : 0);

export function createIndustryCapital(model: IndustryModel, rules: CapitalConfig): IndustryCapital {
  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const B = books.length;
  const other = rules.otherBanks;
  const lineOf = new Map(sheet.columns.map((column, line) => [column, line]));
  const weights = new Float64Array(L);
  for (const [column, weight] of Object.entries(other.weights)) {
    const line = lineOf.get(column);
    if (line === undefined) throw new RangeError(`regulation/capital.json: otherBanks.weights names "${column}", which is no line of the banks' balance sheet`);
    weights[line] = weight;
  }
  for (const id of other.residentialBooks) if (!books.some((book) => book.id === id)) throw new RangeError(`regulation/capital.json: otherBanks.residentialBooks names "${id}", which is no book of the banks`);
  const weightedLines = Int32Array.from(weights.keys()).filter((line) => weights[line] !== 0);
  /** By book: what a dollar past due weighs over what it weighed paying. */
  const lateExtra = Float64Array.from(books, (book) => Math.max(0, (other.residentialBooks.includes(book.id) ? rules.riskWeights.pastDueResidential : rules.riskWeights.pastDue) - (weights[book.line] as number)));
  const col = (name: string) => model.column(name);
  const cet1Filed = col('capCet1');
  const tier1Filed = col('capTier1');
  const totalFiled = col('capTotal');
  const rwaFiled = col('capRiskWeightedAssets');
  const leverageFiled = col('capLeverageAssets');
  const cblrFiled = col('capCommunityBankLeverage');
  const stockLine = sheet.columns.indexOf("commonStock");
  const stockAtStart = stockLine < 0 ? null : col("commonStock");
  const retainedAtStart = col(sheet.columns[sheet.retainedEarnings] as string);
  const startColumns = sheet.columns.map((column) => col(column));
  const pastDue90 = books.map((book) => book.pastDue90);
  const nonaccrual = books.map((book) => book.nonaccrual);
  const allowanceCap = rules.tier2AllowanceCapShareOfRwa;
  const taxed = 1 - model.config.behavior.tax.defaultRate;
  const afsShare = Float64Array.from({ length: n }, (_, b) => 1 - (model.securitiesFacts.heldToMaturityShare[b] as number));
  const gainAtStart = model.securitiesFacts.unrealizedGain;
  /** Lines of intangible assets: what a bank adds to them in the game (the premium a buyer pays for a failed bank's deposits) comes out of its capital, as their filed amounts already did. */
  const intangibleLines = sheet.columns.flatMap((column, line) => (column === 'goodwill' || column === 'otherIntangibles' ? [line] : []));

  /** What the weights give a bank's balance sheet, before its own ratio. `late(p)` is the book's dollars past due. */
  const weighted = (value: (line: number) => number, late: (p: number) => number): number => {
    let sum = 0;
    for (let line = 0; line < L; line++) {
      const w = weights[line] as number;
      if (w !== 0) sum += w * Math.max(0, value(line));
    }
    for (let p = 0; p < B; p++) sum += (lateExtra[p] as number) * late(p);
    return sum;
  };

  // ---- What each bank filed, and its own ratio to the weights ----
  const assetsAtStart = new Float64Array(n);
  const calibration = new Float64Array(n);
  const leverageShare = new Float64Array(n);
  const tier2Other = new Float64Array(n);
  const ociIncluded = new Uint8Array(n);
  const byPeer = new Map<number, number[]>();
  const modeled = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    if (model.filed[b] !== 1) continue;
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * ((startColumns[line] as ArrayLike<number>)[b] as number);
    assetsAtStart[b] = assets;
    const startLate = (p: number) => Math.max(0, ((startColumns[(books[p] as (typeof books)[number]).line] as ArrayLike<number>)[b] as number) * (((pastDue90[p] as ArrayLike<number>)[b] as number) + ((nonaccrual[p] as ArrayLike<number>)[b] as number)));
    modeled[b] = weighted((line) => (startColumns[line] as ArrayLike<number>)[b] as number, startLate);
    const filed = rwaFiled[b] as number;
    if (filed > 0 && (modeled[b] as number) > 0) {
      calibration[b] = Math.min(other.calibration.highest, Math.max(other.calibration.lowest, filed / (modeled[b] as number)));
      const peer = model.peerGroup[b] as number;
      const list = byPeer.get(peer) ?? [];
      list.push(calibration[b] as number);
      byPeer.set(peer, list);
    }
    leverageShare[b] = assets > 0 && (leverageFiled[b] as number) > 0 ? (leverageFiled[b] as number) / assets : 1;
    ociIncluded[b] = assets >= other.accumulatedOciFromAssets ? 1 : 0;
  }
  const middle = (list: readonly number[] | undefined): number => {
    if (!list || list.length === 0) return 1;
    const sorted = [...list].sort((x, y) => x - y);
    return sorted[Math.floor((sorted.length - 1) / 2)] as number;
  };
  const peerMiddle = new Map([...byPeer.entries()].map(([peer, list]) => [peer, middle(list)]));
  const filedLeverage = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    if (model.filed[b] !== 1) continue;
    filedLeverage[b] = ratio(tier1Filed[b] as number, (assetsAtStart[b] as number) * (leverageShare[b] as number));
    if (!((calibration[b] as number) > 0)) calibration[b] = peerMiddle.get(model.peerGroup[b] as number) ?? 1;
    // Tier 2 beyond the allowance (subordinated debt and the like) is held at what was filed.
    const rwa = (calibration[b] as number) * (modeled[b] as number);
    const allowance = Math.max(0, (startColumns[sheet.allowance] as ArrayLike<number>)[b] as number);
    const filedTier2 = Math.max(0, (totalFiled[b] as number) - (tier1Filed[b] as number));
    tier2Other[b] = (totalFiled[b] as number) > 0 ? Math.max(0, filedTier2 - Math.min(allowance, allowanceCap * rwa)) : 0;
  }

  /** Before the credit model has first read a bank, what is late is what it filed. */
  const lateAtStart = (state: IndustryState, bank: number, p: number): number => Math.max(0, (state.sheet[bank * L + (books[p] as (typeof books)[number]).line] as number) * (((pastDue90[p] as ArrayLike<number>)[bank] as number) + ((nonaccrual[p] as ArrayLike<number>)[bank] as number)));

  function categoryOf(r: CapitalRatios): PcaCategory {
    if (r.tangible <= rules.criticallyUndercapitalizedTangibleEquityRatio) return 'criticallyUndercapitalized';
    for (const row of rules.pca) {
      if (r.cet1 >= (row.cet1 ?? -Infinity) && r.tier1 >= (row.tier1 ?? -Infinity) && r.total >= (row.total ?? -Infinity) && r.leverage >= (row.leverage ?? -Infinity)) return row.category;
    }
    return (rules.pca[rules.pca.length - 1] as (typeof rules.pca)[number]).category;
  }

  function measure(state: IndustryState, bank: number, assetsGiven?: number): BankCapital {
    const { sheet: held, late } = state, { assetSign } = sheet;
    let assets = 0;
    for (let line = 0, at = bank * L; line < L; line++, at++) assets += (assetSign[line] as number) * (held[at] as number);
    const measuredOn = assetsGiven ?? assets;
    // A bank that files no capital (an insured branch of a foreign bank), or one closed, whose books are its buyer's or its receiver's.
    if (model.filed[bank] !== 1 || (state.closed[bank] as number) >= 0) {
      return { reported: false, cet1: 0, tier1: 0, totalCapital: 0, riskWeightedAssets: 0, totalAssets: assets, leverageAssets: measuredOn, cet1Ratio: 0, tier1Ratio: 0, totalRatio: 0, leverageRatio: 0, tangibleEquityRatio: 0, tier1AllIn: 0, tangibleEquityAllInRatio: 0, pastDue: 0, allowance: 0, category: 'wellCapitalized', framework: false, buffer: null, maxPayoutShare: 1 };
    }
    const retained = (state.sheet[bank * L + sheet.retainedEarnings] as number) - (retainedAtStart[bank] as number);
    const marks = ociIncluded[bank] ? (afsShare[bank] as number) * ((state.securitiesGain[bank] as number) - (gainAtStart[bank] as number)) * taxed : 0;
    let intangible = 0;
    for (const line of intangibleLines) intangible += (state.sheet[bank * L + line] as number) - ((startColumns[line] as ArrayLike<number>)[bank] as number);
    const issued = stockAtStart ? Number(state.sheet[bank * L + stockLine]) - Number(stockAtStart[bank]) : 0;
    const cet1 = (cet1Filed[bank] as number) + retained + issued + marks - Math.max(0, intangible);
    const tier1 = cet1 + Math.max(0, (tier1Filed[bank] as number) - (cet1Filed[bank] as number));
    // As `weighted`, in the same order. Every bank is measured many times a month, so its loans past due are read once.
    let sum = 0;
    for (let i = 0; i < weightedLines.length; i++) {
      const line = weightedLines[i] as number;
      sum += (weights[line] as number) * Math.max(0, held[bank * L + line] as number);
    }
    const opening = state.creditMonths === 0, titled = titledBooks(model, state);
    let pastDue = 0;
    for (let p = 0; p < B; p++) {
      const at = (bank * B + p) * LATE_SLOTS;
      const behind = opening ? lateAtStart(state, bank, p) : Math.max(0, (late[at + LATE.days90] as number) + (late[at + LATE.liquidation] as number)) + (titled[bank * B + p]?.serious ?? 0) / 100;
      sum += (lateExtra[p] as number) * behind;
      pastDue += behind;
    }
    const riskWeightedAssets = (calibration[bank] as number) * sum;
    const allowance = Math.max(0, state.sheet[bank * L + sheet.allowance] as number);
    const totalCapital = tier1 + (tier2Other[bank] as number) + Math.min(allowance, allowanceCap * riskWeightedAssets);
    const leverageAssets = measuredOn * (leverageShare[bank] as number);
    const cet1Ratio = ratio(cet1, riskWeightedAssets);
    const tier1Ratio = ratio(tier1, riskWeightedAssets);
    const totalRatio = ratio(totalCapital, riskWeightedAssets);
    const leverageRatio = ratio(tier1, leverageAssets);
    const tangibleEquityRatio = ratio(tier1, measuredOn);
    const framework = cblrFiled[bank] === 1 && assets < rules.cblr.maxTotalAssets && leverageRatio > rules.cblr.graceMinLeverage;
    const riskBased = categoryOf({ cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio, leverage: leverageRatio, tangible: tangibleEquityRatio });
    const category = framework && riskBased !== 'criticallyUndercapitalized' ? 'wellCapitalized' : riskBased;
    const buffer = framework || !(riskWeightedAssets > 0) ? null : conservationBuffer(rules, { cet1: cet1Ratio, tier1: tier1Ratio, total: totalRatio });
    // All in: the marks capital leaves out, after tax. A bank whose capital counts the marks on securities for sale leaves out only those held to maturity.
    const left = (ociIncluded[bank] ? 1 - (afsShare[bank] as number) : 1) * (state.securitiesGain[bank] as number) * taxed;
    const tier1AllIn = tier1 + left;
    return { reported: true, cet1, tier1, totalCapital, riskWeightedAssets, totalAssets: assets, leverageAssets, cet1Ratio, tier1Ratio, totalRatio, leverageRatio, tangibleEquityRatio, tier1AllIn, tangibleEquityAllInRatio: ratio(tier1AllIn, measuredOn + left), pastDue, allowance, category, framework, buffer, maxPayoutShare: maxPayoutShare(rules, buffer) };
  }

  return {
    measure,
    category: (state, bank, assets) => measure(state, bank, assets).category,
    filedLeverage,
    categoryOf,
  };
}

/**
 * Each bank's capital plan (14 §4.2, §4.5): it keeps its capital with its growth. Its target is
 * its leverage as filed, held within `behavior.capital.target`; a bank that files no capital has
 * none (0).
 */
export interface CapitalPlan {
  readonly target: Float64Array;
  /** How far under its target a bank's payout falls to nothing, and how much further its growth falls to `growthAtMost`. */
  readonly payoutHeldOver: number;
  readonly growthHeldOver: number;
  readonly growthAtMost: number;
}

export function capitalPlan(model: IndustryModel, capital: IndustryCapital): CapitalPlan {
  const { target, payoutHeldOver, growthHeldOver, growthAtMost } = model.config.behavior.capital;
  return { target: Float64Array.from(capital.filedLeverage, (filed) => (filed > 0 ? Math.min(target.highest, Math.max(target.lowest, filed)) : 0)), payoutHeldOver, growthHeldOver, growthAtMost };
}

/**
 * What a bank's plan holds at this leverage: `payout`, the share of its payout as filed it may pay
 * (1 at or over its target, nothing `payoutHeldOver` under); `pace`, the share of its pace of
 * growth over `growthAtMost` it keeps (1 until its payout is held to nothing, nothing
 * `growthHeldOver` further under). Both 1 for a bank with no target.
 */
export function planHolds(plan: CapitalPlan, bank: number, leverage: number): { readonly payout: number; readonly pace: number } {
  const target = plan.target[bank] as number;
  if (!(target > 0)) return { payout: 1, pace: 1 };
  const under = target - leverage;
  return { payout: Math.min(1, Math.max(0, 1 - under / plan.payoutHeldOver)), pace: Math.min(1, Math.max(0, 1 - (under - plan.payoutHeldOver) / plan.growthHeldOver)) };
}

/**
 * How many of the banks stand in each category, in `PCA_CATEGORIES`' order; how many are held in
 * what they pay out by the buffer; and how many their capital plan holds, in what they pay out
 * and, further under their target, in their growth.
 */
export function capitalCounts(model: IndustryModel, capital: IndustryCapital, state: IndustryState): { readonly byCategory: readonly number[]; readonly payoutLimited: number; readonly planPayout: number; readonly planGrowth: number } {
  const byCategory = PCA_CATEGORIES.map(() => 0);
  const plan = capitalPlan(model, capital);
  let payoutLimited = 0;
  let planPayout = 0;
  let planGrowth = 0;
  for (let b = 0; b < model.count; b++) {
    if ((state.closed[b] as number) >= 0) continue;
    const measured = capital.measure(state, b);
    const at = PCA_CATEGORIES.indexOf(measured.category);
    byCategory[at] = (byCategory[at] as number) + 1;
    if (measured.maxPayoutShare < 1) payoutLimited += 1;
    const holds = planHolds(plan, b, measured.leverageRatio);
    if (holds.payout < 1) planPayout += 1;
    if (holds.pace < 1) planGrowth += 1;
  }
  return { byCategory, payoutLimited, planPayout, planGrowth };
}
