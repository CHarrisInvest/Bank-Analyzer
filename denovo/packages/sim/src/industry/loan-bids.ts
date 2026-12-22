/** One sealed clearing on prior facts. No lender receives the proceeds of a
 * sale to fund another trade. Nothing here moves cash or confers title.
 */
import type { Catalog } from '../bank/catalog';
import { playerLots } from '../bank/loan-inventory';
import { gradeOf } from '../bank/material';
import { benchmarkRate, type MarketRates } from '../bank/market-rates';
import { lifeYears, type SaleMarket } from '../bank/sales';
import { cents, fromDollars, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { monthlyHazard } from '../credit/losses';
import { probabilityAt } from '../credit/model';
import type { ParticipationOrder } from '../game/programs';
import { standardsAt } from './credit';
import { canTrade, industryLots, marketBook, type BankOrders, type Claims, type LoanLot } from './loan-market';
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
  return x.material === undefined ? `${x.owner}:${x.cell}:${x.tier}` : `${x.owner}:loan:${x.material}`;
}

export function sameLot(a: LoanLot, b: LoanLot) {
  return a.owner === b.owner && a.product === b.product && a.tier === b.tier &&
    a.cell === b.cell && a.bucket === b.bucket && a.material === b.material &&
    a.agent === b.agent && a.remaining === b.remaining && a.coupon === b.coupon &&
    a.whole === b.whole && a.principal === b.principal && a.partial === b.partial;
}

/** An unexpired quote can still be on offer next month, on identical terms. */
export function sameListing(a: LoanListing, b: LoanListing) {
  return sameLot(a.lot, b.lot) && a.borrower === b.borrower && a.right === b.right &&
    a.monthlyLoss === b.monthlyLoss && a.outside === b.outside && a.grade === b.grade;
}

