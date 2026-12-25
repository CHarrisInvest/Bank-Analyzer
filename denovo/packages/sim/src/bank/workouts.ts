/**
 * Foreclosure, property taken in foreclosure and modifications at the player's bank
 * (07_lending_and_credit.md §8.3, §8.4), in integer cents.
 *
 * A loan on real property that is written down waits in its cohort (`LATE.liquidation`) until
 * its foreclosure is done, which takes longer where foreclosures go through the courts. Then
 * the property is taken: it leaves the loan grid and is carried here as other real estate
 * owned, at the lower of what the loan was carried at and what the property will bring. While
 * it is held it costs money, its worth moves with prices where the bank lends, it is written
 * down when it is worth less than it is carried at, and it is sold in the way the bank chose.
 *
 * Property is held in a pool for each loan product; the property of a loan that was kept one by
 * one is held as a property of its own, which the player may dispose of on its own terms.
 *
 * A loan on modified terms is a paying loan of its cohort (`LoanGrid.modified`); what is kept
 * here is how often each product's modified loans are expected to fail again.
 */
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { createModificationTerms, createWorkoutFlows, failAgainRate, type StruckBook, type Workout, type WorkoutFlows } from '../credit/workout';
import { LATE, LATE_SLOTS, lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { Catalog } from './catalog';
import type { AddedCosts } from './opex';

const CENTS = 100;

/** A property taken on a loan that was kept one by one. Cents. */
export interface Property {
  readonly id: number;
  /** The borrower it was taken from. */
  readonly name: string;
  readonly product: number;
  /** County index, or -1 for a bank in no county market. */
  readonly county: number;
  /** The month it was taken. */
  readonly taken: number;
  /** What it was booked at, what it is carried at now (never more), and what it would bring. */
  cost: number;
  carrying: number;
  value: number;
  /** Position of the way it is to be disposed of among the config's, or -1 to follow its product's. */
  disposition: number;
}

/** The month of the property held, by product, cents. */
export interface PropertyFlows {
  /** What was sold, as it was carried, and what it brought. */
  readonly sold: Float64Array;
  readonly proceeds: Float64Array;
  /** Written down (above zero) or written back up, never above what the property was booked at. */
  readonly writtenDown: Float64Array;
  /** What foreclosing and holding cost, and the rent of what is let. */
  readonly costs: Float64Array;
  readonly rent: Float64Array;
}

export interface WorkoutBook {
  /** Per product, cents: what the collateral behind the loans in foreclosure will bring. */
  foreclosing: Float64Array;
  /** Per product: the share of its modified loans expected to fail again, as the programs they were modified on have it. */
  redefault: Float64Array;
  /** Property held in each product's pool, cents: what it was booked at, what it is carried at, and what it would bring. */
  cost: Float64Array;
  carrying: Float64Array;
  value: Float64Array;
  /** Per product: how fast property sold last month against an ordinary market (1). */
  pace: Float64Array;
  /** Properties held one by one. */
  properties: Property[];
  nextId: number;
  /** This month, by product: what foreclosures and modifications came to, and what the property held did. */
  done: WorkoutFlows;
  held: PropertyFlows;
  /** This month, of the properties held one by one, cents: what was taken (as booked), what was sold (what it brought), and what those sales lost against what they were carried at. */
  news: { taken: number; sold: number; lost: number };
}

export function createWorkoutBook(products: number): WorkoutBook {
  const each = () => new Float64Array(products);
  return {
    foreclosing: each(),
    redefault: each(),
    cost: each(),
    carrying: each(),
    value: each(),
    pace: each().fill(1),
    properties: [],
    nextId: 1,
    done: createWorkoutFlows(products),
    held: { sold: each(), proceeds: each(), writtenDown: each(), costs: each(), rent: each() },
    news: { taken: 0, sold: 0, lost: 0 },
  };
}

/** The player's settings (07 §8.4): by loan product, the position of its modification program and of the way property taken on its loans is disposed of. */
export interface WorkoutSettings {
  readonly program: number[];
  readonly disposition: number[];
}

/** A change to how one property is to be disposed of: the position of the way, or -1 to follow its product's. */
export interface PropertyAction {
  readonly property: number;
  readonly disposition: number;
}

export function defaultWorkoutSettings(catalog: Catalog, products = catalog.loans.length): WorkoutSettings {
  const config = catalog.config.workouts;
  const program = Math.max(0, config.programs.findIndex((entry) => entry.id === config.defaultProgram));
  const disposition = Math.max(0, config.dispositions.findIndex((entry) => entry.id === config.defaultDisposition));
  return { program: new Array<number>(products).fill(program), disposition: new Array<number>(products).fill(disposition) };
}

/** The share of foreclosures completed in a month where a foreclosure takes `months` on average. */
export function completionRate(months: number): number {
  return months > 1 ? 1 / months : 1;
}

/** The pace of a product's foreclosures where `judicial` of its loans are in states that foreclose through the courts. */
export function foreclosurePace(catalog: Catalog, judicial: number): number {
  const { months } = catalog.config.workouts.foreclosure;
  const share = Math.min(1, Math.max(0, judicial));
  return completionRate(share * months.judicial + (1 - share) * months.nonJudicial);
}

/** A bank's loans in foreclosure, by product: what is left of loans written down to real property the bank will take. */
export function inForeclosure(catalog: Catalog, grid: LoanGrid, out: Float64Array): Float64Array {
  out.fill(0);
  const { late } = grid;
  if (!late) return out;
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < grid.products; p++) {
    if (!catalog.loanProperty[p]) continue;
    let total = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) total += late[cell * LATE_SLOTS + LATE.liquidation] as number;
    out[p] = total;
  }
  return out;
}

