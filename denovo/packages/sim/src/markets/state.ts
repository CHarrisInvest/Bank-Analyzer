/**
 * What each holder holds in each county market (05_markets_and_geography.md §2): deposits by
 * segment, loans by market. Dollars. Seeded from the pipeline's files, saved with the game.
 */
import type { IndustryModel } from '../industry/model';
import type { IndustryState } from '../industry/state';
import { segmentRates } from './clearing';
import type { Guest } from './guest';
import { BANK, CHANNEL, CREDIT_UNION, type MarketModel } from './model';

/** Most a market may be off by, in dollars (CLAUDE.md §5). */
export const MARKET_TOLERANCE = 1;

export interface MarketState {
  programs?:Float64Array; // County by market segment, cents.
  /** Holder × segment: deposits held, dollars. */
  deposits: Float64Array;
  /** County × segment: the deposits of the county's holders together. Unbanked potential is on top of it. */
  segments: Float64Array;
  /** By pool: the bank's share of all deposits that reach counties through its channel. A channel's shares add to 1. */
  poolShare: Float64Array;
  /** Bank-and-county pair × loan market: loans the bank holds in a county where it has offices. */
  loanLocal: Float64Array;
  /** County × loan market: loans held by banks with no office in the county, together. */
  loanRemote: Float64Array;
  /** Bank × loan market: the bank's share of all loans banks hold away from their offices. A market's shares add to 1. */
  remoteShare: Float64Array;
  /** County × loan market: loans held by credit unions, and by lenders that are neither banks nor credit unions. */
  loanCreditUnions: Float64Array;
  loanOther: Float64Array;
  /** Bank × segment: the rate customers take the bank to be paying the segment, which follows what it offers with a lag. */
  perceivedRate: Float32Array;
  /**
   * Bank × segment: the rate customers expect of the bank: where its own following of the policy
   * rate puts it, before anything it adds or takes off for its funding, seen with the same lag.
   * Customers have long lived with how a bank's rates stand and move against other banks'; only
   * what it pays beyond that shifts them.
   */
  habitRate: Float32Array;
  /**
   * By bank: the bank that now holds its offices, its pools of deposits through channels and its
   * loans in the markets (itself, unless a buyer took them when it failed: 10 §10, 16 §7); and its
   * deposits on its balance sheet over its deposits in the markets, which starts at the model's and
   * moves as a buyer takes another bank's deposits in both.
   */
  owner: Int32Array;
  scale: Float64Array;
}

/** The bank that holds what `bank` held in the markets. */
export function ownerOf(state: MarketState, bank: number): number {
  return state.owner[bank] as number;
}

/**
 * Splits each holder's deposits in one county over the segments so that the holders add up to
 * the segment totals: start from how each kind of holder leans, then rescale columns and rows in
 * turn. The last pass fixes the rows, so every holder's total is exact.
 */
function fitCounty(cells: Float64Array, rows: number, S: number, rowTotals: ArrayLike<number>, columnTotals: ArrayLike<number>, maxIterations: number, tolerance: number): void {
  for (let pass = 0; pass < maxIterations; pass++) {
    let worst = 0;
    for (let s = 0; s < S; s++) {
      let sum = 0;
      for (let r = 0; r < rows; r++) sum += cells[r * S + s] as number;
      const target = columnTotals[s] as number;
      if (sum > 0) {
        const factor = target / sum;
        worst = Math.max(worst, Math.abs(factor - 1));
        for (let r = 0; r < rows; r++) cells[r * S + s] = (cells[r * S + s] as number) * factor;
      }
    }
    for (let r = 0; r < rows; r++) {
      let sum = 0;
      for (let s = 0; s < S; s++) sum += cells[r * S + s] as number;
      const target = rowTotals[r] as number;
      if (sum > 0) {
        const factor = target / sum;
        worst = Math.max(worst, Math.abs(factor - 1));
        for (let s = 0; s < S; s++) cells[r * S + s] = (cells[r * S + s] as number) * factor;
      }
    }
    if (worst < tolerance) return;
  }
}

