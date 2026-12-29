/** Quarterly loan market (14 §§2,4). Internal plans only, never public competitor data.
 * Read at lock, before credit, clearing and new lending. No cash or exposure moves here.
 */
import type { BankConfig, LoanMarketConfig } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { instId, type InstId } from '../core/ids';
import { MONTHS_PER_QUARTER } from '../core/time';
import { LATE_SLOTS } from '../kernels/loan-grid';
import type { IndustryModel } from './model';
import type { IndustryRuns } from './runs';
import { TIE_TOLERANCE, titledBooks, type IndustryState } from './state';

function amount(n: number) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Invalid industry loan amount');
  return n;
}

// A sheet can cross zero before the last cells run off, or retain a
// fraction after the grid empties. Check the scale of each discrepancy
// independently of the bank-wide monetary limit.
function runoffResidue(model: IndustryModel, s: IndustryState, bank: number, book: number,
  start: number, stock: number, total: number) {
  const difference = Math.abs(stock - total);
  const source = model.books[book];
  if (!source) return false;
  // Negative closes extinguish the allowance (bookProvision). A
  // still-reserved book keeps only its earlier, narrower filing test:
  // never extend its old individual limit or infer later production.
  const acl = Number(s.allowance[bank * model.books.length + book]);
  if (!Number.isFinite(acl) || acl < 0) return false;
  const youngest = Math.max(model.config.minRemainingTermMonths, source.termMonths - Number(model.bucketAge[0]));
  // The ACL of a surviving matched piece is not a reserve against an
  // exhausted grid. Apply the original narrow test to any excess.
  const matched = s.matched?.positions[bank * model.books.length + book]?.face ?? 0;
  const reserved = stock <= 0 && acl > matched / 100;
  if (reserved && (total === 0 || s.creditMonths > youngest || difference * model.books.length >= 1 / 100)) return false;
  let longest = 0;
  for (let i = start; i < start + model.cohortTiers * model.buckets; i++) {
    if (s.loans.balance[i] === 0) continue;
    const term = Number(s.loans.remTerm[i]);
    if (!(term > 0 && term <= Math.max(youngest, source.termMonths + 1))) return false;
    longest = Math.max(longest, term);
  }

  // For a book running off from its filing, each close subtracts payments
  // and losses separately (month.resolve). Allow two binary64 roundings
  // of at most half an epsilon at the opening scale per credit pass.
  const filed = model.column(String(model.sheet.columns[source.line]));
  const error = Number.EPSILON * s.creditMonths;
  let opening = amount(Number(filed[bank]));
  if (difference <= opening * error) return true;
  // A whole-bank buyer may have filed nothing in this book. Closed slots
  // bound the additional filings even after the failure history is pruned.
  for (const [b, closed] of s.closed.entries()) if (closed >= 0) opening += amount(Number(filed[b]));
  if (difference <= opening * error) return true;

  // Later production can dwarf the filing. An unopened book cannot
  // originate (month.resolve). Where cells survive, require a term
  // later than any opening loan could retain. Empty cells keep stale
  // terms, so only the monetary and history bounds apply there.
  if (reserved || !(opening > 0) || (total > 0 && longest <= youngest - s.creditMonths)) return false;

  // There is no saved peak by book. Use the bank's observed gross assets
  // at opening or now as a proxy for the scale it could have lent on.
  // With production, before + wanted - paid - lost rounds three times.
  const { sheet } = model;
  let gross = 0;
  for (let i = 0; i < sheet.count; i++) if (sheet.assetSign[i] === 1) gross += Number(s.sheet[bank * sheet.count + i]);
  const initial = Number(model.banks[bank]?.assets) + Number(model.column(String(sheet.columns[sheet.allowance]))[bank]);
  const scale = Math.max(initial, gross);
  return Number.isFinite(scale) && difference <= scale * (3 * error / 2);
}

/** Read the bank once, returning the grid total for a requested delivery.
 * Only the local stock used for planning or supply can be set to zero.
 * Never offset a positive empty-grid remainder against a negative one.
 */