/** A bank's loans on modified terms, by product. */
export function modifiedLoans(grid: LoanGrid, out: Float64Array): Float64Array {
  out.fill(0);
  const { modified } = grid;
  if (!modified) return out;
  const perProduct = grid.tiers * grid.buckets;
  for (let p = 0; p < grid.products; p++) {
    let total = 0;
    for (let cell = p * perProduct, end = cell + perProduct; cell < end; cell++) total += modified[cell] as number;
    out[p] = total;
  }
  return out;
}

/** How a month's foreclosures run, beyond the settings: the share completed by product, and for a loan kept one by one in a county. */
export interface ForeclosurePace {
  readonly completes: ArrayLike<number>;
  completesIn(county: number): number;
}

/** Every foreclosure at the pace of a state where lenders foreclose by power of sale: for a caller with no states to read. */
export function ordinaryPace(catalog: Catalog): ForeclosurePace {
  const rate = foreclosurePace(catalog, 0);
  return { completes: new Float64Array(catalog.loans.length).fill(rate), completesIn: () => rate };
}

/**
 * What the month's delinquency pass is to do about loans in trouble: built from the settings
 * and from what stands in foreclosure (`stock`, from `inForeclosure`, before the pass). The
 * pass writes what it did into the book's `done`.
 */
export function workoutOf(catalog: Catalog, book: WorkoutBook, settings: WorkoutSettings, pace: ForeclosurePace, stock: ArrayLike<number>, struck?: StruckBook): Workout {
  const products = catalog.loans.length;
  const config = catalog.config.workouts;
  const terms = createModificationTerms(products);
  const forecloses = new Uint8Array(products);
  const worth = new Float64Array(products).fill(1);
  const failAgain = new Float64Array(products);
  for (let p = 0; p < products; p++) {
    forecloses[p] = catalog.loanProperty[p] ? 1 : 0;
    const waiting = stock[p] as number;
    if (waiting > 0) worth[p] = Math.min(1, (book.foreclosing[p] as number) / waiting);
    failAgain[p] = failAgainRate(book.redefault[p] as number, config.seasoningMonths);
    const k = settings.program[p] as number;
    const program = catalog.programApplies[k]?.[p] ? config.programs[k] : undefined;
    if (!program) continue;
    terms.takeUp[p] = program.takeUp;
    terms.forgiven[p] = program.forgiven;
    terms.recovered[p] = program.recovered;
    terms.rateCut[p] = program.rateCut;
    terms.extendMonths[p] = program.extendMonths;
    terms.induced[p] = program.induced;
  }
  return { forecloses, completes: Float64Array.from(pace.completes), worth, terms, failAgain, seasoned: 1 / config.seasoningMonths, done: book.done, ...(struck ? { struck } : {}) };
}

