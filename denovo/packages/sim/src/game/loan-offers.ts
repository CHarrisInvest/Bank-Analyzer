/** What the player is shown of the other banks' tape (07 §15, 14 §4.2).
 * Made as a month closes, for the month to come: each offer is a part of a
 * slice that then goes on sale to every bank, at the price its seller will
 * take. Nothing is on offer that no bank has to sell. */
import { exp, log } from '../core/dmath';
import type { Rng } from '../core/rng';
import type { LoanListing } from '../industry/loan-bids';
import { postLoanOffer } from './loan-orders';
import { loanPlans, loanTape } from './month/loans';
import type { EngineParts, MonthWork } from './month/parts';
import { arrivals, pick } from './programs';
import { saleMarketOf } from './sales';
import type { GameState } from './state';

const CENTS = 100;

/** False where the game has no other banks to sell, and the offers come by
 * the older route. A slice is another one a month on, once it has been
 * repaid: what was not bought is taken down, and may be offered afresh. */
export function publishLoanOffers(parts: EngineParts, work: MonthWork, s: GameState, month: number, rng: Rng): boolean {
  const { catalog, industry: model, industryMonth, matchedCredit } = parts, { industry: banks, programs } = s;
  const runs = industryMonth?.runs, q = catalog.config.programs.participations;
  if (!model || !runs || !matchedCredit || !banks) return false;
  const book = programs.participations;
  book.offers = book.offers.filter(offer => !('listing' in offer) && offer.expires >= month);
  const count = Math.min(arrivals(rng, q.offersPerMonth), Math.max(0, q.mostOffers - book.offers.length));
  const plans = count ? loanPlans(parts, s, month) : [];
  if (!plans.length) return true;
  const { bidding, listings } = loanTape(parts, work, s, plans, month);
  const market = { month, rates: s.rates, market: saleMarketOf(catalog, s.macro), listings, room: { plans }, claims: bidding };
  // The largest banks' business loans, the other banks', and property.
  const largest = new Set(model.banks.map((bank, at) => ({ at, assets: bank.assets }))
    .sort((a, b) => b.assets - a.assets || a.at - b.at).slice(0, q.leads.largest).map(x => x.at));
  const shelves = q.kinds.map((kind, at) => {
    const property = catalog.materialKind[Number(catalog.participationProduct[at])] === 'property';
    return listings.filter(({ lot }) => typeof lot.owner === 'number' &&
      catalog.config.syndications.products.includes(String(catalog.loans[lot.product]?.id)) &&
      (catalog.loans[lot.product]?.id !== 'ci_term') === property &&
      (property || largest.has(lot.owner) === (kind.lead === 'largest')));
  });
  for (let n = 0; n < count; n++) {
    const weights = q.kinds.map((kind, at) => shelves[at]?.length ? kind.weight : 0);
    if (!weights.some(w => w > 0)) break;
    const kind = pick(rng, weights), shelf: LoanListing[] = shelves[kind] ?? [], entry = q.kinds[kind];
    const [listing] = shelf.splice(rng.int(shelf.length), 1);
    if (!listing || !entry) break;
    const size = Math.max(q.least, Math.round(exp(log(entry.amount.median) + entry.amount.sigma * rng.normal()) / q.amountStep) * q.amountStep) * CENTS;
    const { lot, right } = listing;
    postLoanOffer(catalog, model, banks, runs, programs, market, listing, { kind, industry: -1,
      amount: right === 'whole' ? lot.principal : Math.min(size, lot.partial), months: 1 }, rng);
  }
  return true;
}
