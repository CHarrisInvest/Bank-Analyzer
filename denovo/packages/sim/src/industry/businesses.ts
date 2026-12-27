/**
 * Where the other banks' fee income comes from (14_ai_banks_and_competition.md §2.2, §§4.1 to 4.5;
 * 12 §3; Phase 9 Stage 34). A bank has a working business only where its own filing shows one:
 * charges on accounts, trust, brokerage and insurance, mortgage banking, trading. Each earns on a
 * volume of its own, and no longer on the bank's size: domestic deposits, client assets, what the
 * households of its counties hold and insure, home lending there and in the nation, trading
 * assets. What the filings do not tell apart stays the share of assets it was filed as.
 *
 * Accounts and trading follow the bank's own balance sheet, which the deposit markets already
 * clear. The other three are contested every month: a share of every provider's clients move, all
 * go again to the banks and to outside providers by the standing each opened with and how it is
 * liked, and what the player's desks have won comes off them, so that what one wins the others lose.
 *
 * Its costs come out of what the bank filed: at the opening they are taken from its built costs
 * (`industry/costs.ts`) and reckoned beside them, so the bank spends what it did. A paid-out share
 * moves with the income at once; its people are reviewed at each quarter's end toward what its
 * income calls for, a step at a time, and between reviews can do only so much more than usual.
 *
 * Once a year, on what it knew in December, a bank may start a business that banks of its kind have
 * and it has not, and one that has lost money two calendar years running is wound down over a year.
 *
 * In a game alone, and from its second month: the first is the opening, and is the filed month to
 * the last bit. A replay of the banks' past keeps the filed yield.
 */
import { INDUSTRY_FAMILIES, type IndustryBusinessesConfig, type IndustryFamily, type ServiceConfig } from '@denovo/config';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Rng } from '../core/rng';
import type { MarketModel } from '../markets/model';
import type { IndustryModel } from './model';
import { COST_INDEX_AT, INDUSTRY_COST_PARTS, TIE_TOLERANCE, type IndustryState } from './state';

export const FAMILIES = INDUSTRY_FAMILIES.length;
export const FAMILY_AT = Object.fromEntries(INDUSTRY_FAMILIES.map((id, i) => [id, i])) as Readonly<Record<IndustryFamily, number>>;
const { accounts: ACCOUNTS, trust: TRUST, brokerageInsurance: BROKERAGE, mortgageBanking: MORTGAGE, trading: TRADING } = FAMILY_AT;
/** The families whose clients banks and outside providers win from one another here, in the order `outside` keeps them. */
export const CONTESTED: readonly IndustryFamily[] = ['trust', 'brokerageInsurance', 'mortgageBanking'];

/** Bank × family, dollars, unless it says otherwise. All that a game needs beside what the banks filed. */
export interface BusinessState {
  /**
   * What the family is earned on: domestic deposits, client assets, trading assets. Where the filings give no volume
   * (brokerage and insurance, mortgage banking) it is what the clients would have paid at the opening.
   */
  stock: Float64Array;
  /** What the stock earns a year: at the opening the filed line, at the size the bank then has. Mortgage banking's is for a month of ordinary home lending. */
  income: Float64Array;
  /** The share of the family's usual costs this bank bears: under 1 where its filed costs could not hold them. */
  load: Float64Array;
  /** Its people, a year at the pay of the start. */
  team: Float64Array;
  /**
   * A contested business's standing, in the units of its stock: what it held at the opening, grown as its places have. Clients
   * who move choose among banks by standing and by how each is liked, never by what each holds by now, so that being liked a
   * little more brings a little more business and not ever more of it. The national contest of advisers beside a wealth desk of the
   * player's is drawn so (`nationalAdvisers`); the game's deposits and home loans are drawn by what each holds now.
   */
  standing: Float64Array;
  /** Contested family × place (every county, then the nation): the stock of the outside providers, and their standing. */
  outside: Float64Array;
  beside: Float64Array;
  /** What a business the bank started will earn a year at its full size, set the day it started, whoever comes to own it; and the months left until then. 0 for one that stands. */
  goal: Float64Array;
  ramp: Uint8Array;
  /** Months left until one it is winding down is gone; 0 for none. */
  closing: Uint8Array;
  /** Calendar years running in which it lost money, and what it has earned over what it cost since January. */
  losing: Uint8Array;
  earned: Float64Array;
  /** `OPENED_AT`: home lending against its usual pace, and the banks' part of it, as the game opened; and the Januaries seen since. */
  opened: Float64Array;
}
const OPENED_AT = { lending: 0, bankPart: 1, januaries: 2 } as const;

/** What a bank's yearly choice reads beside its own books. */
export interface BusinessReview {
  /** A bank's own draws this January. */
  draw(bank: number): Rng;
}

/** What the rest of a save says of when it was made. */
export interface SavedMonth {
  /** Whether a game of this build and month has businesses at all. */
  readonly expected: boolean;
  /** Months played, the Januaries among them, and the months played since the last one began. */
  readonly months: number;
  readonly januaries: number;
  readonly sinceJanuary: number;
  /** The most failures the save keeps a record of. */
  readonly failuresKept: number;
}

/** What the month's markets tell the contested families. */
export interface IndustryContest {
  /** The bank that holds each bank's offices now. */
  readonly owner: ArrayLike<number>;
  /** By county, a year: growth of incomes, which households' wealth and premiums follow; and of the value of homes and those who live in them. Null where counties stand still. */
  readonly incomes: ArrayLike<number> | null;
  readonly homes: ArrayLike<number> | null;
  /** Home lending against its usual pace, and the banks' part of it against their usual. */
  readonly lending: number;
  readonly bankPart: number;
  /** What the player's desks won in the month over what they lost: client assets, dollars; and by county commissions a year, dollars. Below zero, the others have it back. */
  readonly clients: number;
  readonly commissions: ReadonlyMap<number, number>;
  /** The player's share of the month's home lending, by county and in the nation. */
  readonly homeShare: ReadonlyMap<number, number>;
  readonly homeShareNation: number;
}

/** Why a filed line stays in the rest. */
export type RestReason = 'noColumnOfItsOwn' | 'noFullYear' | 'nothingEarned' | 'noVolumeFiled';
/** One filed line of one bank: the family it is, or why it is none. Dollars a year as filed. */
export interface PlacedLine {
  readonly column: string;
  readonly filed: number;
  readonly family: IndustryFamily | null;
  readonly reason: RestReason | null;
}

export interface BusinessParts {
  readonly config: IndustryBusinessesConfig;
  readonly service: ServiceConfig;
  readonly markets: MarketModel | null;
  /** What a post cut costs, months of its pay (costs/staffing.json, hiring). */
  readonly severanceMonths: number;
}

