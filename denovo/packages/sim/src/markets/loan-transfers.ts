/** Loans held by title (05 §§2–5, 07 §10): participations in the player's
 * credits, and slices traded between lenders. One month's view of the
 * industry's rights. Never another book of loans.
 *
 * A bank's loans in a market must be its sheet line, which carries the
 * purchase basis, so holdings here are at carrying amount. The player's
 * own loans are the guest's and are in no array of this state. */
import type { Catalog } from '../bank/catalog';
import type { MaterialLoan } from '../bank/material';
import { cents } from '../core/money';
import { ledBalances } from '../industry/led-loans';
import { marketBook } from '../industry/loan-market';
import { matchedBalances, positionBalances, type MatchedLoan } from '../industry/matched-loans';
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
 * looking at the offices the current owner has then. Also for the buyer
 * of one loan of the player's: its file is gone, and -1 is no office. */
export interface ParticipantPair {
  readonly id: string;
  readonly member: number;
  readonly pair: number;
}
/** The bank is -1 for a receiver's: outside the banks, so in no array here. */
type Piece = { bank: number; market: number; county: number; pair: number; amount: number };
/** One owner's part of a traded slice, at carrying amount in cents. The
 * seller is the AI bank whose borrowers these are, or -1 for the player. */
type Slice = { seller: number; market: number; original: number; bank: number; pair: number; amount: number };
/** Dollars of the traded slices by place. */
interface Layout {
  readonly local: Map<number, number>;
  readonly remote: Map<number, { county: Float64Array; bank: Float64Array }>;
  readonly terms: number;
}
/** What left a seller's ordinary book this month, and how much of it left the banks. */
interface Removal { bank: number; market: number; removed: number; outside: number }

const ofBank = (p: Piece) => p.bank !== -1 && p.amount > 0;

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

/** Half a cent, in dollars: the most that rounding is allowed to leave in a pool a receiver has thinned, whoever's it is. */
const HALF_CENT = 0.005;

/** Whether a share of a pool is one: no less than nothing, and over the whole only by the rounding of `n` shares added up, as
 * where one bank has taken over every other in the pool (resolution.ts). */
const isShare = (share: number, n: number) => share >= 0 && share <= 1 + Number.EPSILON * n;

/** Adds pieces to the county markets, or takes them out. `thinned` in the month after a bank closes. */
export function move(model: MarketModel, s: MarketState, pieces: readonly Piece[], sign: 1 | -1, thinned = false) {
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
    let unknown = 0, total = 0, weights = 0, short = 0;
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
    const dust = thinned ? HALF_CENT : 0;
    let residue = 0;
    const terms = C + n + pieces.length;
    for (let c = 0; c < C; c++) {
      const at = c * M + m;
      const amount = Number(byCounty[c]) + unknown * (weights > 0 ? Number(stock[c]) / weights : 1 / C);
      const held = Number(s.loanRemote[at]), delta = sign * amount / 100;
      // A receiver thins the pool evenly (resolution.ts). Once one has, what a county
      // no longer has of these pieces comes from the others, as in shift.
      const gap = thinned && held + delta < -Number.EPSILON * terms * Math.max(held, -delta) ? -delta - held : 0;
      short += gap;
      s.loanRemote[at] = gap ? 0 : change(held, delta, terms);
      after += Number(s.loanRemote[at]);
    }
    for (let b = 0; b < n; b++) {
      const share = Number(s.remoteShare[b * M + m]);
      check(isShare(share, n) || (share >= 0 && (total > 0 && share <= 1 + dust / total)));
      const held = share * total, delta = sign * Number(byBank[b]) / 100;
      const rounding = dust && delta && Math.abs(held + delta) <= dust;
      if (rounding) residue += Math.abs(held + delta);
      byBank[b] = rounding ? 0 : change(held, delta, terms);
      owned += Number(byBank[b]);
    }
    check(residue <= dust);
    if (dust && !owned && Math.abs(after - short) <= dust) {
      // No bank has any left, and the counties agree to within the rounding.
      for (let c = 0; c < C; c++) s.loanRemote[c * M + m] = 0;
      after = 0;
    } else if (short) {
      check(after > 0 && Math.abs(after - short - owned) < MARKET_TOLERANCE);
      for (let c = 0; c < C; c++) s.loanRemote[c * M + m] = Number(s.loanRemote[c * M + m]) * (owned / after);
      after = owned;
    }
    check(Math.abs(after - owned) < MARKET_TOLERANCE && (after === 0) === (owned === 0));
    for (let b = 0; b < n; b++) s.remoteShare[b * M + m] = owned ? Number(byBank[b]) / owned : 0;
  });
}

