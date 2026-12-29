/** What a save says of the loan market (07 §§9–11, 15): the titles, the
 * bank's holdings of them, the other banks' orders, where the holders are,
 * and what is on offer. Each record has exactly its own fields. The rest is
 * read by the very steps the next month opens with, so a save they would
 * refuse is refused here and never half a month later. */
import type { Catalog } from '../bank/catalog';
import { PAYING, type MaterialLoan } from '../bank/material';
import type { PlayerMatchedBook } from '../bank/matched-book';
import { readLedOpening } from '../businesses/led-settlement';
import { MONTHS_PER_QUARTER } from '../core/time';
import { balances, openingLoanExposure } from '../game/loan-mandates';
import { postedLoans } from '../game/loan-orders';
import { LOAN_RESULT_REASONS } from '../game/loan-results';
import { primaryCounties } from '../game/primary-loans';
import type { GameState } from '../game/state';
import { followedProblem } from '../industry/followed-parts';
import { pooledBorrower } from '../industry/loan-listings';
import { marketBook, propertySale } from '../industry/loan-market';
import { lateFace, positionBalances, serviceMatchedLoan, soldAs } from '../industry/matched-loans';
import { retainedBalances } from '../industry/retained-parts';
import type { IndustryModel } from '../industry/model';
import type { IndustryRights } from '../industry/state';
import { LATE_SLOTS } from '../kernels/loan-grid';
import type { MarketModel } from '../markets/model';

type Test = (value: unknown) => boolean;
const number: Test = v => typeof v === 'number' && Number.isFinite(v);
const positive: Test = v => number(v) && Number(v) > 0;
const rate: Test = v => number(v) && Number(v) >= 0;
const whole: Test = v => Number.isSafeInteger(v);
const count: Test = v => whole(v) && Number(v) >= 0;
const some: Test = v => whole(v) && Number(v) > 0;
const flag: Test = v => typeof v === 'boolean';
const text: Test = v => typeof v === 'string' && v !== '';
const only = (...values: unknown[]): Test => v => values.includes(v);
const either = (...tests: Test[]): Test => v => tests.some(t => t(v));
const part: Test = v => rate(v) && Number(v) <= 1;
const list = (test: Test): Test => v => Array.isArray(v) && v.every(x => test(x));
/** Exactly these fields, and of the optional ones only those that are there. */
function record(fields: Record<string, Test>, optional: Record<string, Test> = {}): Test {
  return v => {
    if (v === null || typeof v !== 'object' || Array.isArray(v) || ArrayBuffer.isView(v)) return false;
    const keys = Object.keys(v), row = v as Record<string, unknown>;
    return Object.entries(fields).every(([k, test]) => keys.includes(k) && test(row[k])) &&
      keys.every(k => k in fields || (k in optional && !!optional[k]?.(row[k])));
  };
}

const holder = either(count, only('player', 'outside'));
const lot = record({ owner: either(count, only('player')), product: count, tier: count, cell: count, bucket: count, coupon: rate,
  remaining: positive, principal: some, whole: flag, partial: count }, { material: some, agent: some });
const listing = record({ month: count, lot, right: only('whole', 'part'), borrower: text, monthlyLoss: rate, outside: flag }, { grade: count });
const title = record({ id: text, listing, month: count, balance: count, remaining: positive,
  shares: list(record({ original: holder, owner: holder, face: some, price: positive, cost: some, basis: whole })),
  claims: list(record({ month: count, event: count, parts: list(record({ face: count })), collected: count },
    { reduction: record({ before: some, after: count }) })) }, {
  primary: record({ loan: some, balance: count, paying: flag, rate }),
  placements: list(record({ ticket: text, month: count, first: some, count: some, retained: some, placed: some, whole: some })),
  follows: record({ loan: some, placed: some, kept: some }),
  joined: record({ listing, buyer: either(count, only('outside')) }, { stage: v => count(v) && Number(v) < LATE_SLOTS }),
  liquidating: only(true) });
