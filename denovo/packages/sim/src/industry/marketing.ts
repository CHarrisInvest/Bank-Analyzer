/**
 * The other banks' marketing (11 §5; 14 §4.1; OWNER_DECISIONS.md 7.P4, 7.P5). Each bank starts at the
 * marketing over assets its filings show and, in a game, moves toward that times what its funding
 * need and its earnings call for against the banks' as a whole, cut under a public action and as
 * its capital plan holds its payout, all scaled so that the banks together spend what they filed (so
 * that the industry keeps its standing against credit unions and other lenders when many banks hold
 * back at once), by no more than a set share a month: a budget tied to earnings and capital,
 * adjusted partially.
 * What it spends more or less than it filed is in its costs.
 *
 * What a budget does is read as a change from where each bank stood (`marketingFactors`): its
 * response, a Hill of its budget, against the response of what it filed, and its brand, a stock of
 * the log of its budget over what it filed. A bank that spends what it filed draws as it always
 * did, so a county at rest keeps its shares, and a replay of the banks' past, where no budget moves,
 * moves nothing.
 */
import type { MarketingConfig } from '@denovo/config';
import { exp, log, pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';
import type { IndustryModel } from './model';

const R = RESULT_LINES.length;

export interface IndustryMarketing {
  /**
   * A month of every bank's budget, in a game alone: each moves toward its target by no more than the
   * config's share, its costs following, and its brand toward the log of its budget over what it
   * filed. `payoutHeld` is the share of its payout as filed each bank's capital plan lets it pay;
   * `turned(b)` true for a bank turning around under a public action.
   */
  step(state: IndustryState, payoutHeld: ArrayLike<number> | null, turned: (bank: number) => boolean): void;
}

export function createIndustryMarketing(config: MarketingConfig, model: IndustryModel): IndustryMarketing {
  const n = model.count;
  const { sheet, books } = model;
  const L = sheet.count;
  const rule = config.otherBanks;
  // What each bank earned on its assets as it filed, where it filed a year; NaN where it cannot show it.
  const net = model.column(model.config.income.netIncome);
  const average = model.column(model.config.income.averageAssets);
  const filedReturn = Float64Array.from({ length: n }, (_, b) => (model.established[b] === 1 && (average[b] as number) > 0 ? (net[b] as number) / (average[b] as number) : Number.NaN));

  /** By bank, this month: its loans over deposits outgrown since the start, and its return over the last year over what it filed (NaN where it cannot show one). */
  const gapOf = new Float64Array(n);
  const returnOf = new Float64Array(n);
  const wantedOf = new Float64Array(n);
  /** By bank: its assets at the last month end, dollars: what weighs its budget. */
  const budgetBase = (state: IndustryState, b: number): number => {
    const last = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
    return state.results[(last * n + b) * R + RESULT_AT.assets] as number;
  };

  function step(state: IndustryState, payoutHeld: ArrayLike<number> | null, turned: (bank: number) => boolean): void {
    const decay = config.brand.decay;
    // Each bank's funding and earnings against where it started, and the industry's, weighted by deposits: a bank spends more or
    // less as it stands against the banks as a whole, so that the industry keeps its standing against credit unions and the rest.
    let weight = 0;
    let gaps = 0;
    let earnedWeight = 0;
    let returns = 0;
    for (let b = 0; b < n; b++) {
      gapOf[b] = 0;
      returnOf[b] = Number.NaN;
      if (!((model.marketingRate[b] as number) > 0) || (state.closed[b] as number) >= 0) continue;
      let loans = 0;
      for (const book of books) loans += state.sheet[b * L + book.line] as number;
      let deposits = 0;
      for (const entry of sheet.deposits) deposits += state.sheet[b * L + entry.line] as number;
      const start = model.loansToDeposits[b] as number;
      if (start > 0 && deposits > 0) {
        gapOf[b] = loans / deposits - start;
        weight += deposits;
        gaps += deposits * (gapOf[b] as number);
      }
      const earned = filedReturn[b] as number;
      if (!Number.isFinite(earned)) continue;
      let income = 0;
      let assets = 0;
      for (let m = 0; m < RESULT_MONTHS; m++) {
        income += state.results[(m * n + b) * R + RESULT_AT.netIncome] as number;
        assets += state.results[(m * n + b) * R + RESULT_AT.assets] as number;
      }
      if (!(assets > 0) || !(deposits > 0)) continue;
      returnOf[b] = income / (assets / RESULT_MONTHS) - earned;
      earnedWeight += deposits;
      returns += deposits * (returnOf[b] as number);
    }
    const industryGap = weight > 0 ? gaps / weight : 0;
    const industryReturn = earnedWeight > 0 ? returns / earnedWeight : 0;
    // What each bank wants against what it filed; then scaled so that the banks together, weighted by their budgets as filed, spend what they filed.
    let spent = 0;
    let filedAll = 0;
    for (let b = 0; b < n; b++) {
      wantedOf[b] = 1;
      const filed = model.marketingRate[b] as number;
      if (!(filed > 0) || (state.closed[b] as number) >= 0) continue;
      let wanted = 1 + rule.perFundingGap * ((gapOf[b] as number) - industryGap);
      if (Number.isFinite(returnOf[b] as number)) wanted *= 1 + rule.perReturn * ((returnOf[b] as number) - industryReturn);
      if (turned(b)) wanted *= rule.turnaround;
      // A bank holding its payout to rebuild its capital spends as much less.
      if (payoutHeld) wanted *= 0.5 + 0.5 * (payoutHeld[b] as number);
      wantedOf[b] = Math.max(0, wanted);
      const budget = filed * Math.max(0, budgetBase(state, b));
      spent += budget * (wantedOf[b] as number);
      filedAll += budget;
    }
    const scale = spent > 0 ? filedAll / spent : 1;
    for (let b = 0; b < n; b++) {
      const filed = model.marketingRate[b] as number;
      if (!(filed > 0) || (state.closed[b] as number) >= 0) continue;
      const target = filed * Math.min(rule.highest, Math.max(rule.lowest, (wantedOf[b] as number) * scale));
      const now = state.marketingRate[b] as number;
      const most = rule.adjustment * now;
      const next = Math.fround(now + Math.min(most, Math.max(-most, target - now)));
      // What it spends over or under its last month's budget is in its costs.
      state.costRate[b] = (state.costRate[b] as number) + (next - now);
      state.marketingRate[b] = next;
      const brand = (state.brand[b] as number) * (1 - decay) + decay * log(next / filed);
      state.brand[b] = Math.abs(brand) < 1e-7 && next === filed ? 0 : brand;
    }
  }

  return { step };
}

/**
 * By bank, what its marketing against where it stood at the start multiplies its pull on what moves:
 * its response at its budget over the response at what it filed, to `responseBeta`, times e to
 * `brandBeta` times its brand. Returns false where every bank stands where it started: nothing is
 * multiplied (`out` is then left as it was).
 */
export function marketingFactors(config: MarketingConfig, model: IndustryModel, banks: IndustryState, out: Float64Array): boolean {
  const { half, responseBeta, brandBeta } = config.otherBanks;
  const response = (rate: number) => rate / (rate + half);
  let any = false;
  for (let b = 0; b < out.length; b++) {
    const rate = banks.marketingRate[b] as number;
    const filed = model.marketingRate[b] as number;
    const brand = banks.brand[b] as number;
    if (rate === filed && brand === 0) {
      out[b] = 1;
      continue;
    }
    any = true;
    out[b] = pow((1 + response(rate)) / (1 + response(filed)), responseBeta) * exp(brandBeta * brand);
  }
  return any;
}

/** By bank: what it spends on marketing a month, dollars: its budget over assets times its assets at the last month end. */
export function marketingBudget(banks: IndustryState, bank: number): number {
  const n = banks.marketingRate.length;
  const last = (((banks.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
  if ((banks.closed[bank] as number) >= 0) return 0;
  return ((banks.marketingRate[bank] as number) * Math.max(0, banks.results[(last * n + bank) * R + RESULT_AT.assets] as number)) / MONTHS_PER_YEAR;
}

const peerMaps = new WeakMap<IndustryModel, Map<number, { readonly p25: number; readonly median: number; readonly p75: number }>>();

/** The marketing over assets the banks of a peer group filed: its quartiles and median among those that itemised it, for a bank of `assets` dollars (11 §4.4's peer markers). Null where the group has no such bank with a year of filings. */
export function peerMarketing(model: IndustryModel, assets: number): { readonly p25: number; readonly median: number; readonly p75: number } | null {
  let group = 0;
  model.peerGroups.forEach((entry, g) => {
    if (assets >= entry.minAssets) group = g;
  });
  let known = peerMaps.get(model);
  if (!known) peerMaps.set(model, (known = new Map()));
  const found = known.get(group);
  if (found) return found;
  const values: number[] = [];
  for (let b = 0; b < model.count; b++) if ((model.peerGroup[b] as number) === group && model.established[b] === 1 && model.marketingOwn[b] === 1) values.push(model.marketingRate[b] as number);
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  const at = (share: number) => values[Math.min(values.length - 1, Math.floor(share * (values.length - 1) + 0.5))] as number;
  const made = { p25: at(0.25), median: at(0.5), p75: at(0.75) };
  known.set(group, made);
  return made;
}
