/** AI authority at 11a. The caller supplies the original monthly lock and
 * the entire approved batch, never the unspent room after clearing. */
import type { InstId } from '../core/ids';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { LoanReservations } from './loan-bids';
import { currentBorrower } from './loan-listings';
import { marketBook, type BankOrders } from './loan-market';
import type { IndustrySettlement } from './matched-book';
import { marketPositions } from './retained-parts';
import type { IndustryModel } from './model';
import type { IndustryFunding, OpenIndustryMonth } from './month';
import type { IndustryState } from './state';

type Opening = Required<Pick<LoanReservations, 'plans' | 'exposure'>>;
export type FundingRefusal = {
  readonly bank: InstId;
  readonly side: 'buy' | 'sell';
  readonly stage: 'before' | 'funded';
  readonly reason: 'failed' | 'closed' | 'unfiled' | 'marketed' | 'enforcement' | 'run' | 'emergency' |
    'cash' | 'borrowing' | 'collateral' | 'capital' | 'category' | 'borrower' | 'cre';
};

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid industry loan authority');
}

function amount(value: number): number {
  check(value >= 0);
  return cents(value);
}

function counterparty(plan: BankOrders) {
  return { plan, spent: 0, bought: 0, sold: 0, cre: 0,
    purchases: new Map<number, number>(), sales: new Map<number, number>(), names: new Map<string, number>() };
}

function add<K>(totals: Map<K, number>, key: K, value: number) {
  const total = amount((totals.get(key) ?? 0) + amount(value));
  totals.set(key, total);
  return total;
}

/** The rows of one list by its key. A market cleared again on the same
 * month's end brings the very same lists: each is read and compared once. */
const plansByBank = new WeakMap<Opening['plans'], ReadonlyMap<InstId, BankOrders>>();
const heldBefore = new WeakMap<object, { month: number; catalog: object; model: object; names: ReadonlyMap<string, number>; agreed?: Opening['exposure'] }>();

// Same holder can own several slots after assumption. Count gross remaining
// principal, never basis, claims or the player's material file.
function exposures(model: IndustryModel, state: IndustryState, order: IndustrySettlement, month: number) {
  const names = new Map<string, number>();
  for (const { book, loan } of state.matched?.rights ?? []) {
    if (loan.placements !== undefined) check(loan.month === month);
    const balances = marketPositions(loan, book, { catalog: order.catalog, model });
    const { shares } = loan, borrower = currentBorrower(state, loan.listing.borrower);
    for (let i = 0; i < shares.length; i++) {
      const balance = amount(Number(balances[i])), owner = shares[i]?.owner;
      if (typeof owner === 'number' && balance) add(names, owner + ':' + borrower, balance);
    }
  }
  return names;
}

/** As the month opened, on titles no settlement has touched. */
function opened(model: IndustryModel, state: IndustryState, order: IndustrySettlement, exposure: Opening['exposure']) {
  const month = order.month - 1, { catalog } = order, rights = state.matched?.rights;
  const known = rights && heldBefore.get(rights);
  const row = known?.month === month && known.catalog === catalog && known.model === model ? known
    : { month, catalog, model, names: exposures(model, state, order, month) };
  if (row.agreed !== exposure) {
    const { names } = row, seen = new Set<string>();
    for (const { buyer, borrower, principal } of exposure) {
      if (buyer === 'player') continue;
      const key = buyer + ':' + borrower;
      check(!seen.has(key) && names.get(key) === amount(principal));
      seen.add(key);
    }
    check(names.size === seen.size);
    row.agreed = exposure;
  }
  if (rights) heldBefore.set(rights, row);
  return row.names;
}

