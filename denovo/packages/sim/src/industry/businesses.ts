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
 * moves with the income at once; its people do not.
 *
 * In a game alone, and from its second month: the first is the opening, and is the filed month to
 * the last bit. A replay of the banks' past keeps the filed yield.
 */
import { INDUSTRY_FAMILIES, type IndustryBusinessesConfig, type IndustryFamily, type ServiceConfig } from '@denovo/config';
import { MONTHS_PER_YEAR } from '../core/time';
import type { MarketModel } from '../markets/model';
import type { IndustryModel } from './model';
import { COST_INDEX_AT, INDUSTRY_COST_PARTS, TIE_TOLERANCE, type IndustryState } from './state';

export const FAMILIES = INDUSTRY_FAMILIES.length;
export const FAMILY_AT = Object.fromEntries(INDUSTRY_FAMILIES.map((id, i) => [id, i])) as Readonly<Record<IndustryFamily, number>>;
const { accounts: ACCOUNTS, trust: TRUST, mortgageBanking: MORTGAGE, trading: TRADING } = FAMILY_AT;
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
   * little more brings a little more business and not ever more of it. The player's own contests are drawn so (`nationalAdvisers`).
   */
  standing: Float64Array;
  /** Contested family × place (every county, then the nation): the stock of the outside providers, and their standing. */
  outside: Float64Array;
  beside: Float64Array;
  /** Home lending against its usual pace, and the banks' part of it, as the game opened. */
  opened: Float64Array;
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
}

export interface IndustryBusinesses {
  /** Every filed fee line of a bank, each in one place. */
  placed(bank: number): readonly PlacedLine[];
  /** Bank × family: income a year over the bank's assets as filed; and the rest. Together they are the yield the bank is carried at. */
  readonly rates: Float64Array;
  readonly rest: Float64Array;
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
  /** A bank's fees this month but the rest, dollars, by family into `out` (length `FAMILIES`): once a month, after its deposits have moved. */
  earn(state: IndustryState, bank: number, out: Float64Array): number;
  /** What those fees cost this month: what is paid away, and people. */
  spend(state: IndustryState, bank: number, fees: Float64Array): { paid: number; people: number };
  /** The same for a year at the pace the bank's businesses stand at, for a read model. */
  yearly(state: IndustryState, bank: number): { fees: number; paid: number; people: number };
  /**
   * A closed bank's lines, before its books are emptied and its offices change hands: `kept` of its
   * accounts to the buyer of its deposits, everything to the buyer of the whole bank, and the clients
   * of what nobody takes to the outside providers.
   */
  assume(state: IndustryState, failed: number, buyer: number, whole: boolean, kept: number, owner: ArrayLike<number> | null): void;
}

const appealOf = (state: IndustryState, bank: number) => ((state.category[bank] as number) > 0 ? 0 : Math.max(0, 1 + (state.satisfaction[bank] as number) / 100 + (state.brand[bank] as number)));