function face(x: LoanListing) {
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
 */
export function loanQuote(c: Catalog, model: IndustryModel, x: LoanListing, rates: MarketRates, market: SaleMarket) {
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
  const coupon = l.coupon - (x.right === 'part' ? participations.servicingFee : 0);
  const liquidity = portfolio.liquidityDiscount[p.family] * market.stress;
  const excess = Math.max(0, x.monthlyLoss - ordinary) * MONTHS_PER_YEAR;
  const caution = portfolio.lossCaution * excess * life;
  const price = (posture: number) => {
    const required = yieldRate + posture * c.config.marketDynamics.loans.rateDispersion;
    const pv = 1 + (coupon - required) * life - liquidity - caution;
    check(Number.isFinite(pv));
    return Math.min(portfolio.price.highest, Math.max(portfolio.price.lowest, pv));
  };
  let reserve = price(0);
  if (l.material !== undefined) {
    const grade = amount(Number(x.grade));
    const discount = Number(c.config.material.actions.sale.discount[grade]);
    check(Number.isFinite(discount));
    reserve = 1 - Math.min(c.config.sales.market.highestDiscount, discount * market.stress);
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

function mandates(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: LoanLock,
  spent: ReadonlyMap<Bank, number>, sold: ReadonlyMap<string, number>) {
  const seen = new Set<Bank>();
  return [...input.room.plans].sort((a, b) => a.bank - b.bank).flatMap((plan) => {
    const { bank, from, expires } = plan;
    check(amount(bank) < model.count && !seen.has(bank) && amount(from) % MONTHS_PER_QUARTER === 0 &&
      amount(expires) === from + MONTHS_PER_QUARTER);
    seen.add(bank);
    if (from > input.month || input.month >= expires) return [];
    let saleRoom = Number(amount(plan.saleRoom));
    const orders = [...plan.orders].sort((a, b) => a.book - b.book).map((o, i, sorted) => {
      const book = model.books[amount(o.book)];
      check(book !== undefined && o.book !== sorted[i - 1]?.book && marketBook(c, amount(o.product)) === book.id &&
        c.loans[o.product]?.id === model.config.books[book.id]?.product &&
        o.cre === c.config.exams.otherBanks.commercialRealEstateBooks.includes(book.id));
      check(!o.sell || !o.buy);
      return { ...o, buy: Number(amount(o.buy)), sell: Number(amount(o.sell)) };
    });
    const room = { bank, from, expires, ...limits(plan), orders,
      creRoom: Number(amount(plan.creRoom)), saleRoom: Number(amount(plan.saleRoom)) };
    const open = model.filed[bank] === 1 && s.closed[bank] === -1 && s.marketed[bank] === -1 &&
      s.enforcement[bank] === 0 && s.runMonths[bank] === 0 && s.emergency[bank] === 0;
    const cap = open ? runs.capital.measure(s, bank) : null;
    const eligible = !!cap?.reported && cap.totalCapital > 0;
    const buying = eligible && cap?.category === 'wellCapitalized' && !input.failed?.has(bank);
    const cash = Number(s.sheet[bank * model.sheet.count + model.sheet.cash]);
    // Scale then compare back in dollars as at settlement. Flooring
    // first loses a cent on an exact $1.15 balance in binary64.
    let pocket = buying ? Number(amount(roundHalfAway(Math.max(0, cash) * 100))) : 0;
    if (pocket / 100 > cash && pocket > 0) pocket--;
    // Use the same opening snapshot through every batch at this lock.
    // Reconstruct supply before book limits were spent, but clear only
    // the uncommitted slices against the remaining authority.
    const opening = orders.map((o) => {
      const prior = sold.get(`${bank}:${o.book}`) ?? 0;
      saleRoom = amount(saleRoom + prior);
      return { ...o, sell: amount(o.sell + prior) };
    });
    return [{ plan: { ...plan, saleRoom, orders: opening }, room, eligible,
      pocket: Math.max(0, pocket - (spent.get(bank) ?? 0)) }];
  });
}

type Desk = ReturnType<typeof mandates>[number];
interface Bid {
  buyer: Buyer;
  price: number;
  desk?: Desk;
  order?: Desk['room']['orders'][number];
  signed?: ParticipationOrder;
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

/** Private working balances for a single clearing. Both primary and
 * secondary buyers consume the same authority and the same opening cash.
 * Only publish remaining() after accepting the batch in full. */
export function openLoanBids(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: LoanLock) {
  const { month, room } = input;
  amount(month);
  const priorBatch = room.batch?.month === month ? room.batch : undefined;
  const spent = new Map(priorBatch?.spent.map((x) => [x.bank, Number(amount(x.cash))]));
  const sold = new Map(priorBatch?.sold.map((x) => [`${x.bank}:${x.book}`, Number(amount(x.principal))]));
  const desks = mandates(c, model, s, runs, input, spent, sold);
  const banks = new Map(desks.map((x) => [x.room.bank, x]));
  const player = room.player && limits(room.player);
  const used = new Set(priorBatch?.used);
  const exposure = new Map<string, { buyer: Bank; borrower: string; principal: number }>();
  const account = (bank: Bank, borrower: string) => {
    const label = `${bank}:${borrower}`;
    let row = exposure.get(label);
    if (!row) {
      row = { buyer: bank, borrower, principal: 0 };
      exposure.set(label, row);
    }
    return row;
  };
  for (const row of room.exposure ?? []) {
    check(!exposure.has(`${row.buyer}:${row.borrower}`) && !!row.borrower);
    account(row.buyer, row.borrower).principal = amount(row.principal);
  }

  const buyers = model.books.map(() => [] as { desk: Desk; order: Desk['room']['orders'][number] }[]);
  for (const desk of desks) if (desk.pocket) {
    for (const order of desk.room.orders) if (order.buy) buyers[order.book]?.push({ desk, order });
  }

  function bankBids(lot: LoanLot, quote: ReturnType<typeof loanQuote>, minimum: number) {
    const offers: { buyer: BankOrders['bank']; price: number; desk: Desk; order: Desk['room']['orders'][number] }[] = [];
    for (const { desk, order } of buyers[quote.book] ?? []) {
      const { bank, principal, cash, creRoom } = desk.room;
      if (!canTrade(lot, bank) || !order.buy || !principal || !cash || !desk.pocket || (order.cre && !creRoom)) continue;
      if (!(standardsAt(model, Number(s.standards[bank]), (r) => Number(r.approval[lot.tier])) > 0)) continue;
      const price = quote.price(Number(s.loanPosture[bank]));
      if (price >= minimum) offers.push({ buyer: bank, price, desk, order });
    }
    return offers;
  }

  function limit({ buyer, desk, order, price }: Bid, borrower: string, wanted: number) {
    const funds = desk?.room ?? player;
    if (!funds) throw new RangeError('Missing buyer limits');
    const prior = exposure.get(`${buyer}:${borrower}`)?.principal ?? 0;
    const withinLimit = Math.min(wanted, Math.max(0, funds.perBorrower - prior));
    let n = Math.min(withinLimit, funds.principal);
    if (desk && order) n = Math.min(n, order.buy, order.cre ? desk.room.creRoom : n);
    return { withinLimit, principal: affordable(n, Math.min(funds.cash, desk?.pocket ?? funds.cash), price) };
  }

  function reserve({ buyer, desk, order }: Bid, borrower: string, n: number, consideration: number) {
    if (buyer === 'outside') return;
    const funds = desk?.room ?? player;
    if (!funds) throw new RangeError('Missing buyer limits');
    funds.cash -= consideration;
    funds.principal -= n;
    account(buyer, borrower).principal += n;
    if (desk && order) {
      spent.set(desk.room.bank, amount((spent.get(desk.room.bank) ?? 0) + consideration));
      desk.pocket -= consideration;
      order.buy -= n;
      if (order.cre) desk.room.creRoom -= n;
    }
  }

  const remaining = (): LoanReservations => ({
    plans: desks.map((d) => d.room), ...(player && { player }),
    exposure: [...exposure.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, row]) => row),
    batch: {
      month, used: [...used].sort(),
      spent: [...spent.entries()].sort(([a], [b]) => a - b).map(([bank, cash]) => ({ bank, cash })),
      sold: desks.flatMap(({ room: { bank, orders } }) => orders.flatMap(({ book }) => {
        const principal = sold.get(`${bank}:${book}`);
        return principal ? [{ bank, book, principal }] : [];
      })),
    },
  });
  return { banks, player, used, sold, bankBids, limit, reserve, remaining };
}

/** Build the winning fills. The caller replaces the returned reservations
 * with actual settled positions and refreshes claims after runoff. A failed
 * funding run is replaced from the original snapshot, never added to it.
 * Cache completed looks by order across such a retry. Book a performed
 * look once, even where a changed funding decision leaves no purchase.
 */
export function clearLoanBids(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: LoanAuction) {
  const { month } = input;
  const signed = input.signed?.month === month ? input.signed : undefined;
  const { sales, bids } = signatures(c, signed);
  const { banks, player, used, sold, bankBids, limit, reserve, remaining } = openLoanBids(c, model, s, runs, input);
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

    const quote = loanQuote(c, model, listing, input.rates, input.market);
    const seller = lot.owner === 'player' ? undefined : banks.get(lot.owner);
    const sellOrder = seller?.room.orders.find((o) => o.book === quote.book);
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
    const offers: Bid[] = bankBids(lot, quote, quote.reserve);
    const bid = bids.get(at);
    if (player && bid && canTrade(lot, 'player') && !input.failed?.has('player') &&
      !used.has(`${month}:order:${bid.order.offer}`) && bid.offer.price >= quote.reserve &&
      sameListing(bid.offer.listing, listing)) {
      offers.push({ buyer: 'player', price: bid.offer.price, signed: bid.order });
    }
    if (listing.outside) offers.push({ buyer: 'outside', price: quote.reserve });

    let look: LoanMatch['look'];
    let shortfall: LoanMatch['shortfall'];
    for (const offer of offers.sort((a, b) => b.price - a.price || id(a.buyer) - id(b.buyer))) {
      const { buyer, price, desk } = offer;
      let n = left;
      if (seller && sellOrder) n = Math.min(n, seller.room.saleRoom, sellOrder.sell);
      if (!n) break;
      if (buyer !== 'outside') {
        const funds = desk?.room ?? player;
        if (!funds) throw new RangeError('Missing buyer limits');
        if (signed && offer.signed) {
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
            funds.cash -= cost;
            const review = signed.review(request);
            check(review === 'decline' || review === 'accept');
            look = { offer: request.offer, cost, declined: review === 'decline' };
          }
          if (look.declined) continue;
        }
        const wanted = n;
        const { withinLimit, principal } = limit(offer, borrower, wanted);
        n = principal;
        if (offer.signed && n < wanted)
          shortfall = { offer: offer.signed.offer, overLimit: wanted - withinLimit, unfunded: withinLimit - n };
      }
      if (!n || (right === 'whole' && lot.material !== undefined && n < left)) continue;
      const consideration = amount(roundHalfAway(n * price));
      if (!consideration) continue;
      reserve(offer, borrower, n, consideration);
      if (seller && sellOrder) {
        const label = `${seller.room.bank}:${sellOrder.book}`;
        sold.set(label, amount((sold.get(label) ?? 0) + n));
        seller.room.saleRoom -= n;
        sellOrder.sell -= n;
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
