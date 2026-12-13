/**
 * Read models of the county markets (05_markets_and_geography.md §2, §6): who holds a county's
 * deposits and loans, with shares and concentration.
 */
import type { Guest } from './guest';
import { HOLDER_KINDS, type HolderKind, type MarketModel } from './model';
import type { MarketState } from './state';

export interface DepositHolder {
  /** `player` is the player's own bank. */
  readonly kind: HolderKind | 'player';
  /** The bank, the credit union, or the position of the channel among the model's channels. */
  readonly owner: number;
  /** Full-service branches and limited offices in the county; zero for a channel. */
  readonly fullService: number;
  readonly limited: number;
  /** Dollars, all segments or the one asked for. */
  readonly deposits: number;
  /** Share of the county's held deposits. */
  readonly share: number;
}

export interface CountyDeposits {
  readonly county: number;
  /** Deposits held in the county, dollars; unbanked potential is beside it. */
  readonly held: number;
  readonly unbanked: number;
  /** Largest first. */
  readonly holders: readonly DepositHolder[];
  /** Herfindahl-Hirschman index of the holders' shares, 0 to 10,000. */
  readonly hhi: number;
  readonly bySegment: readonly number[];
}

const HHI_SCALE = 10_000;

/** A county's deposits by holder, for all segments together or for one. With `guest`, the player's bank is one of the holders where it has an office. */
export function countyDeposits(model: MarketModel, state: MarketState, county: number, segment: number | null = null, guest: Guest | null = null): CountyDeposits {
  const S = model.segments.length;
  if (!Number.isInteger(county) || county < 0 || county >= model.counties) throw new RangeError(`no county ${county}`);
  if (segment !== null && (!Number.isInteger(segment) || segment < 0 || segment >= S)) throw new RangeError(`no deposit segment ${segment}`);
  const rows: { kind: HolderKind | 'player'; owner: number; fullService: number; limited: number; deposits: number }[] = [];
  let held = 0;
  const k = guest ? guest.counties.indexOf(county) : -1;
  if (guest && k >= 0) {
    let deposits = 0;
    for (let s = 0; s < S; s++) if (segment === null || segment === s) deposits += guest.deposits[k * S + s] as number;
    held += deposits;
    rows.push({ kind: 'player', owner: 0, fullService: guest.branches[k] as number, limited: 0, deposits });
  }
  for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) {
    let deposits = 0;
    for (let s = 0; s < S; s++) if (segment === null || segment === s) deposits += state.deposits[h * S + s] as number;
    held += deposits;
    const kind = HOLDER_KINDS[model.holderKind[h] as number] as HolderKind;
    // A bank's offices taken over by a buyer when it failed are the buyer's: one holder with its own (10 §10).
    const owner = kind === 'bank' ? (state.owner[model.holderOwner[h] as number] as number) : (model.holderOwner[h] as number);
    const same = kind === 'bank' ? rows.find((row) => row.kind === 'bank' && row.owner === owner) : undefined;
    if (same) {
      same.fullService += model.fullService[h] as number;
      same.limited += model.limited[h] as number;
      same.deposits += deposits;
    } else rows.push({ kind, owner, fullService: model.fullService[h] as number, limited: model.limited[h] as number, deposits });
  }
  const holders = rows
    .map((row) => ({ ...row, share: held > 0 ? row.deposits / held : 0 }))
    // Largest first; holders of the same size keep the model's order, so the list is the same on every machine.
    .sort((a, b) => b.deposits - a.deposits);
  return {
    county,
    held,
    unbanked: model.unbanked[county] as number,
    holders,
    hhi: holders.reduce((sum, holder) => sum + holder.share * holder.share, 0) * HHI_SCALE,
    bySegment: Array.from(state.segments.subarray(county * S, (county + 1) * S)),
  };
}

export interface CountyLoans {
  readonly county: number;
  readonly market: string;
  /** Dollars. */
  readonly stock: number;
  /** Banks with offices in the county, largest first. */
  readonly localBanks: readonly { readonly bank: number; readonly loans: number; readonly share: number }[];
  /** Shares of the stock held by banks with no office there, by credit unions and by other lenders. */
  readonly remoteBanks: number;
  readonly creditUnions: number;
  readonly other: number;
  /** Share held by the player's bank; zero where it does not lend. */
  readonly player: number;
}

/** A county's loans in one market by who holds them. With `guest`, the player's bank is counted, and its share given. */
export function countyLoans(model: MarketModel, state: MarketState, county: number, market: number, guest: Guest | null = null): CountyLoans {
  const M = model.loanMarkets.length;
  const entry = model.loanMarkets[market];
  if (!entry) throw new RangeError(`no loan market ${market}`);
  if (!Number.isInteger(county) || county < 0 || county >= model.counties) throw new RangeError(`no county ${county}`);
  const local: { bank: number; loans: number }[] = [];
  for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) {
    const pair = model.holderPair[h] as number;
    if (pair < 0) continue;
    const bank = state.owner[model.holderOwner[h] as number] as number;
    const same = local.find((row) => row.bank === bank);
    if (same) same.loans += state.loanLocal[pair * M + market] as number;
    else local.push({ bank, loans: state.loanLocal[pair * M + market] as number });
  }
  const remote = state.loanRemote[county * M + market] as number;
  const unions = state.loanCreditUnions[county * M + market] as number;
  const other = state.loanOther[county * M + market] as number;
  const k = guest ? guest.counties.indexOf(county) : -1;
  const own = guest && k >= 0 ? (guest.loans[k * M + market] as number) : 0;
  const stock = local.reduce((sum, row) => sum + row.loans, 0) + remote + unions + other + own;
  const share = (amount: number) => (stock > 0 ? amount / stock : 0);
  return {
    county,
    market: entry.id,
    stock,
    localBanks: local.map((row) => ({ ...row, share: share(row.loans) })).sort((a, b) => b.loans - a.loans),
    remoteBanks: share(remote),
    creditUnions: share(unions),
    other: share(other),
    player: share(own),
  };
}

