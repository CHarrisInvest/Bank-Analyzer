import { bankConfig as q, DECISION_AREAS } from '@denovo/config';
import { cashBalance } from '../src/bank/bank';
import { NO_CYCLE } from '../src/bank/cycle';
import { settlePlayerPurchases } from '../src/bank/matched-book';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createBookConditions } from '../src/credit/conditions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lockLoanMandates } from '../src/game/loan-mandates';
import { beginLoanPurchases } from '../src/game/loan-purchases';
import { prepareSettlement } from '../src/industry/matched-book';
import { createIndustryMonth } from '../src/industry/month';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod, OPENING_PERIOD } from '../src/accounting/ledger';
import { createClosings } from '../src/bank/loan-book';
import { saleMarket } from '../src/bank/sales';
import { lockSyndications, invalidPurchases } from '../src/businesses/syndications';
import { measureCapital } from '../src/bank/capital';
import { derivedRng, Rng } from '../src/core/rng';
import { assembleDecisions, diffDecisions, settleSettings } from '../src/game/decisions';
import { loanClearing, lockLoanOrders, postLoanOffer, type ClearedLoans, type PostedLoan } from '../src/game/loan-orders';
import { PARTICIPATION_BUYS, PARTICIPATION_OFFERS } from '../src/game/month/parts';
import type { GameState } from '../src/game/state';
import type { LoanAuction, LoanListing } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { desk, engine, need, openDesk, play, sign } from './syndication-fixture';

