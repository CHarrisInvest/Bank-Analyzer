import { bankConfig as q, type SyndicationPolicy } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { createClosings } from '../src/bank/loan-book';
import { createMaterialBook, formLoans } from '../src/bank/material';
import { saleMarket } from '../src/bank/sales';
import { policyInForce } from '../src/businesses/syndications';
import { instId } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createBookConditions } from '../src/credit/conditions';
import { loanFormation, type FormationLock } from '../src/game/loan-formation';
import { clearLoanBids, type LoanListing } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE, openDesk } from './syndication-fixture';

const c = engine.catalog, month = 3;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const market = saleMarket(c, 0, 0);
const product = (id: string) => c.loans.findIndex(l => l.id === id);
const term = product('ci_term'), office = product(OFFICE), auto = product('auto_direct');
const row = (p: number) => p * c.tiers + 2;
// In cents. $10M capital × 15% legal × half hold = $750k retained.
// The first $2M borrower therefore needs exactly $1.25M of other money.
const legal = 150e6, retained = 75e6, placed = 125e6;
const player = { cash: retained, principal: retained, perBorrower: legal };
const policy: SyndicationPolicy = { mode: 'manual', hold: 0.5, fee: 0.005, lead: true };

function fixture() {
  const banks = ['Maple', 'Willow', 'Elm'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks }), industryCreditParts(q), true);
  const opening = createIndustryState(model, rates);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const ci = model.books.findIndex(x => x.id === 'ci');
  // Shift $100M of the first bank's mortgages into C&I for a real seller.
  for (const k of [ci, model.books.findIndex(x => x.id === 'mortgage')]) {
    const line = need(model.books[k]).line, old = Number(opening.sheet[line]);
    const next = old + (k === ci ? 100e6 : -100e6);
    opening.sheet[line] = next;
    const width = opening.loans.tiers * model.buckets;
    for (let i = k * width; i < (k + 1) * width; i++)
      opening.loans.balance[i] = Number(opening.loans.balance[i]) * (next / old);
  }
  const plans = quarterlyLoanMarket(c, model, opening, runs, month, 'game', 1);
  const plan = (id: number) => need(plans.find(x => x.bank === id));
  const room: FormationLock['room'] = { exposure: [], player, plans: [{ ...plan(1), cash: placed }] };

  function run(options: {
    mode?: FormationLock['mode']; limit?: FormationLock['room']; failed?: number[]; reason?: string; policy?: SyndicationPolicy;
    slots?: number; ceiling?: number; asked?: number; closed?: number; other?: number; second?: boolean;
    spare?: number; participate?: boolean; path?: 'legacy' | 'ordinary'; coupon?: number;
  } = {}) {
    const book = createMaterialBook(c.loans.length), closing = createClosings(c);
    const conditions = createBookConditions(c.credit);
    conditions.amplify[term] = 1.25;
    conditions.cycle[term] = 0.1;
    const add = (p: number, asked: number, closed: number) => {
      book.forming[p] = asked;
      book.pending[p] = asked - closed;
      closing.volume[row(p)] = closed;
      closing.coupon[row(p)] = options.coupon ?? 0.15;
      closing.amort[row(p)] = 57;
      closing.risk[row(p)] = 0.2;
      closing.severity[row(p)] = 0.8;
    };
    add(term, options.asked ?? 200e6, options.closed ?? retained);
    if (options.second) add(office, 125e6, retained);
    closing.volume[row(auto)] = options.other ?? 0;
    const desk: NonNullable<FormationLock['desk']> = { id: 7, plan: {
      month, policy: options.policy ?? policy, slots: options.slots ?? 2, room: options.ceiling ?? 6e9,
      expires: 12, reason: options.reason ?? '', legal, house: legal, led: [],
    } };
    const batch = loanFormation(c, model, opening, runs, { mode: options.mode ?? 'game', book, month, rates, market, desk, conditions,
      room: options.limit ?? room, failed: new Set(options.failed?.map(instId)) }, closing);
    const rng = derivedRng(42n, 'credit', 7, month);
    formLoans(c, book, closing, 1e9, { program: 0, houseLimitShare: 1, participate: options.participate ?? true },
      undefined, { counties: [1, 2], weights: [3, 4] }, options.spare ?? 0, month, rng, undefined, undefined,
      options.path === 'ordinary' ? undefined : batch.lead, options.path ? undefined : batch.funding);
    return { batch, desk, state: { book, closing, rng: rng.state(), next: rng.u32() } };
  }
  return { model, runs, opening, plan, room, run, ci };
}