export function createIndustryBusinesses(model: IndustryModel, { config, service, markets }: BusinessParts): IndustryBusinesses {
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
  const here = new Float64Array(places);
  const pulls = new Float64Array(places);
  const each = new Float64Array(places);
  const keep = new Float64Array(places);
  const grown = new Float64Array(places);
  const next = new Float64Array(n);
  const stands = new Float64Array(n);
  /** By bank: what a month of home lending is of an ordinary one for it, with the player's part gone. */
  const lent = new Float64Array(n).fill(1);

  const holding = (state: IndustryState, b: number) => (state.closed[b] as number) < 0;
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

  /** A month of contested family `j` in every place at once. `taken` is what the player's desk won there, in the units of the stock. */
  function contestFor(state: IndustryState, book: BusinessState, j: number, contest: IndustryContest, taken: (place: number) => number): void {
    const arena = arenas[j];
    if (!arena) return;
    const k = FAMILY_AT[CONTESTED[j] as IndustryFamily];
    share(j, contest.owner);
    growthOf(j, contest);
    here.fill(0);
    pulls.fill(0);
    next.fill(0);
    const visit = (of: Float64Array, visitor: (place: number, b: number, stock: number) => void) => {
      for (let p = 0; p < P; p++) {
        if (!((local[p] as number) > 0)) continue;
        const b = ownerOf(contest.owner, p);
        const place = markets?.pairCounty[p] as number;
        const stock = (of[b * F + k] as number) * (local[p] as number) * (grown[place] as number);
        if (stock > 0 && holding(state, b)) visitor(place, b, stock);
      }
      for (let b = 0; b < n; b++) {
        const stock = (of[b * F + k] as number) * (nation[b] as number) * (grown[C] as number);
        if (stock > 0 && holding(state, b)) visitor(C, b, stock);
      }
    };
    visit(book.stock, (place, _, stock) => (here[place] = (here[place] as number) + stock));
    visit(book.standing, (place, b, standing) => (pulls[place] = (pulls[place] as number) + standing * appealOf(state, b)));
    for (let place = 0; place < places; place++) {
      const at = j * places + place;
      const others = (book.outside[at] as number) * (grown[place] as number);
      const beside = (book.beside[at] as number) * (grown[place] as number);
      const pull = (pulls[place] as number) + beside;
      // Everyone who moves goes to somebody: with nobody to go to, nobody moves.
      const moves = pull > 0 ? arena.moves : 0;
      each[place] = pull > 0 ? (moves * ((here[place] as number) + others)) / pull : 0;
      const banks = (here[place] as number) * (1 - moves) + (pulls[place] as number) * (each[place] as number);
      const outside = others * (1 - moves) + beside * (each[place] as number);
      // The banks lose their share of what the player won, and no more than they have; the outside providers the rest.
      const won = Math.min(taken(place), banks + outside);
      const theirs = banks > 0 ? (outside > 0 ? Math.min(banks, Math.max(won * arena.banks, won - outside)) : won) : 0;
      keep[place] = banks > 0 ? 1 - theirs / banks : 1;
      book.outside[at] = Math.max(0, outside - (won - theirs));
      book.beside[at] = beside;
    }
    visit(book.stock, (place, b, stock) => {
      const moves = each[place] === 0 ? 0 : arena.moves;
      next[b] = (next[b] as number) + stock * (1 - moves) * (keep[place] as number);
    });
    stands.fill(0);
    visit(book.standing, (place, b, standing) => {
      next[b] = (next[b] as number) + standing * appealOf(state, b) * (each[place] as number) * (keep[place] as number);
      stands[b] = (stands[b] as number) + standing;
    });
    for (let b = 0; b < n; b++) {
      const at = b * F + k;
      const before = book.stock[at] as number;
      if (!(before > 0) || !holding(state, b)) continue;
      book.income[at] = (book.income[at] as number) * ((next[b] as number) / before);
      book.stock[at] = next[b] as number;
      book.standing[at] = stands[b] as number;
    }
  }

  function create(): BusinessState {
    return { stock: new Float64Array(n * F), income: new Float64Array(n * F), load: new Float64Array(n * F), team: new Float64Array(n * F), standing: new Float64Array(n * F), outside: new Float64Array(CONTESTED.length * places), beside: new Float64Array(CONTESTED.length * places), opened: Float64Array.of(1, 1) };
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
    book.opened[0] = contest.lending;
    book.opened[1] = contest.bankPart;
    CONTESTED.forEach((family, j) => {
      const arena = arenas[j];
      if (!arena) return;
      share(j, contest.owner);
      const k = FAMILY_AT[family];
      const beside = (1 - arena.banks) / arena.banks;
      const add = (place: number, stock: number) => (book.outside[j * places + place] = (book.outside[j * places + place] as number) + stock * beside);
      for (let p = 0; p < P; p++) add(markets?.pairCounty[p] as number, (book.stock[ownerOf(contest.owner, p) * F + k] as number) * (local[p] as number));
      for (let b = 0; b < n; b++) add(C, (book.stock[b * F + k] as number) * (nation[b] as number));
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
    const pace = (contest.lending * contest.bankPart) / ((book.opened[0] as number) * (book.opened[1] as number));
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
    return income * ((before + now) / 2 / before);
  }

  function follow(state: IndustryState, b: number): void {
    if (!state.businesses) return;
    carry(state, state.businesses, b, ACCOUNTS);
    carry(state, state.businesses, b, TRADING);
  }

  function earn(state: IndustryState, b: number, out: Float64Array): number {
    const book = state.businesses as BusinessState;
    let total = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      let earned = book.income[at] as number;
      // Earned on the average of what was held as the month opened and as it closes.
      if (k === ACCOUNTS || k === TRADING) earned = carry(state, book, b, k);
      else if (k === MORTGAGE) earned *= lent[b] as number;
      out[k] = earned / MONTHS_PER_YEAR;
      total += out[k] as number;
    }
    return total;
  }

  function spend(state: IndustryState, b: number, fees: Float64Array): { paid: number; people: number } {
    const book = state.businesses as BusinessState;
    const pay = state.costIndex[COST_INDEX_AT.pay] as number;
    let paid = 0;
    let people = 0;
    for (let k = 0; k < F; k++) {
      const at = b * F + k;
      paid += (fees[k] as number) * (settings[k]?.payout as number) * (book.load[at] as number);
      people += ((book.team[at] as number) * pay) / MONTHS_PER_YEAR;
    }
    return { paid, people };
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
      if (buyer >= 0 && income > 0) {
        const into = buyer * F + k;
        const own = book.income[into] as number;
        // Each keeps the share of the usual costs it bore, so that the two cost together what they did apart.
        book.load[into] = (own * (book.load[into] as number) + income * (book.load[from] as number)) / (own + income);
        book.income[into] = own + income;
        book.team[into] = (book.team[into] as number) + (book.team[from] as number) * part;
        book.stock[into] = (book.stock[into] as number) + (book.stock[from] as number) * part;
        book.standing[into] = (book.standing[into] as number) + (book.standing[from] as number) * part;
      }
      const j = CONTESTED.indexOf(INDUSTRY_FAMILIES[k] as IndustryFamily);
      if (j >= 0 && part < 1 && owner) release(book, j, failed, (book.stock[from] as number) * (1 - part), owner);
      for (const list of [book.stock, book.income, book.load, book.team, book.standing]) list[from] = 0;
    }
    // What was assumed is on the buyer's balance sheet now: accounts and a trading book are earned on what stands there.
    if (buyer >= 0) for (const [k, now] of [[ACCOUNTS, deposits(state, buyer)], [TRADING, trading(state, buyer)]] as const) {
      const at = buyer * F + k;
      if ((book.income[at] as number) > 0) book.stock[at] = now;
    }
  }

  return { placed, rates, rest, create, open, settle, compete, follow, earn, spend, yearly, assume };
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

/** Why the businesses of a saved industry cannot be played on this model, or null. `expected` says whether a game of this build and month has them. */
export function businessesProblem(model: IndustryModel, config: IndustryBusinessesConfig, state: IndustryState, counties: number, expected: boolean): string | null {
  const book = state.businesses;
  const wrong = 'the businesses of the other banks in the save are not valid';
  if (!book) return expected ? wrong : null;
  if (!expected) return wrong;
  const cells = model.count * FAMILIES;
  const { stock, income, load, team, standing, outside, beside, opened } = book;
  if (Object.keys(book).length !== 8) return wrong;
  for (const [list, length] of [[stock, cells], [income, cells], [load, cells], [team, cells], [standing, cells], [outside, CONTESTED.length * (counties + 1)], [beside, CONTESTED.length * (counties + 1)], [opened, 2]] as const)
    if (!(list instanceof Float64Array) || list.length !== length || !list.every((value) => Number.isFinite(value) && value >= 0)) return wrong;
  if (!opened.every((value) => value > 0) || !load.every((value) => value <= 1 + 1e-12)) return wrong;
  return businessFailures(model, config, state).length ? wrong : null;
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

/** One business of the other banks together, dollars a year at the pace it stands at. */
export interface IndustryBusinessRow {
  readonly family: IndustryFamily;
  readonly banks: number;
  readonly income: number;
  readonly paid: number;
  readonly people: number;
  /** The same line in the year the banks filed. */
  readonly filed: number;
  /** The banks' share of the business beside outside providers; null where nobody is counted beside them. */
  readonly share: number | null;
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
    let income = 0;
    let stock = 0;
    let paid = 0;
    let people = 0;
    for (let b = 0; b < model.count; b++) {
      const at = b * FAMILIES + k;
      if ((book.income[at] as number) > 0) banks += 1;
      income += book.income[at] as number;
      stock += book.stock[at] as number;
      paid += (book.income[at] as number) * payout * (book.load[at] as number);
      people += (book.team[at] as number) * pay;
    }
    const j = CONTESTED.indexOf(family);
    let outside = 0;
    if (j >= 0) for (let place = 0; place < places; place++) outside += book.outside[j * places + place] as number;
    return { family, banks, income, paid, people, filed: filed[k] as number, share: outside > 0 ? stock / (stock + outside) : null };
  });
  return { families, rest, restFiled, catalog: config.catalog };
}