// Cross-check the proposed deliveries against C12 opening ceilings. C12
// separately reconciles the original bids, looks and final unspent balances.
function commitments(model: IndustryModel, state: IndustryState, order: IndustrySettlement, opening: Opening) {
  const { catalog, month } = order;
  check(amount(month) === state.creditMonths - 1);
  if (!order.deliveries.length && !state.matched?.rights.some(r => r.loan.placements !== undefined)) return [];
  const plans = plansByBank.get(opening.plans) ?? new Map(opening.plans.map(p => [p.bank, p]));
  plansByBank.set(opening.plans, plans);
  check(plans.size === opening.plans.length);
  const parties = new Map<InstId, ReturnType<typeof counterparty>>();
  const prior = opened(model, state, order, opening.exposure);
  const tickets = new Set<string>();
  for (const { match: { listing, fills, unfilled } } of order.deliveries) {
    const { lot, borrower, right } = listing;
    const route = marketBook(catalog, lot.product);
    const book = model.books.findIndex(b => b.id === route);
    const slice = lot.material === undefined ? lot.cell + ':' + lot.tier : 'loan:' + lot.material;
    const ticket = lot.owner + ':' + slice;
    check(listing.month === month && typeof borrower === 'string' && borrower && book >= 0 && !tickets.has(ticket) &&
      fills.length && (right === 'part' ? !listing.outside : right === 'whole' && lot.whole));
    tickets.add(ticket);
    function account(bank: InstId) {
      const plan = plans.get(bank);
      check(amount(bank) < model.count && plan && plan.from === month - month % MONTHS_PER_QUARTER &&
        plan.expires === plan.from + MONTHS_PER_QUARTER);
      const line = plan.orders.find(o => o.book === book);
      check(route && line && catalog.loans[line.product]?.id === model.config.books[route]?.product &&
        line.cre === catalog.config.exams.otherBanks.commercialRealEstateBooks.includes(route) && !(line.buy && line.sell));
      const party = parties.get(bank) ?? counterparty(plan);
      parties.set(bank, party);
      return { party, line };
    }
    const buyers = new Set<typeof fills[number]['buyer']>();
    let sold = 0;
    for (const { buyer, principal, consideration, price } of fills) {
      check(buyer !== lot.owner && (buyer !== 'outside' || listing.outside) && !buyers.has(buyer) && amount(principal) > 0 &&
        amount(consideration) > 0 && consideration === roundHalfAway(price * principal));
      buyers.add(buyer);
      sold = amount(sold + principal);
      if (typeof buyer !== 'number') continue;
      const { party, line } = account(buyer);
      party.bought = amount(party.bought + principal);
      party.spent = amount(party.spent + consideration);
      if (line.cre) party.cre = amount(party.cre + principal);
      const key = buyer + ':' + borrower;
      if (!party.names.has(key)) party.names.set(key, prior.get(key) ?? 0);
      check(add(party.names, key, principal) <= amount(party.plan.perBorrower) &&
        add(party.purchases, book, principal) <= amount(line.buy) &&
        party.spent <= amount(party.plan.cash) && party.bought <= amount(party.plan.principal) &&
        party.cre <= amount(party.plan.creRoom));
    }
    check(amount(unfilled) === (right === 'part' ? lot.partial : lot.principal) - sold);
    if (typeof lot.owner === 'number') {
      const { party, line } = account(lot.owner);
      party.sold = amount(party.sold + sold);
      check(add(party.sales, book, sold) <= amount(line.sell) && party.sold <= amount(party.plan.saleRoom));
    }
  }
  return [...parties.values()].sort((a, b) => a.plan.bank - b.plan.bank);
}

function standing(model: IndustryModel, state: IndustryState, bank: number): FundingRefusal['reason'] | undefined {
  if (state.closed[bank] !== -1) return 'closed';
  if (model.filed[bank] !== 1) return 'unfiled';
  if (state.marketed[bank] !== -1) return 'marketed';
  if (state.enforcement[bank] !== 0) return 'enforcement';
  if (state.runMonths[bank] !== 0) return 'run';
  check(Number(state.emergency[bank]) >= 0 && Number.isFinite(state.emergency[bank]));
  if (state.emergency[bank] !== 0) return 'emergency';
}