/**
 * What the month's modifications cost in staff time (07 §8.4): each program's share of what was
 * put on its terms, forgiven principal included, on the expense line the config names. Dollars.
 */
export function workoutCosts(catalog: Catalog, book: WorkoutBook, settings: WorkoutSettings): AddedCosts | undefined {
  const config = catalog.config.workouts;
  let cost = 0;
  for (let p = 0; p < book.done.modified.length; p++) {
    const worked = (book.done.modified[p] as number) + (book.done.forgiven[p] as number);
    const program = config.programs[settings.program[p] as number];
    if (worked > 0 && program) cost += worked * program.cost;
  }
  return cost > 0 ? { annual: {}, oneTime: { [config.programCostLine]: cost / CENTS } } : undefined;
}

/** A loan kept one by one whose foreclosure was completed: what it was carried at, and what its property was booked at. */
export interface TakenLoan {
  readonly name: string;
  readonly product: number;
  readonly county: number;
  readonly owed: number;
  readonly booked: number;
}

/**
 * After the month's pass: the property of the foreclosures completed joins what the bank holds,
 * with its share of what the collateral in foreclosure was reckoned to bring; what was written
 * down this month joins the loans in foreclosure at what it was written down to; and each
 * product's modified loans take the odds of the program the month's were modified on. `stock`
 * is what stood in foreclosure before the pass, `singles` the loans kept one by one among the
 * foreclosures completed.
 */
export function settleWorkouts(catalog: Catalog, grid: LoanGrid, book: WorkoutBook, settings: WorkoutSettings, stock: ArrayLike<number>, singles: readonly TakenLoan[], month: number): void {
  const { done } = book;
  const config = catalog.config.workouts;
  const eased = modifiedLoans(grid, new Float64Array(grid.products));
  for (let p = 0; p < grid.products; p++) {
    const now = eased[p] as number;
    const fresh = Math.min(now, done.modified[p] as number);
    const program = config.programs[settings.program[p] as number];
    book.redefault[p] = now > 0 ? ((book.redefault[p] as number) * (now - fresh) + (program?.redefault ?? 0) * fresh) / now : 0;
    if (!catalog.loanProperty[p]) continue;
    const before = stock[p] as number;
    const reckoned = book.foreclosing[p] as number;
    const completed = done.completed[p] as number;
    const moved = !(completed > 0) ? 0 : completed >= before ? reckoned : Math.floor((reckoned * completed) / before);
    book.foreclosing[p] = reckoned - moved + (done.entered[p] as number);
    let value = moved;
    let booked = done.taken[p] as number;
    for (const single of singles) {
      if (single.product !== p) continue;
      const share = before > 0 ? Math.min(value, Math.floor((reckoned * single.owed) / before)) : 0;
      value -= share;
      booked -= single.booked;
      if (!(single.booked > 0)) continue;
      book.properties.push({ id: book.nextId, name: single.name, product: p, county: single.county, taken: month, cost: single.booked, carrying: single.booked, value: share, disposition: -1 });
      book.nextId += 1;
      book.news.taken += single.booked;
    }
    book.cost[p] = (book.cost[p] as number) + booked;
    book.carrying[p] = (book.carrying[p] as number) + booked;
    book.value[p] = (book.value[p] as number) + value;
  }
}

