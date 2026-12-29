import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { createClosings } from '../src/bank/loan-book';
import { createMaterialBook, formLoans, type MaterialLoan } from '../src/bank/material';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createBookConditions } from '../src/credit/conditions';
import { loanFormation } from '../src/game/loan-formation';
import { lockLoanMandates, openingLoanExposure, type LoanMandates } from '../src/game/loan-mandates';
import { loanClearing } from '../src/game/loan-orders';
import { serviceLedLoan } from '../src/industry/led-loans';
import { clearLoanBids, type LoanListing, type LoanMatch, type LoanReservations } from '../src/industry/loan-bids';
import { industryLots } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import { assumeMatchedLoan, issueMatchedLoans } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, indexRights } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE } from './syndication-fixture';

const c = engine.catalog, month = 3;
const term = c.loans.findIndex(x => x.id === 'ci_term'), office = c.loans.findIndex(x => x.id === OFFICE);
const banks = ['Maple', 'Elm', 'Pine'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const ci = model.books.findIndex(x => x.id === 'ci');
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const plan = (room: LoanReservations, bank: number) => need(room.plans.find(x => x.bank === bank));
const desk = { id: 7, month, slots: 4, room: 6e9, legal: 150e6, house: 150e6, hold: 0.5, expires: 12, reason: '' };

function fixture(loans: MaterialLoan[] = [], twoSellers = false) {
  const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
    curveMonths: [3, 360], curveYields: [0.04, 0.04] };
  const s = createIndustryState(model, rates);
  // A $100M shift produces $22.5M to sell from $300M C&I.
  for (const bank of twoSellers ? [0, 2] : [0]) for (const k of [ci, model.books.findIndex(x => x.id === 'mortgage')]) {
    const line = bank * model.sheet.count + need(model.books[k]).line, old = Number(s.sheet[line]);
    const next = old + (k === ci ? 100e6 : -100e6);
    s.sheet[line] = next;
    const width = s.loans.tiers * model.buckets;
    const start = (bank * model.books.length + k) * width;
    for (let i = start; i < start + width; i++) s.loans.balance[i] = Number(s.loans.balance[i]) * (next / old);
  }
  const player = { cash: 1e9, principal: 1e9, perBorrower: 150e6 };
  const input = { mode: 'game' as const, month, rates, market: saleMarket(c, 0, 0), player,
    conditions: createBookConditions(c.credit), material: { loans } };
  const open = (m: number, prior?: LoanMandates) =>
    need(lockLoanMandates(c, model, s, runs, { ...input, month: m, ...(prior && { prior }) }));
  const lock = open(month);
  const listing = (bank = 0): LoanListing => {
    const lot = need(industryLots(c, model, s, plan(lock.attempt().room, bank), ci, month, new Map())[0]);
    return { month, lot, right: 'part', borrower: 'Mill', monthlyLoss: 0, outside: false };
  };
  return { input, s, lock, open, listing };
}

function advance(id: number, balance: number): MaterialLoan {
  return { id, borrower: 'Mill', balance, lent: 40000, participated: 0, made: 2, product: term,
    tier: 2, industry: 0, county: 0, cohort: 0, stage: -1, health: 0, cover: 1, rating: 2, reviewed: 2,
    watch: false, secured: false, modified: false, exit: false, loanToValue: 0, debtService: 1, share: 1, lead: '' };
}

