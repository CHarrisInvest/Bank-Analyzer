/** Quarterly concentration decisions (14 §4.2). Only unused AI authority
 * survives a close. Rebuild current exposures from the books every month. */
import { committedOf } from '../bank/commitments';
import type { Catalog } from '../bank/catalog';
import { PAYING, type MaterialBook } from '../bank/material';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER } from '../core/time';
import type { LoanLook, LoanMatch, LoanReservations } from '../industry/loan-bids';
import { currentBorrower } from '../industry/loan-listings';
import { marketBook, quarterlyLoanMarket, sliceOf, type BankOrders } from '../industry/loan-market';
import { marketPositions } from '../industry/retained-parts';
import type { IndustryModel } from '../industry/model';
import type { IndustryRuns } from '../industry/runs';
import { validRights, type IndustryRights, type IndustryState } from '../industry/state';
import { LATE } from '../kernels/loan-grid';
import type { FormationLock, loanFormation } from './loan-formation';

export interface LoanMandates {
  readonly month: number;
  readonly plans: readonly BankOrders[];
  /** How many banks had orders as the quarter began. Those with none now have closed since. */
  readonly made?: number;
}

type Exposure = NonNullable<LoanReservations['exposure']>[number];

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid loan mandate');
}
function amount(n: number): number {
  check(n >= 0);
  return cents(n);
}

function add(rows: Map<string, Exposure>, buyer: Exposure['buyer'], borrower: string, principal: number) {
  check(typeof borrower === 'string' && borrower.length);
  if (!amount(principal)) return;
  const key = buyer + ':' + borrower;
  rows.set(key, { buyer, borrower, principal: amount((rows.get(key)?.principal ?? 0) + principal) });
}

/** Only exact known names. Neither grid has identities for the ordinary
 * pooled stock. Basis, claims and the original face are not advances still
 * on book. A primary's player slot describes the same material file. */
export function openingLoanExposure(month: number, material: Pick<MaterialBook, 'loans'>, rights: IndustryRights['rights'],
  context?: { catalog: Catalog; model: IndustryModel; banks?: IndustryState }) {
  amount(month);
  const rows = new Map<string, Exposure>(), seen = new Set<string>();
  const files = new Map(material.loans.map(x => [x.id, x]));
  check(files.size === material.loans.length);
  for (const file of material.loans) {
    check(amount(file.id) > 0 && amount(file.made) < month);
    // A loan drawn in steps counts for all the bank has agreed to lend.
    add(rows, 'player', file.borrower, committedOf(file));
  }
  const retained = new Set<number>();
  for (const { book, loan } of rights) {
    const { listing, primary, shares } = loan, { borrower, lot } = listing;
    check(loan.id && !seen.has(loan.id) && loan.month === month - 1 && amount(listing.month) <= loan.month);
    seen.add(loan.id);
    const balances = marketPositions(loan, book, context);
    if (primary) {
      const file = files.get(primary.loan);
      check(!retained.has(primary.loan));
      retained.add(primary.loan);
      if (primary.balance && shares[0]?.owner === 'player') {
        check(file && file.agent === lot.agent && file.product === lot.product && file.tier === lot.tier &&
          file.borrower === borrower && file.made === listing.month && file.balance === primary.balance &&
          file.lent === shares[0].face && file.participated === lot.partial);
        if (loan.placements) check(file.lead === '' && file.share === file.lent / lot.principal &&
          file.sbaSold === undefined && file.sbaSeverity === undefined && Number.isInteger(file.stage) &&
          file.stage >= PAYING && file.stage <= LATE.liquidation && (file.stage === PAYING) === primary.paying &&
          (file.stage === LATE.liquidation) === ('liquidating' in loan) && (!loan.claims.length || file.modified));
      } else check(!file);
    }
    // An ordinary sale of a participation may also leave its retained
    // material file in place. Only an exact source id can link it.
    // One that follows the file has none of it, and only its buyers' shares.
    const source = !primary && !loan.follows && !loan.joined && listing.right === 'part' && lot.owner === 'player' && lot.material !== undefined
      ? files.get(lot.material) : undefined;
    if (source) {
      check(shares[0]?.owner === 'player' && source.balance === balances[0] && source.borrower === borrower &&
        source.product === lot.product && source.tier === lot.tier && !retained.has(source.id));
      retained.add(source.id);
    }
    const name = context?.banks ? currentBorrower(context.banks, borrower) : borrower;
    shares.forEach(({ owner }, i) => {
      if (owner === 'outside' || ((primary || source) && !i && owner === 'player')) return;
      if (owner !== 'player') amount(owner);
      add(rows, owner, name, Number(balances[i]));
    });
  }
  for (const file of material.loans) if (file.agent !== undefined) check(retained.has(file.id));
  return [...rows.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, x]) => x);
}

