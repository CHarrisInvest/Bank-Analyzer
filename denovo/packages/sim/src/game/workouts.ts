/**
 * Workouts as the game runs them (07_lending_and_credit.md §8.3, §8.4): how fast the bank's
 * foreclosures run, from the states its loans are in, and the read model for Lending > Workouts
 * and OREO (19_ui_ux_spec.md §3).
 */
import type { ForeclosureProcess, LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { titledLoans } from '../bank/loan-book';
import { heldApart } from '../businesses/held-apart';
import { completionRate, foreclosurePace, inForeclosure, modifiedLoans, propertyCarried, type ForeclosurePace } from '../bank/workouts';
import { monthIndex } from '../core/ids';
import type { Calendar } from '../core/time';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import type { MarketModel } from '../markets/model';
import type { FranchiseModel } from './franchise';
import { countyLabel } from './network';
import type { GameState } from './state';

const CENTS = 100;
const JUDICIAL = 1;
const BY_SALE = 0;
const UNKNOWN = 2;

/** For each county of the market data, how lenders foreclose in its state; unknown where the game was given no states. */
export function countyProcesses(catalog: Catalog, markets: MarketModel | null): Uint8Array | null {
  if (!markets) return null;
  const states = markets.assets.states?.states;
  const table = catalog.config.states.foreclosure;
  return Uint8Array.from(markets.assets.geo.counties, (county) => {
    const process = states ? table[states[county.state]?.abbr ?? ''] : undefined;
    return process === 'judicial' ? JUDICIAL : process === 'nonJudicial' ? BY_SALE : UNKNOWN;
  });
}

/** The share of the bank's loans of each product that are in states where lenders foreclose through the courts. */
export function judicialShares(catalog: Catalog, processes: Uint8Array | null, franchise: FranchiseModel | null, state: GameState, out: Float64Array): Float64Array {
  const home = catalog.config.states.foreclosure[state.setup.homeState] === 'judicial' ? 1 : 0;
  const guest = state.franchise;
  out.fill(home);
  if (!guest || !franchise || !processes) return out;
  const K = guest.counties.length;
  const M = franchise.loanMarkets;
  const courts = (k: number) => {
    const process = processes[guest.counties[k] as number] ?? UNKNOWN;
    return process === UNKNOWN ? home : process === JUDICIAL ? 1 : 0;
  };
  for (let p = 0; p < out.length; p++) {
    // Where the bank's loans of the product's market are; with none yet, where its offices are.
    const market = franchise.marketOf[p] as number;
    let total = 0;
    let judicial = 0;
    for (let k = 0; k < K; k++) {
      const weight = market >= 0 ? Math.max(0, guest.loans[k * M + market] as number) : 0;
      total += weight;
      judicial += weight * courts(k);
    }
    if (!(total > 0)) {
      total = 0;
      judicial = 0;
      for (let k = 0; k < K; k++) {
        const weight = (guest.branches[k] as number) + (guest.loanOffices[k] as number);
        total += weight;
        judicial += weight * courts(k);
      }
    }
    if (total > 0) out[p] = judicial / total;
  }
  return out;
}

/** How fast the bank's foreclosures run this month: each product's by the states its loans are in, a single loan's by its county's. */
export function playerPace(catalog: Catalog, processes: Uint8Array | null, franchise: FranchiseModel | null, state: GameState): ForeclosurePace {
  const { months } = catalog.config.workouts.foreclosure;
  const home = catalog.config.states.foreclosure[state.setup.homeState] === 'judicial' ? JUDICIAL : BY_SALE;
  const shares = judicialShares(catalog, processes, franchise, state, new Float64Array(catalog.loans.length));
  return {
    completes: shares.map((share) => foreclosurePace(catalog, share)),
    completesIn: (county) => {
      const known = county >= 0 && processes ? (processes[county] ?? UNKNOWN) : UNKNOWN;
      return completionRate((known === UNKNOWN ? home : known) === JUDICIAL ? months.judicial : months.nonJudicial);
    },
  };
}

/** One loan product's workouts. Dollars. */
export interface WorkoutProductView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  /** What is owed on the product's loans, and what of it is 60 days late or more and not yet written down. */
  readonly balance: number;
  readonly seriouslyLate: number;
  /** Modifications: the program by id, the programs that are for loans of its kind, and what is on modified terms now. */
  readonly program: string;
  readonly programs: readonly string[];
  readonly modified: number;
  /** The share of the modified loans expected to fail again. */
  readonly failAgain: number;
  /** Last month: put on modified terms, written off in doing so, and modified loans that failed again. */
  readonly month: { readonly modified: number; readonly forgiven: number; readonly failedAgain: number };
  /** Null where the product's collateral is not real property the bank forecloses on. */
  readonly property: {
    /** Loans in foreclosure as they are carried, what their collateral is reckoned to bring, and the months a foreclosure takes where the product's loans are. */
    readonly inForeclosure: number;
    readonly collateral: number;
    readonly foreclosureMonths: number;
    /** Property held in the product's pool: what it was booked at, what it is carried at, and what it would bring. */
    readonly booked: number;
    readonly carrying: number;
    readonly worth: number;
    /** How it is disposed of, by id; the ways open to it; and the months a sale takes at the pace property sold at last month (null while it is let). */
    readonly disposition: string;
    readonly dispositions: readonly string[];
    readonly saleMonths: number | null;
    /** Last month, pool and single properties together: taken (as booked), sold (as carried), what the sales brought, written down, what foreclosing and holding cost, and rent. */
    readonly month: { readonly taken: number; readonly sold: number; readonly proceeds: number; readonly writtenDown: number; readonly costs: number; readonly rent: number };
  } | null;
}

