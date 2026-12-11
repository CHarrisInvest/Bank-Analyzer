/**
 * Media markets (11 §4.2; 05 §4.3; OWNER_DECISIONS.md 7.P5): where marketing is bought. A county's
 * media market is the metropolitan area it is in, or the county itself outside one (DMA ≈ MSA).
 * What a channel costs there rises with every bank's spend on it for each of the market's households
 * against the nation's at the start, by the channel's congestion exponent. The other banks spend
 * their budgets over their counties as their deposits stood at the start. Built once per engine from
 * the market data; never part of a save.
 */
import type { MarketingConfig } from '@denovo/config';
import { MARKETING_CHANNELS } from '@denovo/config';
import { pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryModel } from '../industry/model';
import { BANK, type MarketModel } from './model';

const N = MARKETING_CHANNELS.length;

export interface MediaModel {
  readonly counties: number;
  /** By county: its media market. */
  readonly marketOf: Int32Array;
  readonly markets: number;
  /** By county and by media market: households (where the market data carries none, its deposits over a household's). */
  readonly households: Float64Array;
  readonly marketHouseholds: Float64Array;
  /** Each media market's banks and the share of each one's budget spent there, as its deposits stood at the start: `marketBank[marketStart[j] .. marketStart[j + 1]]`. */
  readonly marketStart: Int32Array;
  readonly marketBank: Int32Array;
  readonly marketShare: Float64Array;
  /** By channel: what every bank spent on it a month for each of the nation's households at the start, dollars: a market's price is set against it. */
  readonly reference: Float64Array;
}

export function buildMediaModel(config: MarketingConfig, model: MarketModel, industry: IndustryModel): MediaModel {
  const C = model.counties;
  const geo = model.assets.geo.counties;
  const metros = model.assets.metros?.cbsas ?? [];
  // A county in a metropolitan area buys its media there; one outside buys its own.
  const key = new Int32Array(C);
  for (let c = 0; c < C; c++) {
    const cbsa = geo[c]?.cbsa ?? null;
    key[c] = cbsa !== null && metros[cbsa]?.type === 'metro' ? cbsa : metros.length + c;
  }
  const ids = [...new Set(key)].sort((a, b) => a - b);
  const position = new Map(ids.map((id, j) => [id, j]));
  const marketOf = Int32Array.from(key, (id) => position.get(id) as number);
  const markets = ids.length;
  const S = model.segments.length;
  const listed = model.assets.incomes?.households;
  const households = new Float64Array(C);
  for (let c = 0; c < C; c++) {
    const count = listed ? (listed[c] as number) : Number.NaN;
    if (Number.isFinite(count) && count > 0) households[c] = count;
    else {
      let held = 0;
      for (let s = 0; s < S; s++) held += model.startSegments[c * S + s] as number;
      households[c] = held / config.reach.depositsPerHousehold;
    }
  }
  const marketHouseholds = new Float64Array(markets);
  for (let c = 0; c < C; c++) marketHouseholds[marketOf[c] as number] = (marketHouseholds[marketOf[c] as number] as number) + (households[c] as number);

  // Each bank's deposits at the start by media market, as shares of its deposits in the markets.
  const n = industry.count;
  const byBank = new Map<number, Map<number, number>>();
  const held = new Float64Array(n);
  for (let h = 0; h < model.holders; h++) {
    if (model.holderKind[h] !== BANK) continue;
    const b = model.holderOwner[h] as number;
    const amount = model.startDeposits[h] as number;
    if (!(amount > 0)) continue;
    held[b] = (held[b] as number) + amount;
    const j = marketOf[model.holderCounty[h] as number] as number;
    let found = byBank.get(j);
    if (!found) byBank.set(j, (found = new Map()));
    found.set(b, (found.get(b) ?? 0) + amount);
  }
  const marketStart = new Int32Array(markets + 1);
  const banks: number[] = [];
  const shares: number[] = [];
  for (let j = 0; j < markets; j++) {
    marketStart[j] = banks.length;
    const found = byBank.get(j);
    if (!found) continue;
    for (const b of [...found.keys()].sort((x, y) => x - y)) {
      banks.push(b);
      shares.push((found.get(b) as number) / (held[b] as number));
    }
  }
  marketStart[markets] = banks.length;

  // What every bank spent a month at the start, spread over the channels as the other banks spread theirs, for each of the nation's households.
  const assets = startAssets(industry);
  let spent = 0;
  for (let b = 0; b < n; b++) if ((held[b] as number) > 0) spent += ((industry.marketingRate[b] as number) * (assets[b] as number)) / MONTHS_PER_YEAR;
  let everyone = 0;
  for (let c = 0; c < C; c++) everyone += households[c] as number;
  const reference = Float64Array.from(MARKETING_CHANNELS, (id) => (everyone > 0 ? (spent * config.channels[id].otherBanks) / everyone : 0));
  return { counties: C, marketOf, markets, households, marketHouseholds, marketStart, marketBank: Int32Array.from(banks), marketShare: Float64Array.from(shares), reference };
}

/** By bank: its assets at the start, dollars. */
function startAssets(industry: IndustryModel): Float64Array {
  const { sheet } = industry;
  const out = new Float64Array(industry.count);
  sheet.columns.forEach((name, line) => {
    const sign = sheet.assetSign[line] as number;
    if (sign === 0) return;
    const values = industry.column(name);
    for (let b = 0; b < industry.count; b++) out[b] = (out[b] as number) + sign * (values[b] as number);
  });
  return out;
}

/**
 * What each channel costs in a county's media market against the nation's price at the start: every
 * bank's spend on it there this month for each of the market's households, in dollars of the start
 * (`prices` deflates them), over the nation's at the start, to the channel's congestion exponent,
 * within the bounds of `prices` in the config.
 * `budget(b)` is what bank b spends a month, dollars; `own` what the player spends there on each
 * channel this month, dollars. Writes the channels' indexes to `out` from `at`.
 */
export function mediaPrices(config: MarketingConfig, media: MediaModel, county: number, budget: (bank: number) => number, own: ArrayLike<number>, prices: number, out: Float64Array, at = 0): void {
  const j = media.marketOf[county] as number;
  let others = 0;
  for (let k = media.marketStart[j] as number; k < (media.marketStart[j + 1] as number); k++) others += budget(media.marketBank[k] as number) * (media.marketShare[k] as number);
  const people = media.marketHouseholds[j] as number;
  MARKETING_CHANNELS.forEach((id, c) => {
    const spec = config.channels[id];
    const reference = media.reference[c] as number;
    const spent = Math.max(0, (others * spec.otherBanks + (own[c] as number)) / Math.max(prices, 1e-9));
    out[at + c] = spec.congestion > 0 && reference > 0 && people > 0 ? Math.min(config.prices.highest, Math.max(config.prices.lowest, pow(Math.max(spent, 1e-12) / people / reference, spec.congestion))) : 1;
  });
}

export const CHANNEL_COUNT = N;