/** The other banks' orders as they stand, each read against the quarter it
 * was made for and the books there are. Throws where one could not be. */
export function balances(c: Catalog, model: IndustryModel, month: number, source: readonly BankOrders[]) {
  const from = month - month % MONTHS_PER_QUARTER;
  const known = model.books.map(({ id }) => ({ id, product: model.config.books[id]?.product,
    cre: c.config.exams.otherBanks.commercialRealEstateBooks.includes(id) }));
  return [...source].sort((a, b) => a.bank - b.bank).map((p, i, all) => {
    const { bank, expires, cash, principal, perBorrower, creRoom, saleRoom } = p;
    check(amount(bank) < model.count && model.filed[bank] === 1 && all[i - 1]?.bank !== bank &&
      p.from === from && expires === from + MONTHS_PER_QUARTER && p.orders.length);
    const orders = [...p.orders].sort((a, b) => a.book - b.book).map(({ book, product, cre, buy, sell }, j, orders) => {
      const route = known[amount(book)];
      check(route?.id && book !== orders[j - 1]?.book && marketBook(c, amount(product)) === route.id &&
        c.loans[product]?.id === route.product && cre === route.cre && !(buy && sell));
      return { book, product, cre, buy: amount(buy), sell: amount(sell) };
    });
    return { bank, from, expires, cash: amount(cash), principal: amount(principal), perBorrower: amount(perBorrower),
      creRoom: amount(creRoom), saleRoom: amount(saleRoom), orders };
  });
}

type Opening = Pick<FormationLock, 'month' | 'mode' | 'rates' | 'market' | 'conditions'> & {
  readonly material: Pick<MaterialBook, 'loans'>;
  readonly player: NonNullable<LoanReservations['player']>;
  readonly prior?: LoanMandates;
};

interface Approved {
  /** All B results including looks that did not fill. */
  readonly matches?: readonly LoanMatch[];
  /** Completed looks from earlier attempts even if the final auction
   * no longer reaches the player. Supply the union when retrying. */
  readonly looks?: readonly LoanLook[];
  readonly funded?: Readonly<ReturnType<typeof loanFormation>['funded']>;
  /** Snapshot of the original monthly pipeline authority and actual
   * approved rows, before HFS, SBA or servicing can change them. */
  readonly funnel?: { capacity: number; booked: number; cash: number; principal: number; required: number };
  /** Other C10 reservations, including pooled closings without a name. */
  readonly ordinary?: readonly { principal: number; borrower?: string }[];
}

/** Before either bank acts. Keep the industry itself at opening until all
 * attempts finish. Give loanClearing the original room, then loanFormation
 * its remaining room. Reuse that clearing's completed looks on any retry. */