export interface MarketTotals {
  /** Dollars. */
  readonly deposits: number;
  readonly unbanked: number;
  readonly depositsBySegment: readonly number[];
  /** By loan market: the stock of all lenders. */
  readonly loans: readonly number[];
}

export function marketTotals(model: MarketModel, state: MarketState): MarketTotals {
  const S = model.segments.length;
  const M = model.loanMarkets.length;
  const depositsBySegment = new Array<number>(S).fill(0);
  for (let c = 0; c < model.counties; c++) for (let s = 0; s < S; s++) depositsBySegment[s] = (depositsBySegment[s] as number) + (state.segments[c * S + s] as number);
  const loans = new Array<number>(M).fill(0);
  for (let p = 0; p < model.pairs; p++) for (let m = 0; m < M; m++) loans[m] = (loans[m] as number) + (state.loanLocal[p * M + m] as number);
  for (let c = 0; c < model.counties; c++) for (let m = 0; m < M; m++) loans[m] = (loans[m] as number) + (state.loanRemote[c * M + m] as number) + (state.loanCreditUnions[c * M + m] as number) + (state.loanOther[c * M + m] as number);
  let unbanked = 0;
  for (let c = 0; c < model.counties; c++) unbanked += model.unbanked[c] as number;
  return { deposits: depositsBySegment.reduce((sum, amount) => sum + amount, 0), unbanked, depositsBySegment, loans };
}

/** One county of the Markets list (05_markets_and_geography.md §6.2). */
export interface MarketRow {
  readonly county: number;
  /** Deposits held in the county, dollars, the player's included. */
  readonly deposits: number;
  /** Herfindahl-Hirschman index of the deposit holders' shares, 0 to 10,000. */
  readonly hhi: number;
  /** Banks with an office in the county, the player's included where it has one, and their offices. */
  readonly banks: number;
  readonly offices: number;
  /** Shares of the county's deposits held by credit unions, and through channels with no office there. */
  readonly creditUnionShare: number;
  readonly channelShare: number;
  /** Loans owed in the county across its loan markets, dollars, the player's included. */
  readonly loans: number;
  /** The player's bank in the county; null where it has no office and none under way. */
  readonly player: { readonly deposits: number; readonly depositShare: number; readonly loans: number; readonly loanShare: number; readonly branches: number; readonly loanOffices: number } | null;
}

/** Every county's deposits, loans and concentration, with the player's place in each of its own. */
export function marketsTable(model: MarketModel, state: MarketState, guest: Guest | null = null): MarketRow[] {
  const S = model.segments.length;
  const M = model.loanMarkets.length;
  const rows: MarketRow[] = [];
  for (let c = 0; c < model.counties; c++) {
    const k = guest ? guest.counties.indexOf(c) : -1;
    let ownDeposits = 0;
    let ownLoans = 0;
    if (guest && k >= 0) {
      for (let s = 0; s < S; s++) ownDeposits += guest.deposits[k * S + s] as number;
      for (let m = 0; m < M; m++) ownLoans += guest.loans[k * M + m] as number;
    }
    const branches = guest && k >= 0 ? (guest.branches[k] as number) : 0;
    const loanOffices = guest && k >= 0 ? (guest.loanOffices[k] as number) : 0;
    let deposits = ownDeposits;
    let squares = ownDeposits * ownDeposits;
    let unions = 0;
    let channels = 0;
    let banks = branches > 0 ? 1 : 0;
    let offices = branches;
    let loans = ownLoans;
    // A bank's offices taken over by a buyer when it failed are the buyer's: they count as one bank, and as one in the concentration (10 §10).
    const byOwner = new Map<number, number>();
    for (let h = model.countyStart[c] as number; h < (model.countyStart[c + 1] as number); h++) {
      let held = 0;
      for (let s = 0; s < S; s++) held += state.deposits[h * S + s] as number;
      deposits += held;
      const kind = HOLDER_KINDS[model.holderKind[h] as number];
      if (kind === 'creditUnion') unions += held;
      else if (kind === 'channel') channels += held;
      else {
        const owner = state.owner[model.holderOwner[h] as number] as number;
        byOwner.set(owner, (byOwner.get(owner) ?? 0) + held);
        offices += (model.fullService[h] as number) + (model.limited[h] as number);
      }
      if (kind !== 'bank') squares += held * held;
      const pair = model.holderPair[h] as number;
      if (pair >= 0) for (let m = 0; m < M; m++) loans += state.loanLocal[pair * M + m] as number;
    }
    banks += byOwner.size;
    for (const held of byOwner.values()) squares += held * held;
    for (let m = 0; m < M; m++) loans += (state.loanRemote[c * M + m] as number) + (state.loanCreditUnions[c * M + m] as number) + (state.loanOther[c * M + m] as number);
    rows.push({
      county: c,
      deposits,
      hhi: deposits > 0 ? (squares / (deposits * deposits)) * HHI_SCALE : 0,
      banks,
      offices,
      creditUnionShare: deposits > 0 ? unions / deposits : 0,
      channelShare: deposits > 0 ? channels / deposits : 0,
      loans,
      player: guest && k >= 0 ? { deposits: ownDeposits, depositShare: deposits > 0 ? ownDeposits / deposits : 0, loans: ownLoans, loanShare: loans > 0 ? ownLoans / loans : 0, branches, loanOffices } : null,
    });
  }
  return rows;
}