const right = record({ book: count, loan: title }, { late: record({ early: count, serious: count }) });
const position = record({ face: count, basis: whole, ordinary: number }, { early: some, serious: some });
const mandates = record({ month: count, made: count, plans: list(record({ bank: count, from: count, expires: some, cash: count, principal: count,
  perBorrower: count, creRoom: count, saleRoom: count,
  orders: list(record({ book: count, product: count, cre: flag, buy: count, sell: count })) })) });
const place = record({ id: text, member: count, pair: either(count, only(-1)) });
const offer = record({ id: some, kind: count, lead: text, borrower: text, industry: either(count, only(-1)), product: count, tier: count,
  amount: some, share: v => positive(v) && Number(v) <= 1, spread: number, expires: count, odds: v => rate(v) && Number(v) <= 1, lemon: flag },
  { listing, price: positive, coupon: number });
const holding = record({ month: count, rights: count, products: list(record({ face: count, premium: count, discount: count, pastDue: count,
  lateBasis: whole, acl: count, loss: count })),
  positions: list(record({ id: text, product: count, tier: count, amount: some, rate, months: positive, smm: part, floats: part, over: number }, {
    resets: record({ ages: v => list(part)(v) && Math.abs((v as number[]).reduce((a, b) => a + b, 0) - 1) < 1e-9, first: number, margin: number }) })) });

const reading = record({ loan: some, balance: count, paying: flag, rate });
const seen = record({ reading, stage: whole, modified: flag }, { arrears: record({ months: some, interest: rate }) });
const fill = record({ buyer: holder, principal: some, price: positive, consideration: some });
const result = record({ side: only('buy', 'sell'), borrower: text, product: count, asked: count, filled: count, cash: count, banks: count, look: count, reason: only(...LOAN_RESULT_REASONS) });
const look = record({ offer: some, cost: count, declined: flag });
const match = record({ listing, fills: list(fill), unfilled: count }, { look, shortfall: record({ offer: some, overLimit: count, unfunded: count }) });
const file = record({ id: some, borrower: text, industry: whole, county: either(count, only(-1)), product: count, tier: count, made: whole, cohort: whole, lent: some,
  participated: count, balance: some, stage: whole, health: number, cover: number, rating: whole, reviewed: whole, watch: flag, secured: flag, modified: flag,
  exit: flag, loanToValue: number, debtService: number, share: positive, lead: only('') }, { agent: some });
const runoff = record({ loan: some, month: count, before: count, afterScheduled: count, after: count }, { exited: flag });
const service = record({ begin: seen, close: seen, workout: flag }, { runoff });
const tape = record({ desk: some, subscriptions: Array.isArray, service: list(service) }, { sales: list(record({ file, match })) });
const assumed = list(record({ from: count, to: either(count, only('outside')) }));

/** What each month of a desk says of the loan market. That it follows from
 * the month before is worked out again with the rest of the desk. */