// The footprint file's row for each pair, once for a model.
const footprints = new WeakMap<MarketModel, Int32Array>();
function footprintRows(model: MarketModel) {
  const known = footprints.get(model);
  if (known) return known;
  const { table, meta } = model.assets.loanFootprint;
  const bank = table.columns[meta.instColumn], county = table.columns[meta.countyColumn];
  check(bank && county);
  const pairs = new Map<number, number>();
  for (let p = 0; p < model.pairs; p++) pairs.set(Number(model.pairBank[p]) * model.counties + Number(model.pairCounty[p]), p);
  const rows = new Int32Array(model.pairs).fill(-1);
  for (let i = 0; i < table.count; i++) {
    const p = pairs.get(Number(bank[i]) * model.counties + Number(county[i]));
    check(p !== undefined);
    rows[p] = i;
  }
  footprints.set(model, rows);
  return rows;
}

/** What a bank filed in a market: its offices' counties, the dollars placed in
 * each, and the book they are part of. It is the model's own and never moves. */
interface Filing { readonly pairs: number; readonly counties: Int32Array; readonly dollars: Float64Array; readonly book: number }
const filings = new WeakMap<MarketModel, WeakMap<IndustryModel, Map<number, Filing>>>();
function filing(model: MarketModel, industry: IndustryModel, seller: number, m: number): Filing {
  const byIndustry = filings.get(model) ?? new WeakMap<IndustryModel, Map<number, Filing>>();
  const known = byIndustry.get(industry) ?? new Map<number, Filing>();
  filings.set(model, byIndustry.set(industry, known));
  const at = seller * model.loanMarkets.length + m, row = known.get(at);
  if (row) return row;
  const { meta, table } = model.assets.loanFootprint, rows = footprintRows(model);
  const market = model.loanMarkets[m];
  const filed = table.columns[meta.markets.find(x => x.id === market?.id)?.column ?? ''];
  check(market && filed);
  const from = Number(model.bankPairStart[seller]), pairs = Number(model.bankPairStart[seller + 1]) - from;
  const line = String(industry.sheet.columns[Number(industry.books[market.book]?.line)]);
  const counties = new Int32Array(pairs), dollars = new Float64Array(pairs);
  let placed = 0;
  for (let i = 0; i < pairs; i++) {
    const p = Number(model.bankPairs[from + i]);
    counties[i] = Number(model.pairCounty[p]);
    dollars[i] = Number(filed[Number(rows[p])] ?? 0);
    placed += Number(dollars[i]);
  }
  // Single precision can place a few dollars more than the book (state.ts).
  const next = { pairs, counties, dollars, book: Math.max(placed, Number(industry.column(line)[seller])) };
  known.set(at, next);
  return next;
}

/** Borrowers do not move when their loans are sold. A pooled slice names
 * no county, so it is spread as its original seller's book was filed:
 * over the counties of the seller's offices, and the rest by the
 * market's stock. Its owner holds it at its own office where it has one,
 * else remotely in that county. The weights never change and depend on
 * the title alone: nothing is saved, and a payment undoes its placement. */