/** The markets as the pipeline's files show them: every holder's deposits by segment and every bank's loans by county. */
export function createMarketState(model: MarketModel, industry: IndustryModel, banks: IndustryState): MarketState {
  const { counties: C, holders: H, pairs: P, segments, channels, config } = model;
  const S = segments.length;
  const M = model.loanMarkets.length;
  const n = industry.count;
  const state: MarketState = {
    deposits: new Float64Array(H * S),
    segments: new Float64Array(C * S),
    poolShare: new Float64Array(model.poolStart.length),
    loanLocal: new Float64Array(P * M),
    loanRemote: new Float64Array(C * M),
    remoteShare: new Float64Array(n * M),
    loanCreditUnions: new Float64Array(C * M),
    loanOther: new Float64Array(C * M),
    // At the start customers know what every bank pays.
    perceivedRate: Float32Array.from(segmentRates(model.segmentLines, S, industry, banks, new Float64Array(n * S))),
    habitRate: Float32Array.from(segmentRates(model.segmentLines, S, industry, banks, new Float64Array(n * S), false)),
    owner: Int32Array.from({ length: n }, (_, b) => b),
    scale: Float64Array.from(model.depositScale),
  };

  // ---- Deposits: credit unions by their own mix, banks and channels fitted to what the segments have left ----
  const floor = config.deposits.affinityFloor;
  const lean = [config.deposits.affinity.branch, ...channels.map((channel) => config.deposits.affinity[channel])].map((weights) => segments.map((id) => Math.max(floor, weights[id] ?? 0)));
  const left = new Float64Array(S);
  for (let c = 0; c < C; c++) {
    const from = model.countyStart[c] as number;
    const to = model.countyStart[c + 1] as number;
    for (let s = 0; s < S; s++) left[s] = model.startSegments[c * S + s] as number;
    const fitted: number[] = [];
    for (let h = from; h < to; h++) {
      const held = model.startDeposits[h] as number;
      if (model.holderKind[h] === CREDIT_UNION) {
        for (let s = 0; s < S; s++) {
          const amount = held * (model.creditUnionMix[h * S + s] as number);
          state.deposits[h * S + s] = amount;
          left[s] = (left[s] as number) - amount;
        }
      } else if (held > 0) fitted.push(h);
    }
    if (fitted.length > 0) {
      // The segments' totals are scaled to what these holders hold: the holders' totals tie to the banks and are kept exact.
      let rowsTotal = 0;
      for (const h of fitted) rowsTotal += model.startDeposits[h] as number;
      let columnsTotal = 0;
      for (let s = 0; s < S; s++) {
        left[s] = Math.max(0, left[s] as number);
        columnsTotal += left[s] as number;
      }
      const columns = Float64Array.from(left, (amount) => (columnsTotal > 0 ? (amount * rowsTotal) / columnsTotal : rowsTotal / S));
      const cells = new Float64Array(fitted.length * S);
      const rows = fitted.map((h) => model.startDeposits[h] as number);
      fitted.forEach((h, r) => {
        const weights = lean[model.holderKind[h] === CHANNEL ? 1 + (model.holderOwner[h] as number) : 0] as number[];
        for (let s = 0; s < S; s++) cells[r * S + s] = (rows[r] as number) * (weights[s] as number) * (columns[s] as number);
      });
      fitCounty(cells, fitted.length, S, rows, columns, config.deposits.fit.maxIterations, config.deposits.fit.tolerance);
      fitted.forEach((h, r) => {
        for (let s = 0; s < S; s++) state.deposits[h * S + s] = cells[r * S + s] as number;
      });
    }
    for (let h = from; h < to; h++) for (let s = 0; s < S; s++) state.segments[c * S + s] = (state.segments[c * S + s] as number) + (state.deposits[h * S + s] as number);
  }
  const channelTotal = new Float64Array(channels.length);
  model.poolStart.forEach((amount, k) => (channelTotal[model.poolChannel[k] as number] = (channelTotal[model.poolChannel[k] as number] as number) + amount));
  model.poolStart.forEach((amount, k) => (state.poolShare[k] = amount / (channelTotal[model.poolChannel[k] as number] as number)));

  // ---- Loans: each bank's book in the counties of its offices, and the rest of it wherever no local bank lends ----
  const footprint = model.assets.loanFootprint;
  const rowBank = footprint.table.columns[footprint.meta.instColumn] as ArrayLike<number>;
  const rowCounty = footprint.table.columns[footprint.meta.countyColumn] as ArrayLike<number>;
  const pairOf = new Map<number, number>();
  for (let p = 0; p < P; p++) pairOf.set((model.pairBank[p] as number) * C + (model.pairCounty[p] as number), p);
  const rowPair = Int32Array.from({ length: footprint.table.count }, (_, row) => {
    const pair = pairOf.get((rowBank[row] as number) * C + (rowCounty[row] as number));
    if (pair === undefined) throw new RangeError(`institutions/loan-footprint.bin: bank ${rowBank[row]} lends in county ${rowCounty[row]}, where it has no office`);
    return pair;
  });
  const remote = new Float64Array(n);
  model.loanMarkets.forEach((market, m) => {
    const amounts = footprint.table.columns[footprint.meta.markets.find((entry) => entry.id === market.id)?.column ?? ''] as ArrayLike<number>;
    const book = industry.column(industry.sheet.columns[industry.books[market.book]?.line ?? 0] as string);
    remote.fill(0);
    for (let row = 0; row < rowPair.length; row++) {
      const p = rowPair[row] as number;
      state.loanLocal[p * M + m] = amounts[row] as number;
      remote[model.pairBank[p] as number] = (remote[model.pairBank[p] as number] as number) + (amounts[row] as number);
    }
    // What the bank's book holds beyond its own counties is lent away from its offices. The
    // placement was stored in single precision: a bank it puts a few dollars over its book is cut back to it.
    let away = 0;
    for (let b = 0; b < n; b++) {
      const owed = book[b] as number;
      const local = remote[b] as number;
      if (local > owed) {
        const factor = local > 0 ? owed / local : 0;
        for (let i = model.bankPairStart[b] as number; i < (model.bankPairStart[b + 1] as number); i++) state.loanLocal[(model.bankPairs[i] as number) * M + m] = (state.loanLocal[(model.bankPairs[i] as number) * M + m] as number) * factor;
        remote[b] = 0;
      } else remote[b] = owed - local;
      away += remote[b] as number;
    }
    for (let b = 0; b < n; b++) state.remoteShare[b * M + m] = away > 0 ? (remote[b] as number) / away : 0;
    // A county's unserved loans: what banks hold there beyond the banks with offices there.
    const unserved = new Float64Array(C);
    for (let c = 0; c < C; c++) unserved[c] = (market.stock[c] as number) * market.bankShare;
    for (let p = 0; p < P; p++) unserved[model.pairCounty[p] as number] = (unserved[model.pairCounty[p] as number] as number) - (state.loanLocal[p * M + m] as number);
    let room = 0;
    let stock = 0;
    for (let c = 0; c < C; c++) {
      unserved[c] = Math.max(0, unserved[c] as number);
      room += unserved[c] as number;
      stock += market.stock[c] as number;
    }
    for (let c = 0; c < C; c++) {
      const share = room > 0 ? (unserved[c] as number) / room : stock > 0 ? (market.stock[c] as number) / stock : 1 / C;
      state.loanRemote[c * M + m] = away * share;
      state.loanCreditUnions[c * M + m] = (market.stock[c] as number) * market.creditUnionShare;
      state.loanOther[c * M + m] = (market.stock[c] as number) * market.otherShare;
    }
  });
  return state;
}

