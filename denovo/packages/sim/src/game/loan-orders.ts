/** 07 §§10–11,15. One monthly signature path for the real loan market.
 * Publication and lock are separate. Nothing here posts, executes a policy
 * recommendation, or authorizes a purchase of a different right.
 */
import type { Catalog } from '../bank/catalog';
import { playerLots } from '../bank/loan-inventory';
import { benchmarkRate } from '../bank/market-rates';
import { gradeOf, lendingLimits, PAYING } from '../bank/material';
import { cents } from '../core/money';
import type { Rng } from '../core/rng';
import { clearLoanBids, loanQuote, readLoanLock, sameListing, sameLot, type LoanAuction, type LoanListing,
  type LoanLook, type MarketOffer, type SignedLoanOrders } from '../industry/loan-bids';
import { industryLots } from '../industry/loan-market';
import type { IndustryModel } from '../industry/model';
import type { IndustryRuns } from '../industry/runs';
import type { IndustryState } from '../industry/state';
import { offeredBorrower, purchaseRisk, relationshipWith, type ParticipationOffer, type ProgramsState, type PurchaseResults } from './programs';
import type { ChangeEntry, GameState } from './state';

interface QuotedFile extends ParticipationOffer {
  readonly listing: LoanListing;
  readonly price: number;
  readonly coupon: number;
}

/** Private copy kept beside the offer book. Never send this to the UI. */
export interface PostedLoan extends MarketOffer {
  readonly file: QuotedFile;
}

type Market = Omit<LoanAuction, 'signed' | 'failed'>;

function freezeListing(x: LoanListing) {
  return Object.freeze({ ...x, lot: Object.freeze({ ...x.lot }) });
}

/** Publish one of the seller's actual C&I or property slices for the
 * coming month. The existing offer book issues ids, including where a
 * game has both real and outside offers. No price is supplied by the buyer.
 * A slice of many loans names no one industry (-1).
 * Use the existing participation-offer stream only in a game.
 */
export function postLoanOffer(c: Catalog, model: IndustryModel, industry: IndustryState, runs: IndustryRuns,
  programs: ProgramsState, market: Market, listing: LoanListing, terms: { kind: number; industry: number; amount: number; months?: number },
  rng: Rng): PostedLoan | null {
  const { month, lot, right, borrower } = listing;
  const { owner } = lot, { kind, amount } = terms;
  const q = c.config.programs.participations, book = programs.participations;
  const program = q.kinds[kind], product = Number(c.participationProduct[kind]);
  const route = c.loans[product], source = c.loans[lot.product];
  if (!program || !route || !source || !c.config.syndications.products.includes(source.id) ||
    owner === 'player' || !borrower || month !== market.month || !Number.isSafeInteger(month) || month < 0 ||
    !Number.isSafeInteger(amount) || amount <= 0 || book.offers.length >= q.mostOffers ||
    (right === 'part' ? amount > lot.partial || amount >= lot.principal || listing.outside :
      right !== 'whole' || !lot.whole || amount !== lot.principal)) return null;
  const property = source.id !== 'ci_term';
  if ((program.product === 'participation_purchased_cre') !== property ||
    (terms.industry !== -1 && (property || !Number.isInteger(terms.industry) || !c.config.material.industries[terms.industry]))) return null;
  const sameSlice = (x: LoanListing) => x.lot.owner === owner && x.lot.cell === lot.cell && x.lot.tier === lot.tier;
  const entries = market.listings.filter(sameSlice);
  if (entries.length !== 1 || !entries[0] || !sameListing(entries[0], listing) || entries[0].month !== month ||
    book.offers.some((offer) => {
      const prior = (offer as Partial<QuotedFile>).listing;
      return offer.expires >= month && prior && sameSlice(prior);
    })) return null;
  const plan = market.room.plans.find((x) => x.bank === owner);
  if (!plan || industry.closed[owner] !== -1) return null;
  const cap = runs.capital.measure(industry, owner);
  if (!cap.reported || !(cap.totalCapital > 0)) return null;
  const quote = loanQuote(c, model, listing, market.rates, market.market);
  if (!industryLots(c, model, industry, plan, quote.book, month, market.claims).some((x) => sameLot(x, lot))) return null;
  const id = book.nextId;
  if (!Number.isSafeInteger(id + 1) || id <= 0 || book.offers.some((x) => x.id >= id))
    throw new RangeError('Invalid loan offer sequence');
  const lead = 'bank:' + owner;
  const odds = q.lemons.share * (1 - relationshipWith(c, programs, lead));
  const coupon = lot.coupon - (right === 'part' ? c.config.sales.participations.servicingFee : 0);
  const spread = coupon - benchmarkRate(market.rates, route.rate.benchmark);
  const price = quote.reserve, expires = Math.min(month + (terms.months ?? q.offerMonths) - 1, plan.expires - 1);
  const file: QuotedFile = Object.freeze({ id, kind, lead, borrower, industry: terms.industry, product, tier: lot.tier,
    amount, share: amount / lot.principal, spread, expires, odds, lemon: rng.chance(odds),
    listing: freezeListing(listing), coupon, price });
  book.offers.push(file);
  book.nextId++;
  return Object.freeze({ id, listing: file.listing, amount, price, expires, file });
}