function inventory(model: IndustryModel, s: IndustryState, bank: number, through: number,
  stocks: Float64Array, requested?: number) {
  const width = model.cohortTiers * model.buckets;
  let requestedTotal = 0, residue = 0, correction = 0;
  const { sheet, loans: { balance } } = s, titled = titledBooks(model, s);
  for (let book = 0; book < model.books.length; book++) {
    const position = titled[bank * model.books.length + book];
    const carried = Number(sheet[bank * model.sheet.count + Number(model.books[book]?.line)]);
    const stock = position?.ordinary ?? carried;
    if (position && stock + (position.face + position.basis) / 100 !== carried)
      throw new RangeError('Loan inventory differs from book');
    const start = (bank * model.books.length + book) * width;
    let total = 0;
    for (let i = start; i < start + width; i++) total += amount(Number(balance[i]));
    const difference = Math.abs(stock - total);
    if (!(difference < TIE_TOLERANCE)) throw new RangeError('Loan inventory differs from book');
    if (book === requested) requestedTotal = total;
    if (difference && (stock <= 0 || total === 0)) {
      if (!Number.isSafeInteger(s.creditMonths) || s.creditMonths < 1 || s.creditMonths > through ||
        !runoffResidue(model, s, bank, book, start, stock, total)) throw new RangeError('Invalid industry loan amount');
      // Opposite signs or an empty side: the gap is the sum of magnitudes.
      // Compensated addition keeps small cells beside larger remainders
      // when comparing their combined magnitude with one cent.
      // The stock comes first, then what is left in the cells.
      for (let i = start - 1; i < (total > 0 ? start + width : start); i++) {
        const value = i < start ? Math.abs(stock) : Number(balance[i]), next = residue + value;
        correction += (Math.max(residue, value) - next) + Math.min(residue, value);
        residue = next;
      }
      stocks[book] = 0;
    } else stocks[book] = amount(stock);
  }
  if (residue + correction >= 1 / 100) throw new RangeError('Invalid industry loan amount');
  return requestedTotal;
}

/** Never offer the fractional cent left with an AI holder. */
function cents(dollars: number) {
  const n = Math.floor(amount(dollars) * 100);
  if (!Number.isSafeInteger(n)) throw new RangeError('Unsafe loan principal');
  return n / 100 > dollars ? n - 1 : n;
}

/** A right is either on a whole loan or a participation in it, never both at once.
 * Principal, limits and reservations are integer cents. Rates are annual decimals.
 * The cell is local to its grid. A pooled AI cell has separate tier slices.
 */
export interface LoanLot {
  readonly owner: InstId | 'player';
  readonly product: number;
  readonly tier: number;
  readonly cell: number;
  readonly bucket: number;
  readonly coupon: number;
  readonly remaining: number;
  readonly principal: number;
  readonly whole: boolean;
  /** Most saleable as a part, inclusive of all simultaneous bids. */
  readonly partial: number;
  readonly material?: number;
  readonly agent?: number;
  /** A loan the player bought of another bank and sells on: the title's id. */
  readonly title?: string;
}

/** A slice of its owner's book, as its ticket names it. */
export function sliceOf({ title, material, cell, tier }: Pick<LoanLot, 'title' | 'material' | 'cell' | 'tier'>) {
  return title !== undefined ? 'title:' + title : material !== undefined ? 'loan:' + material : cell + ':' + tier;
}

/** How the other banks sell property they take on loans held by title, whole months and a share of what it is carried at. */
export interface PropertySale {
  readonly months: number;
  readonly discount: number;
}

/** One of the player's own ways of selling property (`credit/workouts.json`), which `loanMarket.propertyDisposition` names. */
export function propertySale({ loanMarket, workouts }: Pick<BankConfig, 'loanMarket' | 'workouts'>): PropertySale {
  const way = workouts.dispositions.find((entry) => entry.id === loanMarket.propertyDisposition);
  if (!way || way.lease) throw new RangeError(`industry/loan-market.json: propertyDisposition "${loanMarket.propertyDisposition}" is no way of selling property`);
  return { months: Math.ceil(way.months), discount: way.discount };
}

export function canTrade(lot: LoanLot, buyer: LoanLot['owner']) {
  return buyer !== lot.owner;
}

/** Follow the loan, not the deposits. Process each resolution when it happens.
 * A pruned failure history is insufficient to prove ownership of an old claim.
 */
export function successor(state: Pick<IndustryState, 'closed' | 'failures'>, bank: InstId): InstId | null {
  let at = bank, assumed = -1;
  for (let hops = 0; hops < state.closed.length; hops++) {
    const closed = state.closed[at];
    if (closed === -1) return at;
    if (closed === undefined || closed < assumed) return null;
    const sale = state.failures.find((x) => x.bank === at && x.month === closed);
    if (!sale || sale.kind !== 'wholeBank' || sale.buyer < 0) return null;
    at = instId(sale.buyer);
    assumed = closed;
  }
  throw new RangeError('Circular loan assumption');
}