/** A bank's deposits in the county markets: its branches' and its share of each channel it reaches counties through, with those of the banks whose offices it took (`state.owner`). */
export function bankMarketDeposits(model: MarketModel, state: MarketState, out: Float64Array): Float64Array {
  const S = model.segments.length;
  out.fill(0);
  const channelTotal = new Float64Array(model.channels.length);
  for (let h = 0; h < model.holders; h++) {
    let held = 0;
    for (let s = 0; s < S; s++) held += state.deposits[h * S + s] as number;
    if (model.holderKind[h] === BANK) {
      const owner = state.owner[model.holderOwner[h] as number] as number;
      out[owner] = (out[owner] as number) + held;
    } else if (model.holderKind[h] === CHANNEL) channelTotal[model.holderOwner[h] as number] = (channelTotal[model.holderOwner[h] as number] as number) + held;
  }
  for (let k = 0; k < state.poolShare.length; k++) {
    const owner = state.owner[model.poolBank[k] as number] as number;
    out[owner] = (out[owner] as number) + (state.poolShare[k] as number) * (channelTotal[model.poolChannel[k] as number] as number);
  }
  return out;
}

/** Why a saved market state cannot be played on this model, or null when it can. */
export function marketStateProblem(model: MarketModel, industry: IndustryModel, state: MarketState): string | null {
  const S = model.segments.length;
  const M = model.loanMarkets.length;
  const lengths: readonly (readonly [ArrayLike<number> | undefined, number])[] = [
    [state.deposits, model.holders * S],
    [state.segments, model.counties * S],
    [state.poolShare, model.poolStart.length],
    [state.loanLocal, model.pairs * M],
    [state.loanRemote, model.counties * M],
    [state.remoteShare, industry.count * M],
    [state.loanCreditUnions, model.counties * M],
    [state.loanOther, model.counties * M],
    [state.perceivedRate, industry.count * S],
    [state.habitRate, industry.count * S],
    [state.owner, industry.count],
    [state.scale, industry.count],
  ];
  if (lengths.some(([list, length]) => !list || list.length !== length)) return 'this save was made with a different set of markets';
  return state.owner.every((owner) => Number.isInteger(owner) && owner >= 0 && owner < industry.count) && state.scale.every((value) => Number.isFinite(value) && value > 0) ? null : 'the owners of the save’s offices are not valid';
}