const c = engine.catalog;
const withDesk = openDesk(), month = withDesk.meta.monthIndex;
const plain = engine.newGame(setup);
play(plain, month);
const start = (source = plain) => {
  const s = structuredClone(source);
  s.programs.participations.offers = [];
  return s;
};
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const banks = ['Alder', 'Elm', 'Ash'].map((name) => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const player = { cash: 10_000_000, principal: 5_000_000, perBorrower: 5_000_000 };
const look = (id: number, amount = 5000, diligence = 'standard') => ({ offer: id, amount, diligence });

// Choose reproducible real stream states whose first uniforms distinguish
// a seller's 3% and 12% populations, or the two funded review levels.
function draw(entity: number, low: number, high: number) {
  for (let seed = 0n; seed < 1000n; seed++) {
    const r = derivedRng(seed, 'credit', entity, month), u = new Rng(r.state()).uniform();
    if (u >= low && u < high) return r;
  }
  throw Error('No fixture draw');
}
const sound = () => draw(PARTICIPATION_OFFERS, 0.12, 1);
const inspect = () => draw(PARTICIPATION_BUYS, 0.5, 0.85);

/** Two banks shift $20M from mortgages. C&I at $220M gives $2.5M
 * to sell per bank. Elm, at $200M, buys $2.5M. All orders and slices
 * come from the real review and prior-close balances. */
function shelf(right: LoanListing['right'] = 'part', book = 'ci') {
  const industry = createIndustryState(model, rates);
  const target = model.books.findIndex((x) => x.id === book);
  for (const b of [0, 2]) for (const name of [book, 'mortgage']) {
    const k = model.books.findIndex((x) => x.id === name);
    const at = b * model.sheet.count + need(model.books[k]).line;
    const prior = Number(industry.sheet[at]);
    const current = prior + (name === book ? 20e6 : -20e6);
    industry.sheet[at] = current;
    const width = model.buckets * industry.loans.tiers;
    const from = (b * model.books.length + k) * width;
    for (let i = from; i < from + width; i++) industry.loans.balance[i] = Number(industry.loans.balance[i]) * (current / prior);
  }
  expect(industryFailures(model, industry)).toEqual([]);
  const plans = quarterlyLoanMarket(c, model, industry, runs, month - month % 3, 'game', 1);
  const claims = new Map<number, Map<number, number>>();
  const offer = (bank: number, borrower: string): LoanListing => {
    const plan = need(plans.find((p) => p.bank === bank));
    const lot = need(industryLots(c, model, industry, plan, target, month, claims)[0]);
    return { month, lot, borrower, right, monthlyLoss: 0, outside: false };
  };
  const a = offer(0, 'Maple'), b = offer(2, 'Hazel');
  const market = { rates, month, market: saleMarket(c, 0, 0), room: { player, plans }, listings: [a, b], claims };
  const post = (s: GameState, x = a, rng = sound()) => postLoanOffer(c, model, industry, runs, s.programs, market, x,
    { kind: book === 'ci' ? 1 : 2, industry: book === 'ci' ? 0 : -1,
      amount: x.right === 'part' ? Math.floor(x.lot.principal / 2) : x.lot.principal }, rng);
  const auction = (lock: ReturnType<typeof lockLoanOrders>, rng: Rng | null = inspect(), patch: Partial<LoanAuction> = {}) =>
    loanClearing(c, model, industry, runs, { ...market, ...patch }, lock, rng);
  return { market, a, b, industry, post, auction };
}

// The exact order in game/month/decide.ts, with the new step between
// assigning decisions and consuming their one-month queues.
function assemble(s: GameState) {
  const next = assembleDecisions(c, s.settings, s.rates, s.meta.monthIndex, null, s.automation);
  s.changes = diffDecisions(c, s.decisions, next);
  s.decisions = next;
  return next;
}
function lock(s: GameState, prior: PostedLoan[]) {
  const next = assemble(s);
  const signed = need(lockLoanOrders(c, s, prior, new Map()));
  settleSettings(s.settings, next);
  if (s.entityBooks?.syndications) lockSyndications(c, s);
  return signed;
}

// Same-date industry settlement on unaged stock. The retry case below
// separately runs a month, discarding the tentative seller and buyer.
function issue(s: GameState, panel: ReturnType<typeof shelf>, bids: ClearedLoans) {
  const deliveries = bids.matches.filter(m => m.fills.length).map(match =>
    ({ match, remaining: match.listing.lot.remaining, stock: match.listing.lot.principal + 1 }));
  const industry = panel.industry;
  industry.creditMonths = month + 1;
  const result = prepareSettlement(model, industry, { catalog: c, month, deliveries, receipts: [], claims: panel.market.claims },
    industry.loans.fresh, () => 40e6);
  industry.matched = result.matched;
  s.industry = industry;
  return result;
}

const journal = (s: GameState) => s.bank.ledger.journal.filter(j => j.period === month && j.source === 'loans.diligence');

describe('item 17, paying for an actual review', () => {
  it.each([0, 599999, 600000, 601000])('reconciles %i cents through the buyer journal', cash => {
    const panel = shelf(), s = start(withDesk), a = need(panel.post(s));
    sign(s, { participationOrders: [look(a.id)] });
    const bids = panel.auction(lock(s, [a]), inspect(), { room: { ...panel.market.room, player: { ...player, cash } } })();
    const before = cashBalance(c, s.bank), grid = s.bank.loans.grid.balance.slice();
    const work = beginLoanPurchases(c, s, bids);
    const cost = cash >= 600000 ? 600000 : 0;
    const principal = cost ? Math.max(...Array.from({ length: 5001 }, (_, i) => i)
      .filter(n => Math.round(n * a.price) + cost <= cash)) : 0;
    const paid = Math.round(principal * a.price);
    expect(work.realSpend).toBe(paid);
    expect(work.purchases).toMatchObject({ bought: principal, diligence: cost, unfunded: 5000 - principal });
    expect(cashBalance(c, s.bank)).toBe(before - cost);
    expect(journal(s).map(j => j.lines.map(l => l.amount))).toEqual(cost ? [[600000, -600000]] : []);
    const result = issue(s, panel, bids);
    const rows = work.settle(result);
    const plan = need(desk(s).plan);
    expect(rows[0]).toMatchObject({ principal, consideration: paid, look: cost ? { cost, declined: false } : null });
    expect(invalidPurchases(c, plan)).toBe(false);
    expect(JSON.stringify([plan.quoted, rows])).not.toMatch(/lemon|odds|health|monthlyLoss/);
    expect(() => work.settle(result)).toThrow();
    expect(() => beginLoanPurchases(c, s, bids)).toThrow();
    const reviews = rows.flatMap(x => x.title ? [{ id: x.title, acl: 0, pastDue: false }] : []);
    settlePlayerPurchases(c, s.bank, [], result, reviews);
    expect(cashBalance(c, s.bank)).toBe(before - cost - paid);
    expect(s.bank.loans.grid.balance).toEqual(grid);
    expect(s.bank.loans.sales.month.bought[a.file.product]).toBe(principal);
    expect(s.programs.participations.bought).toEqual(principal ? [{ lead: 'bank:0', count: 1 }] : []);
    expect(s.programs.participations.offers.length).toBe(principal ? 0 : 1);
    const corrupt = structuredClone(plan);
    delete need(corrupt.purchase).outcomes;
    expect(invalidPurchases(c, corrupt)).toBe(true);
    const changed = structuredClone(plan);
    need(changed.purchase?.outcomes?.[0]).look = cost ? null : { cost: 600000, declined: false };
    expect(invalidPurchases(c, changed)).toBe(true);
  });

  it.each(['manual', 'policy', 'delegated'] as const)('%s keeps the signed order across standings and outside purchases', mode => {
    for (const standing of ['none', 'effective', 'suspended']) {
      const panel = shelf('whole'), s = start(standing === 'none' ? plain : withDesk);
      if (standing === 'suspended') need(s.businesses.cases[0]).status = 'suspended';
      const a = need(panel.post(s)), b = need(panel.post(s, panel.b));
      const { kind, tier, industry, product, amount, share, spread, expires, odds, lemon } = a.file;
      const book = s.programs.participations;
      const outside = { kind, tier, industry, product, amount, share, spread, expires, odds, lemon, id: book.nextId++, lead: 'largest:1', borrower: 'Hill' };
      book.offers.push(outside);
      sign(s, { modes: Object.fromEntries(DECISION_AREAS.map(area => [area, mode])) });
      sign(s, { participationOrders: [look(b.id, 7000, 'none'), look(outside.id), look(a.id)] });
      const bids = panel.auction(lock(s, [a, b]))();
      const closing = createClosings(c);
      const work = beginLoanPurchases(c, s, bids, { closing, spare: 3000 });
      expect(work.purchases).toMatchObject({ bought: 15000, diligence: 1200000, unfunded: 2000 });
      expect(work.spare).toBe(0);
      expect(closing.volume.reduce((n, x) => n + x, 0)).toBe(3000);
      const result = issue(s, panel, bids);
      const rows = work.settle(result);
      expect(rows.map(y => [y.offer, y.right, y.principal, y.look?.cost])).toEqual([
        [b.id, 'whole', 7000, 0], [outside.id, 'outside', 3000, 600000], [a.id, 'whole', 5000, 600000]]);
      expect(work.consideration).toBe(Math.round(b.price * 7000) + 3000 + Math.round(a.price * 5000));
      expect(book.offers).toEqual([]);
      expect(book.bought.map(x => x.count)).toEqual([1, 1, 1]);
      expect(journal(s)).toHaveLength(1);
      expect(s.changes.filter(x => x.control === 'participation.bought').map(x => x.to)).toEqual(['Hazel', 'Hill', 'Maple']);
      if (standing !== 'none') {
        const plan = need(desk(s).plan);
        expect(invalidPurchases(c, plan)).toBe(false);
        need(plan.purchase?.outcomes).reverse();
        expect(invalidPurchases(c, plan)).toBe(true);
      }
    }
  });

  it('retains a paid decline and skips the missing offer', () => {
    const panel = shelf(), s = start(withDesk);
    const a = need(panel.post(s, panel.a, draw(PARTICIPATION_OFFERS, 0, 0.12)));
    const b = need(panel.post(s, panel.b));
    sign(s, { participationOrders: [look(a.id, 5000, 'thorough'), look(b.id)] });
    s.programs.participations.offers.pop();
    const bids = panel.auction(lock(s, [a, b]))();
    const work = beginLoanPurchases(c, s, bids);
    expect(work.settle(issue(s, panel, bids))).toMatchObject([
      { look: { cost: 1800000, declined: true }, principal: 0 }, { right: 'absent', look: null }]);
    expect(s.programs.participations.month).toEqual({ diligence: 1800000, declined: 5000 });
    expect(s.programs.participations.offers).toEqual([]);
    expect(s.alerts.filter(x => x.kind === 'participationDeclined')).toHaveLength(1);
  });

  it('refuses superseded or altered orders and dropped or changed titles', () => {
    const panel = shelf(), s = start(withDesk), a = need(panel.post(s));
    sign(s, { participationOrders: [look(a.id)] });
    const clear = panel.auction(lock(s, [a]));
    const stale = clear(), changed = clear();
    expect(() => beginLoanPurchases(c, s, stale)).toThrow();
    changed.purchases.bought++;
    expect(() => beginLoanPurchases(c, s, changed)).toThrow();
    expect(journal(s)).toEqual([]);
    const bids = clear(), work = beginLoanPurchases(c, s, bids);
    const result = issue(s, panel, bids);
    expect(() => work.settle({ ...result, issued: [] })).toThrow();
    const altered = structuredClone(result);
    need(altered.issued[0]).cash++;
    expect(() => work.settle(altered)).toThrow();
    expect(s.programs.participations.bought).toEqual([]);
    expect(work.settle(result)[0]?.principal).toBe(5000);
  });
});

it('replays the C15 month on a seller refusal with one charged look, no final purchase or dealing', () => {
  const calendar = createCalendar('2026-07-01');
  const regular = createTickRunner<GameState, typeof q>({ config: q, calendar, steps: {}, checkInvariants: true });
  const state = engine.newGame({ ...setup, rates });
  measureCapital(c, state.bank, OPENING_PERIOD, { monthsIntoQuarter: 1, monthsOpen: 0 });
  const { industry, market: { claims, market } } = shelf();
  state.industry = industry;
  const panel = createIndustryMonth(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const mandates = need(lockLoanMandates(c, model, industry, need(panel.runs), {
    month: 0, mode: 'game', rates, market, conditions: createBookConditions(c.credit),
    material: state.bank.loans.material, player: { ...player, cash: 601000 },
  }));
  const { room } = mandates.attempt();
  const plan = need(room.plans.find(x => x.bank === 0));
  const lot = need(industryLots(c, model, industry, plan, model.books.findIndex(x => x.id === 'ci'), 0, claims)[0]);
  const listing: LoanListing = { month: 0, right: 'part', borrower: 'Mill', monthlyLoss: 0, outside: false, lot };
  const ticket = need(postLoanOffer(c, model, industry, runs, state.programs,
    { month: 0, rates, market, room, claims, listings: [listing] }, listing, { kind: 1, amount: 5000, industry: 0 }, sound()));
  sign(state, { participationOrders: [look(ticket.id)] });
  const before = cashBalance(c, state.bank), fills: number[] = [];
  advanceLoanMonth(state, regular, { catalog: c, model, runs: need(panel.runs), build(attempt) {
    let bids: ReturnType<LoanAttempt['clear']>;
    let purchases: ReturnType<typeof beginLoanPurchases>;
    return { calendar, config: q, checkInvariants: true,
      invariants: [{ id: 'industry', check: s => industryFailures(model, need(s.industry)) }],
      steps: {
        lockDecisions: [(s, ctx) => {
          panel.decide(need(s.industry), rates);
          const d = assemble(s);
          attempt.lock(ctx, () => ({ mandates, signed: lockLoanOrders(c, s, [ticket], new Map()), listings: [listing], claims }));
          settleSettings(s.settings, d);
        }],
        clearing: [(_s, ctx) => { bids = attempt.clear(ctx); }],
        originations: [(s, ctx) => {
          attempt.open(ctx, panel, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
            loanOriginations: new Float64Array(model.count * model.books.length) });
          purchases = beginLoanPurchases(c, s, bids);
          mandates.close(bids.remaining, { matches: bids.matches, looks: purchases.looks });
          fills.push(purchases.purchases.bought);
        }],
        opex: [(_s, ctx) => { attempt.accrue(ctx); }],
        corporate: [(_s, ctx) => {
          const match = bids.matches[0];
          if (match) attempt.withdraw(ctx, match, 'pledge');
          purchases.settle(attempt.fund(ctx, { catalog: c, month: 0, claims, receipts: [], deliveries: [] }));
          attempt.close(ctx);
        }],
        postingAndCapital: [s => { closePeriod(c.chart, s.bank.ledger); }],
      } };
  } });
  const face = Math.max(...Array.from({ length: 5001 }, (_, i) => i).filter(n => Math.round(n * ticket.price) <= 1000));
  expect(fills).toEqual([face, 0]);
  expect(state.bank.ledger.journal.filter(j => j.source === 'loans.diligence')).toHaveLength(1);
  expect(cashBalance(c, state.bank)).toBe(before - 600000);
  expect(state.programs.participations.bought).toEqual([]);
  expect(state.changes.filter(x => x.control === 'participation.bought')).toEqual([]);
});
