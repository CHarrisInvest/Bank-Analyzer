/** Primary participations (05 §§2–5, 07 §10). One month's view of the
 * material file and the industry's title. Never another book of loans. */
import type { Catalog } from '../bank/catalog';
import type { MaterialLoan } from '../bank/material';
import { cents } from '../core/money';
import { ledBalances } from '../industry/led-loans';
import { marketBook } from '../industry/loan-market';
import type { MatchedLoan } from '../industry/matched-loans';
import type { IndustryModel } from '../industry/model';
import type { OpenIndustryMonth } from '../industry/month';
import type { IndustryState } from '../industry/state';
import type { LoanClearing, LoanVisitor } from './clearing';
import type { MarketModel } from './model';
import { MARKET_TOLERANCE, ownerOf, type MarketState } from './state';

type Files = readonly Pick<MaterialLoan, 'id' | 'agent' | 'county' | 'balance' | 'product'>[];
type Settlement = ReturnType<OpenIndustryMonth['settle']>;
/** Only where the subscriber has no native pair in a known county.
 * Carry on the original title slot until principal ends. An inherited
 * office and lending remotely (-1) cannot be distinguished later by
 * looking at the offices the current owner has then. */
export interface ParticipantPair {
  readonly id: string;
  readonly member: number;
  readonly pair: number;
}
type Piece = { bank: number; market: number; county: number; pair: number; amount: number };

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid participant geography');
}

// Clear and post against temporary holdings. Keep the arrays themselves
// stable for other readers. No bank-by-county table.
function copy(s: MarketState) {
  return { ...s, loanLocal: s.loanLocal.slice(), loanRemote: s.loanRemote.slice(), remoteShare: s.remoteShare.slice() };
}
function commit(state: MarketState, next: MarketState) {
  state.loanLocal.set(next.loanLocal);
  state.loanRemote.set(next.loanRemote);
  state.remoteShare.set(next.remoteShare);
}

// A remote pool has two margins, county dollars and each bank's
// fraction of their sum. Change both in dollars before dividing again.
// Subtracting a last piece can leave a floating point residue.
function change(held: number, delta: number, terms: number) {
  check(Number.isFinite(held) && held >= 0 && Number.isFinite(delta));
  const after = held + delta;
  if (delta < 0 && Math.abs(after) <= Number.EPSILON * terms * Math.max(held, -delta)) return 0;
  check(after >= 0 && Number.isFinite(after));
  return after;
}

function move(model: MarketModel, s: MarketState, pieces: readonly Piece[], sign: 1 | -1) {
  const M = model.loanMarkets.length, C = model.counties, n = s.owner.length;
  const local = new Map<number, number>();
  for (const piece of pieces) if (piece.pair >= 0) {
    const at = piece.pair * M + piece.market;
    local.set(at, cents((local.get(at) ?? 0) + piece.amount));
  }
  for (const [at, amount] of [...local].sort(([a], [b]) => a - b)) {
    s.loanLocal[at] = change(Number(s.loanLocal[at]), sign * amount / 100, pieces.length + 1);
  }
  model.loanMarkets.forEach(({ stock }, m) => {
    const remote = pieces.filter(p => p.market === m && p.pair < 0);
    if (!remote.length) return;
    const byCounty = new Float64Array(C), byBank = new Float64Array(n);
    let unknown = 0, total = 0, weights = 0;
    for (const { county, bank, amount } of remote) {
      if (county < 0) unknown = cents(unknown + amount);
      else byCounty[county] = cents(Number(byCounty[county]) + amount);
      byBank[bank] = cents(Number(byBank[bank]) + amount);
    }
    for (let c = 0; c < C; c++) {
      total += Number(s.loanRemote[c * M + m]);
      weights += Number(stock[c]);
    }
    // A file with county -1 supplies no office or county evidence.
    // Use the market stock weights (state.ts, remote seed fallback),
    // equal only for an empty market. Fixed weights let later payments
    // undo that placement without inventing a borrower location.
    let after = 0, owned = 0;
    const terms = C + n + pieces.length;
    for (let c = 0; c < C; c++) {
      const at = c * M + m;
      const amount = Number(byCounty[c]) + unknown * (weights > 0 ? Number(stock[c]) / weights : 1 / C);
      s.loanRemote[at] = change(Number(s.loanRemote[at]), sign * amount / 100, terms);
      after += Number(s.loanRemote[at]);
    }
    for (let b = 0; b < n; b++) {
      const share = Number(s.remoteShare[b * M + m]);
      check(share >= 0 && share <= 1);
      byBank[b] = change(share * total, sign * Number(byBank[b]) / 100, terms);
      owned += Number(byBank[b]);
    }
    check(Math.abs(after - owned) < MARKET_TOLERANCE && (after === 0) === (owned === 0));
    for (let b = 0; b < n; b++) s.remoteShare[b * M + m] = owned ? Number(byBank[b]) / owned : 0;
  });
}