/** How fast property sells against an ordinary market: faster where prices rise faster than their trend, slower where they fall behind it. */
export function absorption(catalog: Catalog, product: number, growth: number): number {
  const { sensitivity, lowest, highest } = catalog.config.workouts.absorption;
  const beyond = (growth - (catalog.credit.trend[product] as number)) * MONTHS_PER_YEAR;
  return Math.min(highest, Math.max(lowest, 1 + sensitivity * beyond));
}

interface Holding {
  cost: number;
  carrying: number;
  value: number;
}

/** What is carried as other real estate owned, cents: the pools and the properties held one by one. */
export function propertyCarried(book: WorkoutBook): number {
  let total = 0;
  for (let p = 0; p < book.carrying.length; p++) total += book.carrying[p] as number;
  for (const property of book.properties) total += property.carrying;
  return total;
}

/** What the property held was booked at beyond what it is carried at now: written down on the books, and not deductible until it is sold. */
export function propertyWrittenDown(book: WorkoutBook): number {
  let total = 0;
  for (let p = 0; p < book.cost.length; p++) total += (book.cost[p] as number) - (book.carrying[p] as number);
  for (const property of book.properties) total += property.cost - property.carrying;
  return total;
}

/**
 * The month of the property the bank holds and of its foreclosures under way, before the
 * month's foreclosures are completed: what the collateral and the property are worth moves
 * with prices (`growth`, the month's by product; each product's trend when null), a property
 * worth less than it is carried at is written down, holding it and foreclosing are paid for,
 * what is let brings its rent, and the rest is sold in the way chosen, at the pace of the
 * market. A pool sells a share each month; a property held one by one sells whole, by a draw,
 * or by shares in a run that draws nothing.
 */