/**
 * What must hold of the markets at every month end (CLAUDE.md §5.4-§5.6): no holding is below
 * zero; a county's holders add up to its segments, so shares add to 1; each channel's and each
 * loan market's shares add to 1; and every bank's deposits and loans in the markets are the ones
 * on its balance sheet. The player's bank, where it is in the markets, is one more holder of
 * each of its counties.
 */
export function marketFailures(model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState, limit = 5, guest: Guest | null = null): string[] {
  const { counties: C, pairs: P, segments } = model;
  const S = segments.length;
  const M = model.loanMarkets.length;
  const n = industry.count;
  const failures: string[] = [];
  const fail = (text: string) => {
    if (failures.length < limit) failures.push(text);
  };
  const name = (b: number) => industry.banks[b]?.name ?? `bank ${b}`;

  // Deposits: holdings are not negative and add up to the county's segments.
  const guestAt = new Map<number, number>(guest ? guest.counties.map((county, k) => [county, k]) : []);
  for (let c = 0; c < C && failures.length < limit; c++) {
    const k = guestAt.get(c);
    for (let s = 0; s < S; s++) {
      let held = guest && k !== undefined ? (guest.deposits[k * S + s] as number) : 0;
      if(state.programs)held+=Number(state.programs[c*S+s])/100;
      if (held < 0) fail(`county ${c}: the player's bank has $${held} of ${segments[s]} deposits`);
      for (let h = model.countyStart[c] as number; h < (model.countyStart[c + 1] as number); h++) {
        const amount = state.deposits[h * S + s] as number;
        if (amount < 0) fail(`county ${c}: a holder has $${amount} of ${segments[s]} deposits`);
        held += amount;
      }
      const market = state.segments[c * S + s] as number;
      if (!(Math.abs(held - market) < MARKET_TOLERANCE)) fail(`county ${c}: holders of ${segments[s]} deposits add up to $${held} and the market is $${market}`);
    }
  }
  const shares = new Float64Array(model.channels.length);
  for (let k = 0; k < state.poolShare.length; k++) shares[model.poolChannel[k] as number] = (shares[model.poolChannel[k] as number] as number) + (state.poolShare[k] as number);
  const used = new Set(Array.from(model.poolChannel));
  model.channels.forEach((channel, k) => {
    if (used.has(k) && !(Math.abs((shares[k] as number) - 1) < 1e-9)) fail(`banks' shares of the ${channel} channel add up to ${shares[k]}`);
  });

  // Every bank's deposits in the markets are its balance sheet's.
  const inMarkets = bankMarketDeposits(model, state, new Float64Array(n));
  const L = industry.sheet.count;
  const domestic = industry.sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  for (let b = 0; b < n && failures.length < limit; b++) {
    let onSheet = 0;
    for (const line of domestic) onSheet += banks.sheet[b * L + line] as number;
    const expected = (inMarkets[b] as number) * (state.scale[b] as number);
    // A bank with deposits in one source and none in the other cannot be tied; the model leaves its scale at one.
    if ((inMarkets[b] as number) > 0 && onSheet > 0 && !(Math.abs(expected - onSheet) < MARKET_TOLERANCE + 1e-9 * onSheet)) fail(`${name(b)}: deposits in the markets come to $${expected} and its balance sheet has $${onSheet}`);
  }

  // Loans: nothing negative, shares of lending away from offices add to 1, and each bank's loans in the markets are its book.
  const local = new Float64Array(n);
  for (let m = 0; m < M && failures.length < limit; m++) {
    const market = model.loanMarkets[m] as MarketModel['loanMarkets'][number];
    let away = 0;
    for (let c = 0; c < C; c++) {
      const amounts = [state.loanRemote[c * M + m], state.loanCreditUnions[c * M + m], state.loanOther[c * M + m]] as number[];
      if (amounts.some((amount) => amount < 0)) fail(`county ${c}: a holder of ${market.id} loans is below zero`);
      away += amounts[0] as number;
    }
    local.fill(0);
    for (let p = 0; p < P; p++) {
      const amount = state.loanLocal[p * M + m] as number;
      if (amount < 0) fail(`${name(model.pairBank[p] as number)}: $${amount} of ${market.id} loans in county ${model.pairCounty[p]}`);
      const owner = state.owner[model.pairBank[p] as number] as number;
      local[owner] = (local[owner] as number) + amount;
    }
    let shared = 0;
    const line = industry.books[market.book]?.line ?? 0;
    for (let b = 0; b < n; b++) {
      const share = state.remoteShare[b * M + m] as number;
      shared += share;
      const held = (local[b] as number) + share * away;
      const book = banks.sheet[b * L + line] as number;
      if (!(Math.abs(held - book) < MARKET_TOLERANCE + 1e-9 * book)) fail(`${name(b)}: ${market.id} loans in the markets come to $${held} and its book is $${book}`);
    }
    if (away > 0 && !(Math.abs(shared - 1) < 1e-9)) fail(`banks' shares of ${market.id} lending away from their offices add up to ${shared}`);
  }
  return failures;
}