export const listed = (file: ParticipationOffer): file is QuotedFile => 'listing' in file;

/** The offers standing in the game as they were published. */
export function postedLoans(s: Pick<GameState, 'programs'>): PostedLoan[] {
  return s.programs.participations.offers.filter(listed)
    .map(file => ({ id: file.id, listing: file.listing, amount: file.amount, price: file.price, expires: file.expires, file }));
}

/** Whether the player has signed for a part another bank has on offer. */
export function hasLoanOffers(s: Pick<GameState, 'programs' | 'settings'>) {
  const ids = new Set(postedLoans(s).map(x => x.id));
  return s.settings.participationOrders.some(x => ids.has(x.offer));
}

/** Only these terms are for display. In particular, never disclose the
 * seller's loss estimate, internal cell, true loan quality or hidden odds. */
export function loanOfferTerms(c: Catalog, model: IndustryModel, posted: PostedLoan) {
  const { id, price, amount, expires, listing, file } = posted;
  const { owner, product, tier, remaining } = listing.lot;
  return { id, price, amount, expires, right: listing.right, borrower: listing.borrower,
    seller: owner === 'player' ? undefined : model.banks[owner]?.name,
    product: c.loans[product]?.id, tier, remaining, coupon: file.coupon, share: file.share };
}

function unchanged(posted: PostedLoan, current: Partial<QuotedFile>) {
  const { id, file, listing, amount, price, expires } = posted;
  return file.id === id && file.amount === amount && file.price === price && file.expires === expires &&
    file.listing.month === listing.month && sameListing(file.listing, listing) &&
    current.id === id && current.price === price && current.amount === amount && current.expires === expires &&
    current.listing?.month === listing.month && sameListing(current.listing, listing) &&
    current.kind === file.kind && current.lead === file.lead && current.borrower === file.borrower &&
    current.industry === file.industry && current.product === file.product && current.tier === file.tier &&
    current.share === file.share && current.spread === file.spread && current.coupon === file.coupon &&
    current.odds === file.odds && current.lemon === file.lemon;
}

/** Call immediately after decision assembly, before settleSettings empties
 * the applied queues. Neither a detached draft nor last month's decisions
 * constitute authority. Ignore the ruled tail of the material-loan list.
 */
export function lockLoanOrders(c: Catalog, s: GameState, posted: readonly PostedLoan[], reserved: ReadonlyMap<number, number>) {
  const { decisions: d, settings, meta: { monthIndex: month } } = s;
  if (!d || d.month !== month || s.status !== 'active') return null;
  const own = d.loanActions.slice(0, settings.loanActions.length);
  if (d.loanActions.length !== settings.loanActions.length + d.ruledLoanActions ||
    d.poolSales.length !== settings.poolSales.length || d.participationOrders.length !== settings.participationOrders.length ||
    !own.every((x, i) => {
      const y = settings.loanActions[i];
      return y && x.loan === y.loan && x.action === y.action && x.share === y.share && x.program === y.program && x.title === y.title;
    }) || !d.poolSales.every((x, i) => {
      const y = settings.poolSales[i];
      return y && x.product === y.product && x.kind === y.kind && x.share === y.share;
    }) || !d.participationOrders.every((x, i) => {
      const y = settings.participationOrders[i];
      return y && x.offer === y.offer && x.amount === y.amount && x.diligence === y.diligence;
    })) return null;
  const sales = { state: s, instructions: { loanActions: own.map((x) => ({ ...x })), poolSales: d.poolSales.map((x) => ({ ...x })) },
    reserved: new Map(reserved) };
  const purchases = Object.freeze(d.participationOrders.map((x) => Object.freeze({ ...x })));
  const offers: PostedLoan[] = [];
  const book = s.programs.participations;
  for (const order of purchases) {
    const records = posted.filter((x) => x.id === order.offer);
    const offered = book.offers.filter((x) => x.id === order.offer);
    const prior = records[0], current = offered[0];
    if (!prior || !current || records.length !== 1 || offered.length !== 1 || prior.id >= book.nextId ||
      prior.listing.month > month || prior.expires < month || order.amount > prior.amount || !unchanged(prior, current)) continue;
    const listing = freezeListing(prior.listing);
    offers.push(Object.freeze({ ...prior, listing, file: Object.freeze({ ...prior.file, listing }) }));
  }
  const { house } = lendingLimits(c.config.material, s.bank.capital?.totalCapital ?? 0, d.material);
  const inventory = offers.length ? JSON.stringify([book.nextId, book.offers, book.bought]) : '';
  return Object.freeze({ month, house, sales, purchases, inventory, offers: Object.freeze(offers),
    lots: playerLots(c, sales.state, sales.instructions, sales.reserved) });
}