function layout(model: MarketModel, industry: IndustryModel, state: MarketState, slices: readonly Slice[]): Layout {
  const M = model.loanMarkets.length, C = model.counties;
  const local = new Map<number, number>();
  const remote: Layout['remote'] = new Map();
  const unknown = new Map<number, number>();
  const groups = new Map<string, Slice>();
  for (const x of slices) {
    const key = `${x.market}:${x.seller}:${x.original}:${x.bank}:${x.pair}`;
    const row = groups.get(key);
    if (row) row.amount = cents(row.amount + x.amount);
    else groups.set(key, { ...x });
  }
  const at = new Int32Array(C).fill(-1);
  function put(p: number, m: number, bank: number, dollars: number) {
    check(ownerOf(state, Number(model.pairBank[p])) === bank);
    local.set(p * M + m, (local.get(p * M + m) ?? 0) + dollars);
  }
  for (const { seller, market: m, original, bank, pair, amount } of groups.values()) {
    let left = amount / 100;
    if (pair >= 0) {
      put(pair, m, bank, left);
      continue;
    }
    const row = remote.get(m) ?? { county: new Float64Array(C), bank: new Float64Array(state.owner.length) };
    remote.set(m, row);
    let known = 0;
    if (seller >= 0) {
      const { counties, dollars: filed, pairs, book } = filing(model, industry, seller, m);
      const own = original >= 0 ? model.bankPairs.subarray(model.bankPairStart[original], model.bankPairStart[original + 1]) : [];
      for (const p of own) at[Number(model.pairCounty[p])] = p;
      for (let i = 0; i < pairs; i++) {
        const c = Number(counties[i]);
        const dollars = book > 0 ? amount / 100 * (Number(filed[i]) / book) : 0;
        if (!dollars) continue;
        const office = Number(at[c]);
        if (office >= 0) {
          put(office, m, bank, dollars);
          left -= dollars;
        } else {
          row.county[c] = Number(row.county[c]) + dollars;
          known += dollars;
        }
      }
      for (const p of own) at[Number(model.pairCounty[p])] = -1;
    }
    left = Math.max(0, left);
    row.bank[bank] = Number(row.bank[bank]) + left;
    unknown.set(m, (unknown.get(m) ?? 0) + Math.max(0, left - known));
  }
  for (const [m, dollars] of unknown) {
    const stock = model.loanMarkets[m]?.stock, county = remote.get(m)?.county;
    check(stock && county);
    let weights = 0;
    for (let c = 0; c < C; c++) weights += Number(stock[c]);
    for (let c = 0; c < C; c++) county[c] = Number(county[c]) + dollars * (weights > 0 ? Number(stock[c]) / weights : 1 / C);
  }
  return { local, remote, terms: C + state.owner.length + slices.length + groups.size };
}

/** Adds the traded slices to the holdings, or takes them out. Every bank
 * must hold what is taken. The remote pool's counties are an estimate
 * that a failed bank's receiver thins evenly (resolution.ts), so what one
 * county no longer has the month after (`thinned`) comes from the others.
 * In any other month a county is short of a rounding at most. */
function shift(model: MarketModel, s: MarketState, { local, remote, terms }: Layout, sign: 1 | -1, thinned = false) {
  const M = model.loanMarkets.length, C = model.counties, n = s.owner.length;
  for (const [at, dollars] of local) s.loanLocal[at] = change(Number(s.loanLocal[at]), sign * dollars, terms);
  for (const [m, { county, bank }] of remote) {
    let total = 0, rest = 0, short = 0, owned = 0;
    for (let c = 0; c < C; c++) total += Number(s.loanRemote[c * M + m]);
    for (let c = 0; c < C; c++) {
      const held = Number(s.loanRemote[c * M + m]), after = held + sign * Number(county[c]);
      if (after < 0) short -= after;
      s.loanRemote[c * M + m] = Math.max(0, after);
      rest += Math.max(0, after);
    }
    check(thinned || short <= HALF_CENT);
    const dollars = new Float64Array(n);
    for (let b = 0; b < n; b++) {
      const share = Number(s.remoteShare[b * M + m]);
      check(isShare(share, n));
      dollars[b] = change(share * total, sign * Number(bank[b]), terms);
      owned += Number(dollars[b]);
    }
    const residue = Math.min(MARKET_TOLERANCE, Number.EPSILON * terms * Math.max(total, rest));
    check(Math.abs(rest - short - owned) <= residue);
    // The banks' own dollars are exact to a rounding. Hold the counties to them.
    const keep = rest > 0 ? owned / rest : 0;
    check(rest > 0 || owned <= residue);
    if (short > 0 || !owned) for (let c = 0; c < C; c++) s.loanRemote[c * M + m] = Number(s.loanRemote[c * M + m]) * keep;
    for (let b = 0; b < n; b++) s.remoteShare[b * M + m] = owned && rest ? Number(dollars[b]) / owned : 0;
  }
}

