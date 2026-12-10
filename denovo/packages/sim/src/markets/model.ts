/**
 * The county markets' fixed layout (05_markets_and_geography.md §1-§2, §4.1): which banks and
 * credit unions have offices in which county, the national pools of deposits held away from
 * branches, and the loan markets. Built once per engine from the pipeline's files; never part of
 * a save. What each holder holds is in `state.ts`.
 */
import type { MarketDynamicsConfig, MarketStructureConfig } from '@denovo/config';
import { DEPOSIT_CHANNELS, type ColumnArray, type ColumnTable, type CreditUnionsFile, type DepositChannel, type DepositModelsFile, type DepositTamMeta, type GeoIndex, type GeoMsas, type GeoStates, type LoanFeeTamMeta, type LoanFootprintMeta } from '@denovo/data-schema';
import type { IndustryModel } from '../industry/model';
import { segmentLineWeights } from './clearing';

/** The market files a game starts from, as the host loaded them. */
export interface MarketAssets {
  readonly geo: GeoIndex;
  /** `geo/states.json`: needed only to find a county by its name and state, for a save made before counties were kept by position. */
  readonly states?: GeoStates;
  /** `institutions/branches.bin`. */
  readonly branches: ColumnTable;
  readonly depositModels: DepositModelsFile;
  readonly creditUnions: CreditUnionsFile;
  readonly depositTam: { readonly meta: DepositTamMeta; readonly table: ColumnTable };
  readonly loanTam: { readonly meta: LoanFeeTamMeta; readonly table: ColumnTable };
  readonly loanFootprint: { readonly meta: LoanFootprintMeta; readonly table: ColumnTable };
  /** `geo/msas.json`: which counties make up each metropolitan area. Without it a county's income is set against its state's (CRA). */
  readonly metros?: GeoMsas;
  /**
   * By county, from `markets/county-features.*`: median household income and households. They place
   * the low- and moderate-income geographies the Community Reinvestment Act looks for (10 §13).
   * Without them every county stands at its area's median.
   */
  readonly incomes?: { readonly median: ColumnArray; readonly households: ColumnArray };
  /**
   * By county, from `markets/county-features.*`: business payroll and employment, a year. What a
   * county's pay stands at against the nation's sets the bank's pay there (13 §2.1). Without them
   * every county pays the nation's average.
   */
  readonly wages?: { readonly payroll: ColumnArray; readonly employment: ColumnArray };
  /**
   * By county, from `markets/county-features.*`: the price parity for housing, 1 the nation's.
   * What space costs there sets the rent of the bank's offices (13 §7.1). Without it every county
   * stands at the nation's price.
   */
  readonly housing?: ColumnArray;
}

/** Who a holder of deposits in a county is: a bank with offices there, a credit union with offices there, or all banks reaching it through one channel. */
export const HOLDER_KINDS = ['bank', 'creditUnion', 'channel'] as const;
export type HolderKind = (typeof HOLDER_KINDS)[number];
export const BANK = 0;
export const CREDIT_UNION = 1;
export const CHANNEL = 2;

export interface LoanMarketModel {
  readonly id: string;
  readonly label: string;
  /** Position of the market's loan book among the industry's books. */
  readonly book: number;
  /** Ids of the loan catalog's products that lend in this market. */
  readonly products: readonly string[];
  /** New lending in a year over loans outstanding, nationally: the share of credit unions' and other lenders' loans that is repaid in a year. */
  readonly turnover: number;
  /** County stock of the whole market at the start, all lenders, by county. */
  readonly stock: ColumnArray;
  /** Shares of every county's stock held by credit unions and by lenders that are neither banks nor credit unions. */
  readonly creditUnionShare: number;
  readonly otherShare: number;
  /** Banks' share of the stock, as the pipeline placed the banks' books. */
  readonly bankShare: number;
}

export interface MarketModel {
  readonly config: MarketStructureConfig;
  readonly counties: number;
  readonly segments: readonly string[];
  readonly channels: readonly DepositChannel[];
  readonly creditUnions: CreditUnionsFile['creditUnions'];

  /**
   * Holders of deposits, county by county: within a county the banks with offices there, then the
   * credit unions with offices there, then one holder for each channel. `countyStart[c]` to
   * `countyStart[c + 1]` are county c's.
   */
  readonly holders: number;
  readonly countyStart: Int32Array;
  readonly holderCounty: Int32Array;
  readonly holderKind: Uint8Array;
  /** The bank, the credit union, or the position of the channel. */
  readonly holderOwner: Int32Array;
  /** Offices behind a bank or credit union holder: full-service branches, and limited ones. */
  readonly fullService: Uint16Array;
  readonly limited: Uint16Array;
  /** Deposits of each holder at the start, all segments, dollars. */
  readonly startDeposits: Float64Array;
  /** For a credit union holder, its shares by segment as a share of its total: holder × segment (zero for other holders). */
  readonly creditUnionMix: Float64Array;