type Lock = ReturnType<typeof lockLoanOrders>;
export type ClearedLoans = ReturnType<ReturnType<typeof loanClearing>>;

// Attempt-local evidence. Never saved or sent to the host. The wrapper in
// loan-attempt adds mandates by spread but preserves the order array.
interface Authority {
  lock: NonNullable<Lock>;
  valid: () => boolean;
  outside: (offer: number) => Pick<Rng, 'chance' | 'normal'> | null;
}
const evidence = new WeakMap<object, (bids: ClearedLoans, state: GameState) => Authority>();
function signature(b: ClearedLoans) {
  return JSON.stringify([b.orders, b.purchases, b.changes, b.remaining.player,
    b.matches.filter(m => m.look || m.shortfall || m.fills.some(f => f.buyer === 'player'))]);
}
/** What the clearing took of the player's cash: the looks, and what it won. */
export function purchaseCost(bids: ClearedLoans) {
  return bids.orders.reduce((n, { look, purchase }) => cents(n + (look?.cost ?? 0) + (purchase?.fill.consideration ?? 0)), 0);
}
/** Whether any signed order names a real offer still standing at lock. */
export function hasPurchaseAuthority(bids: ClearedLoans) {
  return evidence.has(bids.orders);
}
export function purchaseAuthority(bids: ClearedLoans, s: GameState) {
  const verify = evidence.get(bids.orders);
  if (!verify) throw new RangeError('Missing loan clearing');
  return verify(bids, s);
}

/** One clearing per opening snapshot. Pass the enlarged set of failed
 * buyers on each retry. Replace all provisional results with the last one.
 * Only completed reviews and their expense survive a replacement.
 */