/** Domestic installment books with a like-for-like industry product. The foreign
 * office proxy also uses ci_term but cannot deliver a domestic business loan.
 */
export function marketBook(c: Catalog, product: number): string | undefined {
  // The desk asks for every order of every bank: read the routes once.
  const known = routes.get(c) ?? c.loans.map((_, i) => routeOf(c, i));
  routes.set(c, known);
  return known[product];
}

const routes = new WeakMap<Catalog, readonly (string | undefined)[]>();

function routeOf(c: Catalog, product: number): string | undefined {
  const p = c.loans[product];
  if (!p || p.guarantee) return;
  if (p.id === 'auto_direct' || p.id === 'auto_indirect') return 'auto';
  if (p.id === 'student_private' || p.id === 'personal_installment') return 'personal';
  if (['res_1st_fixed30', 'res_1st_fixed15', 'res_jumbo', 'res_1st_arm'].includes(p.id)) return 'mortgage';
  if (c.config.syndications.products.includes(p.id)) {
    return Object.keys(c.config.industry.books).sort().find((id) =>
      id !== 'foreignOffice' && c.config.industry.books[id]?.product === p.id);
  }
}

/** Current book and tolerance in dollars. Work only part of the imbalance
 * for the whole quarter. Do not start an unfamiliar book on a zero weight.
 */
export function concentrationOrder(q: LoanMarketConfig, share: number, total: number, held: number) {
  if (amount(share) > 1 || amount(held) > amount(total)) throw new RangeError('Invalid book mix');
  const limit = Math.min(total, total * share * (1 + q.margin));
  const size = cents(Math.abs(limit - held) * q.adjustment);
  return { limit, sell: held > limit ? size : 0, buy: held < limit ? size : 0 };
}

export interface BookOrder {
  readonly book: number;
  readonly product: number;
  readonly cre: boolean;
  readonly sell: number;
  readonly buy: number;
}
export interface BankOrders {
  readonly bank: InstId;
  /** Start inclusive, expiry exclusive. All limits are shared across the orders. */
  readonly from: number;
  readonly expires: number;
  readonly cash: number;
  readonly principal: number;
  readonly perBorrower: number;
  readonly creRoom: number;
  readonly saleRoom: number;
  readonly orders: BookOrder[];
}

// The PCA table's catch-all row can omit minimums. The well-capitalized
// row must supply each one, including the leverage test used by measure.
function minimum(value: number | null): value is number {
  return value !== null && value > 0 && value <= 1;
}

/** Quarter starts alone replace mandates. In intervening game months keep
 * unspent limits, never regenerate them. Recheck both parties at every fill.
 */