describe('one loan mandate through the quarter', () => {
  it('locks lagged facts, carries adjacent balances only and refreshes at exclusive expiry', () => {
    const { input, lock, open, s } = fixture();
    const first = lock.attempt();
    const expected = structuredClone(first);
    expect(plan(first.room, 1)).toMatchObject({ cash: 400e6, from: 3, expires: 6 });
    input.rates.curveYields.fill(0.25);
    input.conditions.amplify.fill(8);
    input.market = { ...input.market, stress: 2 };
    input.player.cash = 1;
    first.conditions.cycle.fill(9);
    first.room.plans.pop();
    expect(lock.attempt()).toEqual(expected);
    const prior = lock.close(expected.room);
    expect(Object.keys(prior)).toEqual(['month', 'plans']);
    expect(open(4).attempt().room.plans).toEqual([]);
    const next = open(4, { month, plans: [...prior.plans].reverse() });
    const second = next.attempt();
    expect(second.room.plans).toEqual(prior.plans);
    expect(second.rates.curveYields).toEqual([0.25, 0.25]);
    expect(second.conditions.amplify[term]).toBe(8);
    const fifth = open(5, next.close(second.room));
    expect(fifth.attempt().room.plans).toEqual(prior.plans);
    const fresh = open(6, fifth.close(fifth.attempt().room));
    expect(plan(fresh.attempt().room, 1)).toMatchObject({ cash: 200e6, from: 6, expires: 9 });
    expect(() => open(5, prior)).toThrow();
    expect(() => open(4, { month, plans: [...prior.plans, plan(prior, 0)] })).toThrow();
    expect(() => open(4, { month, plans: [{ ...plan(prior, 1), expires: 7 }] })).toThrow();
    for (const mode of ['forecast', 'replay'] as const) {
      for (const m of [3, 4]) expect(lockLoanMandates(c, model, s, runs, { ...input, month: m, mode, prior })).toBeNull();
    }
    s.closed[1] = 3;
    expect(open(4, prior).attempt().room.plans.map(x => x.bank)).toEqual([0, 2]);
  });

  it('closes C10 subscriptions, the quarterly CRE limit and B sales once over repeated attempts', () => {
    const { lock, open, s, listing, input } = fixture();
    const original = lock.attempt();
    input.conditions.cycle.fill(100);
    input.rates.curveYields.fill(1);
    const clear = loanClearing(c, model, s, runs, { ...original, listings: [listing()], claims: new Map() }, null, null);
    // Keep the signed-market tape separate from new formation. Neither
    // channel recycles sales. The second buyer replaces a failed first.
    const test = (buyer: number) => {
      const failed = new Set([instId(0), instId(buyer === 1 ? 2 : 1)]);
      const a = clear(failed);
      const fill = need(a.matches[0]?.fills[0]);
      expect(fill.buyer).toBe(buyer);
      expect(fill.principal).toBe(Math.min(listing().lot.partial, 250e6));
      expect(a.matches[0]?.unfilled).toBe(listing().lot.partial - fill.principal);
      const book = createMaterialBook(c.loans.length), closing = createClosings(c);
      const row = office * c.tiers + 2;
      book.forming[office] = 125e6;
      book.pending[office] = 50e6;
      closing.volume[row] = 75e6;
      closing.coupon[row] = 0.15;
      closing.amort[row] = 57;
      closing.risk[row] = 0.2;
      closing.severity[row] = 0.8;
      const policy = { mode: 'manual' as const, hold: 0.5, fee: 0.005, lead: true };
      const batch = loanFormation(c, model, s, runs, { ...lock.attempt(), book, failed,
        room: { ...a.remaining, exposure: need(a.remaining.exposure) },
        desk: { id: 7, plan: { ...desk, led: [], policy } } }, closing);
      formLoans(c, book, closing, 1e9, { program: 0, houseLimitShare: 1, participate: true }, undefined,
        { counties: [1, 2], weights: [3, 4] }, 0, month, derivedRng(42n, 'credit', 7, month),
        undefined, undefined, batch.lead, batch.funding);
      expect(batch.funded).toHaveLength(1);
      const result = lock.close(batch.remaining, { matches: a.matches, funded: batch.funded });
      const p = plan(original.room, buyer), after = plan(result, buyer);
      expect(after.cash).toBe(400e6 - Math.round(fill.principal * fill.price) - 50e6);
      expect(after.principal).toBe(p.principal - fill.principal - 50e6);
      expect(after.creRoom).toBe(p.creRoom - 50e6);
      expect(after.orders.find(o => o.book === ci)?.buy).toBe(250e6 - fill.principal);
      expect(after.orders.find(o => o.product === office)?.buy).toBe(62500000 - 50e6);
      expect(plan(result, 0).saleRoom).toBe(plan(original.room, 0).saleRoom - fill.principal);
      expect(plan(result, 0).orders.find(o => o.book === ci)?.sell).toBe(2250e6 - fill.principal);
      expect(open(4, result).attempt().room.plans).toEqual(result.plans);
      return result;
    };
    const a = test(1), replacement = test(2);
    expect(plan(replacement, 1)).toEqual(plan(original.room, 1));
    expect(test(1)).toEqual(a);
    expect(lock.attempt()).toEqual(original);
  });

  it('rejects stale, duplicated and fabricated debits and authority, even a cent', () => {
    const { lock, s, listing } = fixture();
    const original = lock.attempt();
    const clear = loanClearing(c, model, s, runs, { ...original, listings: [listing()], claims: new Map() }, null, null);
    const a = clear(), { remaining, matches } = a, batch = need(remaining.batch);
    expect(matches[0]?.fills.length).toBeGreaterThan(0);
    expect(lock.close(remaining, a).plans).toEqual(remaining.plans);
    expect(() => lock.close(remaining)).toThrow();
    expect(() => lock.close(remaining, { matches: [...matches, ...matches] })).toThrow();
    for (const key of ['cash', 'principal', 'saleRoom', 'creRoom', 'perBorrower'] as const) {
      const plans = remaining.plans.map(p => p.bank === 1 ? { ...p, [key]: p[key] + 1 } : p);
      expect(() => lock.close({ ...remaining, plans }, a)).toThrow();
    }
    for (const changed of [{ ...batch, month: month - 1 }, { ...batch, spent: [] }, { ...batch, sold: [] },
      { ...batch, used: [...batch.used, ...batch.used] }])
      expect(() => lock.close({ ...remaining, batch: changed }, a)).toThrow();
    const corrupt = structuredClone(remaining.plans);
    const p = need(corrupt[0]), order = need(p.orders[0]);
    p.orders.push(order);
    expect(() => lock.close({ ...remaining, plans: corrupt }, a)).toThrow();
    expect(() => lock.close({ ...remaining, exposure: [] }, a)).toThrow();
    s.enforcement[1] = 1;
    const none = clear(new Set([instId(2)]));
    expect(none.remaining.exposure).toEqual([]);
    expect(lock.close(none.remaining, none).plans).toEqual(original.room.plans);
  });
});