export interface IndustryBusinesses {
  /** Every filed fee line of a bank, each in one place. */
  placed(bank: number): readonly PlacedLine[];
  /** Bank × family: income a year over the bank's assets as filed; and the rest. Together they are the yield the bank is carried at. */
  readonly rates: Float64Array;
  readonly rest: Float64Array;
  /** The share of a contested business's clients who move in a year; null for one nobody is won for. */
  moves(family: IndustryFamily): number | null;
  /** A state with no business yet. */
  create(): BusinessState;
  /** The opening of one bank: its lines at this size, and their costs out of `costs`, what its built costs but marketing come to a year. */
  open(state: IndustryState, bank: number, assets: number, costs: number): void;
  /** After every bank's opening: the outside providers beside them. */
  settle(state: IndustryState, contest: IndustryContest | null): void;
  /** The month's contest for clients, before any bank's month is reckoned. */
  compete(state: IndustryState, contest: IndustryContest | null): void;
  /** A month that follows a given economy, in a game that has the businesses: its fees are the filed yield's, and accounts and trading keep to the bank's balance sheet for the months to come. */
  follow(state: IndustryState, bank: number): void;
  /** Why the businesses of a saved industry cannot be played on this model, or null. */
  problem(state: IndustryState, saved: SavedMonth): string | null;
  /** A bank's fees this month but the rest, dollars, by family into `out` (length `FAMILIES`): once a month, after its deposits have moved. */
  earn(state: IndustryState, bank: number, out: Float64Array): number;
  /** What those fees cost this month: what is paid away, and people with the severance of posts cut. At a quarter's end its people are then reviewed. */
  spend(state: IndustryState, bank: number, fees: Float64Array, quarterEnd: boolean): { paid: number; people: number };
  /** January's choices, on what each bank knew in December: which businesses close, and who starts one. */
  review(state: IndustryState, review: BusinessReview): void;
  /** The odds that a bank starts a business this January; 0 for one that may not or has it already. */
  odds(state: IndustryState, bank: number, family: IndustryFamily): number;
  /** The same for a year at the pace the bank's businesses stand at, for a read model: mortgage banking's is that of ordinary home lending, not of the month's. */
  yearly(state: IndustryState, bank: number): { fees: number; paid: number; people: number };
  /**
   * A closed bank's lines, before its books are emptied and its offices change hands: `kept` of its
   * accounts to the buyer of its deposits, everything to the buyer of the whole bank, and the clients
   * of what nobody takes to the outside providers.
   */
  assume(state: IndustryState, failed: number, buyer: number, whole: boolean, kept: number, owner: ArrayLike<number> | null): void;
}

const appealOf = (state: IndustryState, bank: number) => ((state.category[bank] as number) > 0 ? 0 : Math.max(0, 1 + (state.satisfaction[bank] as number) / 100 + (state.brand[bank] as number)));