export function quarterlyLoanMarket(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns,
  month: number, mode: 'game' | 'forecast' | 'replay', stress: number): BankOrders[] {
  if (!Number.isSafeInteger(month) || month < 0) throw new RangeError('Invalid loan market month');
  if (mode !== 'game' || month % MONTHS_PER_QUARTER) return [];
  if (!(stress >= 1 && Number.isFinite(stress))) throw new RangeError('Invalid prior spread stress');
  const { books, sheet } = model, q = c.config.loanMarket;
  const rows = c.config.capital.pca.filter((x) => x.category === 'wellCapitalized');
  const well = rows[0];
  if (!well || rows.length !== 1 || !minimum(well.cet1) || !minimum(well.tier1) ||
    !minimum(well.total) || !minimum(well.leverage)) throw new RangeError('Invalid well-capitalized thresholds');
  const plan: BankOrders[] = [];
  const lines = books.map(({ line }) => model.column(String(sheet.columns[line])));
  const stock = new Float64Array(books.length), titled = titledBooks(model, s);
  const routes = books.map(({ id }) => {
    const product = c.loans.findIndex((p) => p.id === model.config.books[id]?.product);
    return { product: marketBook(c, product) === id ? product : -1,
      cre: c.config.exams.otherBanks.commercialRealEstateBooks.includes(id) };
  });
  for (let b = 0; b < model.count; b++) {
    if (model.filed[b] !== 1 || s.closed[b] !== -1 || s.marketed[b] !== -1 ||
      s.enforcement[b] !== 0 || s.runMonths[b] !== 0 || s.emergency[b] !== 0) continue;
    let filed = 0, held = 0, cre = 0;
    // Lock reads completed credit passes only.
    inventory(model, s, b, month, stock);
    books.forEach((_, k) => {
      filed += amount(Number(lines[k]?.[b]));
      const current = Number(stock[k]) + (titled[b * books.length + k]?.face ?? 0) / 100;
      stock[k] = current;
      held += current;
      if (routes[k]?.cre) cre += current;
    });
    if (!filed || !held) continue;
    // A nonfinite loan can invalidate measured capital. Validate the books
    // before deciding whether this bank has the capital to participate.
    const cap = runs.capital.measure(s, b);
    if (!cap.reported || !(cap.totalCapital > 0)) continue;
    // Internal appetite at 100% incremental RWA. At settlement measure the actual
    // funded book including calibrated weights, ACL, premium and any capital hit.
    const room = Math.min(cap.cet1 / well.cet1, cap.tier1 / well.tier1, cap.totalCapital / well.total) - cap.riskWeightedAssets;
    const perBorrower = cents(cap.totalCapital * c.config.material.lendingLimit.shareOfCapital);
    const cash = cents(amount(Number(s.sheet[b * sheet.count + sheet.cash])) * q.cashShare / stress);
    const principal = cash && cap.category === 'wellCapitalized' && perBorrower ? cents(Math.max(0, room)) : 0;
    const creRoom = cents(Math.max(0, cap.totalCapital * c.config.credit.concentration.commercialRealEstate.ofCapital - cre));
    const owed = sheet.borrowings.reduce((n, line) => n + amount(Number(s.sheet[b * sheet.count + line])), 0);
    // Conservatively reserve a full dollar of collateral for each dollar sold.
    const saleRoom = cents(Math.min(held, Math.max(0, runs.capacity(s, b, cap.totalAssets, false) - owed)));
    const orders: BookOrder[] = [];
    books.forEach((_, book) => {
      const route = routes[book];
      if (!route || route.product < 0) return;
      const order = concentrationOrder(q, Number(lines[book]?.[b]) / filed, held, Number(stock[book]));
      const buy = Math.min(order.buy, principal, route.cre ? creRoom : principal);
      const sell = Math.min(order.sell, saleRoom);
      if (sell || buy) orders.push({ ...route, book, buy, sell });
    });
    if (orders.length) plan.push({ bank: instId(b), from: month, expires: month + MONTHS_PER_QUARTER,
      cash, perBorrower, principal, creRoom, saleRoom, orders });
  }
  return plan;
}

// A convex blend inherits at most the larger input error. Each Float32
// write adds relative error u (24 significant bits), so the sum of the
// nonnegative weights can drift by at most n*u/(1-n*u) after n writes.
function mixError(writes: number) {
  const drift = writes / 16777216;
  if (!Number.isSafeInteger(writes) || writes < 1 || drift >= 1) throw new RangeError('Invalid tier history');
  return drift / (1 - drift);
}

function tierWeights(model: IndustryModel, s: IndustryState, bp: number) {
  const { tiers } = model;
  if (!(s.tierMix instanceof Float32Array) || s.tierMix.length !== model.count * model.books.length * tiers)
    throw new RangeError('Invalid tier weights');
  const mix = Array.from(s.tierMix.subarray(bp * tiers, (bp + 1) * tiers), amount);
  const weight = mix.reduce((a, x) => a + x, 0);
  if (!(weight > 0) || mix.some((x) => x > 1)) throw new RangeError('Invalid tier weights');
  // Seed once, then at most once per credit pass. Whole-bank assumptions
  // can blend again, even several times in a month. Permanent closure
  // slots bound their count even after the failure log has been pruned.
  const writes = 1 + s.creditMonths;
  const error = Math.abs(weight - 1);
  if (error > mixError(writes)) {
    let closures = 0;
    for (const closed of s.closed) if (closed >= 0) closures++;
    if (error > mixError(writes + closures)) throw new RangeError('Invalid tier weights');
  }
  return mix.map((x) => x / weight);
}

/** Available paying slices of one sell order, in book/bucket/tier order.
 * Book-wide arrears are pro rata, as in industry/credit. Deduct existing
 * encumbrances per cell and tier, including transferred interests still
 * represented in the grid. The caller supplies a fresh map at settlement.
 */