function desksProblem(s: GameState): string | null {
  for (const desk of s.entityBooks?.syndications ?? []) for (const h of desk.history) {
    if (h.tape.primary && !tape(h.tape.primary)) return `the settlement of month ${h.month} is not laid out as it should be`;
    if (h.assumed && !(assumed(h.assumed) && h.assumed.length && new Set(h.assumed.map(x => x.from)).size === h.assumed.length && h.assumed.every(x => x.from !== x.to))) return `the participants closed in month ${h.month} are not laid out as they should be`;
    if (h.resold !== undefined && !some(h.resold)) return `the parts sold in month ${h.month} are not laid out as they should be`;
  }
  return null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The bank's own holdings by title, against the titles. In a projection
 * there are no titles, and what is held is only summed. */
function holdingProblem(c: Catalog, book: PlayerMatchedBook | undefined, s: GameState): string | null {
  const rights = s.industry?.matched?.rights ?? [], month = s.meta.monthIndex - 1;
  const mine = rights.filter(({ loan }) => !loan.primary && loan.shares.some(x => x.owner === 'player'));
  if (!book) return mine.length ? 'the bank does not carry the loans it bought' : null;
  if (!holding(book) || book.products.length !== c.loans.length) return 'the bank’s loans by title are not laid out as they should be';
  if (book.month !== month) return `the bank’s loans by title are of month ${book.month}`;
  if (s.industry && book.rights !== mine.length) return `the bank carries ${book.rights} titles and has ${mine.length}`;
  const left = [...book.positions ?? []];
  const held = c.loans.map(() => ({ face: 0, premium: 0, discount: 0, pastDue: 0, lateBasis: 0 }));
  if (s.industry) {
    for (const { loan } of mine) {
      const { product } = loan.listing.lot, row = held[product], amounts = positionBalances(loan);
      let face = 0, basis = 0;
      loan.shares.forEach((x, i) => {
        if (x.owner !== 'player' || !row) return;
        face += Number(amounts[i]);
        basis += x.basis;
        row.premium += Math.max(0, x.basis);
        row.discount += Math.max(0, -x.basis);
      });
      if (!face || !row) continue;
      row.face += face;
      // What pays has a position of its own. What has none is behind.
      const at = left.findIndex(x => x.id === loan.id && x.product === product && x.tier === loan.listing.lot.tier && x.amount === face && x.months === loan.remaining);
      if (at >= 0) left.splice(at, 1);
      else {
        row.pastDue += face;
        row.lateBasis += basis;
      }
    }
    if (left.length) return 'the bank is paid on a loan it does not hold';
    for (const [i, m] of book.products.entries()) {
      const { face, premium, discount, pastDue, lateBasis } = m;
      if (!same({ face, premium, discount, pastDue, lateBasis }, held[i])) return `the bank’s titles to ${c.loans[i]?.id} do not add up`;
    }
    return null;
  }
  for (const [i, m] of book.products.entries()) {
    const paying = left.reduce((n, x) => n + (x.product === i ? x.amount : 0), 0);
    if (paying !== m.face - m.pastDue) return `the bank’s titles to ${c.loans[i]?.id} do not add up`;
  }
  return null;
}

/** A title that follows a file of the bank's, or that it leads, is behind exactly as that file is. */
function standingProblem(rights: IndustryRights['rights'], files: readonly MaterialLoan[]): string | null {
  const stages = new Map(files.map(file => [file.id, file.stage]));
  for (const { loan, late } of rights) {
    const file = loan.follows?.loan ?? loan.primary?.loan;
    if (file !== undefined && !same(late, lateFace(stages.get(file) ?? PAYING, loan.balance))) return `the title to the loan to ${loan.listing.borrower} is not behind as its file is`;
  }
  return null;
}

function offersProblem(c: Catalog, s: GameState): string | null {
  const { offers, nextId, bought, month } = s.programs.participations, { industry, meta: { monthIndex: now } } = s;
  if (!record({ offers: Array.isArray, nextId: some, bought: list(record({ lead: text, count: some })), month: record({ diligence: count, declined: count }) })(s.programs.participations) ||
    new Set(bought.map(x => x.lead)).size !== bought.length || !month || offers.length > c.config.programs.participations.mostOffers) return 'the parts of loans on offer are not laid out as they should be';
  const slices = new Set<string>(), posted = postedLoans(s);
  for (const x of offers) if (!offer(x) || x.id >= nextId) return `the part of the loan to ${x.borrower} on offer is not laid out as it should be`;
  // A real slice and an offer of the older kind are never half of each other.
  for (const x of offers) if (('price' in x || 'coupon' in x || x.lead.startsWith('bank:')) !== 'listing' in x) return `nobody has the loan to ${x.borrower} to sell`;
  for (const { file, amount, price } of posted) {
    const { lot, right, outside, month: listed, borrower } = file.listing, name = `the loan to ${file.borrower} on offer`;
    const key = `${lot.owner}:${lot.cell}:${lot.tier}`, route = c.loans[file.product];
    const coupon = lot.coupon - (right === 'part' ? c.config.sales.participations.servicingFee : 0);
    if (slices.has(key)) return `${name} is offered twice`;
    slices.add(key);
    // Each is made as a month closes, for the month to come and no other. A month that
    // follows a given economy, or in which the bank failed, publishes none, and the last ones lie lapsed.
    if (file.expires !== listed || listed > now) return `${name} is of another month`;
    if (typeof lot.owner !== 'number' || file.lead !== 'bank:' + lot.owner || (industry && listed === now && industry.closed[lot.owner] !== -1)) return `${name} is no open bank’s`;
    if (!route || !c.loans[lot.product] || lot.tier !== file.tier || borrower !== file.borrower || file.coupon !== coupon || file.share !== amount / lot.principal || !(price > 0) || lot.partial > lot.principal ||
      (right === 'part' ? outside || amount > lot.partial || amount >= lot.principal : !lot.whole || amount !== lot.principal)) return `${name} is not what its seller listed`;
  }
  return null;
}

/** Why the loan market's records cannot be a game's as it closed a month; null where they can. */
export function loanRecordsProblem(c: Catalog, s: GameState, model: IndustryModel | null, markets: MarketModel | null, projection: boolean): string | null {
  const { industry, loanMandates: orders, participantPairs: pairs, bank: { loans: { material, matched } } } = s, next = s.meta.monthIndex;
  if (material.titleEvents || material.easedCells) return 'the save was written in the middle of a month';
  const offers = projection ? null : offersProblem(c, s);
  if (offers) return offers;
  const desk = desksProblem(s);
  if (desk) return desk;
  const { loanResults: results } = s;
  if (results && !(record({ month: only(next - 1), rows: list(result) })(results) && results.rows.length && results.rows.every(x => c.loans[x.product] && x.filled <= x.asked &&
    x.banks <= x.filled && (x.filled > 0) === (x.cash > 0) && (x.side === 'sell' ? !x.look : !x.banks) && (x.reason !== 'filled' || x.filled === x.asked)))) return 'what became of the bank’s loan orders is not laid out as it should be';
  if (!industry || !model) return orders || pairs || results || (matched && !projection) ? 'the save has a loan market and no banks in it' : holdingProblem(c, matched, s);
  const { rights, positions } = industry.matched ?? { rights: [], positions: {} };
  if (industry.matched && !(record({ rights: list(right), positions: v => Object.values(v as object).every(x => position(x)) })(industry.matched))) return 'the titles to traded loans are not laid out as they should be';
  if (pairs && !(pairs.length && list(place)(pairs))) return 'where the holders of a loan are is not laid out as it should be';
  if (!orders && next % MONTHS_PER_QUARTER) return 'the other banks’ loan orders are missing';
  if (orders && !mandates(orders)) return 'the other banks’ loan orders are not laid out as they should be';
  try {
    for (const { book, loan } of rights) {
      const { lot } = loan.listing, name = `the title to the loan to ${loan.listing.borrower}`;
      if (loan.month !== next - 1) return `${name} is of month ${loan.month}`;
      // A slice is a cell of its seller's own book, and one of many loans is known by that seller alone.
      const { grid } = s.bank.loans, own = lot.owner === 'player', buckets = own ? grid.buckets : model.buckets;
      const cells = own ? grid.tiers * buckets : model.cohortTiers * buckets, row = Math.floor(lot.cell / cells);
      if (own ? row !== lot.product : row !== Number(lot.owner) * model.books.length + book || loan.listing.borrower !== pooledBorrower(model, lot, book)) return `${name} is to no loan there could be`;
      if (model.books[book]?.id !== marketBook(c, lot.product) || lot.tier >= c.tiers || lot.bucket !== lot.cell % buckets || lot.partial > lot.principal ||
        (typeof lot.owner === 'number' && lot.owner >= model.count) || loan.remaining > Math.max(1, soldAs(loan).lot.remaining) ||
        loan.shares.some(x => typeof x.original === 'number' && x.original >= model.count)) return `${name} is to no loan there could be`;
      const { joined } = loan, sold = soldAs(loan);
      if (joined && (Number(joined.buyer) >= model.count || loan.primary || loan.placements || loan.follows || own !== (sold.lot.owner === 'player') || sold.right !== 'whole' || !sold.lot.whole || sold.lot.partial ||
        sold.month < loan.listing.month || sold.month >= next || sold.borrower !== loan.listing.borrower || sold.lot.product !== lot.product || sold.lot.tier !== lot.tier || sold.lot.material !== lot.material ||
        Math.floor(sold.lot.cell / buckets) !== Math.floor(lot.cell / buckets) || sold.lot.bucket !== sold.lot.cell % buckets || material.loans.some(x => x.id === lot.material))) return `${name} went with no sale there could be`;
      if (loan.primary) retainedBalances(c, loan);
      else {
        if (loan.listing.right === 'part' ? loan.listing.outside : !lot.whole) return `${name} is not what was sold`;
        if (loan.listing.right === 'part' && lot.owner === 'player' && !loan.follows && !loan.joined) return `${name} follows no file of the bank’s`;
        // A month in which nothing is paid: every rule of a title and its claims, and no change.
        serviceMatchedLoan(c.credit, loan, { id: loan.id, month: next, interest: 0, skim: 0, paying: false, movements: [] });
      }
    }
    const followed = followedProblem(rights, material.loans);
    if (followed) return followed;
    const standing = standingProblem(rights, material.loans);
    if (standing) return standing;
    const desks = new Map((s.entityBooks?.syndications ?? []).flatMap(d => (d.book.titles ?? []).map(t => [t.loan.id, t.loan] as const)));
    const led = readLedOpening(s, rights);
    if (led.length !== desks.size || led.some(({ loan }) => !same(loan, desks.get(loan.id)))) return 'a desk and the loan market do not agree on a loan the bank leads';
    openingLoanExposure(next, material, rights, { catalog: c, model });
    if (industry.matched && !Object.keys(positions).every(k => /^\d+$/.test(k))) return 'a bank’s titles are kept in no place there is';
    const { titledProperty: property } = industry;
    if (property && property.length !== model.count * propertySale(c.config).months) return 'the property the banks took on traded loans is not laid out as it should be';
    if (orders) {
      // A quarter's last trades leave its orders behind them, spent or expired: the next quarter reads none of them.
      if (orders.month !== next - 1) return `the other banks’ loan orders are of month ${orders.month}`;
      if (balances(c, model, orders.month, orders.plans).some(p => industry.closed[p.bank] !== -1 && Number(industry.closed[p.bank]) !== orders.month)) return 'a closed bank has loan orders in force';
      // Every bank that had them as the quarter began has them still, or has closed since.
      const { plans, made = 0 } = orders, from = orders.month - orders.month % MONTHS_PER_QUARTER;
      if (plans.length > made || made - plans.length > industry.closed.reduce((k, m) => k + (m >= from ? 1 : 0), 0)) return 'a bank’s loan orders are missing';
    }
    if (pairs || (rights.length && s.markets)) primaryCounties(c, model, markets, s, pairs)?.stand();
    // Who took over a closed bank is who its loans are owed to now (`currentBorrower`): each has its record, as far back as they are kept, and the markets agree on who has its offices.
    const { closed, failures } = industry, owner = s.markets?.owner, shut = closed.reduce((k, m) => k + (m === -1 ? 0 : 1), 0);
    if (failures.length !== Math.min(shut, c.config.resolution.historyKept) || new Set(failures.map(x => x.bank)).size !== failures.length ||
      failures.some(x => closed[x.bank] !== x.month || x.buyer === x.bank || (owner && owner[x.bank] !== (x.buyer < 0 ? x.bank : owner[x.buyer])))) return 'the records of the banks that failed do not agree with the banks that are closed';
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return `the loan market of the save does not hold together (${error.message})`;
  }
  return holdingProblem(c, matched, s);
}