/** Capture before any departure from the material file. Pass clearing
 * the ordinary runoff and the same visitor and demand as usual. At 11a
 * use the result of the one open tick's settlement and the closing file.
 * This adapter is for batches of primary credits only. */
export function participantCounties(catalog: Catalog, model: MarketModel, industry: IndustryModel,
  state: MarketState, banks: IndustryState, opening: Files, prior: readonly ParticipantPair[] = []) {
  const B = industry.books.length, month = banks.creditMonths;
  const files = (list: Files) => {
    const index = new Map(list.map(f => [f.id, f]));
    check(index.size === list.length);
    return index;
  };
  const before = files(opening);
  function location(loan: MatchedLoan, index: typeof before) {
    const { primary, listing: { lot } } = loan;
    check(primary);
    const file = index.get(primary.loan);
    if (!primary.balance) {
      check(!file);
      return -1;
    }
    check(file && file.balance === primary.balance && file.agent === lot.agent && file.product === lot.product &&
      Number.isSafeInteger(file.county) && file.county >= -1 && file.county < model.counties);
    return file.county;
  }
  const key = (id: string, member: number) => id + ':' + member;
  const links = new Map(prior.map(p => [key(p.id, p.member), p.pair]));
  check(links.size === prior.length);
  function allocate(loan: MatchedLoan, county: number, issued?: ParticipantPair[]) {
    const id = marketBook(catalog, loan.listing.lot.product);
    const market = model.loanMarkets.findIndex(m => m.id === id);
    const amounts = ledBalances(loan);
    check(market >= 0 && loan.shares[0]?.owner === 'player');
    return loan.shares.slice(1).map(({ owner, original }, i): Piece => {
      check(typeof owner === 'number' && typeof original === 'number' &&
        ownerOf(state, owner) === owner && banks.closed[owner] === -1);
      let native = -1, inherited = -1;
      // An assumption moves the office's owner, not the pair or its
      // stock. Prefer the subscriber's actual office when it survives.
      if (county >= 0) for (let h = Number(model.countyStart[county]); h < Number(model.countyStart[county + 1]); h++) {
        const p = Number(model.holderPair[h]);
        if (p < 0) continue;
        const branch = Number(model.pairBank[p]);
        if (branch === original) { native = p; break; }
        if (ownerOf(state, branch) === owner && inherited < 0) inherited = p;
      }
      let pair = native;
      if (native < 0 && county >= 0) {
        if (issued) {
          pair = inherited;
          issued.push({ id: loan.id, member: original, pair });
        } else {
          const k = key(loan.id, original);
          const saved = links.get(k);
          check(saved !== undefined && Number.isSafeInteger(saved) && saved >= -1);
          links.delete(k);
          pair = saved;
        }
      }
      if (pair >= 0) check(model.pairCounty[pair] === county && ownerOf(state, Number(model.pairBank[pair])) === owner);
      return { market, bank: owner, pair, county, amount: Number(amounts[i + 1]) };
    });
  }

  const due = new Map<string, { loan: MatchedLoan; county: number; pieces: Piece[] }>();
  const held: Piece[] = [];
  for (const { loan } of banks.matched?.rights ?? []) {
    check(!due.has(loan.id) && loan.month === month - 1);
    const county = location(loan, before), pieces = allocate(loan, county);
    due.set(loan.id, { loan, county, pieces });
    held.push(...pieces.filter(p => p.amount > 0));
  }

  check(!links.size);
  let cleared = false, applied = false;
  function clear(clearing: LoanClearing, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>,
    growth: ArrayLike<number> | null, demand: Parameters<LoanClearing['clear']>[5], visitor?: LoanVisitor) {
    check(!cleared && !applied && banks.creditMonths === month + 1);
    cleared = true;
    if (!held.length) return clearing.clear(state, banks, repaid, chargedOff, growth, demand, visitor);
    // The syndicate does not originate again. Exclude it from turnover,
    // growth, pull AND the denominator of the ordinary runoff fraction.
    const ordinary = copy(state), sheet = banks.sheet.slice();
    ordinary.loanCreditUnions = state.loanCreditUnions.slice();
    ordinary.loanOther = state.loanOther.slice();
    move(model, ordinary, held, -1);
    for (const { bank, market } of held) {
      const book = Number(model.loanMarkets[market]?.book);
      const position = banks.matched?.positions[bank * B + book];
      check(position && !position.basis);
      sheet[bank * industry.sheet.count + Number(industry.books[book]?.line)] = position.ordinary;
    }
    const lent = clearing.clear(ordinary, { ...banks, sheet }, repaid, chargedOff, growth, demand, visitor);
    move(model, ordinary, held, 1);
    commit(state, ordinary);
    state.loanCreditUnions.set(ordinary.loanCreditUnions);
    state.loanOther.set(ordinary.loanOther);
    return lent;
  }

  function settle({ issued, serviced }: Settlement, closing: Files) {
    check(cleared && !applied && banks.creditMonths === month + 1 && serviced.length === due.size);
    const after = files(closing), seen = new Set<number>();
    const remaining: Piece[] = [], added: Piece[] = [];
    let reduced = false;
    const active = new Set<string>(), nextLinks: ParticipantPair[] = [];
    const titles = new Map(banks.matched?.rights.map(({ loan }) => [loan.id, loan]));
    function confirm(loan: MatchedLoan, closed: boolean) {
      check(loan.primary && loan.month === month && !seen.has(loan.primary.loan));
      seen.add(loan.primary.loan);
      const title = titles.get(loan.id);
      if (closed) check(!title && !loan.balance);
      else {
        check(title && title.balance === loan.balance && title.primary?.balance === loan.primary.balance &&
          title.listing.lot.product === loan.listing.lot.product &&
          title.shares.length === loan.shares.length && title.shares.every((s, i) =>
            s.owner === loan.shares[i]?.owner && s.original === loan.shares[i]?.original && s.face === loan.shares[i]?.face));
        titles.delete(loan.id);
      }
      return location(loan, after);
    }
    for (const service of serviced) {
      check('desk' in service);
      const { loan, rows } = service, old = due.get(loan.id);
      const county = confirm(loan, service.closed);
      if (loan.balance) active.add(loan.id);
      check(old && (county === old.county || !loan.balance) && rows.length === old.pieces.length + 1);
      const balances = ledBalances(loan);
      check(service.desk.row.outstanding === loan.balance - Number(balances[0]));
      rows.forEach((r, i) => {
        const p = old.pieces[i - 1];
        check(r.slot === i && r.owner === loan.shares[i]?.owner && r.principal === balances[i] &&
          r.opening === (i ? p?.amount : old.loan.primary?.balance) && (!i || r.owner === p?.bank));
        const amount = cents(cents(r.repaid) + cents(r.charged) + cents(r.disposed));
        check(r.repaid >= 0 && r.charged >= 0 && r.disposed >= 0 && amount === r.opening - r.principal);
        check(r.disposed === r.proceeds + r.inKind && amount === service.movements.reduce((sum, move) =>
          cents(sum + cents(Number(move.removed[i]))), 0));
        if (p) check(service.desk.row.holding[i - 1] === r.principal);
        if (p && amount) reduced = true;
        if (p && r.principal) remaining.push({ ...p, amount: r.principal });
      });
    }
    for (const link of prior) if (active.has(link.id)) nextLinks.push(link);
    for (const sale of issued) {
      const loan = sale.loans[0];
      check(sale.primary && loan?.primary && sale.loans.length === 1 && !before.has(loan.primary.loan) &&
        loan.listing.month === month && sale.sold === loan.listing.lot.partial &&
        sale.retained === loan.primary.balance && sale.primary.row.outstanding === sale.sold &&
        sale.primary.row.holding.length === loan.shares.length - 1 &&
        loan.shares.slice(1).every((s, i) => s.owner === s.original && s.face === sale.primary?.row.holding[i]));
      added.push(...allocate(loan, confirm(loan, false), nextLinks));
    }
    check(!titles.size);
    if (added.length || reduced) {
      const next = copy(state);
      // Replace full endpoints in one pass, so a last cent after a
      // large payment isn't the difference of two large dollar floats.
      if (reduced) move(model, next, held, -1);
      move(model, next, reduced ? remaining.concat(added) : added, 1);
      commit(state, next);
    }
    applied = true;
    return nextLinks;
  }
  return { clear, settle };
}