  /** Bank and county pairs with offices, in holder order; a pair's loans are indexed by its position here. */
  readonly pairs: number;
  readonly pairHolder: Int32Array;
  readonly pairBank: Int32Array;
  readonly pairCounty: Int32Array;
  /** Position of each holder among the pairs; -1 for a holder that is not a bank. */
  readonly holderPair: Int32Array;
  /** Each bank's pairs: `bankPairs[bankPairStart[b] .. bankPairStart[b + 1]]`. */
  readonly bankPairStart: Int32Array;
  readonly bankPairs: Int32Array;

  /** Deposits a bank holds away from its branches: one pool a bank and channel, with its amount at the start. */
  readonly poolBank: Int32Array;
  readonly poolChannel: Uint8Array;
  readonly poolStart: Float64Array;
  /** Segment totals of each county at the start: county × segment, dollars. Unbanked potential is no segment's. */
  readonly startSegments: Float64Array;
  /** Balances households without an account could bring, by county: part of the market, held by no one. */
  readonly unbanked: ColumnArray;

  readonly loanMarkets: readonly LoanMarketModel[];
  /**
   * A bank's deposits as its balance sheet shows them over its deposits in the county markets, by
   * bank: the two come from different filings and differ for a handful of banks. One where a bank
   * has none of either.
   */
  readonly depositScale: Float64Array;
  /** Segment × deposit line of the industry's sheet: the share of the segment's balances held in lines of that line's type. */
  readonly segmentLines: Float64Array;
  readonly dynamics: MarketDynamicsConfig;
  readonly assets: MarketAssets;
}

/** The position of a county given its name and its state's postal abbreviation, or -1 where the model cannot tell. */
export function countyNamed(model: MarketModel, name: string, state: string): number {
  const states = model.assets.states?.states;
  if (!states) return -1;
  return model.assets.geo.counties.findIndex((county) => county.name === name && states[county.state]?.abbr === state);
}

function need(table: ColumnTable, name: string, file: string): ColumnArray {
  const values = table.columns[name];
  if (!values) throw new RangeError(`${file} has no column ${name}`);
  return values;
}