export function loanClearing(c: Catalog, model: IndustryModel, industry: IndustryState, live: IndustryRuns,
  market: Market, locked: Lock, rng: Rng | null) {
  const { month, room } = market;
  const lock = locked?.month === month ? locked : null;
  // The panel is the prior close, which no attempt touches: measure each
  // bank's capital once, however often the market is cleared on it.
  const measured = new Map<number, ReturnType<IndustryRuns['capital']['measure']>>();
  const runs: IndustryRuns = { ...live, capital: { ...live.capital, measure(state, bank, assets) {
    if (state !== industry || assets !== undefined) return live.capital.measure(state, bank, assets);
    const known = measured.get(bank) ?? live.capital.measure(state, bank);
    measured.set(bank, known);
    return known;
  } } };
  let read: ReturnType<typeof readLoanLock> | undefined;
  let current: object | undefined;
  const charged = new WeakSet<GameState>();
  // Replay a legacy outside order on the tentative copy without drawing
  // a second review or health score on a later replacement.
  const reviews = new Map<number, boolean>(), scores = new Map<number, number>();
  const outside: Authority['outside'] = id => rng && ({
    chance(probability) {
      const value = reviews.get(id) ?? rng.chance(probability);
      reviews.set(id, value);
      return value;
    },
    normal() {
      const value = scores.get(id) ?? rng.normal();
      scores.set(id, value);
      return value;
    },
  });
  const completed = new Map<number, LoanLook>();
  const health = new Map<number, number>();
  const files = new Map(lock?.offers.map((x) => [x.id, x.file]));
  const levels = c.config.programs.participations;
  const review: SignedLoanOrders['review'] = (order) => {
    const file = files.get(order.offer), level = levels.diligence[order.diligence];
    if (!file || !level) throw new RangeError('Missing signed loan file');
    // As in buyParticipations, one chance draw per funded look, even when
    // the seller sent sound paper. A driven month draws nothing.
    return rng?.chance(level.catches) && file.lemon ? 'decline' : 'accept';
  };
  const limits = lock && room.player ? { ...room, player: { ...room.player,
    perBorrower: Math.min(lock.house, room.player.perBorrower) } } : room;
  return (failed: NonNullable<LoanAuction['failed']> = new Set(),
    sellers: ReadonlySet<LoanListing['lot']['owner']> = new Set(),
    withdrawn: ReadonlySet<LoanListing> = new Set()) => {
    // Withdraw the exact sealed ticket, or every listing by a suspended
    // seller. Keep all signatures and completed reviews in the cash test.
    const listings = sellers.size || withdrawn.size
      ? market.listings.filter(x => !sellers.has(x.lot.owner) && !withdrawn.has(x))
      : market.listings;
    const signed = lock && { month, sales: lock.sales, purchases: lock.purchases, offers: lock.offers,
      completed: [...completed.values()], review };
    if (!read?.stands()) read = readLoanLock(c, model, industry, runs, { month, room: limits });
    const result = clearLoanBids(c, model, industry, runs, {
      month, rates: market.rates, market: market.market, claims: market.claims, listings,
      room: limits, failed, ...(signed && { signed }),
    }, read);
    const purchases: PurchaseResults = { bought: 0, byProduct: new Float64Array(c.loans.length),
      diligence: 0, declined: 0, overLimit: 0, unfunded: 0 };
    const changes: ChangeEntry[] = [];
    const matches = new Map<number, typeof result.matches[number]>();
    for (const m of result.matches) {
      if (m.look) completed.set(m.look.offer, Object.freeze({ ...m.look }));
      const id = m.look?.offer ?? m.shortfall?.offer;
      if (id !== undefined) matches.set(id, m);
    }
    const orders = (lock?.purchases ?? []).map((order) => {
      const id = order.offer, file = files.get(id), match = matches.get(id);
      const look = completed.get(id) ?? null;
      const shortfall = match?.shortfall;
      purchases.overLimit = cents(purchases.overLimit + (shortfall?.overLimit ?? 0));
      purchases.unfunded = cents(purchases.unfunded + (shortfall?.unfunded ?? 0));
      purchases.diligence = cents(purchases.diligence + (look?.cost ?? 0));
      const receipt = { order, look, shortfall };
      const fill = match?.fills.find((f) => f.buyer === 'player');
      if (!file || !look) return { ...receipt, purchase: null };
      if (look.declined) purchases.declined = cents(purchases.declined + order.amount);
      if (look.declined || fill) changes.push({ month, area: 'loanPricing', mode: 'manual', kind: 'action',
        control: look.declined ? 'participation.declined' : 'participation.bought', to: offeredBorrower(c, file.borrower), unit: 'text' });
      if (!fill) return { ...receipt, purchase: null };
      const level = levels.diligence[order.diligence];
      if (!level) throw new RangeError('Missing review level');
      const product = file.listing.right === 'whole' ? file.listing.lot.product : file.product;
      purchases.bought = cents(purchases.bought + fill.principal);
      purchases.byProduct[product] = cents(Number(purchases.byProduct[product]) + fill.principal);
      const risk = purchaseRisk(c, file.odds, level.catches);
      const { sd } = c.config.material.health;
      if (rng && !health.has(id))
        health.set(id, sd * rng.normal() - sd * sd / 2 + (file.lemon ? levels.lemons.health : 0) - risk);
      const score = health.get(id);
      const rating = score !== undefined && level.catches > 0 ?
        gradeOf(c.config.material, c.tiers, { tier: file.tier, health: score, stage: PAYING }) : file.tier;
      // C posts the final fill, takes the file off offer and credits one
      // dealing to this lead. A partial fill is still one dealing.
      return { ...receipt, purchase: { file, fill, product, risk, health: score, rating,
        share: file.share * (fill.principal / file.amount) } };
    });
    const bids = { ...result, orders, purchases, changes };
    current = orders;
    if (lock?.offers.length) {
      let begun = false;
      const sealed = signature(bids);
      evidence.set(orders, (actual, s) => {
        const book = s.programs.participations;
        if (current !== orders || begun || charged.has(s) || month !== s.meta.monthIndex || s.status !== 'active' ||
          s.decisions?.month !== month || JSON.stringify(s.decisions.participationOrders) !== JSON.stringify(lock.purchases) ||
          JSON.stringify([book.nextId, book.offers, book.bought]) !== lock.inventory || signature(actual) !== sealed)
          throw new RangeError('Stale loan clearing');
        begun = true;
        charged.add(s);
        return { lock, outside, valid: () => current === orders && signature(actual) === sealed };
      });
    }
    return bids;
  };
}