function conditions(view: IndustryFunding, buying: boolean): FundingRefusal['reason'] | undefined {
  const { capital, emergency, capacity, owed, borrowed, tax, dividends, cash } = view;
  check(capital.reported && [capital.totalCapital, capital.cet1, capital.tier1, capital.riskWeightedAssets,
    capital.leverageAssets, capital.totalAssets, emergency, capacity, owed, borrowed, tax, dividends, cash].every(Number.isFinite));
  if (capital.totalCapital <= 0) return 'capital';
  if (buying && capital.category !== 'wellCapitalized') return 'category';
  if (emergency > 0) return 'emergency';
  if (owed > capacity) return 'collateral';
  if (buying && borrowed > 0) return 'borrowing';
}

function commercialRealEstate(model: IndustryModel, state: IndustryState, bank: number, books: readonly string[]) {
  let face = 0;
  model.books.forEach(({ id, line }, p) => {
    if (!books.includes(id)) return;
    const position = state.matched?.positions[bank * model.books.length + p];
    const ordinary = position?.ordinary ?? Number(state.sheet[bank * model.sheet.count + line]);
    face += Math.max(0, ordinary) + (position?.face ?? 0) / 100;
  });
  check(Number.isFinite(face));
  return face;
}

/** Use once on tentative books after accrual. On refusal discard this tick
 * and the entire tentative month. Exclude rejected buyers from bidding
 * and withdraw rejected sellers' listings on every retry from the lock.
 * Existing servicing always remains due. Malformed inputs throw. */
export function fundLoanTrades(model: IndustryModel, state: IndustryState, tick: OpenIndustryMonth,
  order: IndustrySettlement, opening: Opening, failed: readonly FundingRefusal[] = []) {
  const parties = commitments(model, state, order, opening);
  const refusals: FundingRefusal[] = [];
  const { config } = order.catalog;
  function inspect(stage: FundingRefusal['stage']) {
    const current = stage === 'funded' && (parties.length || state.matched?.rights.some(r => r.loan.placements !== undefined))
      ? exposures(model, state, order, order.month) : undefined;
    for (const party of parties) {
      const { bank } = party.plan;
      const restriction = standing(model, state, bank);
      let forecast: IndustryFunding | undefined;
      for (const side of ['buy', 'sell'] as const) {
        const buying = side === 'buy';
        if (!(buying ? party.bought : party.sold)) continue;
        let reason = restriction;
        if (failed.some(row => row.bank === bank && row.side === side)) reason = 'failed';
        if (!reason && buying && !current) {
          const { cash } = tick.balances(bank);
          check(Number.isFinite(cash));
          if (party.spent / 100 > cash) reason = 'cash';
        }
        if (!reason) {
          forecast ??= tick.funding(state, bank);
          reason = conditions(forecast, buying);
          if (!reason && buying) {
            const capital = forecast.capital.totalCapital;
            const limit = capital * config.material.lendingLimit.shareOfCapital;
            for (const [key, committed] of party.names) {
              // Existing principal does not earn new authority by being
              // sold or collected in this same lock.
              if (Math.max(committed, current?.get(key) ?? 0) / 100 > limit) reason = 'borrower';
            }
            if (!reason && party.cre) {
              const held = commercialRealEstate(model, state, bank, config.exams.otherBanks.commercialRealEstateBooks);
              const total = current ? held : held + party.cre / 100;
              if (total > capital * config.credit.concentration.commercialRealEstate.ofCapital) reason = 'cre';
            }
          }
        }
        if (reason) refusals.push({ bank, side, stage, reason });
      }
    }
  }
  inspect('before');
  if (refusals.length) return { funded: false as const, refusals };
  const settlement = tick.settle(state, order);
  inspect('funded');
  if (refusals.length) return { funded: false as const, refusals };
  return { funded: true as const, settlement };
}