describe('known borrower principal', () => {
  it('ties two amortized retained files once, adds another advance, and combines assumed shares', () => {
    const loans = [advance(3, 9999), advance(4, 0)];
    const rights = [1, 2].map(id => {
      const lot = { owner: 'player' as const, product: term, material: id, agent: 7, cell: 2, bucket: 0, tier: 2,
        coupon: 0.12, remaining: 60, principal: 100000, whole: false, partial: 60000 };
      const match: LoanMatch = { listing: { lot, month, borrower: 'Mill', right: 'part', monthlyLoss: 0, outside: false },
        fills: [20000, 40000].map((principal, i) => ({ buyer: instId(i), principal, price: 1, consideration: principal })), unfilled: 0 };
      const close = { loan: id, balance: 40000, paying: true, rate: 0.12 };
      const primary = { close, servicingFee: 0.0025, agentFee: 0.005 };
      const issued = issueMatchedLoans(month, [{ match, stock: 100000, remaining: 60, primary }]);
      const assumed = assumeMatchedLoan(need(issued[0]?.loans[0]), instId(0), instId(1));
      const { loan } = serviceLedLoan(c.credit, assumed, { id: assumed.id, month: 4, begin: close,
        close: { ...close, balance: 20000 }, events: [], servicingFee: 0.0025 });
      loans.push({ ...advance(id, 20000), agent: 7, participated: 60000, made: month, share: 0.4 });
      return { book: ci, loan };
    });
    const expected = [{ buyer: 1, borrower: 'Mill', principal: 60000 }, { buyer: 'player', borrower: 'Mill', principal: 49999 }];
    expect(openingLoanExposure(5, { loans }, rights)).toEqual(expected);
    expect(openingLoanExposure(5, { loans: [...loans].reverse() }, [...rights].reverse())).toEqual(expected);
    expect(() => openingLoanExposure(5, { loans }, rights.concat(rights))).toThrow();
    expect(() => openingLoanExposure(5, { loans: loans.slice(0, 3) }, rights)).toThrow();
    const { s, open, lock, input } = fixture();
    const fourth = open(4, lock.close(lock.attempt().room));
    const prior = fourth.close(fourth.attempt().room);
    const positions = indexRights(model, s, rights);
    const row = need(positions[model.books.length + ci]);
    const at = model.sheet.count + need(model.books[ci]).line;
    row.ordinary = Number(s.sheet[at]);
    s.sheet[at] = row.ordinary + row.face / 100;
    s.matched = { rights, positions };
    const next = (more: number) => {
      const material = { loans: [...loans, advance(5, 1 + more)] };
      const attempt = need(lockLoanMandates(c, model, s, runs, { ...input, month: 5, prior, material })).attempt();
      return subscribeLoan(c, model, s, runs, { ...attempt, fee: 0.005, book: { nextId: 6 },
        desk: { ...desk, month: 5, legal: 100000, house: 100000 },
        loan: { id: 6, made: 5, borrower: 'Mill', asked: 100000, product: term, tier: 2,
          health: 0, coupon: 0.15, remaining: 60, monthlyLoss: 0 } });
    };
    expect(next(0)).toMatchObject({ funded: true, retained: 50000 });
    expect(next(1)).toMatchObject({ funded: false, reason: 'Retention' });
  });

  it('reserves the last cent across related signatures and retains the paid looks on replacement', () => {
    const files = [advance(7, 39999)];
    const { lock, listing, s } = fixture(files, true);
    files.length = 0; // Later disposal must not free room at this lock.
    const listings = [listing(), listing(2)];
    const review = vi.fn(() => 'accept' as const);
    const first = lock.attempt();
    const signed = { month, review, offers: listings.map((x, i) => ({
      id: i + 1, amount: 1000, listing: x, price: 1.05, expires: month })),
      purchases: listings.map((_, i) => ({ offer: i + 1, amount: 1000, diligence: 1 })) };
    const room = { ...first.room, player: { ...first.room.player, perBorrower: 41000 } };
    const request = { ...first, room, listings, signed, claims: new Map() };
    const a = clearLoanBids(c, model, s, runs, request);
    const looks = a.matches.map(m => need(m.look));
    expect(a.matches.map(m => m.fills.find(f => f.buyer === 'player')?.principal)).toEqual([1000, 1]);
    expect(review).toHaveBeenCalledTimes(2);
    const retry = clearLoanBids(c, model, s, runs, { ...request, signed: { ...signed, completed: looks },
      failed: new Set([instId(1), instId(2)]) });
    expect(review).toHaveBeenCalledTimes(2);
    const next = lock.close(retry.remaining, retry);
    expect(plan(next, 0).saleRoom).toBe(plan(first.room, 0).saleRoom - 1000);
    expect(plan(next, 2).saleRoom).toBe(plan(first.room, 2).saleRoom - 1);
    expect(retry.remaining.player?.cash).toBe(1e9 - 1200000 - 1050 - 1);
    expect(retry.remaining.exposure).toEqual([{ buyer: 'player', borrower: 'Mill', principal: 41000 }]);
    const issued = issueMatchedLoans(month, retry.matches.map(match =>
      ({ match, stock: match.listing.lot.principal, remaining: match.listing.lot.remaining })));
    const rights = issued.flatMap(x => x.loans.map(loan => ({ loan, book: ci })));
    const later = openingLoanExposure(4, { loans: files }, rights);
    expect(later.find(x => x.buyer === 'player')).toEqual({ buyer: 'player', borrower: 'Mill', principal: 1001 });
  });
});