describe('provisional formation before material booking', () => {
  it('uses the exact prospective file, the due pipeline and only the legacy stream', () => {
    const { run, opening, room } = fixture();
    const before = structuredClone({ opening, room });
    const { batch, state, desk } = run();
    expect(state).toEqual(run({ path: 'legacy' }).state);
    expect(run().state).toEqual(state);
    expect({ opening, room }).toEqual(before);
    expect(desk.plan.led).toEqual([{ loan: 1, asked: 200e6, retained, placed }]);
    expect(state.closing.volume[row(term)]).toBe(retained);
    const file = need(state.book.loans[0]);
    expect(file).toMatchObject({ id: 1, agent: 7, tier: 2, lent: retained, participated: placed, share: 0.375 });
    expect(batch.funded).toHaveLength(1);
    const { delivery } = need(batch.funded[0]);
    expect(delivery.match.listing).toMatchObject({ borrower: file.borrower, grade: file.rating,
      lot: { material: 1, agent: 7, principal: 200e6, partial: placed, coupon: 0.15, remaining: 57, tier: 2 } });
    const m = c.credit;
    const logit = Number(m.intercept[row(term)]) + 0.2 + Number(m.scale[term]) * 1.25 * 0.1 +
      Number(m.seasoning[term * m.buckets]);
    const survival = 1 - 1 / (1 + Math.exp(-logit));
    expect(delivery.match.listing.monthlyLoss).toBeCloseTo((1 - survival ** (1 / 12)) * 0.45 * 0.8, 13);
    expect(delivery.match.fills).toEqual([{ buyer: 1, principal: placed, price: 1, consideration: placed }]);
    expect(batch.remaining.player).toEqual({ cash: 0, principal: 0, perBorrower: legal });
    expect(batch.remaining.plans[0]?.cash).toBe(0);
    expect(batch.refusals).toEqual([]);
  });

  it('refuses a cent short on either book with no substituted overline, look, slot or draw', () => {
    const { room, run, opening, plan } = fixture();
    const twin = run({ path: 'ordinary', participate: false });
    for (const [limit, reason] of [
      [{ ...room, plans: [{ ...plan(1), cash: placed - 1 }] }, 'Funding'],
      [{ ...room, player: { ...player, cash: retained - 1 } }, 'Retention'],
      [{ ...room, player: { ...player, principal: retained - 1 } }, 'Retention'],
    ] as const) {
      const before = structuredClone({ opening, limit });
      const { batch, state, desk } = run({ limit });
      expect(state).toEqual(twin.state);
      expect(state.book.nextId).toBe(1);
      expect(desk.plan.led).toEqual([]);
      expect(batch.lead).toMatchObject({ room: 6e9, slots: 2 });
      expect(batch.funded).toEqual([]);
      expect(batch.refusals).toEqual([{ product: term, asked: 200e6, reason }]);
      expect(batch.remaining).toEqual(before.limit);
      expect({ opening, limit }).toEqual(before);
    }
    const low = run({ coupon: 0.01 });
    expect(low.batch.refusals[0]?.reason).toBe('Funding');
    expect(low.state).toEqual(run({ coupon: 0.01, path: 'ordinary', participate: false }).state);
  });

  it('requires a new ordinary approval within the house, cash and aggregate borrower limits', () => {
    const { room, run } = fixture();
    const limit = { ...room, plans: [], player: { ...player, cash: legal, principal: legal } };
    const input = { limit, asked: legal, spare: retained };
    const ordinary = run(input);
    expect(ordinary.state).toEqual(run({ ...input, path: 'ordinary' }).state);
    expect(ordinary.batch.funded).toEqual([]);
    expect(ordinary.batch.refusals[0]?.reason).toBe('Funding');
    const file = need(ordinary.state.book.loans[0]);
    expect(file.lent).toBe(legal);
    expect(file.agent).toBeUndefined();
    expect(ordinary.batch.remaining.player?.cash).toBe(0);
    expect(run({ ...input, asked: legal + 1 }).state.book.loans).toEqual([]);
    expect(run({ ...input, limit: { ...limit, player: { ...player, cash: legal } } }).state.book.loans).toEqual([]);
    const exposure = [{ buyer: 'player' as const, borrower: file.borrower, principal: 1 }];
    expect(run({ ...input, limit: { ...limit, exposure } }).state.book.loans).toEqual([]);
    exposure[0] = { buyer: 'player', borrower: file.borrower, principal: retained };
    expect(run({ limit: { ...room, exposure } }).batch.funded).toHaveLength(1);
    exposure[0] = { buyer: 'player', borrower: file.borrower, principal: retained + 1 };
    expect(run({ limit: { ...room, exposure } }).state.book.loans).toEqual([]);
  });

  it('reserves other closings and spends one monthly room across two actual files', () => {
    const { run, plan } = fixture();
    const funds = { cash: 150e6 + 100, principal: 150e6 + 100, perBorrower: legal };
    const limit = { exposure: [], player: funds, plans: [{ ...plan(1), cash: 175e6 }] };
    const input = { limit, second: true, other: 100, ceiling: 175e6 };
    const { batch, state } = run(input);
    expect(state).toEqual(run({ ...input, path: 'legacy' }).state);
    expect(batch.funded).toHaveLength(2);
    expect(batch.lead).toMatchObject({ slots: 0, room: 0 });
    expect(batch.remaining.player?.cash).toBe(0);
    expect(batch.remaining.batch?.spent).toEqual([{ bank: 1, cash: 175e6 }]);
    expect(batch.remaining.exposure).toHaveLength(4);
    const property = need(batch.funded[1]).delivery.match.listing;
    const m = c.credit, age = office * m.buckets;
    const adjustment = Number(m.shortfall[office]) * Math.max(-m.config.shortfallLimit,
      Math.min(m.config.shortfallLimit, Math.log(Number(m.ordinaryCover[age]))));
    const logit = Number(m.intercept[row(office)]) + 0.2 + adjustment + Number(m.seasoning[age]);
    const loss = Math.max(Number(m.floor[office]), 1 - Number(m.recovery[office])) * 0.8;
    expect(property.monthlyLoss).toBeCloseTo((1 - (1 + Math.exp(logit)) ** (-1 / 12)) * loss, 13);
    expect(state.book.loans.map(x => x.id)).toEqual([1, 2]);
    const short = run({ ...input, limit: { ...limit, player: { ...funds, cash: funds.cash - 1 } } });
    expect(short.batch.funded).toHaveLength(1);
    expect(short.batch.refusals[0]?.reason).toBe('Retention');
    expect(short.batch.remaining.player?.cash).toBe(retained - 1);
    expect(run({ ...input, slots: 1 }).batch.refusals[0]?.reason).toBe('Capacity');
    expect(run({ ...input, ceiling: 175e6 - 1 }).batch.refusals[0]?.reason).toBe('Panel');
  });

  it('keeps a paid signed purchase at its price when failed subscribers are replaced', () => {
    const { model, opening, runs, ci, plan, run } = fixture();
    const lot = need(industryLots(c, model, opening, plan(0), ci, month, new Map())[0]);
    const listing: LoanListing = { month, lot, right: 'part', borrower: 'Mill', monthlyLoss: 0, outside: false };
    const review = vi.fn(() => 'accept' as const);
    // $6,000 look + $10 face at 105 + $750,000 retained.
    const purchase = clearLoanBids(c, model, opening, runs, {
      month, rates, market, listings: [listing], claims: new Map(),
      signed: { month, review, purchases: [{ offer: 1, amount: 1000, diligence: 1 }],
        offers: [{ id: 1, listing, price: 1.05, amount: 1000, expires: month }] },
      room: { plans: [plan(0), { ...plan(1), principal: 500 }], player: { ...player, cash: retained + 601050, principal: retained + 1000 } },
    });
    expect(purchase.matches[0]?.fills[0]).toEqual({ buyer: 'player', principal: 1000, price: 1.05, consideration: 1050 });
    const { remaining } = purchase;
    const limit = { ...remaining, exposure: need(remaining.exposure), plans: [...remaining.plans, plan(2)] };
    const a = run({ limit, failed: [1] });
    expect(a.batch.funded[0]?.delivery.match.fills).toMatchObject([{ buyer: 2, principal: placed }]);
    expect(a.batch.remaining.player).toMatchObject({ cash: 0, principal: 0 });
    expect(a.batch.remaining.batch?.sold).toEqual([{ bank: 0, book: ci, principal: 1500 }]);
    const b = run({ limit, failed: [1, 2] });
    expect(b.batch.remaining).toEqual(limit);
    expect(b.batch.funded).toEqual([]);
    expect(review).toHaveBeenCalledTimes(1);
  });

  it('rejects a second opening balance for the same name, projections and unbounded policy inputs', () => {
    const { room, run } = fixture();
    const prior = { buyer: 'player' as const, borrower: 'Orchard', principal: 1 };
    expect(() => run({ limit: { ...room, exposure: [prior, prior] } })).toThrow('Invalid opening loan exposure');
    for (const mode of ['forecast', 'replay'] as const)
      expect(() => run({ mode })).toThrow('Formation requires stochastic play');
    for (const mode of ['policy', 'delegated'] as const)
      expect(() => run({ policy: { ...policy, mode, hold: 0.02 } })).toThrow('Expected the policy in force');
  });

  it('respects effective policy, agent skin and restricted ordinary lending', () => {
    const { room, run } = fixture();
    const s = openDesk();
    const at = (mode: SyndicationPolicy['mode']) => policyInForce(c, s, { ...policy, mode, hold: 0.02 });
    const input = { asked: 30e6, closed: 30e6 };
    const manual = run({ ...input, policy: at('manual') });
    expect(manual.batch.funded[0]).toMatchObject({ retained: 3e6, placed: 27e6 });
    expect(manual.state.book.loans[0]?.agent).toBe(7); // retained below material threshold
    const larger = run({ ...input, asked: 30e6 + 1, policy: at('manual'), spare: 1 });
    expect(larger.batch.refusals[0]?.reason).toBe('Lending limit');
    expect(larger.state.book.loans[0]?.agent).toBeUndefined();
    expect(run({ ...input, policy: at('policy') }).batch.funded[0]).toMatchObject({ retained: 15e6, placed: 15e6 });
    expect(run({ ...input, policy: at('delegated') }).batch.funded).toEqual([]);
    for (const reason of ['Capital', 'Funding interruption', 'suspended']) {
      const limit = { ...room, player: { ...player, principal: legal, cash: legal } };
      const result = run({ reason, limit, spare: retained });
      expect(result.batch.reason).toBe(reason);
      expect(result.batch.funded).toEqual([]);
      expect(result.state).toEqual(run({ limit, spare: retained, path: 'ordinary' }).state);
      expect(result.state.book.loans[0]).toMatchObject({ lent: legal, participated: 50e6 });
      expect(run({ reason, limit, spare: retained, participate: false }).state.book.loans).toEqual([]);
    }
  });
});