export function holdProperty(catalog: Catalog, grid: LoanGrid, book: WorkoutBook, ledger: Ledger, period: number, growth: ArrayLike<number> | null, settings: WorkoutSettings, actions: readonly PropertyAction[], draws: Rng | null): void {
  const config = catalog.config.workouts;
  const { held } = book;
  const products = catalog.loans.length;
  for (const { property: id, disposition } of actions) {
    const property = book.properties.find((entry) => entry.id === id);
    if (property && (disposition === -1 || catalog.dispositionApplies[disposition]?.[property.product])) property.disposition = disposition;
  }
  const grown = (p: number) => 1 + (growth ? (growth[p] as number) : (catalog.credit.trend[p] as number));
  const stock = inForeclosure(catalog, grid, new Float64Array(products));
  const fallback = Math.max(0, config.dispositions.findIndex((entry) => entry.id === config.defaultDisposition));
  const smallest = config.smallestLot * CENTS;
  const totals = { sold: 0, proceeds: 0, writtenDown: 0, costs: 0, rent: 0 };

  /** A month of one holding of product `p`; `draw` is null for a holding sold by shares. */
  const hold = (h: Holding, p: number, chosen: number, draw: number | null): void => {
    const kind = catalog.loanProperty[p];
    if (!kind || (h.cost === 0 && h.carrying === 0 && h.value === 0)) return;
    const way = config.dispositions[catalog.dispositionApplies[chosen]?.[p] ? chosen : fallback] ?? config.dispositions[fallback];
    if (!way) return;
    h.value = Math.max(0, roundHalfAway(h.value * grown(p)));
    const costs = roundHalfAway((h.value * kind.holdingCostPerYear) / MONTHS_PER_YEAR);
    // Carried at the lower of what it was booked at and what it would bring.
    const carried = Math.min(h.cost, h.value);
    const writtenDown = h.carrying - carried;
    h.carrying = carried;
    held.costs[p] = (held.costs[p] as number) + costs;
    held.writtenDown[p] = (held.writtenDown[p] as number) + writtenDown;
    totals.costs += costs;
    totals.writtenDown += writtenDown;
    if (way.lease) {
      const rent = roundHalfAway((h.value * kind.rentPerYear) / MONTHS_PER_YEAR);
      held.rent[p] = (held.rent[p] as number) + rent;
      totals.rent += rent;
      return;
    }
    const share = Math.min(1, (book.pace[p] as number) / Math.max(1, way.months));
    // The last of a pool goes in one piece.
    const part = draw !== null ? (draw < share ? 1 : 0) : h.value <= smallest ? 1 : share;
    if (!(part > 0)) return;
    const value = part >= 1 ? h.value : roundHalfAway(h.value * part);
    const cost = part >= 1 ? h.cost : roundHalfAway(h.cost * part);
    // What is left is never carried above what it was booked at.
    const carrying = part >= 1 ? h.carrying : Math.max(roundHalfAway(h.carrying * part), h.carrying - (h.cost - cost));
    const proceeds = roundHalfAway(value * (1 - way.discount));
    h.value -= value;
    h.cost -= cost;
    h.carrying -= carrying;
    held.sold[p] = (held.sold[p] as number) + carrying;
    held.proceeds[p] = (held.proceeds[p] as number) + proceeds;
    totals.sold += carrying;
    totals.proceeds += proceeds;
    if (draw !== null) {
      book.news.sold += proceeds;
      book.news.lost += Math.max(0, carrying - proceeds);
    }
  };

  const pool: Holding = { cost: 0, carrying: 0, value: 0 };
  for (let p = 0; p < products; p++) {
    if (!catalog.loanProperty[p]) continue;
    // The collateral behind the loans in foreclosure moves with prices too, and the foreclosures are paid for.
    book.foreclosing[p] = (stock[p] as number) > 0 ? Math.max(0, roundHalfAway((book.foreclosing[p] as number) * grown(p))) : 0;
    book.pace[p] = absorption(catalog, p, grown(p) - 1);
    const legal = roundHalfAway(((stock[p] as number) * config.foreclosure.costPerYear) / MONTHS_PER_YEAR);
    held.costs[p] = (held.costs[p] as number) + legal;
    totals.costs += legal;
    pool.cost = book.cost[p] as number;
    pool.carrying = book.carrying[p] as number;
    pool.value = book.value[p] as number;
    hold(pool, p, settings.disposition[p] as number, null);
    book.cost[p] = pool.cost;
    book.carrying[p] = pool.carrying;
    book.value[p] = pool.value;
  }
  for (const property of book.properties) {
    // One draw for each property each month, whatever is done with it, so that changing one property's course leaves the others' luck alone.
    const draw = draws ? draws.uniform() : null;
    hold(property, property.product, property.disposition === -1 ? (settings.disposition[property.product] as number) : property.disposition, draw);
  }
  book.properties = book.properties.filter((property) => property.cost > 0 || property.carrying > 0 || property.value > 0);

  const { chart, roles } = catalog;
  const entry = (source: string, lines: PostingLine[]) => post(chart, ledger, { period, phase: 'credit', source, lines });
  if (totals.costs > 0) entry('property.costs', [debit(roles.otherRealEstateExpense, cents(totals.costs)), credit(roles.cash, cents(totals.costs))]);
  if (totals.writtenDown > 0) entry('property.writtenDown', [debit(roles.otherRealEstateGains, cents(totals.writtenDown)), credit(roles.otherRealEstateOwned, cents(totals.writtenDown))]);
  if (totals.writtenDown < 0) entry('property.writtenUp', [debit(roles.otherRealEstateOwned, cents(-totals.writtenDown)), credit(roles.otherRealEstateGains, cents(-totals.writtenDown))]);
  if (totals.rent > 0) entry('property.rent', [debit(roles.cash, cents(totals.rent)), credit(roles.otherRealEstateRent, cents(totals.rent))]);
  if (totals.sold > 0 || totals.proceeds > 0) {
    const lines: PostingLine[] = [];
    if (totals.proceeds > 0) lines.push(debit(roles.cash, cents(totals.proceeds)));
    if (totals.sold > 0) lines.push(credit(roles.otherRealEstateOwned, cents(totals.sold)));
    const gain = totals.proceeds - totals.sold;
    if (gain > 0) lines.push(credit(roles.otherRealEstateGains, cents(gain)));
    if (gain < 0) lines.push(debit(roles.otherRealEstateGains, cents(-gain)));
    entry('property.sold', lines);
  }
}