export function createIndustryBusinesses(model: IndustryModel, { config, service, markets, severanceMonths }: BusinessParts): IndustryBusinesses {
  const n = model.count;
  const { sheet } = model;
  const L = sheet.count;
  const F = FAMILIES;
  const C = markets?.counties ?? 0;
  const places = C + 1;
  const { income } = model.config;
  const lines = income.noninterestIncome;
  const columns = lines.map(model.column);
  const optional = (name: string) => model.seeds.columns[name] ?? null;
  const familyOf = lines.map((name) => INDUSTRY_FAMILIES.findIndex((id) => config.families[id].column === name));
  for (const id of INDUSTRY_FAMILIES) if (!lines.includes(config.families[id].column)) throw new RangeError(`industry/businesses.json: ${config.families[id].column} is no fee line of industry/books.json`);
  const settings = INDUSTRY_FAMILIES.map((id) => config.families[id]);
  const domestic = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  const tradingLine = sheet.columns.indexOf(config.columns.tradingAssets);
  const clientAssets = optional(config.columns.clientAssets);
  const average = model.column(income.averageAssets);
  const deposits = (state: IndustryState, b: number) => domestic.reduce((sum, line) => sum + Math.max(0, state.sheet[b * L + line] as number), 0);
  const trading = (state: IndustryState, b: number) => (tradingLine < 0 ? 0 : Math.max(0, state.sheet[b * L + tradingLine] as number));
  /** What a family is earned on as the bank filed it; null where the filings give no volume. */
  const filedVolume = (b: number, k: number): number | null => {
    if (k === ACCOUNTS) return domestic.reduce((sum, line) => sum + Math.max(0, model.column(sheet.columns[line] as string)[b] as number), 0);
    if (k === TRUST) return Math.max(0, Number(clientAssets?.[b] ?? 0));
    if (k === TRADING) return tradingLine < 0 ? 0 : Math.max(0, model.column(sheet.columns[tradingLine] as string)[b] as number);
    return null;
  };

  // ---- Every filed line in one place ----
  function placed(b: number): readonly PlacedLine[] {
    const year = model.established[b] === 1 && (average[b] as number) > 0;
    // A bank whose lines come to nothing or less is carried at no fees at all, and shows no business to run.
    const earned = columns.reduce((sum, values) => sum + (values[b] as number), 0) > 0;
    return lines.map((column, i) => {
      const filed = columns[i]?.[b] as number;
      const k = familyOf[i] as number;
      const reason: RestReason | null = k < 0 ? 'noColumnOfItsOwn' : !year ? 'noFullYear' : !(filed > 0) || !earned ? 'nothingEarned' : filedVolume(b, k) === 0 ? 'noVolumeFiled' : null;
      return { column, filed, family: reason === null ? (INDUSTRY_FAMILIES[k] as IndustryFamily) : null, reason };
    });
  }
  const rates = new Float64Array(n * F);
  const rest = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    const carried = model.rates.noninterestIncome[b] as number;
    const all = placed(b);
    if (all.every((line) => line.family === null)) {
      rest[b] = carried;
      continue;
    }
    // The yield is held between nothing and all of the bank's assets: where that cuts it, every line is cut alike.
    const total = all.reduce((sum, line) => sum + line.filed, 0);
    for (const { filed, family } of all) {
      const rate = (carried * filed) / total;
      if (family) rates[b * F + FAMILY_AT[family]] = rate;
      else rest[b] = (rest[b] as number) + rate;
    }
  }

  // ---- Where the contested families' clients are ----
  const fee = (id: string) => markets?.assets.loanTam.meta.fees.find((entry) => entry.id === id);
  const table = markets?.assets.loanTam.table.columns;
  const homeMarket = markets?.loanMarkets.find((market) => sheet.columns[model.books[market.book]?.line ?? -1] === config.columns.homeLoans);
  const homeFlow = homeMarket && markets ? homeLendingOf(markets, homeMarket.id) : null;
  const wealth = fee('wealth');
  const insurance = fee('insurance');
  /** By county: the share of the nation's pool. */
  const poolShare = (values: ArrayLike<number> | null | undefined): Float64Array | null => {
    if (!values) return null;
    let total = 0;
    for (let c = 0; c < C; c++) total += Math.max(0, values[c] as number);
    return total > 0 ? Float64Array.from({ length: C }, (_, c) => Math.max(0, values[c] as number) / total) : null;
  };
  /** By county: what its insurance clients pay in commissions a year, dollars: the pool an agency of the player's competes for. */
  const { insurance: agencies } = service.pools;
  const premiums = insurance && table?.[insurance.poolColumn];
  const commissions = premiums ? Float64Array.from({ length: C }, (_, c) => (Math.max(0, premiums[c] as number) * agencies.fee * MONTHS_PER_YEAR) / 100 / agencies.unit) : null;
  const wealthPool = poolShare(wealth && table?.[wealth.poolColumn]);
  const premiumPool = poolShare(insurance && table?.[insurance.poolColumn]);
  /** For each contested family: its counties' pools, the share of clients who move in a month, and the banks' share of the whole beside outside providers. Null where the markets do not give them, and its clients then stay. */
  const arenas: readonly ({ readonly pool: Float64Array; readonly moves: number; readonly banks: number } | null)[] = [
    wealth && wealthPool && wealth.nationalBanks ? { pool: wealthPool, moves: wealth.switchRate / MONTHS_PER_YEAR, banks: wealth.nationalBanks / wealth.national } : null,
    // The filed line joins brokerage and insurance and does not say how much is either: a county counts by its half of each.
    insurance && wealthPool && premiumPool ? { pool: wealthPool.map((value, c) => (value + (premiumPool[c] as number)) / 2), moves: insurance.switchRate / MONTHS_PER_YEAR, banks: service.pools.insurance.bankShare ?? 0 } : null,
    homeMarket && homeFlow ? { pool: poolShare(homeFlow) ?? new Float64Array(C), moves: homeMarket.turnover / MONTHS_PER_YEAR, banks: homeMarket.bankShare } : null,
  ].map((arena) => (arena && arena.banks > 0 && arena.banks < 1 ? arena : null));
  /** By bank: the share of its home lending that is away from its offices, as it filed its loans; the nation's where it holds none and the filing cannot say. */
  const homeLoans = optional(config.columns.homeLoans);
  const homeAway = optional(config.columns.homeLoansAway);
  const awayShare = Float64Array.from({ length: n }, (_, b) => (Number(homeLoans?.[b] ?? 0) > 0 ? Math.min(1, Math.max(0, Number(homeAway?.[b] ?? 0) / Number(homeLoans?.[b]))) : 1));
  const P = markets?.pairs ?? 0;
  /** By pair of a bank and a county: the weight of its offices there. */
  const offices = Float64Array.from({ length: P }, (_, p) => {
    const h = markets?.pairHolder[p] as number;
    return markets ? (markets.fullService[h] as number) + markets.dynamics.entrant.limitedOfficeWeight * (markets.limited[h] as number) : 0;
  });

  // ---- Working values of the month ----
  const spread = new Float64Array(n);
  const local = new Float64Array(P);
  const nation = new Float64Array(n);
  /** By place: the stock of the banks in the business to stay, and of those leaving it. */
  const still = new Float64Array(places);
  const winding = new Float64Array(places);
  const leaving = new Float64Array(places);
  const moving = new Float64Array(places);
  const pulls = new Float64Array(places);
  const each = new Float64Array(places);
  const keep = new Float64Array(places);
  const grown = new Float64Array(places);
  const next = new Float64Array(n);
  const stands = new Float64Array(n);
  const joining = new Float64Array(places);
  const gained = new Float64Array(n);
  /** Of the bank being reckoned: what its clients ask of each business, a year. */
  const asked = new Float64Array(F);
  /** By bank: what a month of home lending is of an ordinary one for it, with the player's part gone. */
  const lent = new Float64Array(n).fill(1);

  const holding = (state: IndustryState, b: number) => (state.closed[b] as number) < 0;
  const assetsOf = (state: IndustryState, b: number) => {
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[b * L + line] as number);
    return Math.max(0, assets);
  };
  const runs = (book: BusinessState, at: number) => (book.income[at] as number) > 0 || (book.team[at] as number) > 0 || (book.ramp[at] as number) > 0 || (book.closing[at] as number) > 0;

  /** Businesses a bank's filing shows, whole or in part (such a one is in the rest): it has them, and cannot start them. */
  const shown = new Uint8Array(n * F);
  for (let b = 0; b < n; b++) placed(b).forEach((line, i) => {
    const k = familyOf[i] as number;
    if (k >= 0 && line.filed > 0) shown[b * F + k] = 1;
  });
  // ---- Who starts what: how common each business is among banks of a kind, and what it earns them ----
  const middle = (values: number[]): number => {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  };
  interface Kind { readonly common: Float64Array; readonly rate: Float64Array; readonly yield: Float64Array }
  const kindOf = (members: readonly number[]): Kind => {
    const common = new Float64Array(F);
    const rate = new Float64Array(F);
    const earns = new Float64Array(F);
    for (let k = 0; k < F; k++) {
      // How common it is goes by who files the line; what it earns, by those whose filing gives it a volume.
      common[k] = members.filter((b) => shown[b * F + k]).length / members.length;
      const having = members.filter((b) => (rates[b * F + k] as number) > 0);
      if (having.length === 0) continue;
      rate[k] = middle(having.map((b) => rates[b * F + k] as number));
      // What a dollar of the volume earns a year; 1 where the volume is counted in what it pays.
      earns[k] = k === TRUST ? middle(having.map((b) => ((rates[b * F + k] as number) * (average[b] as number)) / (filedVolume(b, k) as number))) : 1;
    }
    return { common, rate, yield: earns };
  };
  /** Banks that show a year of filings, by size group, and by size group and what they specialize in. */
  const bySize = new Map<number, number[]>();
  const byKind = new Map<number, number[]>();
  const kindId = (b: number) => (model.peerGroup[b] as number) * 100 + (model.banks[b]?.specGroup ?? 0);
  for (let b = 0; b < n; b++) if (model.established[b] === 1 && model.filed[b] === 1) for (const [map, id] of [[bySize, model.peerGroup[b] as number], [byKind, kindId(b)]] as const) map.set(id, [...(map.get(id) ?? []), b]);
  const sizes = new Map([...bySize].map(([id, members]) => [id, kindOf(members)]));
  const kinds = new Map([...byKind].filter(([, members]) => members.length > config.entry.fewest).map(([id, members]) => [id, kindOf(members)]));
  const kindFor = (b: number): Kind | undefined => kinds.get(kindId(b)) ?? sizes.get(model.peerGroup[b] as number);
  /** What the business earns at such a bank, over its assets and for each dollar of volume: its size group's where nobody of its own kind can say. */
  const measured = (b: number, k: number): Kind | undefined => {
    const kind = kindFor(b);
    return kind && (kind.rate[k] as number) > 0 ? kind : sizes.get(model.peerGroup[b] as number);
  };
  /** What a business of this family earns a year at a bank of this kind and size. */
  const sizeFor = (state: IndustryState, b: number, k: number) => (measured(b, k)?.rate[k] ?? 0) * assetsOf(state, b);
  /** How rich each bank's counties are in what a contested family sells, for each office of a bank there, against the nation: contested family × bank. */
  const richness = CONTESTED.map((__, j) => {
    const pool = arenas[j]?.pool;
    const out = new Float64Array(n).fill(1);
    if (!pool || !markets) return out;
    const standing = new Float64Array(C);
    let all = 0;
    for (let p = 0; p < P; p++) {
      const c = markets.pairCounty[p] as number;
      standing[c] = (standing[c] as number) + (offices[p] as number);
      all += offices[p] as number;
    }
    const own = new Float64Array(n);
    const seen = new Float64Array(n);
    for (let p = 0; p < P; p++) {
      const [b, c] = [markets.pairBank[p] as number, markets.pairCounty[p] as number];
      if (!((offices[p] as number) > 0)) continue;
      own[b] = (own[b] as number) + (offices[p] as number);
      seen[b] = (seen[b] as number) + ((offices[p] as number) * (pool[c] as number)) / (standing[c] as number);
    }
    // A bank with no office has no households to sell to: trust and home lending it can have in the nation.
    for (let b = 0; b < n; b++) if (!((own[b] as number) > 0)) out[b] = j === 1 ? 0 : 1;
    else out[b] = Math.min(config.entry.rich, Math.max(config.entry.poor, ((seen[b] as number) / (own[b] as number)) * all));
    return out;
  });
  const ownerOf = (owner: ArrayLike<number>, p: number) => owner[markets?.pairBank[p] as number] as number;

  /** Splits each bank's stock of contested family `j` over its counties and the nation: `local` by pair and `nation` by bank, adding to 1. */
  function share(j: number, owner: ArrayLike<number>): void {
    const arena = arenas[j];
    spread.fill(0);
    local.fill(0);
    // Trust clients are held nationally: the filings place no client in a county.
    const national = j === 0;
    if (!national && arena && markets) for (let p = 0; p < P; p++) {
      local[p] = (offices[p] as number) * (arena.pool[markets.pairCounty[p] as number] as number);
      const b = ownerOf(owner, p);
      spread[b] = (spread[b] as number) + (local[p] as number);
    }
    for (let b = 0; b < n; b++) nation[b] = (spread[b] as number) > 0 ? (j === 2 ? (awayShare[b] as number) : 0) : 1;
    if (!national) for (let p = 0; p < P; p++) {
      const b = ownerOf(owner, p);
      local[p] = (spread[b] as number) > 0 ? ((local[p] as number) / (spread[b] as number)) * (1 - (nation[b] as number)) : 0;
    }
  }

  function growthOf(j: number, contest: IndustryContest): void {
    const pool = arenas[j]?.pool;
    const yearly = j === 2 ? contest.homes : contest.incomes;
    let whole = 0;
    for (let c = 0; c < C; c++) {
      const growth = yearly ? Math.max(-1, (yearly[c] as number) / MONTHS_PER_YEAR) : 0;
      grown[c] = 1 + growth;
      whole += growth * (pool?.[c] as number);
    }
    grown[C] = 1 + whole;
  }

  /** What a dollar of a growing business's volume earns a year: what it has earned so far, and before its first client what it earns at banks of its kind. */
  const priceOf = (book: BusinessState, b: number, k: number): number => ((book.stock[b * F + k] as number) > 0 ? (book.income[b * F + k] as number) / (book.stock[b * F + k] as number) : (measured(b, k)?.yield[k] as number));

  /** A month of contested family `j` in every place at once. `taken` is what the player's desk won there, in the units of the stock. */
  function contestFor(state: IndustryState, book: BusinessState, j: number, contest: IndustryContest, taken: (place: number) => number): void {
    const arena = arenas[j];
    if (!arena) return;
    const k = FAMILY_AT[CONTESTED[j] as IndustryFamily];
    share(j, contest.owner);
    growthOf(j, contest);
    for (const list of [still, winding, pulls, leaving, joining, next, gained]) list.fill(0);
    const visit = (weigh: (b: number, place: number) => number, visitor: (place: number, b: number, stock: number) => void) => {
      for (let p = 0; p < P; p++) {
        if (!((local[p] as number) > 0)) continue;
        const b = ownerOf(contest.owner, p);
        const place = markets?.pairCounty[p] as number;
        const stock = weigh(b, place) * (local[p] as number);
        if (stock > 0 && holding(state, b)) visitor(place, b, stock);
      }
      for (let b = 0; b < n; b++) {
        const stock = weigh(b, C) * (nation[b] as number);
        if (stock > 0 && holding(state, b)) visitor(C, b, stock);
      }
    };
    const held = (b: number, place: number) => (book.stock[b * F + k] as number) * (grown[place] as number);
    const standing = (b: number, place: number) => (book.standing[b * F + k] as number) * (grown[place] as number);
    // A business being wound down loses its clients in equal parts over the months it has left, and draws none.
    const monthsLeft = (b: number) => book.closing[b * F + k] as number;
    visit(held, (place, b, stock) => {
      const months = monthsLeft(b);
      if (months > 0) {
        winding[place] = (winding[place] as number) + stock;
        leaving[place] = (leaving[place] as number) + stock / months;
      } else {
        still[place] = (still[place] as number) + stock;
      }
    });
    const appeal = (b: number) => (monthsLeft(b) > 0 ? 0 : appealOf(state, b));
    visit(standing, (place, b, stock) => (pulls[place] = (pulls[place] as number) + stock * appeal(b)));
    // One still growing to its size wins an equal part of it each month, from everyone in its places alike.
    const wanted = (b: number) => ((book.ramp[b * F + k] as number) > 0 ? (book.goal[b * F + k] as number) / config.entry.ramp / priceOf(book, b, k) : 0);
    let starting = false;
    for (let b = 0; b < n && !starting; b++) starting = (book.ramp[b * F + k] as number) > 0;
    if (starting) visit(wanted, (place, _, stock) => (joining[place] = (joining[place] as number) + stock));
    for (let place = 0; place < places; place++) {
      const at = j * places + place;
      const others = (book.outside[at] as number) * (grown[place] as number);
      const beside = (book.beside[at] as number) * (grown[place] as number);
      const pull = (pulls[place] as number) + beside;
      // Everyone who moves goes to somebody: with nobody to go to, nobody moves but those whose bank is leaving the business.
      const moves = pull > 0 ? arena.moves : 0;
      moving[place] = moves;
      each[place] = pull > 0 ? (moves * ((still[place] as number) + others) + (leaving[place] as number)) / pull : 0;
      const banks = (still[place] as number) * (1 - moves) + (winding[place] as number) - (leaving[place] as number) + (pulls[place] as number) * (each[place] as number);
      const outside = others * (1 - moves) + (pull > 0 ? beside * (each[place] as number) : (leaving[place] as number));
      // The banks lose their share of what the player won: the pool's, or what they hold there where that is less. The outside providers lose
      // the rest, and clients the player loses come back the same way. The last term keeps to what there is; the opening leaves nothing to it.
      const won = Math.min(taken(place), banks + outside);
      const part = banks > 0 ? Math.min(arena.banks, banks / (banks + outside)) : 0;
      const theirs = Math.max(won * part, won - outside);
      const left = banks + outside - won;
      const joined = (joining[place] as number) > 0 ? Math.min(joining[place] as number, left) : 0;
      const after = left > 0 ? 1 - joined / left : 1;
      keep[place] = (banks > 0 ? 1 - theirs / banks : 1) * after;
      joining[place] = (joining[place] as number) > 0 ? joined / (joining[place] as number) : 0;
      book.outside[at] = Math.max(0, outside - (won - theirs)) * after;
      book.beside[at] = beside;
    }
    visit(held, (place, b, stock) => {
      const months = monthsLeft(b);
      const stays = months > 0 ? 1 - 1 / months : 1 - (moving[place] as number);
      next[b] = (next[b] as number) + stock * stays * (keep[place] as number);
    });
    stands.fill(0);
    visit(standing, (place, b, stock) => {
      next[b] = (next[b] as number) + stock * appeal(b) * (each[place] as number) * (keep[place] as number);
      stands[b] = (stands[b] as number) + stock;
    });
    if (starting) visit(wanted, (place, b, stock) => (gained[b] = (gained[b] as number) + stock * (joining[place] as number)));
    for (let b = 0; b < n; b++) {
      const at = b * F + k;
      if (!holding(state, b)) continue;
      const before = book.stock[at] as number;
      const won = gained[b] as number;
      if (!(before > 0) && !(won > 0)) continue;
      const price = won > 0 ? priceOf(book, b, k) : 0;
      book.income[at] = (before > 0 ? (book.income[at] as number) * ((next[b] as number) / before) : 0) + (won > 0 ? won * price : 0);
      book.stock[at] = (next[b] as number) + won;
      // What a new business has won is its standing: it had none before.
      book.standing[at] = (stands[b] as number) + won;
    }
  }

  /** Whether a bank's filing leaves room for it ever to have started this business. */
  const mayStart = (b: number, k: number): boolean => {
    const j = CONTESTED.indexOf(INDUSTRY_FAMILIES[k] as IndustryFamily);
    return j >= 0 && !!arenas[j] && config.entry.families.includes(INDUSTRY_FAMILIES[k] as IndustryFamily) && model.filed[b] === 1 && model.established[b] === 1 && !shown[b * F + k] && (kindFor(b)?.common[k] ?? 0) > 0 && (measured(b, k)?.rate[k] ?? 0) > 0 && (richness[j]?.[b] as number) > 0;
  };

  /**
   * What the rest of the save proves of the businesses. It cannot prove how many clients each bank won: that takes every month's
   * liking and growth, which are not kept. So of the contested stocks, the outside providers and the standings only the shape is
   * held. What trust and trading earn on a dollar was set at the opening's size: that is the size the costs were built at, moved by
   * the first month's provisions alone, which can release no more than the allowance filed and add no more than the loans. What
   * accounts earn on a dollar rests on the deposits at that month's end, which are not kept, and is not held; nor are the share of its
   * costs a bank bears but against its other businesses, how many people it has, this year's earnings, and what a business was started for.
   */
  function problem(state: IndustryState, saved: SavedMonth): string | null {
    const book = state.businesses;
    const wrong = 'the businesses of the other banks in the save are not valid';
    if (!book) return saved.expected ? wrong : null;
    if (!saved.expected) return wrong;
    const cells = n * F;
    const { stock, income, load, team, standing, outside, beside, goal, ramp, closing, losing, earned, opened } = book;
    if (Object.keys(book).length !== 13) return wrong;
    for (const [list, length] of [[stock, cells], [income, cells], [load, cells], [team, cells], [standing, cells], [goal, cells], [outside, CONTESTED.length * places], [beside, CONTESTED.length * places], [opened, 3]] as const)
      if (!(list instanceof Float64Array) || list.length !== length || !list.every((value) => Number.isFinite(value) && value >= 0)) return wrong;
    if (!(earned instanceof Float64Array) || earned.length !== cells || !earned.every(Number.isFinite)) return wrong;
    for (const list of [ramp, closing, losing]) if (!(list instanceof Uint8Array) || list.length !== cells) return wrong;

    // The opening's economy, within what the loan markets can make of one; and one yearly choice for each January, but for months that followed a given economy.
    const januaries = opened[OPENED_AT.januaries] as number;
    const steady = state.costIndex[COST_INDEX_AT.months] === saved.months;
    if (!Number.isInteger(januaries) || januaries > saved.januaries || (steady && januaries !== saved.januaries)) return wrong;
    const loans = markets?.dynamics.loans;
    const between = (value: number, low: number, high: number) => value >= low - 1e-12 && value <= high + 1e-12;
    const part = (pull: number) => (homeMarket ? 1 / (1 - homeMarket.otherShare + homeMarket.otherShare * pull) : 1);
    if (!between(opened[OPENED_AT.lending] as number, Math.min(1, loans?.demand.lowest ?? 1), Math.max(1, loans?.demand.highest ?? 1))) return wrong;
    if (!between(opened[OPENED_AT.bankPart] as number, part(Math.max(1, loans?.nonbank.highest ?? 1)), part(Math.min(1, loans?.nonbank.lowest ?? 1)))) return wrong;

    // Where each business can have come from: filed, started in a January, or bought with a failed bank.
    const from = new Uint8Array(cells);
    const bought = new Uint8Array(n);
    for (let b = 0; b < n; b++) for (let k = 0; k < F; k++) from[b * F + k] = (rates[b * F + k] as number) > 0 || (januaries > 0 && mayStart(b, k)) ? 1 : 0;
    for (const { bank, buyer, kind } of state.failures) {
      if (buyer < 0) continue;
      bought[buyer] = 1;
      for (let k = 0; k < F; k++) if (from[bank * F + k] && (k === ACCOUNTS || kind === 'wholeBank')) from[buyer * F + k] = 1;
    }
    // Past what the save keeps of failures nothing says who bought what.
    const known = state.failures.length < saved.failuresKept;

    for (let b = 0; b < n; b++) {
      const open = holding(state, b);
      const settled = known && !bought[b];
      let shared = -1;
      for (let k = 0; k < F; k++) {
        const at = b * F + k;
        const j = CONTESTED.indexOf(INDUSTRY_FAMILIES[k] as IndustryFamily);
        const [held, pays, bears, people] = [stock[at], income[at], load[at], team[at]] as [number, number, number, number];
        const [growing, months, years] = [ramp[at], closing[at], losing[at]] as [number, number, number];
        const own = (rates[at] as number) > 0;
        const running = pays > 0 || people > 0 || growing > 0 || months > 0;
        if (!running) {
          if (held !== 0 || bears !== 0 || standing[at] !== 0 || goal[at] !== 0 || earned[at] !== 0 || years !== 0) return wrong;
          // What a bank filed it has, but for one it can have closed after its years of losses, and accounts it lost to the last dollar before it bought others.
          const now = k === ACCOUNTS ? deposits(state, b) : k === TRADING ? trading(state, b) : 1;
          if (open && own && now > 0 && (j < 0 ? settled : januaries <= config.exit.years)) return wrong;
          continue;
        }
        if (!open || (known && !from[at])) return wrong;
        // Clients pay, and only clients do; where the filings gave no volume it is counted in what they pay.
        if (held > 0 !== pays > 0) return wrong;
        if ((k === BROKERAGE || k === MORTGAGE) && !(Math.abs(pays - held) <= 1e-9 * held)) return wrong;
        if (j < 0 ? standing[at] !== 0 || earned[at] !== 0 || growing + months + years > 0 : held > 0 && !((standing[at] as number) > 0)) return wrong;
        if (bears > 1 + 1e-12 || (bears === 0 && people > 0) || (bears > 0 && pays > 0 && months === 0 && (settings[k]?.people as number) > 0 !== people > 0) || ((settings[k]?.people as number) === 0 && people > 0)) return wrong;
        // At the opening one share of its usual costs is a bank's for all it filed; what it starts bears them whole, and stands at its size only when its months of growth have passed.
        if (settled && own) {
          if (shared >= 0 && Math.abs(bears - shared) > 1e-9) return wrong;
          shared = bears;
        } else if (settled && (Math.abs(bears - 1) > 1e-9 || (steady && growing === 0 && saved.sinceJanuary + MONTHS_PER_YEAR * (januaries - 1) < config.entry.ramp))) return wrong;
        if (settled && held > 0 && own && (k === TRUST || k === TRADING)) {
          const size = state.costSize[b] as number, dollar = (rates[at] as number) / (filedVolume(b, k) as number);
          const lent = model.books.reduce((total, book) => total + Math.max(0, model.column(sheet.columns[book.line] as string)[b] as number), 0);
          const slack = 1 + 1e-6;
          if (pays / held > dollar * (size + (model.column(sheet.columns[sheet.allowance] as string)[b] as number)) * slack || pays / held < (dollar * (size - lent)) / slack) return wrong;
        } else if (settled && held > 0 && !own && Math.abs(pays / held / (measured(b, k)?.yield[k] as number) - 1) > 1e-9) return wrong;
        // Growth and wind-down begin in a January and lose a month each month; a wind-down follows its years of losses, one counted a January after the first.
        if (growing > 0 !== (goal[at] as number) > 0 || (growing > 0 && earned[at] !== 0)) return wrong;
        if (growing > config.entry.ramp || months > config.exit.months || (growing > 0 && (months > 0 || years > 0 || (settled && own)))) return wrong;
        if (years > config.exit.years || years > Math.max(0, januaries - 1) || years === config.exit.years !== months > 0) return wrong;
        const grown = config.entry.ramp - growing;
        if (steady && growing > 0 && ((grown - saved.sinceJanuary) % MONTHS_PER_YEAR !== 0 || grown < saved.sinceJanuary || grown > saved.sinceJanuary + MONTHS_PER_YEAR * (januaries - 1))) return wrong;
        if (steady && months > 0 && ((config.exit.months - months - saved.sinceJanuary) % MONTHS_PER_YEAR !== 0 || config.exit.months - months < saved.sinceJanuary)) return wrong;
      }
    }
    for (let j = 0; j < CONTESTED.length; j++) {
      const sum = (list: Float64Array) => list.subarray(j * places, (j + 1) * places).reduce((total, value) => total + value, 0);
      const k = FAMILY_AT[CONTESTED[j] as IndustryFamily];
      let filed = false;
      for (let b = 0; b < n && !filed; b++) filed = (rates[b * F + k] as number) > 0;
      if (!arenas[j] ? sum(outside) + sum(beside) !== 0 : filed && !(sum(outside) > 0 && sum(beside) > 0)) return wrong;
    }
    return businessFailures(model, config, state).length ? wrong : null;
  }

  function create(): BusinessState {
    return { stock: new Float64Array(n * F), income: new Float64Array(n * F), load: new Float64Array(n * F), team: new Float64Array(n * F), standing: new Float64Array(n * F), outside: new Float64Array(CONTESTED.length * places), beside: new Float64Array(CONTESTED.length * places), goal: new Float64Array(n * F), ramp: new Uint8Array(n * F), closing: new Uint8Array(n * F), losing: new Uint8Array(n * F), earned: new Float64Array(n * F), opened: Float64Array.of(1, 1, 0) };
  }

  function open(state: IndustryState, b: number, assets: number, costs: number): void {
    const book = state.businesses as BusinessState;
    let wanted = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      const earned = (rates[at] as number) * assets;
      if (!(earned > 0)) continue;
      const volume = k === ACCOUNTS ? deposits(state, b) : k === TRADING ? trading(state, b) : (filedVolume(b, k) ?? earned);
      // An account business with no deposit left, or a desk with no book, has nothing to earn on.
      if (!(volume > 0)) continue;
      book.income[at] = earned;
      book.stock[at] = volume;
      if (CONTESTED.includes(INDUSTRY_FAMILIES[k] as IndustryFamily)) book.standing[at] = volume;
      wanted += earned * ((settings[k]?.payout as number) + (settings[k]?.people as number));
    }
    if (!(wanted > 0) || !(costs > 0)) return;
    const taken = Math.min(config.costs.most * costs, wanted);
    const load = taken / wanted;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      if (!((book.income[at] as number) > 0)) continue;
      book.load[at] = load;
      book.team[at] = ((book.income[at] as number) * (settings[k]?.people as number) * load) / (state.costIndex[COST_INDEX_AT.pay] as number);
    }
    // What the families cost leaves the bank's other costs, each part alike. The count of its people (`staffBase`) goes on being everyone's.
    const left = 1 - taken / costs;
    const parts = INDUSTRY_COST_PARTS.length;
    for (let part = 0; part < parts; part++) state.costBase[b * parts + part] = (state.costBase[b * parts + part] as number) * left;
  }

  function settle(state: IndustryState, contest: IndustryContest | null): void {
    const book = state.businesses as BusinessState;
    if (!contest) return;
    book.opened[OPENED_AT.lending] = contest.lending;
    book.opened[OPENED_AT.bankPart] = contest.bankPart;
    CONTESTED.forEach((family, j) => {
      const arena = arenas[j];
      if (!arena) return;
      share(j, contest.owner);
      const k = FAMILY_AT[family];
      const beside = (1 - arena.banks) / arena.banks;
      const add = (place: number, stock: number) => (book.outside[j * places + place] = (book.outside[j * places + place] as number) + stock * beside);
      for (let p = 0; p < P; p++) add(markets?.pairCounty[p] as number, (book.stock[ownerOf(contest.owner, p) * F + k] as number) * (local[p] as number));
      for (let b = 0; b < n; b++) add(C, (book.stock[b * F + k] as number) * (nation[b] as number));
      // Beside the banks' brokerage and insurance a county has its own agents, whatever the banks there filed: they hold its commissions
      // but the banks' part, which is what the banks filed there and no more than the pool gives them. So whoever wins a client there wins one from somebody.
      if (family === 'brokerageInsurance' && commissions) for (let c = 0; c < C; c++) {
        const at = j * places + c, whole = commissions[c] as number;
        const filed = (book.outside[at] as number) / beside;
        book.outside[at] = whole - Math.min(filed, whole * arena.banks);
      }
    });
    book.beside.set(book.outside);
  }

  function compete(state: IndustryState, contest: IndustryContest | null): void {
    lent.fill(1);
    const book = state.businesses;
    if (!book || !contest) return;
    contestFor(state, book, 0, contest, (place) => (place === C ? contest.clients : 0));
    contestFor(state, book, 1, contest, (place) => contest.commissions.get(place) ?? 0);
    // Home lending is won anew every month: the player's share of it is the month's alone and leaves no mark on who lends next.
    contestFor(state, book, 2, contest, () => 0);
    const pace = (contest.lending * contest.bankPart) / ((book.opened[OPENED_AT.lending] as number) * (book.opened[OPENED_AT.bankPart] as number));
    // `share` stands as the contest for home lending left it.
    lent.fill(0);
    if (!arenas[2]) lent.fill(1);
    else {
      for (let p = 0; p < P; p++) {
        const b = ownerOf(contest.owner, p);
        lent[b] = (lent[b] as number) + (local[p] as number) * (1 - (contest.homeShare.get(markets?.pairCounty[p] as number) ?? 0));
      }
      for (let b = 0; b < n; b++) lent[b] = (lent[b] as number) + (nation[b] as number) * (1 - contest.homeShareNation);
    }
    for (let b = 0; b < n; b++) lent[b] = (lent[b] as number) * pace;
  }

  /** Brings accounts, or a trading book, to what the bank holds now; returns what it earns a year on the average of then and now. */
  function carry(state: IndustryState, book: BusinessState, b: number, k: number): number {
    const at = b * F + k;
    const before = book.stock[at] as number;
    const income = book.income[at] as number;
    if (!(before > 0)) return income;
    const now = k === ACCOUNTS ? deposits(state, b) : trading(state, b);
    book.income[at] = income * (now / before);
    book.stock[at] = now;
    // With nothing left to earn on the business is over.
    if (now === 0) clear(book, at);
    return income * ((before + now) / 2 / before);
  }

  function follow(state: IndustryState, b: number): void {
    if (!state.businesses) return;
    carry(state, state.businesses, b, ACCOUNTS);
    carry(state, state.businesses, b, TRADING);
  }

  function earn(state: IndustryState, b: number, out: Float64Array): number {
    const book = state.businesses as BusinessState;
    const pay = state.costIndex[COST_INDEX_AT.pay] as number;
    let total = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      let earned = book.income[at] as number;
      // Earned on the average of what was held as the month opened and as it closes.
      if (k === ACCOUNTS || k === TRADING) earned = carry(state, book, b, k);
      else if (k === MORTGAGE) earned *= lent[b] as number;
      asked[k] = earned;
      // Its people can do so much more than their usual work: what is asked beyond it goes to others and earns nothing here.
      const each = (settings[k]?.people as number) * (book.load[at] as number);
      if (each > 0) earned = Math.min(earned, (((book.team[at] as number) * pay) / each) * (1 + config.capacity.overtime));
      out[k] = earned / MONTHS_PER_YEAR;
      total += out[k] as number;
    }
    return total;
  }

  function spend(state: IndustryState, b: number, fees: Float64Array, quarterEnd: boolean): { paid: number; people: number } {
    const book = state.businesses as BusinessState;
    const pay = state.costIndex[COST_INDEX_AT.pay] as number;
    const { hire, cut } = config.capacity;
    let paid = 0;
    let people = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      if (!runs(book, at)) continue;
      const load = book.load[at] as number;
      const team = book.team[at] as number;
      const away = (fees[k] as number) * (settings[k]?.payout as number) * load;
      let staff = (team * pay) / MONTHS_PER_YEAR;
      const closing = book.closing[at] as number;
      const growing = (book.ramp[at] as number) > 0;
      if (closing > 0) book.closing[at] = closing - 1;
      const gone = closing === 1;
      if (gone || quarterEnd) {
        const each = (settings[k]?.people as number) * load;
        // In a closing's last month nothing is asked any more, and nobody is called for.
        const called = ((asked[k] as number) * each) / pay;
        // Until it stands at its size a new business keeps at least the people it opened with.
        const floor = growing ? openingTeam(state, book.goal[at] as number, k) : 0;
        const after = closing > 0 ? Math.min(team, called) : Math.max(floor, Math.min(team * (1 + hire), Math.max(team * (1 - cut), called)));
        staff += (Math.max(0, team - after) * pay * severanceMonths) / MONTHS_PER_YEAR;
        book.team[at] = after;
      }
      // Kept of those that January judges: a month of growth counts for nothing, so a year of it is no year of losses.
      if (!growing && CONTESTED.includes(INDUSTRY_FAMILIES[k] as IndustryFamily)) book.earned[at] = (book.earned[at] as number) + (fees[k] as number) - away - staff;
      if (growing) {
        book.ramp[at] = (book.ramp[at] as number) - 1;
        if (book.ramp[at] === 0) book.goal[at] = 0;
      }
      if (gone) clear(book, at);
      paid += away;
      people += staff;
    }
    return { paid, people };
  }

  /** The people a bank hires on the first day of a business that will earn `goal` a year, a year at the pay of the start. */
  function openingTeam(state: IndustryState, goal: number, k: number): number {
    return (goal * (settings[k]?.people as number) * config.entry.team) / (state.costIndex[COST_INDEX_AT.pay] as number);
  }

  function clear(book: BusinessState, at: number): void {
    for (const list of [book.stock, book.income, book.load, book.team, book.standing, book.goal, book.ramp, book.closing, book.losing, book.earned]) list[at] = 0;
  }

  function odds(state: IndustryState, b: number, family: IndustryFamily): number {
    const book = state.businesses;
    const k = FAMILY_AT[family];
    const j = CONTESTED.indexOf(family);
    if (!book || !arenas[j] || !config.entry.families.includes(family)) return 0;
    // None for a bank that is closed, up for sale, short of capital or under an action, or that cannot show a year of its own.
    if (!holding(state, b) || (state.marketed[b] as number) >= 0 || (state.category[b] as number) > 0 || (state.enforcement[b] as number) > 0) return 0;
    if (model.filed[b] !== 1 || model.established[b] !== 1 || shown[b * F + k] || runs(book, b * F + k)) return 0;
    const kind = kindFor(b);
    return kind && (measured(b, k)?.rate[k] ?? 0) > 0 ? config.entry.pace * (kind.common[k] as number) * (richness[j]?.[b] as number) : 0;
  }

  function review(state: IndustryState, { draw }: BusinessReview): void {
    const book = state.businesses;
    if (!book) return;
    const first = (book.opened[OPENED_AT.januaries] as number) === 0;
    book.opened[OPENED_AT.januaries] = (book.opened[OPENED_AT.januaries] as number) + 1;
    for (let b = 0; b < n; b++) {
      if (!holding(state, b)) continue;
      for (const family of CONTESTED) {
        const at = b * F + FAMILY_AT[family];
        // The months before a game's first January are no calendar year, and a business still growing is not judged yet.
        if (runs(book, at) && !first && !((book.ramp[at] as number) > 0) && !((book.closing[at] as number) > 0)) {
          book.losing[at] = (book.earned[at] as number) < 0 ? (book.losing[at] as number) + 1 : 0;
          if ((book.losing[at] as number) >= config.exit.years) book.closing[at] = config.exit.months;
        }
        book.earned[at] = 0;
      }
      let started = 0;
      let rng: Rng | null = null;
      for (const family of config.entry.families) {
        if (started >= config.entry.starts) break;
        const chance = odds(state, b, family);
        if (!(chance > 0)) continue;
        rng ??= draw(b);
        if (!rng.chance(chance)) continue;
        const k = FAMILY_AT[family];
        const at = b * F + k;
        const goal = sizeFor(state, b, k);
        if (!(goal > 0)) continue;
        book.load[at] = 1;
        book.ramp[at] = config.entry.ramp;
        book.goal[at] = goal;
        book.team[at] = openingTeam(state, goal, k);
        started += 1;
      }
    }
  }

  function yearly(state: IndustryState, b: number): { fees: number; paid: number; people: number } {
    const book = state.businesses as BusinessState;
    const pay = state.costIndex[COST_INDEX_AT.pay] as number;
    let fees = 0;
    let paid = 0;
    let people = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      fees += book.income[at] as number;
      paid += (book.income[at] as number) * (settings[k]?.payout as number) * (book.load[at] as number);
      people += (book.team[at] as number) * pay;
    }
    return { fees, paid, people };
  }

  /** Hands a stock of contested family `j` that nobody took to the outside providers, where the bank had its clients. */
  function release(book: BusinessState, j: number, b: number, stock: number, owner: ArrayLike<number>): void {
    if (!arenas[j] || !(stock > 0)) return;
    share(j, owner);
    for (let p = 0; p < P; p++) if ((local[p] as number) > 0 && ownerOf(owner, p) === b) {
      const at = j * places + (markets?.pairCounty[p] as number);
      book.outside[at] = (book.outside[at] as number) + stock * (local[p] as number);
    }
    book.outside[j * places + C] = (book.outside[j * places + C] as number) + stock * (nation[b] as number);
  }

  function assume(state: IndustryState, failed: number, buyer: number, whole: boolean, kept: number, owner: ArrayLike<number> | null): void {
    const book = state.businesses;
    if (!book) return;
    for (let k = 0; k < F; k++) {
      const from = failed * F + k;
      // The buyer of the deposits alone has the accounts that came with them; a business with no buyer ends.
      const part = buyer < 0 ? 0 : k === ACCOUNTS ? kept : whole ? 1 : 0;
      const income = (book.income[from] as number) * part;
      if (part > 0 && runs(book, from)) {
        const into = buyer * F + k;
        const own = book.income[into] as number;
        // A business the buyer has none of goes on as it stood: growing, closing or at its size. Joined to one of the buyer's, it goes on as that does.
        if (!runs(book, into)) for (const list of [book.load, book.goal, book.ramp, book.closing, book.losing]) list[into] = list[from] as number;
        // Each keeps the share of the usual costs it bore, so that the two cost together what they did apart.
        else if (own + income > 0) book.load[into] = (own * (book.load[into] as number) + income * (book.load[from] as number)) / (own + income);
        // Months of growth count for nothing, with what is bought in them.
        if (!((book.ramp[into] as number) > 0)) book.earned[into] = (book.earned[into] as number) + (book.earned[from] as number) * part;
        book.income[into] = own + income;
        book.team[into] = (book.team[into] as number) + (book.team[from] as number) * part;
        book.stock[into] = (book.stock[into] as number) + (book.stock[from] as number) * part;
        book.standing[into] = (book.standing[into] as number) + (book.standing[from] as number) * part;
      }
      const j = CONTESTED.indexOf(INDUSTRY_FAMILIES[k] as IndustryFamily);
      if (j >= 0 && part < 1 && owner) release(book, j, failed, (book.stock[from] as number) * (1 - part), owner);
      clear(book, from);
    }
    // What was assumed is on the buyer's balance sheet now: accounts and a trading book are earned on what stands there.
    if (buyer >= 0) for (const [k, now] of [[ACCOUNTS, deposits(state, buyer)], [TRADING, trading(state, buyer)]] as const) {
      const at = buyer * F + k;
      if ((book.income[at] as number) > 0) book.stock[at] = now;
    }
  }

  const moves = (family: IndustryFamily): number | null => { const arena = arenas[CONTESTED.indexOf(family)]; return arena ? arena.moves * MONTHS_PER_YEAR : null; };
  return { placed, rates, rest, moves, create, open, settle, compete, follow, problem, earn, spend, review, odds, yearly, assume };
}