/** Takes what was sold out of the seller's ordinary holdings, evenly over
 * the offices it has now and its remote lending. What a buyer outside
 * the banks took stays in those counties with the other lenders. */
function release(model: MarketModel, s: MarketState, removals: readonly Removal[]) {
  const M = model.loanMarkets.length, C = model.counties, n = s.owner.length;
  const offices = new Map<number, number[]>(removals.map(x => [x.bank, []]));
  for (let b = 0; b < n; b++) {
    const pairs = offices.get(ownerOf(s, b));
    if (pairs) for (let i = Number(model.bankPairStart[b]); i < Number(model.bankPairStart[b + 1]); i++) pairs.push(Number(model.bankPairs[i]));
  }
  for (const m of new Set(removals.map(x => x.market))) {
    let total = 0, owned = 0, outside = 0;
    for (let c = 0; c < C; c++) total += Number(s.loanRemote[c * M + m]);
    const dollars = Float64Array.from({ length: n }, (_, b) => Number(s.remoteShare[b * M + m]) * total);
    for (const x of removals) if (x.market === m) {
      const pairs = offices.get(x.bank) ?? [], away = Number(dollars[x.bank]);
      const held = pairs.reduce((sum, p) => sum + Number(s.loanLocal[p * M + m]), away);
      const sold = x.removed / 100;
      // As close as the market is held to the book (marketFailures).
      check(held > 0 && sold - held < MARKET_TOLERANCE + 1e-9 * held);
      const part = Math.min(1, sold / held), gone = x.outside / x.removed;
      for (const p of pairs) {
        const here = Number(s.loanLocal[p * M + m]), at = Number(model.pairCounty[p]) * M + m;
        s.loanLocal[p * M + m] = here * (1 - part);
        s.loanOther[at] = Number(s.loanOther[at]) + here * part * gone;
      }
      dollars[x.bank] = away * (1 - part);
      outside += away * part * gone;
    }
    for (let b = 0; b < n; b++) owned += Number(dollars[b]);
    for (let c = 0; c < C; c++) {
      const at = c * M + m, share = total ? Number(s.loanRemote[at]) / total : 0;
      s.loanRemote[at] = owned * share;
      s.loanOther[at] = Number(s.loanOther[at]) + outside * share;
    }
    for (let b = 0; b < n; b++) s.remoteShare[b * M + m] = owned ? Number(dollars[b]) / owned : 0;
  }
}

/** Capture before any departure from the material file. Pass clearing
 * the ordinary runoff and the same visitor and demand as usual. At 11a
 * use the result of the one open tick's settlement and the closing file.
 * Primaries keep the borrower's own county. Traded slices follow layout. */