export function lockLoanMandates(c: Catalog, model: IndustryModel, s: IndustryState, runs: IndustryRuns, input: Opening) {
  const { mode, month, rates, market, conditions, prior, player } = input;
  amount(month);
  if (mode !== 'game') return null;
  check(Number.isSafeInteger(month + MONTHS_PER_QUARTER) && market.stress >= 1 && Number.isFinite(market.stress));
  if (prior) check(prior.month === month - 1 && month > 0);
  const source = month % MONTHS_PER_QUARTER ? prior?.plans ?? [] :
    quarterlyLoanMarket(c, model, s, runs, month, mode, market.stress);
  const plans = balances(c, model, month, source).filter(p => s.closed[p.bank] === -1);
  check(validRights(model, s));
  const exposure = openingLoanExposure(month, input.material, s.matched?.rights ?? [], { catalog: c, model, banks: s });
  for (const row of exposure) check(row.buyer === 'player' || s.closed[row.buyer] === -1);
  const funds = { cash: amount(player.cash), principal: amount(player.principal), perBorrower: amount(player.perBorrower) };
  const terms = structuredClone({ month, mode, rates, market, conditions } as const);
  // Thousands of plain rows, asked for several times a month: whoever
  // spends from one takes its own copy of that one (loan-bids.ts, close).
  const attempt = () => ({ ...structuredClone(terms), room: { plans: plans.slice(), exposure: exposure.slice(), player: { ...funds } } });

  /** Use only the approved fills for this entire lock, once the final
   * attempt is known. Nothing from a superseded batch is subtracted.
   * Player closings and paid looks are monthly, outside AI mandates. */
  function close(remaining: LoanReservations, approved: Approved = {}): LoanMandates {
    const { matches = [], funded = [], ordinary = [] } = approved;
    const next: (typeof plans[number])[] = plans.slice();
    const at = new Map(plans.map((p, i) => [p.bank, i]));
    function spending(id: BankOrders['bank']) {
      const i = at.get(id) ?? -1, p = next[i];
      if (!p || p !== plans[i]) return p;
      return next[i] = { ...p, orders: p.orders.map(o => ({ ...o })) };
    }
    const names = new Map(exposure.map(row => [row.buyer + ':' + row.borrower, row]));
    const batch = remaining.batch;
    const used = new Set(batch?.used);
    if (batch) check(batch.month === month && batch.used.length === used.size);
    const limits = remaining.player;
    check(limits && amount(limits.perBorrower) <= funds.perBorrower);
    const cap = limits.perBorrower;
    let cash = funds.cash, principalLeft = funds.principal;
    function advance(n: number, cost: number, borrower?: string, waterfall = false) {
      const principal = principalLeft - amount(n), balance = cash - amount(cost);
      principalLeft = waterfall ? Math.max(0, principal) : amount(principal);
      cash = waterfall ? Math.max(0, balance) : amount(balance);
      if (borrower !== undefined) {
        add(names, 'player', borrower, n);
        check(Number(names.get('player:' + borrower)?.principal) <= cap);
      }
    }
    // Reconcile mandatory cash transactions first. Only independently
    // approved ordinary advances may use the separate waterfall.
    const looks = approved.looks ?? matches.flatMap(m => m.look ? [m.look] : []);
    for (const look of looks) {
      check(used.delete(month + ':order:' + amount(look.offer)));
      cash = amount(cash - amount(look.cost));
    }
    for (const { delivery: { match }, retained, placed } of funded) {
      const { listing: { lot, borrower } } = match;
      check(lot.owner === 'player' && lot.agent !== undefined && lot.material !== undefined &&
        lot.principal === retained + placed && lot.partial === placed && !match.unfilled &&
        match.fills.every(f => typeof f.buyer === 'number' && f.consideration <= f.principal));
      advance(retained, retained, borrower);
    }
    for (const { listing, fills, unfilled, look } of [...matches, ...funded.map<LoanMatch>(x => x.delivery.match)]) {
      if (!fills.length && !look) {
        check(unfilled === (listing.right === 'whole' ? listing.lot.principal : listing.lot.partial));
        continue;
      }
      const { right, lot } = listing, borrower = currentBorrower(s, listing.borrower);
      const slice = sliceOf(lot);
      check(listing.month === month && borrower && used.delete(month + ':lot:' + lot.owner + ':' + slice));
      if (look) check(looks.some(x => x.offer === look.offer && x.cost === look.cost && x.declined === look.declined));
      const route = marketBook(c, lot.product);
      check(route && (right === 'whole' ? lot.whole : right === 'part' && !listing.outside));
      const order = (id: BankOrders['bank']) => {
        const p = spending(id);
        const o = p?.orders.find(x => model.books[x.book]?.id === route);
        check(p && o);
        return { p, o };
      };
      const seen = new Set<LoanMatch['fills'][number]['buyer']>();
      let sold = 0;
      for (const { buyer, principal, price, consideration } of fills) {
        check(!seen.has(buyer) && buyer !== lot.owner && amount(principal) > 0 && amount(consideration) > 0 &&
          consideration === roundHalfAway(principal * price));
        seen.add(buyer);
        sold = amount(sold + principal);
        if (buyer === 'outside') {
          check(listing.outside && right === 'whole');
          continue;
        }
        if (buyer === 'player') {
          check(look && !look.declined);
          advance(principal, consideration, borrower);
          continue;
        }
        add(names, buyer, borrower, principal);
        const { p, o } = order(buyer);
        check(Number(names.get(buyer + ':' + borrower)?.principal) <= p.perBorrower);
        p.principal = amount(p.principal - principal);
        p.cash = amount(p.cash - consideration);
        o.buy = amount(o.buy - principal);
        if (o.cre) p.creRoom = amount(p.creRoom - principal);
      }
      check(amount(unfilled) === amount(right === 'whole' ? lot.principal : lot.partial) - sold);
      if (sold && lot.owner !== 'player') {
        const { p, o } = order(lot.owner);
        o.sell = amount(o.sell - sold);
        p.saleRoom = amount(p.saleRoom - sold);
      }
    }

    const funnel = approved.funnel;
    if (funnel) {
      const retained = funded.reduce((n, x) => n + x.retained, 0);
      const booked = ordinary.reduce((n, x) => n + amount(x.principal), retained);
      check(amount(funnel.booked) === booked && booked <= amount(funnel.capacity) &&
        retained <= amount(funnel.required) && funnel.required <= Math.min(amount(funnel.cash), amount(funnel.principal), funnel.capacity) &&
        funnel.cash <= cash + retained && funnel.principal <= principalLeft + retained);
    }
    for (const { principal, borrower } of ordinary) advance(principal, principal, borrower, !!funnel);
    check(cash === limits.cash && principalLeft === limits.principal);
    // B can consume an order id before discovering even its look is
    // unaffordable. Such ids expire here, with neither cost nor title.
    for (const ticket of used) check(ticket.startsWith(month + ':order:'));
    const actual = [...remaining.plans].sort((a, b) => a.bank - b.bank);
    check(actual.length === next.length);
    let spent = 0, sales = 0;
    next.forEach((p, i) => {
      const start = plans[i], left = actual[i];
      // The very plan locked, untouched on both sides.
      if (p === start && left === start) return;
      const a = left && balances(c, model, month, [left])[0];
      check(start && a && a.bank === p.bank && p.cash === a.cash && p.principal === a.principal &&
        p.perBorrower === a.perBorrower && p.saleRoom === a.saleRoom && p.creRoom === a.creRoom &&
        p.orders.length === a.orders.length);
      if (start.cash !== p.cash) {
        const row = batch?.spent[spent++];
        check(row?.bank === p.bank && row.cash === start.cash - p.cash);
      }
      p.orders.forEach((o, j) => {
        const b = a.orders[j], before = start.orders[j];
        check(b && before && b.book === o.book && b.product === o.product && b.sell === o.sell && b.buy === o.buy);
        if (o.sell !== before.sell) {
          const row = batch?.sold[sales++];
          check(row?.bank === p.bank && row.book === o.book && row.principal === before.sell - o.sell);
        }
      });
    });
    check(spent === (batch?.spent.length ?? 0) && sales === (batch?.sold.length ?? 0));
    const reported = new Set<string>();
    for (const row of remaining.exposure ?? []) {
      const key = row.buyer + ':' + row.borrower, expected = names.get(key)?.principal;
      check(row.borrower && !reported.has(key) && row.principal === expected);
      reported.add(key);
    }
    for (const key of names.keys()) check(reported.has(key));
    return { month, plans: next };
  }
  return { attempt, close };
}