/**
 * Moves the markets with the banks, when nothing else decides who gains and who loses: each
 * bank's deposits and loans in every county change by what its balance sheet changed by, and
 * credit unions and other lenders by `others`. Shares of the channels and of lending away from
 * offices follow. This is how the markets move until competition for the flows is cleared
 * (05_markets_and_geography.md §5); it keeps every market tied to the banks' books.
 */
export function followBanks(model: MarketModel, industry: IndustryModel, state: MarketState, depositFactor: ArrayLike<number> | null, loanFactor: ArrayLike<number>, others: number): void {
  const { counties: C, holders: H, pairs: P, segments } = model;
  const S = segments.length;
  const M = model.loanMarkets.length;
  const n = industry.count;
  const B = industry.books.length;
  if (depositFactor) followDeposits();
  followLoans();

  function followDeposits(): void {
    if (!depositFactor) return;

  // Deposits: what each pool bank holds through its channel grows with the bank; the channel grows by the sum.
  const channelTotal = new Float64Array(model.channels.length);
  for (let h = 0; h < H; h++) {
    if (model.holderKind[h] !== CHANNEL) continue;
    let held = 0;
    for (let s = 0; s < S; s++) held += state.deposits[h * S + s] as number;
    channelTotal[model.holderOwner[h] as number] = (channelTotal[model.holderOwner[h] as number] as number) + held;
  }
  const channelAfter = new Float64Array(model.channels.length);
  const pools = state.poolShare.length;
  const amounts = new Float64Array(pools);
  for (let k = 0; k < pools; k++) {
    amounts[k] = (state.poolShare[k] as number) * (channelTotal[model.poolChannel[k] as number] as number) * (depositFactor[state.owner[model.poolBank[k] as number] as number] as number);
    channelAfter[model.poolChannel[k] as number] = (channelAfter[model.poolChannel[k] as number] as number) + (amounts[k] as number);
  }
  for (let k = 0; k < pools; k++) {
    const total = channelAfter[model.poolChannel[k] as number] as number;
    if (total > 0) state.poolShare[k] = (amounts[k] as number) / total;
  }
  state.segments.fill(0);
  for (let h = 0; h < H; h++) {
    const kind = model.holderKind[h] as number;
    const owner = model.holderOwner[h] as number;
    const factor = kind === BANK ? (depositFactor[state.owner[owner] as number] as number) : kind === CREDIT_UNION ? others : (channelTotal[owner] as number) > 0 ? (channelAfter[owner] as number) / (channelTotal[owner] as number) : 1;
    const county = model.holderCounty[h] as number;
    for (let s = 0; s < S; s++) {
      const held = (state.deposits[h * S + s] as number) * factor;
      state.deposits[h * S + s] = held;
      state.segments[county * S + s] = (state.segments[county * S + s] as number) + held;
    }
  }
  }

  // Loans, market by market.
  function followLoans(): void {
  const away = new Float64Array(n);
  for (let m = 0; m < M; m++) {
    const book = (model.loanMarkets[m] as MarketModel['loanMarkets'][number]).book;
    for (let p = 0; p < P; p++) state.loanLocal[p * M + m] = (state.loanLocal[p * M + m] as number) * (loanFactor[(state.owner[model.pairBank[p] as number] as number) * B + book] as number);
    let before = 0;
    for (let c = 0; c < C; c++) before += state.loanRemote[c * M + m] as number;
    let after = 0;
    for (let b = 0; b < n; b++) {
      away[b] = (state.remoteShare[b * M + m] as number) * before * (loanFactor[b * B + book] as number);
      after += away[b] as number;
    }
    if (after > 0) for (let b = 0; b < n; b++) state.remoteShare[b * M + m] = (away[b] as number) / after;
    const factor = before > 0 ? after / before : 1;
    for (let c = 0; c < C; c++) {
      state.loanRemote[c * M + m] = (state.loanRemote[c * M + m] as number) * factor;
      state.loanCreditUnions[c * M + m] = (state.loanCreditUnions[c * M + m] as number) * others;
      state.loanOther[c * M + m] = (state.loanOther[c * M + m] as number) * others;
    }
  }
  }
}