export function participantCounties(catalog: Catalog, model: MarketModel, industry: IndustryModel,
  state: MarketState, banks: IndustryState, opening: Files, prior: readonly ParticipantPair[] = []) {
  // A receiver thins the pools at a month's end. The month after takes the pieces out of what is
  // left and puts each back whole in its own county: from then on every county has what is in it.
  const B = industry.books.length, month = banks.creditMonths, thinned = month > 0 && banks.closed.includes(month - 1);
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
  const used = new Set<string>();
  const routes = new Map<number, { book: number; market: number }>();
  function routeOf({ listing: { lot: { product } } }: MatchedLoan) {
    const known = routes.get(product);
    if (known) return known;
    const id = marketBook(catalog, product), book = industry.books.findIndex(b => b.id === id);
    check(id && book >= 0);
    const route = { book, market: model.loanMarkets.findIndex(m => m.id === id) };
    routes.set(product, route);
    return route;
  }
  function holder(owner: unknown): asserts owner is number {
    check(typeof owner === 'number' && ownerOf(state, owner) === owner && banks.closed[owner] === -1);
  }
  // An assumption moves the office's owner, not the pair or its
  // stock. Prefer the subscriber's actual office when it survives.
  function officeIn(county: number, original: number, owner: number) {
    let inherited = -1;
    if (county >= 0) for (let h = Number(model.countyStart[county]); h < Number(model.countyStart[county + 1]); h++) {
      const p = Number(model.holderPair[h]);
      if (p < 0) continue;
      const branch = Number(model.pairBank[p]);
      if (branch === original) return { native: p, inherited };
      if (ownerOf(state, branch) === owner && inherited < 0) inherited = p;
    }
    return { native: -1, inherited };
  }
  function allocate(loan: MatchedLoan, county: number, known: Map<string, number>, issued?: ParticipantPair[]) {
    const { market } = routeOf(loan);
    // Parts sold later out of the retained piece carry their own basis.
    const amounts = loan.placements ? positionBalances(loan) : ledBalances(loan);
    check(market >= 0 && loan.shares[0]?.owner === 'player');
    return loan.shares.slice(1).map(({ owner, original, basis }, i): Piece => {
      check(typeof original === 'number');
      // A payoff leaves the part with the failed subscriber's receiver. Its
      // place is still on record, and keeps this list in slot order.
      const bank = owner === 'outside' ? -1 : owner;
      if (bank !== -1) holder(bank);
      const { native, inherited } = officeIn(county, original, Number(bank));
      let pair = native;
      if (native < 0 && county >= 0) {
        // A bank that buys twice into one credit keeps its first place.
        const k = key(loan.id, original), saved = known.get(k);
        if (issued && saved === undefined) {
          pair = inherited;
          issued.push({ id: loan.id, member: original, pair });
          known.set(k, pair);
        } else {
          check(saved !== undefined && Number.isSafeInteger(saved) && saved >= -1);
          used.add(k);
          pair = saved;
        }
      }
      if (pair >= 0) check(model.pairCounty[pair] === county && (bank === -1 || ownerOf(state, Number(model.pairBank[pair])) === bank));
      return { market, bank: Number(bank), pair, county, amount: cents(Number(amounts[i + 1]) + basis) };
    });
  }
  /** The banks' parts of a traded slice. A loan whose book is no county
   * market, whose principal is gone or whose owner is not a bank has none. */
  function traded(loan: MatchedLoan, known: ReadonlyMap<string, number>): Slice[] {
    const { listing: { lot }, shares } = loan, { market } = routeOf(loan), amounts = matchedBalances(loan);
    check(lot.agent === undefined);
    return shares.flatMap(({ owner, original, basis }, i): Slice[] => {
      const amount = cents(Number(amounts[i]) + basis);
      check(amount >= 0);
      const member = typeof original === 'number' ? original : -1;
      let pair = -1;
      // One of which only a recovery is still to come keeps no place in a county.
      if (loan.balance && lot.material !== undefined && member >= 0 && market >= 0) {
        const k = key(loan.id, member), saved = known.get(k);
        check(saved !== undefined && Number.isSafeInteger(saved) && saved >= -1 && saved < model.pairs);
        used.add(k);
        pair = saved;
      }
      if (typeof owner !== 'number' || !amounts[i]) return [];
      holder(owner);
      return market >= 0 && amount ? [{ seller: typeof lot.owner === 'number' ? lot.owner : -1,
        market, original: member, bank: owner, pair, amount }] : [];
    });
  }
  // The places must come to exactly what the sheet carries by title.
  function reconcile(pieces: readonly { bank: number; market: number; amount: number }[]) {
    const totals = new Map<number, number>();
    for (const { bank, market, amount } of pieces) {
      const bp = bank * B + Number(model.loanMarkets[market]?.book);
      totals.set(bp, cents((totals.get(bp) ?? 0) + amount));
    }
    const positions = banks.matched?.positions ?? {};
    for (const [bp, amount] of totals) {
      const p = positions[bp];
      check(p && cents(p.face + p.basis) === amount);
    }
    const books = new Set(model.loanMarkets.map(m => m.book));
    for (const [bp, p] of Object.entries(positions)) if (books.has(Number(bp) % B) && p.face + p.basis) check(totals.has(Number(bp)));
  }

  const due = new Map<string, { loan: MatchedLoan; county: number; pieces: Piece[] }>();
  const held: Piece[] = [], slices: Slice[] = [];
  for (const { loan } of banks.matched?.rights ?? []) {
    check(!due.has(loan.id) && loan.month === month - 1);
    if (!loan.primary) {
      due.set(loan.id, { loan, county: -1, pieces: [] });
      slices.push(...traded(loan, links));
      continue;
    }
    const county = location(loan, before), pieces = allocate(loan, county, links);
    due.set(loan.id, { loan, county, pieces });
    held.push(...pieces.filter(ofBank));
  }

  check(used.size === links.size);
  reconcile([...held, ...slices]);
  const pooled = slices.length ? layout(model, industry, state, slices) : null;
  // A primary's own counties come out first and exactly, as they do alone.
  function strip(s: MarketState) {
    if (held.length) move(model, s, held, -1, thinned);
    if (pooled) shift(model, s, pooled, -1, thinned);
  }
  /** That the places on record are where the holdings are: they come out of a copy as they will at the next clearing. For a save. */
  function stand() {
    if (held.length || pooled) strip(copy(state));
  }
  let cleared = false, applied = false;
  function clear(clearing: LoanClearing, repaid: ArrayLike<number>, chargedOff: ArrayLike<number>,
    growth: ArrayLike<number> | null, demand: Parameters<LoanClearing['clear']>[5], visitor?: LoanVisitor, rebuilding?: ArrayLike<number> | null) {
    check(!cleared && !applied && banks.creditMonths === month + 1);
    cleared = true;
    if (!held.length && !pooled) return clearing.clear(state, banks, repaid, chargedOff, growth, demand, visitor, rebuilding);
    // The syndicate does not originate again. Exclude it from turnover,
    // growth, pull AND the denominator of the ordinary runoff fraction.
    const ordinary = copy(state), sheet = banks.sheet.slice();
    ordinary.loanCreditUnions = state.loanCreditUnions.slice();
    ordinary.loanOther = state.loanOther.slice();
    strip(ordinary);
    for (const { bank, market } of [...held, ...slices]) {
      const book = Number(model.loanMarkets[market]?.book);
      const position = banks.matched?.positions[bank * B + book];
      check(position);
      sheet[bank * industry.sheet.count + Number(industry.books[book]?.line)] = position.ordinary;
    }
    const lent = clearing.clear(ordinary, { ...banks, sheet }, repaid, chargedOff, growth, demand, visitor, rebuilding);
    if (held.length) move(model, ordinary, held, 1);
    if (pooled) shift(model, ordinary, pooled, 1);
    commit(state, ordinary);
    state.loanCreditUnions.set(ordinary.loanCreditUnions);
    state.loanOther.set(ordinary.loanOther);
    return lent;
  }

  function settle({ issued, serviced, journal, sales = [], moves = [] }: Settlement, closing: Files) {
    check(cleared && !applied && banks.creditMonths === month + 1 && serviced.length === due.size);
    const after = files(closing), seen = new Set<number>();
    const remaining: Piece[] = [], added: Piece[] = [];
    let reduced = false;
    const active = new Set<string>(), fresh: ParticipantPair[] = [], known = new Map(links);
    const titles = new Map(banks.matched?.rights.map(({ loan }) => [loan.id, loan]));
    const resold = new Map(sales.map(s => [s.loan.id, s]));
    check(resold.size === sales.length);
    function claim(loan: MatchedLoan, closed: boolean) {
      check(loan.month === month);
      const title = titles.get(loan.id);
      if (closed) check(!title && !loan.balance);
      else {
        check(title && title.balance === loan.balance && title.primary?.balance === loan.primary?.balance &&
          title.listing.lot.product === loan.listing.lot.product && title.listing.lot.owner === loan.listing.lot.owner &&
          title.shares.length === loan.shares.length && title.shares.every((s, i) =>
            s.owner === loan.shares[i]?.owner && s.original === loan.shares[i]?.original &&
            s.face === loan.shares[i]?.face && s.basis === loan.shares[i]?.basis));
        titles.delete(loan.id);
      }
      if (loan.balance) active.add(loan.id);
    }
    function confirm(loan: MatchedLoan, closed: boolean) {
      check(loan.primary && !seen.has(loan.primary.loan));
      seen.add(loan.primary.loan);
      claim(loan, closed);
      return location(loan, after);
    }
    for (const service of serviced) {
      const { loan, rows } = service, old = due.get(loan.id);
      check(old);
      const start = old.loan.primary ? positionBalances(old.loan) : matchedBalances(old.loan);
      const balances = loan.primary ? positionBalances(loan) : matchedBalances(loan);
      check(rows.length === start.length && rows.length === balances.length);
      const removed = rows.map((r, i) => {
        const amount = cents(cents(r.repaid) + cents(r.charged) + cents(r.disposed));
        check(r.owner === loan.shares[i]?.owner && r.owner === old.loan.shares[i]?.owner &&
          r.opening === start[i] && r.principal === balances[i] && r.basis === loan.shares[i]?.basis &&
          r.repaid >= 0 && r.charged >= 0 && r.disposed >= 0 && amount === r.opening - r.principal);
        return amount;
      });
      if (!('desk' in service)) {
        check(!old.loan.primary && !loan.primary && !resold.has(loan.id));
        due.delete(loan.id);
        // Paid for the month to the player, who has since sold its part on.
        claim(moves.find(m => m.loan.id === loan.id)?.loan ?? loan, service.closed);
        continue;
      }
      const sale = resold.get(loan.id), final = sale?.loan ?? loan;
      if (sale) {
        const first = loan.shares.length;
        check(!service.closed && final.balance === loan.balance && final.primary && loan.primary && sale.sold > 0 &&
          final.primary.balance === loan.primary.balance - sale.sold && final.shares.length > first &&
          loan.shares.every((s, i) => s.owner === final.shares[i]?.owner && s.basis === final.shares[i]?.basis) &&
          final.shares.slice(first).reduce((sum, s) => cents(sum + s.face), 0) === sale.sold);
        resold.delete(loan.id);
      }
      const county = confirm(final, service.closed);
      check((county === old.county || !loan.balance) && rows.length === old.pieces.length + 1);
      check(service.desk.row.outstanding === loan.balance - Number(balances[0]));
      rows.forEach((r, i) => {
        const p = old.pieces[i - 1];
        const amount = Number(removed[i]);
        check('slot' in r && r.slot === i && (!i || (p && r.owner === (p.bank === -1 ? 'outside' : p.bank))));
        check(amount === service.movements.reduce((sum, move) => cents(sum + cents(Number(move.removed[i]))), 0));
        check(r.disposed === r.proceeds + r.inKind);
        if (!p) return;
        check(service.desk.row.holding[i - 1] === r.principal);
        const left = cents(r.principal + r.basis);
        if (p.bank !== -1 && (amount || left !== p.amount)) reduced = true;
        if (left && !sale && p.bank !== -1) remaining.push({ ...p, amount: left });
      });
      if (sale) {
        reduced = true;
        remaining.push(...allocate(final, county, known, fresh).filter(ofBank));
      }
    }
    check(!resold.size);
    // By bank and book: what left each AI seller, less what the titles show.
    const unplaced = new Map<number, number>(), outside = new Map<number, number>();
    for (const { bp, removed } of journal) if (removed) {
      check(removed > 0 && !unplaced.has(bp));
      unplaced.set(bp, removed);
    }
    const tickets = new Set<string>();
    for (const sale of issued) {
      const loan = sale.loans[0];
      check(!tickets.has(sale.ticket));
      tickets.add(sale.ticket);
      if (sale.primary) {
        check(loan?.primary && sale.loans.length === 1 && !before.has(loan.primary.loan) &&
          loan.listing.month === month && sale.sold === loan.listing.lot.partial &&
          sale.retained === loan.primary.balance && sale.primary.row.outstanding === sale.sold &&
          sale.primary.row.holding.length === loan.shares.length - 1 &&
          loan.shares.slice(1).every((s, i) => s.owner === s.original && s.face === sale.primary?.row.holding[i]));
        added.push(...allocate(loan, confirm(loan, false), known, fresh));
        continue;
      }
      let left = sale.sold;
      check(cents(left) > 0);
      for (const loan of sale.loans) {
        const { listing: { lot, right, month: sold } } = loan;
        const part = right === 'part';
        check(!loan.primary && sold === month && !loan.claims.length && loan.id.startsWith(sale.ticket + ':') &&
          loan.shares.every(s => s.owner === s.original) &&
          (!part || (sale.loans.length === 1 && loan.balance === (loan.follows ? sale.sold : cents(sale.sold + sale.retained)))));
        if (lot.material !== undefined) {
          const file = before.get(lot.material);
          check(file && file.product === lot.product && file.agent === undefined && (part || !after.has(lot.material)));
          // The file goes with the loan. Keep the office it is held at.
          for (const { owner, original } of loan.shares) if (typeof owner === 'number' && typeof original === 'number' && routeOf(loan).market >= 0) {
            const { native, inherited } = officeIn(file.county, original, owner), pair = native >= 0 ? native : inherited;
            known.set(key(loan.id, original), pair);
            fresh.push({ id: loan.id, member: original, pair });
          }
        }
        claim(loan, false);
        left = part ? 0 : cents(left - loan.balance);
        check(left >= 0);
        if (typeof lot.owner === 'number') {
          const bp = lot.owner * B + routeOf(loan).book;
          const n = cents((unplaced.get(bp) ?? 0) - loan.balance);
          check(n >= 0);
          unplaced.set(bp, n);
        }
      }
      // An outside buyer has no title, only its ticket. The player's own
      // loans were in no market here, so its outside sales leave none.
      const seller = sale.ticket.split(':')[2];
      if (left && seller !== 'player') outside.set(Number(seller), cents((outside.get(Number(seller)) ?? 0) + left));
    }
    check(!titles.size);
    const removals: Removal[] = [];
    for (const { bank, book, bp, removed } of journal) if (removed) {
      const market = model.loanMarkets.findIndex(m => m.book === book), left = Number(unplaced.get(bp));
      if (left) outside.set(bank, cents((outside.get(bank) ?? 0) - left));
      if (market >= 0) removals.push({ bank, market, removed, outside: left });
    }
    check([...outside.values()].every(n => n === 0));

    const nextLinks = prior.filter(link => active.has(link.id)).concat(fresh);
    // Read the slices from the saved rights in their own order, as next
    // month's capture will, so that the two layouts agree to the bit.
    const ending = (banks.matched?.rights ?? []).flatMap(({ loan }) => loan.primary ? [] : traded(loan, known));
    if (pooled || ending.length || removals.length) {
      const next = copy(state);
      next.loanOther = state.loanOther.slice();
      const pieces = remaining.concat(added).filter(ofBank);
      reconcile([...pieces, ...ending]);
      strip(next);
      if (removals.length) release(model, next, removals);
      if (pieces.length) move(model, next, pieces, 1);
      if (ending.length) shift(model, next, layout(model, industry, state, ending), 1);
      commit(state, next);
      state.loanOther.set(next.loanOther);
    } else if (added.length || reduced) {
      const next = copy(state);
      // Replace full endpoints in one pass, so a last cent after a
      // large payment isn't the difference of two large dollar floats.
      if (reduced) move(model, next, held, -1, thinned);
      move(model, next, reduced ? remaining.concat(added) : added, 1);
      commit(state, next);
    }
    applied = true;
    return nextLinks;
  }
  return { clear, settle, stand };
}