/** By county: home loans lent in a year by every lender, as the pipeline has them; a market's stock times its turnover where it has no such column. */
export function homeLendingOf(markets: MarketModel, id: string): ArrayLike<number> | null {
  const market = markets.loanMarkets.find((entry) => entry.id === id);
  if (!market) return null;
  const { meta, table } = markets.assets.loanTam;
  const column = meta.loans.find((entry) => entry.id === id)?.flow.column;
  const filed = column ? table.columns[column] : undefined;
  return filed ?? Float64Array.from({ length: markets.counties }, (_, c) => (market.stock[c] as number) * market.turnover);
}

/** What must hold of the businesses at every month end: a closed bank has none, income stands on a volume, and accounts and trading are earned on what the bank's own balance sheet carries. */
export function businessFailures(model: IndustryModel, config: IndustryBusinessesConfig, state: IndustryState): string[] {
  const book = state.businesses;
  if (!book) return [];
  const { sheet } = model;
  const failures: string[] = [];
  const line = sheet.columns.indexOf(config.columns.tradingAssets);
  for (let b = 0; b < model.count && failures.length < 5; b++) {
    for (let k = 0; k < FAMILIES; k++) {
      const at = b * FAMILIES + k;
      const [stock, income, load, team] = [book.stock[at], book.income[at], book.load[at], book.team[at]] as [number, number, number, number];
      if (stock === 0 && income === 0 && load === 0 && team === 0) continue;
      const fault = !(stock >= 0 && income >= 0 && load >= 0 && team >= 0) ? 'is under nothing' : (state.closed[b] as number) >= 0 ? 'outlived its bank' : income > 0 && !(stock > 0) ? 'earns on nothing' : null;
      if (fault) failures.push(`bank ${b}: its ${INDUSTRY_FAMILIES[k]} business ${fault}`);
    }
    const held = sheet.deposits.reduce((sum, entry) => (entry.type === 'foreign' ? sum : sum + Math.max(0, state.sheet[b * sheet.count + entry.line] as number)), 0);
    const accounts = book.stock[b * FAMILIES + ACCOUNTS] as number;
    const desk = book.stock[b * FAMILIES + TRADING] as number;
    if (accounts > 0 && !(Math.abs(accounts - held) < TIE_TOLERANCE + 1e-9 * held)) failures.push(`bank ${b}: its accounts are earned on $${accounts} of deposits and it has $${held}`);
    if (desk > 0 && !(Math.abs(desk - (state.sheet[b * sheet.count + line] as number)) < TIE_TOLERANCE)) failures.push(`bank ${b}: its trading is earned on another book than its own`);
  }
  return failures;
}