export function buildMarketModel(config: MarketStructureConfig, dynamics: MarketDynamicsConfig, industry: IndustryModel, assets: MarketAssets): MarketModel {
  const C = assets.geo.counties.length;
  const n = industry.count;
  const { meta: tamMeta, table: tam } = assets.depositTam;
  if (tam.count !== C || assets.loanTam.table.count !== C) throw new RangeError(`the market files hold ${tam.count} and ${assets.loanTam.table.count} counties and the map ${C}`);
  const segments = [...tamMeta.segments] as string[];
  const S = segments.length;
  const segmentAt = (id: string, what: string): number => {
    const at = segments.indexOf(id);
    if (at < 0) throw new RangeError(`markets/structure.json names the segment ${id} for ${what}, which markets/deposit-tam.json does not have`);
    return at;
  };
  for (const [kind, weights] of Object.entries(config.deposits.affinity)) {
    for (const id of Object.keys(weights)) segmentAt(id, `the ${kind} affinity`);
    const absent = segments.filter((id) => weights[id] === undefined);
    if (absent.length > 0) throw new RangeError(`markets/structure.json gives the ${kind} affinity no weight for ${absent.join(', ')}`);
  }

  // ---- Offices: a bank's offices and deposits in each county ----
  const branches = assets.branches;
  const inst = need(branches, 'inst', 'institutions/branches.bin');
  const county = need(branches, 'county', 'institutions/branches.bin');
  const serviceType = need(branches, 'serviceType', 'institutions/branches.bin');
  const adjusted = need(branches, 'adjustedDeposits', 'institutions/branches.bin');
  const full = new Set(config.offices.fullService);
  const limited = new Set(config.offices.limited);
  interface Presence {
    deposits: number;
    full: number;
    limited: number;
  }
  const byCounty: { banks: Map<number, Presence>; unions: Map<number, Presence> }[] = Array.from({ length: C }, () => ({ banks: new Map(), unions: new Map() }));
  for (let i = 0; i < branches.count; i++) {
    const b = inst[i] as number;
    const c = county[i] as number;
    if (b >= n || c >= C) throw new RangeError(`institutions/branches.bin: office ${i} names bank ${b} in county ${c}`);
    const banks = (byCounty[c] as (typeof byCounty)[number]).banks;
    const held = banks.get(b) ?? { deposits: 0, full: 0, limited: 0 };
    held.deposits += adjusted[i] as number;
    if (full.has(serviceType[i] as number)) held.full += 1;
    else if (limited.has(serviceType[i] as number)) held.limited += 1;
    banks.set(b, held);
  }
  const unions = assets.creditUnions.creditUnions;
  unions.forEach((union, u) => {
    for (const place of union.counties) {
      if (place.county >= C) throw new RangeError(`institutions/credit-unions.json: ${union.name} has offices in county ${place.county}`);
      (byCounty[place.county] as (typeof byCounty)[number]).unions.set(u, { deposits: place.shares, full: place.branches, limited: 0 });
    }
  });

  // ---- Pools: deposits a bank holds away from its branches, spread over counties by its channel's weights ----
  const channels = [...DEPOSIT_CHANNELS];
  const pools = assets.depositModels.pools;
  const channelStart = channels.map(() => new Float64Array(C));
  const countyState = assets.geo.counties.map((entry) => entry.state);
  for (const pool of pools) {
    if (pool.inst >= n) throw new RangeError(`institutions/deposit-models.json: a pool names bank ${pool.inst}`);
    const weights = need(tam, tamMeta.channelWeights[pool.channel] ?? '', 'markets/deposit-tam.bin');
    const states = pool.states ? new Set(pool.states) : null;
    let total = 0;
    for (let c = 0; c < C; c++) if (!states || states.has(countyState[c] as number)) total += weights[c] as number;
    if (!(total > 0)) throw new RangeError(`institutions/deposit-models.json: the ${pool.channel} pool of bank ${pool.inst} reaches no county`);
    const into = channelStart[channels.indexOf(pool.channel)] as Float64Array;
    for (let c = 0; c < C; c++) if (!states || states.has(countyState[c] as number)) into[c] = (into[c] as number) + (pool.amount * (weights[c] as number)) / total;
  }

  // ---- Holders, county by county ----
  const counts = byCounty.map((entry) => entry.banks.size + entry.unions.size + channels.length);
  const H = counts.reduce((sum, count) => sum + count, 0);
  const countyStart = new Int32Array(C + 1);
  const holderCounty = new Int32Array(H);
  const holderKind = new Uint8Array(H);
  const holderOwner = new Int32Array(H);
  const fullService = new Uint16Array(H);
  const limitedOffices = new Uint16Array(H);
  const startDeposits = new Float64Array(H);
  const creditUnionMix = new Float64Array(H * S);
  const holderPair = new Int32Array(H).fill(-1);
  const pairHolder: number[] = [];
  const mixSegments = [segmentAt(config.deposits.creditUnionSegments.drafts, 'credit union drafts'), segmentAt(config.deposits.creditUnionSegments.savings, 'credit union savings'), segmentAt(config.deposits.creditUnionSegments.certificates, 'credit union certificates')];
  let h = 0;
  const ascending = (a: readonly [number, Presence], b: readonly [number, Presence]) => a[0] - b[0];
  for (let c = 0; c < C; c++) {
    countyStart[c] = h;
    const entry = byCounty[c] as (typeof byCounty)[number];
    const place = (kind: number, owner: number, presence: Presence) => {
      holderCounty[h] = c;
      holderKind[h] = kind;
      holderOwner[h] = owner;
      fullService[h] = presence.full;
      limitedOffices[h] = presence.limited;
      startDeposits[h] = presence.deposits;
      h += 1;
    };
    for (const [bank, presence] of [...entry.banks].sort(ascending)) {
      holderPair[h] = pairHolder.length;
      pairHolder.push(h);
      place(BANK, bank, presence);
    }
    for (const [u, presence] of [...entry.unions].sort(ascending)) {
      const { drafts, savings, certificates } = (unions[u] as (typeof unions)[number]).sharesByType;
      const byType = [drafts, savings, certificates];
      const typed = drafts + savings + certificates;
      // A credit union that reports no split of its shares holds savings.
      byType.forEach((amount, k) => {
        const at = h * S + (mixSegments[k] as number);
        creditUnionMix[at] = (creditUnionMix[at] as number) + (typed > 0 ? amount / typed : k === 1 ? 1 : 0);
      });
      place(CREDIT_UNION, u, presence);
    }
    channels.forEach((_, k) => place(CHANNEL, k, { deposits: (channelStart[k] as Float64Array)[c] as number, full: 0, limited: 0 }));
  }
  countyStart[C] = h;

  // ---- Bank and county pairs ----
  const P = pairHolder.length;
  const pairBank = Int32Array.from(pairHolder, (holder) => holderOwner[holder] as number);
  const pairCounty = Int32Array.from(pairHolder, (holder) => holderCounty[holder] as number);
  const bankPairStart = new Int32Array(n + 1);
  for (let p = 0; p < P; p++) bankPairStart[(pairBank[p] as number) + 1] = (bankPairStart[(pairBank[p] as number) + 1] as number) + 1;
  for (let b = 0; b < n; b++) bankPairStart[b + 1] = (bankPairStart[b + 1] as number) + (bankPairStart[b] as number);
  const filled = Int32Array.from(bankPairStart.subarray(0, n));
  const bankPairs = new Int32Array(P);
  for (let p = 0; p < P; p++) {
    const b = pairBank[p] as number;
    bankPairs[filled[b] as number] = p;
    filled[b] = (filled[b] as number) + 1;
  }

  // ---- County segment totals ----
  const startSegments = new Float64Array(C * S);
  segments.forEach((id, s) => {
    const values = need(tam, `tam${id.charAt(0).toUpperCase()}${id.slice(1)}`, 'markets/deposit-tam.bin');
    for (let c = 0; c < C; c++) startSegments[c * S + s] = values[c] as number;
  });

  // ---- Loan markets ----
  const footprint = assets.loanFootprint.meta;
  const loanMarkets: LoanMarketModel[] = assets.loanTam.meta.loans.map((market) => {
    const book = industry.books.findIndex((entry) => entry.id === market.id);
    if (book < 0) throw new RangeError(`markets/loan-fee-tam.json has the loan market ${market.id}, which is not a loan book of the seeds`);
    const placed = footprint.markets.find((entry) => entry.id === market.id);
    if (!placed) throw new RangeError(`institutions/loan-footprint.json has no column for the loan market ${market.id}`);
    return {
      id: market.id,
      label: market.label,
      book,
      products: market.products,
      turnover: Math.min(1, market.flow.turnover),
      stock: need(assets.loanTam.table, market.stockColumn, 'markets/loan-fee-tam.bin'),
      creditUnionShare: market.national.stock > 0 ? market.national.creditUnions / market.national.stock : 0,
      otherShare: market.otherShare,
      bankShare: placed.bankShare,
    };
  });

  // ---- A bank's deposits on its balance sheet against its deposits in the markets ----
  const poolBank = Int32Array.from(pools, (pool) => pool.inst);
  const poolChannel = Uint8Array.from(pools, (pool) => channels.indexOf(pool.channel));
  const poolStart = Float64Array.from(pools, (pool) => pool.amount);
  const inMarkets = new Float64Array(n);
  for (let p = 0; p < P; p++) inMarkets[pairBank[p] as number] = (inMarkets[pairBank[p] as number] as number) + (startDeposits[pairHolder[p] as number] as number);
  pools.forEach((pool) => (inMarkets[pool.inst] = (inMarkets[pool.inst] as number) + pool.amount));
  const domestic = industry.sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => industry.column(industry.sheet.columns[entry.line] as string));
  const depositScale = new Float64Array(n).fill(1);
  for (let b = 0; b < n; b++) {
    let onSheet = 0;
    for (const values of domestic) onSheet += values[b] as number;
    if ((inMarkets[b] as number) > 0 && onSheet > 0) depositScale[b] = onSheet / (inMarkets[b] as number);
  }

  return {
    config,
    counties: C,
    segments,
    channels,
    creditUnions: unions,
    holders: H,
    countyStart,
    holderCounty,
    holderKind,
    holderOwner,
    fullService,
    limited: limitedOffices,
    startDeposits,
    creditUnionMix,
    pairs: P,
    pairHolder: Int32Array.from(pairHolder),
    pairBank,
    pairCounty,
    holderPair,
    bankPairStart,
    bankPairs,
    poolBank,
    poolChannel,
    poolStart,
    startSegments,
    unbanked: need(tam, 'unbankedPotential', 'markets/deposit-tam.bin'),
    loanMarkets,
    depositScale,
    segmentLines: segmentLineWeights(dynamics, segments, industry),
    dynamics,
    assets,
  };
}