/** A property held one by one. Dollars. */
export interface PropertyView {
  readonly id: number;
  /** The borrower it was taken from, where, and the loan product it was taken on. */
  readonly name: string;
  readonly county: string;
  readonly product: string;
  readonly productName: string;
  readonly taken: { readonly year: number; readonly monthOfYear: number };
  readonly monthsHeld: number;
  readonly booked: number;
  readonly carrying: number;
  readonly worth: number;
  /** The way chosen for it by id, or null where it follows its product's; the way that applies; and the ways open to it. */
  readonly disposition: string | null;
  readonly applies: string;
  readonly dispositions: readonly string[];
  /** What is queued for the coming month: a way by id, null to follow its product's again, or undefined where nothing is queued. */
  readonly queued?: string | null;
}

export interface WorkoutsView {
  readonly products: readonly WorkoutProductView[];
  readonly properties: readonly PropertyView[];
  readonly programs: readonly { readonly id: string; readonly label: string; readonly what: string; readonly takeUp: number; readonly redefault: number; readonly rateCut: number; readonly extendMonths: number; readonly cost: number; readonly induced: number; readonly forgiven: number; readonly recovered: number }[];
  readonly dispositions: readonly { readonly id: string; readonly label: string; readonly what: string; readonly months: number; readonly discount: number; readonly lease: boolean }[];
  /** How lenders foreclose in the bank's home state, the months each process takes, and what a year of a foreclosure costs as a share of the loan. */
  readonly foreclosure: { readonly homeState: string; readonly homeProcess: ForeclosureProcess; readonly months: { readonly judicial: number; readonly nonJudicial: number }; readonly costPerYear: number; readonly seasoningMonths: number };
  /**
   * Dollars. Loans in foreclosure, loans on modified terms, and property held (as carried, and
   * what it would bring). Nonperforming assets are loans 90 days late or more, loans in
   * foreclosure and property held; their ratio is to all loans and property held.
   */
  readonly totals: {
    readonly loans: number;
    readonly inForeclosure: number;
    readonly modified: number;
    readonly carrying: number;
    readonly worth: number;
    readonly nonperformingLoans: number;
    readonly nonperformingAssets: number;
    readonly nonperformingAssetsRatio: number;
    /** Last month: property taken, what sales brought, what they gained or lost against what was carried, written down, costs and rent. */
    readonly month: { readonly taken: number; readonly proceeds: number; readonly gain: number; readonly writtenDown: number; readonly costs: number; readonly rent: number; readonly modified: number; readonly failedAgain: number };
  };
}