/** One business of the other banks together, dollars a year at the pace it stands at; mortgage banking at the pace of ordinary home lending, which the month's own income stands above or below. */
export interface IndustryBusinessRow {
  readonly family: IndustryFamily;
  readonly banks: number;
  readonly income: number;
  readonly paid: number;
  readonly people: number;
  /** The same line in the year the banks filed. */
  readonly filed: number;
  /** Banks growing one they started, and banks winding one down. */
  readonly starting: number;
  readonly closing: number;
  /** Banks whose business lost money over the last calendar year or more, and is still open. */
  readonly losing: number;
  /** The banks' share of the business beside outside providers; null where nobody is counted beside them. */
  readonly share: number | null;
  /** The share of its clients who change provider in a year; null where it follows the bank's own balance sheet and nobody is won for it. */
  readonly moves: number | null;
}
export interface IndustryBusinessesView {
  readonly families: readonly IndustryBusinessRow[];
  /** What the filings do not tell apart, at the banks' size now: a year of it, and its filed dollars by why it is no business. */
  readonly rest: number;
  readonly restFiled: Readonly<Record<RestReason, number>>;
  readonly catalog: IndustryBusinessesConfig['catalog'];
}

/** Where the other banks' fee income comes from now. */
export function industryBusinessesView(model: IndustryModel, { config }: BusinessParts, businesses: IndustryBusinesses, state: IndustryState): IndustryBusinessesView {
  const book = state.businesses ?? businesses.create();
  const { sheet } = model;
  const L = sheet.count;
  const pay = state.costIndex[COST_INDEX_AT.pay] as number;
  const places = book.outside.length / CONTESTED.length;
  const restFiled: Record<RestReason, number> = { noColumnOfItsOwn: 0, noFullYear: 0, nothingEarned: 0, noVolumeFiled: 0 };
  const filed = new Float64Array(FAMILIES);
  let rest = 0;
  for (let b = 0; b < model.count; b++) {
    for (const line of businesses.placed(b)) {
      if (line.family) filed[FAMILY_AT[line.family]] = (filed[FAMILY_AT[line.family]] as number) + line.filed;
      else if (line.reason) restFiled[line.reason] += line.filed;
    }
    if ((state.closed[b] as number) >= 0) continue;
    let assets = 0;
    for (let line = 0; line < L; line++) assets += (sheet.assetSign[line] as number) * (state.sheet[b * L + line] as number);
    rest += (businesses.rest[b] as number) * assets;
  }
  const families = INDUSTRY_FAMILIES.map((family, k) => {
    const { payout } = config.families[family];
    let banks = 0;
    let starting = 0;
    let closing = 0;
    let losing = 0;
    let income = 0;
    let stock = 0;
    let paid = 0;
    let people = 0;
    for (let b = 0; b < model.count; b++) {
      const at = b * FAMILIES + k;
      if ((book.income[at] as number) > 0 || (book.team[at] as number) > 0) banks += 1;
      if ((book.ramp[at] as number) > 0) starting += 1;
      if ((book.closing[at] as number) > 0) closing += 1;
      else if ((book.losing[at] as number) > 0) losing += 1;
      income += book.income[at] as number;
      stock += book.stock[at] as number;
      paid += (book.income[at] as number) * payout * (book.load[at] as number);
      people += (book.team[at] as number) * pay;
    }
    const j = CONTESTED.indexOf(family);
    let outside = 0;
    if (j >= 0) for (let place = 0; place < places; place++) outside += book.outside[j * places + place] as number;
    return { family, banks, income, paid, people, filed: filed[k] as number, starting, closing, losing, share: outside > 0 ? stock / (stock + outside) : null, moves: businesses.moves(family) };
  });
  return { families, rest, restFiled, catalog: config.catalog };
}