/** The month's foreclosures completed: the property taken comes onto the books at what it was booked at, out of the loans it was taken on. */
export function postForeclosures(catalog: Catalog, book: WorkoutBook, ledger: Ledger, period: number): void {
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((p, i) => {
    const taken = book.done.taken[i] as number;
    if (!(taken > 0)) return;
    lines.push(credit(p.ledger.balance, cents(taken), { product: p.id, kind: 'foreclosed' }));
    total += taken;
  });
  if (total > 0) post(catalog.chart, ledger, { period, phase: 'credit', source: 'loans.foreclosed', lines: [...lines, debit(catalog.roles.otherRealEstateOwned, cents(total))] });
}

/** Starts a month: nothing has been done yet. */
export function beginWorkoutMonth(book: WorkoutBook): void {
  for (const flows of [book.done, book.held] as const) for (const list of Object.values(flows) as Float64Array[]) list.fill(0);
  book.news = { taken: 0, sold: 0, lost: 0 };
}

/** Why what the book holds cannot be, or null: the figures the ledger does not tie. */
export function workoutProblem(catalog: Catalog, grid: LoanGrid, book: WorkoutBook): string | null {
  const whole = (value: number) => Number.isSafeInteger(value) && value >= 0;
  const stock = inForeclosure(catalog, grid, new Float64Array(grid.products));
  for (let p = 0; p < grid.products; p++) {
    const id = catalog.loans[p]?.id;
    const cost = book.cost[p] as number;
    const carrying = book.carrying[p] as number;
    if (!whole(cost) || !whole(carrying) || !whole(book.value[p] as number)) return `property taken on ${id} loans is held at ${carrying} cents of ${cost}, worth ${book.value[p]}`;
    if (carrying > cost) return `property taken on ${id} loans is carried at ${carrying} cents, above the ${cost} it was booked at`;
    if (!catalog.loanProperty[p] && (cost > 0 || (book.foreclosing[p] as number) > 0)) return `${id} loans are not on real property, and the bank holds property taken on them`;
    if (!whole(book.foreclosing[p] as number)) return `the collateral of ${id} loans in foreclosure is reckoned at ${book.foreclosing[p]} cents`;
    if ((stock[p] as number) === 0 && (book.foreclosing[p] as number) !== 0) return `no ${id} loan is in foreclosure, and their collateral is reckoned at ${book.foreclosing[p]} cents`;
    const again = book.redefault[p] as number;
    if (!(again >= 0 && again <= 1)) return `${again} of modified ${id} loans are expected to fail again`;
  }
  const seen = new Set<number>();
  for (const property of book.properties) {
    if (seen.has(property.id) || property.id >= book.nextId) return `two properties are numbered ${property.id}`;
    seen.add(property.id);
    if (!whole(property.cost) || !whole(property.carrying) || !whole(property.value) || property.carrying > property.cost) return `the property taken from ${property.name} is carried at ${property.carrying} cents of ${property.cost}`;
    if (!catalog.loanProperty[property.product]) return `the property taken from ${property.name} is of no kind the bank takes`;
  }
  const { modified, late, balance, fresh, tiers, buckets } = grid;
  if (modified) {
    for (let cell = 0; cell < grid.cells; cell++) {
      const eased = modified[cell] as number;
      if (eased === 0) continue;
      const row = (cell / buckets) | 0;
      const paying = (balance[cell] as number) - (late ? lateIn(late, cell) : 0) - (cell % buckets === 0 ? (fresh[row] as number) : 0);
      if (!whole(eased) || eased > paying) return `a ${catalog.loans[(row / tiers) | 0]?.id} cohort has ${eased} cents on modified terms of ${paying} paying`;
    }
  }
  return null;
}