export function workoutsView(catalog: Catalog, calendar: Calendar, markets: MarketModel | null, processes: Uint8Array | null, franchise: FranchiseModel | null, state: GameState): WorkoutsView {
  const config = catalog.config.workouts;
  const { grid, workouts: book } = state.bank.loans;
  const { settings } = state;
  const products = catalog.loans.length;
  const perProduct = grid.tiers * grid.buckets;
  const stock = inForeclosure(catalog, grid, new Float64Array(products));
  const eased = modifiedLoans(grid, new Float64Array(products));
  const shares = judicialShares(catalog, processes, franchise, state, new Float64Array(products));
  const { months } = config.foreclosure;
  const wayId = (k: number) => config.dispositions[k]?.id ?? config.defaultDisposition;
  const fallback = Math.max(0, config.dispositions.findIndex((entry) => entry.id === config.defaultDisposition));
  /** The way that applies to a product's property: the one chosen, or the default where that is not open to it. */
  const wayOf = (p: number, chosen: number) => config.dispositions[catalog.dispositionApplies[chosen]?.[p] ? chosen : fallback];
  const dollars = (amount: number) => amount / CENTS;
  // What the single properties of each product add to its figures.
  const singles = { booked: new Float64Array(products), carrying: new Float64Array(products), worth: new Float64Array(products) };
  for (const property of book.properties) {
    singles.booked[property.product] = (singles.booked[property.product] as number) + property.cost;
    singles.carrying[property.product] = (singles.carrying[property.product] as number) + property.carrying;
    singles.worth[property.product] = (singles.worth[property.product] as number) + property.value;
  }
  let loans = 0;
  let bad = 0;
  let worth = 0;
  const rows: WorkoutProductView[] = [];
  catalog.loans.forEach((product, p) => {
    // What is held by title is the other bank's to work out, and the bank's own nonperforming loan where it is behind.
    const titled = titledLoans(state.bank.loans, p);
    let balance = titled.owed;
    let late = titled.late;
    let past90 = titled.late;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) {
      balance += grid.balance[cell] as number;
      if (!grid.late) continue;
      late += (grid.late[cell * LATE_SLOTS + LATE.days60] as number) + (grid.late[cell * LATE_SLOTS + LATE.days90] as number);
      past90 += (grid.late[cell * LATE_SLOTS + LATE.days90] as number) + (grid.late[cell * LATE_SLOTS + LATE.liquidation] as number);
    }
    loans += balance;
    bad += past90;
    const kind = catalog.loanProperty[p];
    const held = (book.carrying[p] as number) + (singles.carrying[p] as number);
    worth += (book.value[p] as number) + (singles.worth[p] as number);
    // A product the bank neither lends nor holds anything of has nothing to work out.
    if (!settings.loanOffered[p] && balance === 0 && held === 0 && (book.cost[p] as number) === 0) return;
    const way = wayOf(p, settings.workouts.disposition[p] as number);
    rows.push({
      id: product.id,
      name: product.name,
      family: product.family,
      balance: dollars(balance),
      seriouslyLate: dollars(late),
      program: config.programs[settings.workouts.program[p] as number]?.id ?? config.defaultProgram,
      programs: config.programs.flatMap((program, k) => (catalog.programApplies[k]?.[p] ? [program.id] : [])),
      modified: dollars(eased[p] as number),
      failAgain: book.redefault[p] as number,
      month: { modified: dollars(book.done.modified[p] as number), forgiven: dollars(book.done.forgiven[p] as number), failedAgain: dollars(book.done.failedAgain[p] as number) },
      property: kind
        ? {
            inForeclosure: dollars(stock[p] as number),
            collateral: dollars(book.foreclosing[p] as number),
            foreclosureMonths: (shares[p] as number) * months.judicial + (1 - (shares[p] as number)) * months.nonJudicial,
            booked: dollars(book.cost[p] as number),
            carrying: dollars(book.carrying[p] as number),
            worth: dollars(book.value[p] as number),
            disposition: way?.id ?? config.defaultDisposition,
            dispositions: config.dispositions.flatMap((entry, k) => (catalog.dispositionApplies[k]?.[p] ? [entry.id] : [])),
            saleMonths: !way || way.lease ? null : Math.max(1, way.months) / Math.max(0.01, book.pace[p] as number),
            month: {
              taken: dollars(book.done.taken[p] as number),
              sold: dollars(book.held.sold[p] as number),
              proceeds: dollars(book.held.proceeds[p] as number),
              writtenDown: dollars(book.held.writtenDown[p] as number),
              costs: dollars(book.held.costs[p] as number),
              rent: dollars(book.held.rent[p] as number),
            },
          }
        : null,
    });
  });
  const month = state.meta.monthIndex;
  const properties = book.properties.map((property): PropertyView => {
    const product = catalog.loans[property.product];
    const queued = state.settings.propertyActions.findLast((entry) => entry.property === property.id);
    const follows = settings.workouts.disposition[property.product] as number;
    return {
      id: property.id,
      name: property.name,
      county: property.county >= 0 && markets ? countyLabel(markets, property.county) : property.county >= 0 ? state.setup.countyName : '',
      product: product?.id ?? '',
      productName: product?.name ?? '',
      taken: { year: calendar.year(monthIndex(property.taken)), monthOfYear: calendar.monthOfYear(monthIndex(property.taken)) },
      monthsHeld: Math.max(0, month - property.taken),
      booked: dollars(property.cost),
      carrying: dollars(property.carrying),
      worth: dollars(property.value),
      disposition: property.disposition === -1 ? null : wayId(property.disposition),
      applies: wayOf(property.product, property.disposition === -1 ? follows : property.disposition)?.id ?? config.defaultDisposition,
      dispositions: config.dispositions.flatMap((entry, k) => (catalog.dispositionApplies[k]?.[property.product] ? [entry.id] : [])),
      ...(queued ? { queued: queued.disposition === -1 ? null : wayId(queued.disposition) } : {}),
    };
  });
  const sum = (list: Float64Array) => {
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i] as number;
    return total;
  };
  const carrying = propertyCarried(book);
  // Loans kept outside the cohorts are no product's row here, and count among all loans: the desks' of earlier lines, and those to community development funds.
  for (const desk of [grid.ndfi, grid.abl, grid.warehouse, grid.interbank]) if (desk) {
    loans += desk.balance;
    for (const position of desk.positions) if (!position.performing) bad += position.amount;
  }
  // Leases, and loans behind a securitization kept on the books.
  for (const row of heldApart(catalog, state, state.meta.monthIndex - 1)) {
    loans += row.balance;
    bad += row.nonaccrual;
  }
  loans += state.bank.community?.loans ?? 0;
  bad += state.bank.community?.late ?? 0;
  const inForeclosureAll = sum(stock);
  const process = catalog.config.states.foreclosure[state.setup.homeState] ?? 'nonJudicial';
  return {
    products: rows,
    properties,
    programs: config.programs.map(({ id, label, what, takeUp, redefault, rateCut, extendMonths, forgiven, recovered, cost, induced }) => ({ id, label, what, takeUp, redefault, rateCut, extendMonths, forgiven, recovered, cost, induced })),
    dispositions: config.dispositions.map((entry) => ({ ...entry })),
    foreclosure: { homeState: state.setup.homeState, homeProcess: process, months: { ...months }, costPerYear: config.foreclosure.costPerYear, seasoningMonths: config.seasoningMonths },
    totals: {
      loans: dollars(loans),
      inForeclosure: dollars(inForeclosureAll),
      modified: dollars(sum(eased)),
      carrying: dollars(carrying),
      worth: dollars(worth),
      nonperformingLoans: dollars(bad),
      nonperformingAssets: dollars(bad + carrying),
      nonperformingAssetsRatio: loans + carrying > 0 ? (bad + carrying) / (loans + carrying) : 0,
      month: {
        taken: dollars(sum(book.done.taken)),
        proceeds: dollars(sum(book.held.proceeds)),
        gain: dollars(sum(book.held.proceeds) - sum(book.held.sold)),
        writtenDown: dollars(sum(book.held.writtenDown)),
        costs: dollars(sum(book.held.costs)),
        rent: dollars(sum(book.held.rent)),
        modified: dollars(sum(book.done.modified)),
        failedAgain: dollars(sum(book.done.failedAgain)),
      },
    },
  };
}
