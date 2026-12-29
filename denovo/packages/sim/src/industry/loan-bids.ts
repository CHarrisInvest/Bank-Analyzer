/** One sealed clearing on prior facts. No lender receives the proceeds of a
 * sale to fund another trade. Nothing here moves cash or confers title.
 */
import type { Catalog } from '../bank/catalog';
import { playerLots } from '../bank/loan-inventory';
import { gradeOf, gradePrice } from '../bank/material';
import { benchmarkRate, type MarketRates } from '../bank/market-rates';
import { lifeYears, type SaleMarket } from '../bank/sales';
import { cents, fromDollars, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { monthlyHazard } from '../credit/losses';
import { probabilityAt } from '../credit/model';
import type { ParticipationOrder } from '../game/programs';
import { standardsAt } from './credit';
import { currentBorrower } from './loan-listings';
import { canTrade, industryLots, marketBook, sliceOf, type BankOrders, type Claims, type LoanLot } from './loan-market';
import type { IndustryModel } from './model';
import type { IndustryRuns } from './runs';
import type { IndustryState } from './state';

type Bank = LoanLot['owner'];
type Buyer = Bank | 'outside';

export interface LoanListing {
  readonly month: number;
  readonly lot: LoanLot;
  /** One disposition per slice. Whole pools divide, whole individual loans do not. */
  readonly right: 'whole' | 'part';
  /** Stable borrower identity across all related offers. */
  readonly borrower: string;
  /** Expected monthly loss per dollar from the prior credit estimate. */
  readonly monthlyLoss: number;
  readonly outside: boolean;
  /** gradeOf at lock for an individual credit. */
  readonly grade?: number;
}

type Exposure = NonNullable<LoanReservations['exposure']>[number];

interface Limits {
  readonly cash: number;
  readonly principal: number;
  readonly perBorrower: number;
}

export interface LoanReservations {
  readonly plans: readonly BankOrders[];
  readonly player?: Limits;
  /** Include earlier outstanding exposure. Replace with reconciled holdings at close. */
  readonly exposure?: readonly { buyer: Bank; borrower: string; principal: number }[];
  /** A decision is for one month. Reuse the returned reservations for another batch. */
  readonly batch?: {
    readonly month: number;
    readonly used: readonly string[];
    readonly spent: readonly { bank: BankOrders['bank']; cash: number }[];
    readonly sold: readonly { bank: BankOrders['bank']; book: number; principal: number }[];
  };
}

/** The adapter binds the existing signed order to the exact terms displayed.
 * The player supplies only ParticipationOrder. A choice of mode is never an order.
 */
export interface MarketOffer {
  readonly id: number;
  readonly listing: LoanListing;
  readonly amount: number;
  readonly price: number;
  /** Last valid month, as in ParticipationOffer. */
  readonly expires: number;
}

export interface SignedLoanOrders {
  readonly month: number;
  /** Re-read only signed sales from the player's book at lock. */
  readonly sales?: {
    readonly state: Parameters<typeof playerLots>[1];
    readonly instructions: Parameters<typeof playerLots>[2];
    readonly reserved: Parameters<typeof playerLots>[3];
  };
  readonly offers: readonly MarketOffer[];
  readonly purchases: readonly ParticipationOrder[];
  /** Paid in an earlier attempt at this same lock, before funding failed. */
  readonly completed?: readonly LoanLook[];
  /** Called once per funded look, including one that finds a reason to decline. */
  readonly review: (order: ParticipationOrder) => 'accept' | 'decline';
}

export interface LoanAuction {
  readonly month: number;
  readonly rates: MarketRates;
  readonly market: SaleMarket;
  readonly listings: readonly LoanListing[];
  readonly room: LoanReservations;
  readonly signed?: SignedLoanOrders;
  readonly claims: Claims;
  /** Known funding failures, including a failed settlement when re-clearing. */
  readonly failed?: ReadonlySet<Bank>;
}

export interface LoanFill {
  readonly buyer: Buyer;
  readonly principal: number;
  readonly price: number;
  readonly consideration: number;
}

export interface LoanLook {
  readonly offer: number;
  readonly cost: number;
  readonly declined: boolean;
}

export interface LoanMatch {
  readonly listing: LoanListing;
  readonly fills: LoanFill[];
  readonly unfilled: number;
  readonly look?: LoanLook;
  /** Only the available principal the buyer could have won at this price. */
  readonly shortfall?: { offer: number; overLimit: number; unfunded: number };
}

function check(valid: boolean) {
  if (!valid) throw new RangeError('Invalid loan auction');
}

function amount(n: number) {
  check(n >= 0);
  return cents(n);
}

function id(bank: Buyer) {
  return bank === 'outside' ? Infinity : bank === 'player' ? -1 : amount(bank);
}

// A material id survives a vintage roll. Pooled AI tiers share the same cell.
function key(x: LoanLot) {
  return `${x.owner}:${sliceOf(x)}`;
}

export function sameLot(a: LoanLot, b: LoanLot) {
  return a.owner === b.owner && a.product === b.product && a.tier === b.tier &&
    a.cell === b.cell && a.bucket === b.bucket && a.material === b.material &&
    a.agent === b.agent && a.title === b.title && a.remaining === b.remaining && a.coupon === b.coupon &&
    a.whole === b.whole && a.principal === b.principal && a.partial === b.partial;
}

/** An unexpired quote can still be on offer next month, on identical terms. */
export function sameListing(a: LoanListing, b: LoanListing) {
  return sameLot(a.lot, b.lot) && a.borrower === b.borrower && a.right === b.right &&
    a.monthlyLoss === b.monthlyLoss && a.outside === b.outside && a.grade === b.grade;
}

export function face(x: LoanListing) {
  return x.right === 'whole' ? x.lot.principal : x.lot.partial;
}

function route(c: Catalog, model: IndustryModel, p: number) {
  const name = marketBook(c, p);
  const book = model.books.findIndex((b) => b.id === name);
  check(book >= 0);
  return book;
}

/** 07 §11, bank/sales.poolPrice. Match the ordinary loss baseline to the
 * seller's grid. Life uses quarter ages, including on AI seasoning grids.
 * A participant receives the note coupon less the existing servicing skim.
 * One that takes its part as the loan is made has the coupon whole, since
 * the borrower pays the agent on top (led-loans.ts), and buys nothing that
 * another holder wants to be rid of: no discount for resale (07 §11).
 */
export function loanQuote(c: Catalog, model: IndustryModel, x: LoanListing, rates: MarketRates, market: SaleMarket, made = false) {
  const l = x.lot, p = c.loans[amount(l.product)], player = l.owner === 'player';
  if (!p) throw new RangeError('Invalid loan product');
  const book = route(c, model, l.product);
  const credit = player ? c.credit : model.credit;
  const product = player ? l.product : book;
  check(credit.tiers > amount(l.tier) && credit.buckets > amount(l.bucket) && l.remaining > 0 &&
    Number.isFinite(l.remaining) && l.coupon >= 0 && Number.isFinite(l.coupon) &&
    x.monthlyLoss >= 0 && Number.isFinite(x.monthlyLoss) && market.stress >= 1 && Number.isFinite(market.stress));
  const cell = product * credit.buckets + l.bucket;
  const ordinary = monthlyHazard(probabilityAt(Number(credit.intercept[product * credit.tiers + l.tier]) +
    Number(credit.seasoning[cell]))) * Number(credit.ordinaryLoss[cell]);
  const age = player ? l.bucket : Math.floor(Number(model.bucketAge[l.bucket]) / MONTHS_PER_QUARTER);
  const life = lifeYears(c, l.product, age, l.remaining);
  const yieldRate = benchmarkRate(rates, p.rate.benchmark) + p.rate.spread + Number(c.config.tiers[p.credit.tiers].rateAdd[l.tier]);
  const { portfolio, participations } = c.config.sales;
  const coupon = l.coupon - (x.right === 'part' && !made ? participations.servicingFee : 0);
  const liquidity = made ? 0 : portfolio.liquidityDiscount[p.family] * market.stress;
  const excess = Math.max(0, x.monthlyLoss - ordinary) * MONTHS_PER_YEAR;
  const caution = portfolio.lossCaution * excess * life;
  const price = (posture: number) => {
    const required = yieldRate + posture * c.config.marketDynamics.loans.rateDispersion;
    const pv = 1 + (coupon - required) * life - liquidity - caution;
    check(Number.isFinite(pv));
    return Math.min(portfolio.price.highest, Math.max(portfolio.price.lowest, pv));
  };
  let reserve = price(0);
  if (l.material !== undefined || l.title !== undefined) {
    reserve = gradePrice(c, amount(Number(x.grade)), market.stress);
    check(Number.isFinite(reserve));
  }
  return { book, yieldRate, ordinary, life, liquidity, caution, reserve, price };
}

// At a rounding boundary dividing the cash by price can miss a cent.
function affordable(limit: number, cash: number, price: number) {
  let low = 0, high = limit;
  if (roundHalfAway(high * price) <= cash) return high;
  while (high - low > 1) {
    const mid = low + Math.floor((high - low) / 2);
    if (roundHalfAway(mid * price) <= cash) low = mid;
    else high = mid;
  }
  return low;
}

function limits(x: Limits) {
  return { cash: Number(amount(x.cash)), principal: Number(amount(x.principal)), perBorrower: amount(x.perBorrower) };
}

type LoanLock = Pick<LoanAuction, 'month' | 'room' | 'failed'>;

/** Each bank's standing and authority at one lock, before anything is bid.
 * Nothing in it changes while the lock is cleared, however often that is. */
function standings(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: Pick<LoanLock, 'month' | 'room'>) {
  const seen = new Set<Bank>();
  const known = model.books.map(({ id }) => ({ id, product: model.config.books[id]?.product,
    cre: c.config.exams.otherBanks.commercialRealEstateBooks.includes(id) }));
  return [...input.room.plans].sort((a, b) => a.bank - b.bank).flatMap((plan) => {
    const { bank, from, expires } = plan;
    check(amount(bank) < model.count && !seen.has(bank) && amount(from) % MONTHS_PER_QUARTER === 0 &&
      amount(expires) === from + MONTHS_PER_QUARTER);
    seen.add(bank);
    if (from > input.month || input.month >= expires) return [];
    const sorted = plan.orders.every((o, i, all) => !i || o.book > Number(all[i - 1]?.book));
    const orders = sorted ? plan.orders : [...plan.orders].sort((a, b) => a.book - b.book);
    orders.forEach((o, i) => {
      const book = known[amount(o.book)];
      check(book !== undefined && o.book !== orders[i - 1]?.book && marketBook(c, amount(o.product)) === book.id &&
        c.loans[o.product]?.id === book.product && o.cre === book.cre);
      amount(o.buy);
      amount(o.sell);
      check(!o.sell || !o.buy);
    });
    limits(plan);
    amount(plan.creRoom);
    amount(plan.saleRoom);
    // Only a bank that trades writes on its room, and then on its own copy.
    const room: BankOrders = sorted ? plan : { ...plan, orders };
    const open = model.filed[bank] === 1 && s.closed[bank] === -1 && s.marketed[bank] === -1 &&
      s.enforcement[bank] === 0 && s.runMonths[bank] === 0 && s.emergency[bank] === 0;
    const cap = open ? runs.capital.measure(s, bank) : null;
    const eligible = !!cap?.reported && cap.totalCapital > 0;
    const cash = Number(s.sheet[bank * model.sheet.count + model.sheet.cash]);
    // Scale then compare back in dollars as at settlement. Flooring
    // first loses a cent on an exact $1.15 balance in binary64.
    let pocket = eligible && cap?.category === 'wellCapitalized' ? Number(amount(roundHalfAway(Math.max(0, cash) * 100))) : 0;
    if (pocket / 100 > cash && pocket > 0) pocket--;
    return [{ room, eligible, pocket }];
  });
}

function mandates(rows: ReturnType<typeof standings>, failed: LoanLock['failed'],
  spent: ReadonlyMap<Bank, number>, sold: ReadonlyMap<string, number>) {
  return rows.map(({ room, eligible, pocket }): Desk => {
    const { bank } = room;
    let { saleRoom } = room, plan = room;
    // Use the same opening snapshot through every batch at this lock.
    // Reconstruct supply before book limits were spent, but clear only
    // the uncommitted slices against the remaining authority.
    if (sold.size) {
      const orders = room.orders.map((o) => {
        const prior = sold.get(`${bank}:${o.book}`) ?? 0;
        saleRoom = amount(saleRoom + prior);
        return { ...o, sell: amount(o.sell + prior) };
      });
      plan = { ...room, saleRoom, orders };
    }
    return { plan, room, eligible,
      pocket: failed?.has(bank) ? 0 : Math.max(0, pocket - (spent.get(bank) ?? 0)) };
  });
}

interface Desk {
  /** What the bank may sell in all, before earlier batches of this lock. */
  readonly plan: BankOrders;
  /** What is left. The lock's own object until the bank trades (`own`). */
  room: BankOrders;
  mine?: Working;
  readonly eligible: boolean;
  pocket: number;
}
type Working = { -readonly [K in Exclude<keyof BankOrders, 'orders'>]: BankOrders[K] } & { orders: { -readonly [K in keyof BankOrders['orders'][number]]: BankOrders['orders'][number][K] }[] };

/** The bank's own room, to write on. */
function own(desk: Desk): Working {
  if (!desk.mine) desk.room = desk.mine = { ...desk.room, orders: desk.room.orders.map((o) => ({ ...o })) };
  return desk.mine;
}

interface Bid {
  buyer: Buyer;
  price: number;
  desk?: Desk;
  /** As it stood at the bid. What is left of it is in the desk's room. */
  order?: BankOrders['orders'][number];
  signed?: ParticipationOrder;
}

function first(a: Bid, b: Bid) {
  return b.price - a.price || id(a.buyer) - id(b.buyer);
}

/** Two lists already in turn, as one. A bank is asked for its room only when
 * its turn comes: nothing before it on the slice has touched that. */
function* inTurn(others: readonly Bid[], banks: Iterable<Bid>): Generator<Bid> {
  let next = 0;
  for (const bank of banks) {
    for (let x = others[next]; x && first(x, bank) < 0; x = others[++next]) yield x;
    yield bank;
  }
  yield* others.slice(next);
}

function signatures(c: Catalog, signed: SignedLoanOrders | undefined) {
  const sales = new Map<string, LoanLot>();
  const offers = new Map<number, MarketOffer>();
  const bids = new Map<string, { order: ParticipationOrder; offer: MarketOffer; sequence: number }>();
  const orders = new Set<number>();
  if (signed) {
    const sale = signed.sales;
    if (sale && sale.state.meta.monthIndex === signed.month) {
      for (const lot of playerLots(c, sale.state, sale.instructions, sale.reserved)) sales.set(key(lot), lot);
    }
    for (const offer of signed.offers) {
      check(offer.id > 0 && !offers.has(amount(offer.id)) && offer.listing.lot.owner !== 'player' && amount(offer.amount) > 0 &&
        offer.amount <= face(offer.listing) && Number.isFinite(offer.price) && offer.price > 0 &&
        amount(offer.expires) >= amount(offer.listing.month));
      offers.set(offer.id, offer);
    }
    for (const [sequence, order] of signed.purchases.entries()) {
      check(order.offer > 0 && !orders.has(amount(order.offer)) && !!c.config.programs.participations.diligence[amount(order.diligence)] &&
        amount(order.amount) > 0);
      orders.add(order.offer);
      const offer = offers.get(order.offer);
      if (!offer || offer.expires < signed.month || offer.listing.month > signed.month) continue;
      const at = key(offer.listing.lot);
      check(!bids.has(at) && order.amount <= offer.amount);
      bids.set(at, { order, offer, sequence });
    }
  }
  return { sales, bids };
}

function compare(a: LoanListing, b: LoanListing) {
  const x = a.lot, y = b.lot;
  return id(x.owner) - id(y.owner) || x.product - y.product || x.bucket - y.bucket ||
    x.tier - y.tier || x.cell - y.cell || (x.material ?? 0) - (y.material ?? 0);
}

/** The banks that would pay the least asked or more for a slice, whatever
 * room they have left. It is their standards and posture at the lock. */
function willing(model: IndustryModel, s: IndustryState, rows: ReturnType<typeof standings>, lot: LoanLot,
  quote: ReturnType<typeof loanQuote>, minimum: number, seats = seated(rows, quote.book)) {
  const found: { buyer: BankOrders['bank']; price: number; at: number; place: number }[] = [];
  const approved = (r: IndustryModel['tierSets']['standards'][number]) => Number(r.approval[lot.tier]);
  const { standards, loanPosture } = s;
  for (const { bank, at, place } of seats) {
    if (!canTrade(lot, bank) || !(standardsAt(model, Number(standards[bank]), approved) > 0)) continue;
    const price = quote.price(Number(loanPosture[bank]));
    if (price >= minimum) found.push({ buyer: bank, price, at, place });
  }
  return found;
}

/** The banks with money that have an order for a book, and where it stands among each one's. */
function seated(rows: ReturnType<typeof standings>, book: number) {
  const seats: { bank: BankOrders['bank']; at: number; place: number }[] = [];
  for (let at = 0; at < rows.length; at++) {
    const { room: { bank, orders }, pocket } = rows[at] as typeof rows[number];
    if (pocket) for (let place = 0; place < orders.length; place++) {
      const order = orders[place];
      if (order?.book === book && order.buy) seats.push({ bank, at, place });
    }
  }
  return seats;
}

/** Everything of the panel that a lock's reading rests on, but for capital,
 * which a lock measures once (loanClearing). */
function facts(model: IndustryModel, s: IndustryState): readonly ArrayLike<number>[] {
  const cash = new Float64Array(model.count), { sheet } = s;
  for (let b = 0; b < cash.length; b++) cash[b] = Number(sheet[b * model.sheet.count + model.sheet.cash]);
  return [cash, s.closed, s.marketed, s.enforcement, s.runMonths, s.emergency, s.standards, s.loanPosture];
}

/** What one lock comes to however often it is cleared: each bank's standing
 * and who would bid on each slice. `stands` says whether the panel is still
 * the one it was read on: once it is not, the lock is read again. */
export function readLoanLock(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: Pick<LoanLock, 'month' | 'room'>) {
  const names = new Map<string, Exposure>();
  for (const row of input.room.exposure ?? []) {
    const label = `${row.buyer}:${row.borrower}`;
    check(!names.has(label) && !!row.borrower);
    amount(row.principal);
    names.set(label, row);
  }
  const seen = facts(model, s).map((x) => Array.from(x));
  const stands = () => facts(model, s).every((x, i) => {
    const before = seen[i] ?? [];
    for (let b = 0; b < before.length; b++) if (x[b] !== before[b]) return false;
    return x.length === before.length;
  });
  return { rows: standings(c, model, s, runs, input), names, stands,
    seats: new Map<number, ReturnType<typeof seated>>(),
    bids: new Map<LoanListing, { quote: ReturnType<typeof loanQuote>; ranked: ReturnType<typeof willing> }>() };
}

const byName = ([a]: readonly [string, unknown], [b]: readonly [string, unknown]) => a < b ? -1 : a > b ? 1 : 0;

/** By name: those there were, in order as they come from the lock, with this
 * clearing's own in their places. */
function inOrder(names: ReadonlyMap<string, Exposure>, changed: ReadonlyMap<string, Exposure>): Exposure[] {
  let last = '', sorted = true;
  for (const key of names.keys()) {
    if (key < last) sorted = false;
    last = key;
  }
  if (!sorted) return [...new Map([...names, ...changed])].sort(byName).map(([, row]) => row);
  if (!changed.size) return [...names.values()];
  const added = [...changed].sort(byName), out: Exposure[] = [];
  let next = 0;
  for (const [key, row] of names) {
    let own = added[next];
    while (own && own[0] < key) {
      out.push(own[1]);
      own = added[++next];
    }
    if (own?.[0] === key) {
      out.push(own[1]);
      next++;
    } else out.push(row);
  }
  for (; next < added.length; next++) out.push((added[next] as readonly [string, Exposure])[1]);
  return out;
}

function soldBy(desks: readonly Desk[], sold: ReadonlyMap<string, number>) {
  const rows: { bank: BankOrders['bank']; book: number; principal: number }[] = [];
  const sellers = new Set([...sold.keys()].map((key) => key.slice(0, key.indexOf(':'))));
  if (sellers.size) for (const { room: { bank, orders } } of desks) if (sellers.has(String(bank))) for (const { book } of orders) {
    const principal = sold.get(`${bank}:${book}`);
    if (principal) rows.push({ bank, book, principal });
  }
  return rows;
}

/** Private working balances for a single clearing. Both primary and
 * secondary buyers consume the same authority and the same opening cash.
 * Only publish remaining() after accepting the batch in full. */
export function openLoanBids(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: LoanLock,
  { rows, names }: Pick<ReturnType<typeof readLoanLock>, 'rows' | 'names'> = readLoanLock(c, model, s, runs, input)) {
  const { month, room } = input;
  amount(month);
  const priorBatch = room.batch?.month === month ? room.batch : undefined;
  const spent = new Map(priorBatch?.spent.map((x) => [x.bank, Number(amount(x.cash))]));
  const sold = new Map(priorBatch?.sold.map((x) => [`${x.bank}:${x.book}`, Number(amount(x.principal))]));
  const desks = mandates(rows, input.failed, spent, sold);
  const banks = new Map(desks.map((x) => [x.room.bank, x]));
  const player = room.player && limits(room.player);
  const used = new Set(priorBatch?.used);
  // The names of this clearing's buyers alone. The rest stand as they were.
  const exposure = new Map<string, Exposure>();
  const heldBy = (bank: Buyer, borrower: string) => {
    const label = `${bank}:${borrower}`;
    return (exposure.get(label) ?? names.get(label))?.principal ?? 0;
  };

  function bankBids(lot: LoanLot, quote: ReturnType<typeof loanQuote>, minimum: number) {
    return [...bidders(willing(model, s, rows, lot, quote, minimum))];
  }

  /** Those of the willing with room and money left when their turn comes. */
  function* bidders(row: ReturnType<typeof willing>) {
    for (const { buyer, price, at, place } of row) {
      const desk = desks[at], order = desk?.room.orders[place];
      if (!desk || !order) throw new RangeError('Missing buyer');
      const { principal, cash, creRoom } = desk.room;
      if (!order.buy || !principal || !cash || !desk.pocket || (order.cre && !creRoom)) continue;
      yield { buyer, price, desk, order };
    }
  }

  function limit({ buyer, desk, order: bid, price }: Bid, borrower: string, wanted: number) {
    const funds = desk?.room ?? player, order = bid && desk?.room.orders.find((o) => o.book === bid.book);
    if (!funds) throw new RangeError('Missing buyer limits');
    const prior = heldBy(buyer, borrower);
    const withinLimit = Math.min(wanted, Math.max(0, funds.perBorrower - prior));
    let n = Math.min(withinLimit, funds.principal);
    if (desk && order) n = Math.min(n, order.buy, order.cre ? desk.room.creRoom : n);
    return { withinLimit, principal: affordable(n, Math.min(funds.cash, desk?.pocket ?? funds.cash), price) };
  }

  function reserve({ buyer, desk, order: bid }: Bid, borrower: string, n: number, consideration: number) {
    if (buyer === 'outside') return;
    const room = desk && own(desk), funds = room ?? player, order = bid && room?.orders.find((o) => o.book === bid.book);
    if (!funds) throw new RangeError('Missing buyer limits');
    funds.cash -= consideration;
    funds.principal -= n;
    exposure.set(`${buyer}:${borrower}`, { buyer, borrower, principal: heldBy(buyer, borrower) + n });
    if (desk && room && order) {
      spent.set(room.bank, amount((spent.get(room.bank) ?? 0) + consideration));
      desk.pocket -= consideration;
      order.buy -= n;
      if (order.cre) room.creRoom -= n;
    }
  }

  const remaining = (): LoanReservations => ({
    plans: desks.map((d) => d.room), ...(player && { player }),
    exposure: inOrder(names, exposure),
    batch: {
      month, used: [...used].sort(),
      spent: [...spent.entries()].sort(([a], [b]) => a - b).map(([bank, cash]) => ({ bank, cash })),
      sold: soldBy(desks, sold),
    },
  });
  return { banks, player, used, sold, bankBids, bidders, limit, reserve, remaining };
}

/** Build the winning fills. The caller replaces the returned reservations
 * with actual settled positions and refreshes claims after runoff. A failed
 * funding run is replaced from the original snapshot, never added to it.
 * Cache completed looks by order across such a retry. Book a performed
 * look once, even where a changed funding decision leaves no purchase.
 */
export function clearLoanBids(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: LoanAuction,
  read = readLoanLock(c, model, s, runs, input)) {
  const { month } = input;
  const signed = input.signed?.month === month ? input.signed : undefined;
  const { sales, bids } = signatures(c, signed);
  const { banks, player, used, sold, bidders, limit, reserve, remaining } = openLoanBids(c, model, s, runs, input, read);
  // A replacement run releases provisional principal, never the expense
  // of a performed look. Protect even a later order's sunk cost before
  // giving an earlier order the money to take a newly available slice.
  const completed = new Map<number, LoanLook>();
  for (const look of signed?.completed ?? []) {
    const order = signed?.purchases.find((x) => x.offer === look.offer);
    const level = order && c.config.programs.participations.diligence[order.diligence];
    if (!player || !level) throw new RangeError('Missing funded look');
    check(!completed.has(look.offer) && !used.has(`${month}:order:${look.offer}`) &&
      look.cost === fromDollars(level.cost) && typeof look.declined === 'boolean');
    player.cash = amount(player.cash - look.cost);
    completed.set(look.offer, look);
  }
  const reserved = new Set<string>();
  for (const listing of input.listings) {
    const { lot, right, borrower } = listing;
    const at = key(lot);
    check(!reserved.has(at) && !!borrower && amount(lot.principal) > 0 && amount(lot.partial) <= lot.principal &&
      (right === 'whole' ? lot.whole === true : right === 'part' && lot.partial > 0 && !listing.outside));
    reserved.add(at);
  }
  const supply = new Map<string, Map<string, LoanLot>>();
  const matches: LoanMatch[] = [];
  // 9.26.27: buyers signing several offers commit their shared room in
  // signature order. A permutation of the tapes does not change that order.
  const priority = (x: LoanListing) => {
    const bid = bids.get(key(x.lot));
    return bid && sameListing(bid.offer.listing, x) ? bid.sequence : signed?.purchases.length ?? 0;
  };
  for (const listing of [...input.listings].sort((a, b) => priority(a) - priority(b) || compare(a, b))) {
    const { lot, right, borrower } = listing;
    const at = key(lot), ticket = `${month}:lot:${at}`;
    let left = face(listing);
    const fills: LoanFill[] = [];
    const result: LoanMatch = { listing, fills, unfilled: left };
    matches.push(result);
    if (listing.month !== month || used.has(ticket)) continue;

    const quote = read.bids.get(listing)?.quote ?? loanQuote(c, model, listing, input.rates, input.market);
    const seller = lot.owner === 'player' ? undefined : banks.get(lot.owner);
    let sellOrder = seller?.room.orders.find((o) => o.book === quote.book);
    if (lot.owner === 'player') {
      const sale = sales.get(at);
      if (!sale || !sameLot(sale, lot) || (right === 'whole') !== lot.whole) continue;
      if (sale.material !== undefined) {
        const loan = signed?.sales?.state.bank.loans.material.loans.find((l) => l.id === sale.material);
        if (!loan || loan.borrower !== borrower || gradeOf(c.config.material, c.tiers, loan) !== listing.grade) continue;
      }
    } else {
      if (!seller?.eligible || !sellOrder?.sell || !seller.room.saleRoom) continue;
      const label = `${lot.owner}:${quote.book}`;
      let available = supply.get(label);
      if (!available) {
        available = new Map(industryLots(c, model, s, seller.plan, quote.book, month, input.claims).map((x) => [key(x), x]));
        supply.set(label, available);
      }
      const current = available.get(at);
      if (!current || !sameLot(current, lot)) continue;
    }
    // Best price first, then the lower id: the player, the banks, then outside.
    const seats = read.seats.get(quote.book) ?? seated(read.rows, quote.book);
    read.seats.set(quote.book, seats);
    // No bank bids for a title that does not pay: only investors do.
    const ranked = read.bids.get(listing)?.ranked ?? (lot.title !== undefined && Number(listing.grade) >= c.tiers ? [] :
      willing(model, s, read.rows, lot, quote, quote.reserve, seats).sort((a, b) => b.price - a.price || a.buyer - b.buyer));
    read.bids.set(listing, { quote, ranked });
    const others: Bid[] = [];
    const bid = bids.get(at);
    if (player && bid && canTrade(lot, 'player') && !input.failed?.has('player') &&
      !used.has(`${month}:order:${bid.order.offer}`) && bid.offer.price >= quote.reserve &&
      sameListing(bid.offer.listing, listing)) {
      others.push({ buyer: 'player', price: bid.offer.price, signed: bid.order });
    }
    if (listing.outside) others.push({ buyer: 'outside', price: quote.reserve });

    // What a buyer has of a bank since taken over counts under its heir's name.
    const debtor = currentBorrower(s, borrower);
    let look: LoanMatch['look'];
    let shortfall: LoanMatch['shortfall'];
    for (const offer of inTurn(others.sort(first), bidders(ranked))) {
      const { buyer, price, desk } = offer;
      let n = left;
      if (seller && sellOrder) n = Math.min(n, seller.room.saleRoom, sellOrder.sell);
      if (!n) break;
      if (buyer !== 'outside') {
        const funds = desk?.room ?? player;
        if (!funds) throw new RangeError('Missing buyer limits');
        if (signed && player && offer.signed) {
          const request = offer.signed;
          used.add(`${month}:order:${request.offer}`);
          const level = c.config.programs.participations.diligence[request.diligence];
          if (!level) throw new RangeError('Missing look');
          const cost = fromDollars(level.cost);
          n = Math.min(n, request.amount);
          look = completed.get(request.offer);
          if (!look) {
            if (cost > funds.cash) {
              shortfall = { offer: request.offer, overLimit: 0, unfunded: n };
              continue;
            }
            player.cash -= cost;
            const review = signed.review(request);
            check(review === 'decline' || review === 'accept');
            look = { offer: request.offer, cost, declined: review === 'decline' };
          }
          if (look.declined) continue;
        }
        const wanted = n;
        const { withinLimit, principal } = limit(offer, debtor, wanted);
        n = principal;
        if (offer.signed && n < wanted)
          shortfall = { offer: offer.signed.offer, overLimit: wanted - withinLimit, unfunded: withinLimit - n };
      }
      if (!n || (right === 'whole' && (lot.material !== undefined || lot.title !== undefined) && n < left)) continue;
      const consideration = amount(roundHalfAway(n * price));
      if (!consideration) continue;
      reserve(offer, debtor, n, consideration);
      if (seller && sellOrder) {
        const label = `${seller.room.bank}:${sellOrder.book}`;
        sold.set(label, amount((sold.get(label) ?? 0) + n));
        const mine = own(seller), order = mine.orders.find((o) => o.book === quote.book);
        if (!order) throw new RangeError('Missing sale order');
        mine.saleRoom -= n;
        order.sell -= n;
        sellOrder = order;
      }
      fills.push({ buyer, principal: n, price, consideration });
      left -= n;
      if (!left) break;
    }
    if (fills.length || look) used.add(ticket);
    matches[matches.length - 1] = { listing, fills, unfilled: left, ...(look && { look }), ...(shortfall && { shortfall }) };
  }
  for (const look of completed.values()) used.add(`${month}:order:${look.offer}`);
  return { matches, remaining: remaining() };
}