export type Claims = ReadonlyMap<number, ReadonlyMap<number, number>>;
export function industryLots(c: Catalog, model: IndustryModel, s: IndustryState, plan: BankOrders,
  book: number, month: number, claims: Claims): LoanLot[] {
  const b = plan.bank, order = plan.orders.find((x) => x.book === book), source = model.books[book];
  if (!Number.isSafeInteger(month) || !Number.isSafeInteger(plan.from) || plan.from < 0 ||
    plan.from % MONTHS_PER_QUARTER || plan.expires !== plan.from + MONTHS_PER_QUARTER ||
    !Number.isSafeInteger(plan.saleRoom) || plan.saleRoom < 0) throw new RangeError('Invalid loan mandate');
  if (!order?.sell || !source || month < plan.from || month >= plan.expires || model.filed[b] !== 1 || s.closed[b] !== -1 ||
    s.enforcement[b] !== 0 || s.marketed[b] !== -1 || s.runMonths[b] !== 0 || s.emergency[b] !== 0) return [];
  return deliverableLots(c, model, s, b, order, plan.saleRoom, month, claims, s.loans.fresh);
}

/** Same coverage check for actual delivery after lending. The open month
 * retains the row volumes after clearing the grid's transient fresh field. */
export function deliverableLots(c: Catalog, model: IndustryModel, s: IndustryState, b: InstId,
  order: Pick<BookOrder, 'book' | 'product' | 'sell' | 'buy'>, saleRoom: number,
  month: number, claims: Claims, originated: Float64Array): LoanLot[] {
  const book = order.book, source = model.books[book];
  if (!source) throw new RangeError('Invalid market book');
  const g = s.loans, bp = b * model.books.length + book;
  if (marketBook(c, order.product) !== source.id || c.loans[order.product]?.id !== model.config.books[source.id]?.product ||
      g.scheme.kind !== 'seasoning' || g.quantized || g.tiers !== model.cohortTiers ||
      g.buckets !== model.buckets || g.products !== model.books.length || g.banks !== model.count ||
      !Number.isSafeInteger(order.sell) || order.sell < 0 || order.buy !== 0) throw new RangeError('Invalid market book');
  // Delivery may follow this month's credit pass.
  const stocks = new Float64Array(model.books.length);
  const total = inventory(model, s, b, month + 1, stocks, book);
  const start = bp * g.tiers * g.buckets, stock = Number(stocks[book]);
  let behind = 0, fresh = 0;
  for (let cell = start; cell < start + g.tiers * g.buckets; cell += g.buckets) {
    const justMade = amount(Number(originated[cell / g.buckets]));
    if (justMade > Number(g.balance[cell])) throw new RangeError('Invalid fresh loan stock');
    fresh += justMade;
  }
  for (let i = 0; i < LATE_SLOTS; i++) behind += amount(Number(s.late[bp * LATE_SLOTS + i]));
  const base = Math.min(stock, total) - fresh;
  if (base <= behind) return [];
  const paying = (base - behind) / (total - fresh);
  const pooled = g.tiers === 1;
  const mix = pooled ? tierWeights(model, s, bp) : [];
  const lots: LoanLot[] = [];
  let left = Math.min(order.sell, saleRoom, cents(base - behind));
  for (let k = 0; k < g.buckets && left; k++) for (let t = 0; t < model.tiers && left; t++) {
    const cell = start + (pooled ? 0 : t * g.buckets) + k;
    const held = Number(g.balance[cell]) - (k ? 0 : Number(originated[cell / g.buckets]));
    const blocked = amount(claims.get(cell)?.get(t) ?? 0);
    if (!Number.isSafeInteger(blocked)) throw new RangeError('Invalid loan claim');
    const available = cents(amount(held) * paying * (pooled ? Number(mix[t]) : 1)) - blocked;
    const principal = Math.min(left, available);
    if (principal <= 0) continue;
    const coupon = amount(Number(g.coupon[cell])), remaining = amount(Number(g.remTerm[cell]));
    if (!remaining) continue;
    lots.push({ owner: b, product: order.product, tier: t, cell, bucket: k, coupon, remaining,
      principal, whole: true, partial: c.config.syndications.products.includes(String(c.loans[order.product]?.id)) ? Math.min(principal, available - 1) : 0 });
    left -= principal;
  }
  return lots;
}
