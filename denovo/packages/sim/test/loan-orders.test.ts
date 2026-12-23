import { bankConfig as q, DECISION_AREAS } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { openPeriod } from '../src/accounting/ledger';
import { createLoanBook } from '../src/bank/loan-book';
import { saleMarket } from '../src/bank/sales';
import { lockSyndications, recordPurchases } from '../src/businesses/syndications';
import { instId } from '../src/core/ids';
import { derivedRng, Rng } from '../src/core/rng';
import { assembleDecisions, diffDecisions, settleSettings } from '../src/game/decisions';
import { loanClearing, loanOfferTerms, lockLoanOrders, postLoanOffer, type PostedLoan } from '../src/game/loan-orders';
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

describe('the single monthly order, 4.10.1 and 9.26.15–20', () => {
  it.each(['manual', 'policy', 'delegated'] as const)('%s honors signed orders with no desk, a desk or suspension', (mode) => {
    const { post, auction, b } = shelf();
    const outcomes = ['none', 'effective', 'suspended'].map((standing) => {
      const s = start(standing === 'none' ? plain : withDesk);
      if (standing === 'suspended') need(s.businesses.cases[0]).status = 'suspended';
      const a = need(post(s)), other = need(post(s, b));
      sign(s, { style: 'chair' });
      sign(s, { modes: Object.fromEntries(DECISION_AREAS.map((area) => [area, mode])) });
      sign(s, { participationOrders: [look(a.id, 5000, 'none'), look(other.id, 7000)] });
      const signed = lock(s, [a, other]);
      expect(s.settings.participationOrders).toEqual([]);
      const result = auction(signed)();
      expect(result.purchases).toMatchObject({ bought: 12000, diligence: 600000, declined: 0 });
      s.changes.push(...result.changes);
      expect(s.changes.filter((x) => x.control === 'participation.bought')).toMatchObject([{ mode: 'manual', to: 'Maple' }, { mode: 'manual', to: 'Hazel' }]);
      if (standing !== 'none') {
        recordPurchases(s, result.purchases);
        const outside = standing === 'suspended' ? 'suspended' : 'Diligence';
        expect(desk(s).plan?.purchase).toMatchObject({ signed: [{ offer: a.id, amount: 5000, outside }, { offer: other.id, amount: 7000 }], bought: 12000 });
        expect(s.businesses.events.some((e) => e.month === month && e.message.includes('in force: ' + outside))).toBe(true);
        expect(s.businesses.events.some((e) => e.message.includes('Bought 12000 cents'))).toBe(true);
        const report = engine.businesses(s).digest.find((x) => x.control === 'business.syndications.1.purchases');
        expect(report).toMatchObject({ mode, to: expect.stringContaining('The player signed 2, of which ' + (standing === 'suspended' ? 2 : 1) + ' outside') });
      }
      return { changes: result.changes, paid: result.orders.map((x) => x.purchase?.fill), remaining: result.remaining.player };
    });
    expect(outcomes[0]).toEqual(outcomes[1]);
    expect(outcomes[0]).toEqual(outcomes[2]);
  });

  it.each(['handsOn', 'balanced', 'chair'] as const)('no signature via style %s, switching, a proposal, draft or rejected batch', (style) => {
    const s = start(withDesk), { post, auction } = shelf(), a = need(post(s));
    sign(s, { style });
    sign(s, { modes: { staffing: 'manual' } });
    sign(s, { modes: { staffing: 'delegated' } });
    const draft = structuredClone(s);
    sign(draft, { participationOrders: [look(a.id)] });
    expect(engine.submitDecisions(s, { participationOrders: [look(a.id), look(a.id)] }).ok).toBe(false);
    expect(engine.submitDecisions(s, { participationOrders: [look(a.id, a.amount + 1)] }).ok).toBe(false);
    expect(lockLoanOrders(c, s, [a], new Map())).toBeNull(); // prior decisions
    s.decisions = assemble(draft);
    expect(lockLoanOrders(c, s, [a], new Map())).toBeNull(); // unapplied
    const rng = inspect(), before = rng.state(), signed = lock(s, [a]);
    expect(desk(s).plan?.purchase?.proposed.some((x) => x.amount > 0)).toBe(true);
    expect(desk(s).plan?.purchase?.signed).toEqual([]);
    const result = auction(signed, rng)();
    expect(result.orders).toEqual([]);
    expect(result.purchases).toMatchObject({ bought: 0, diligence: 0, declined: 0 });
    expect(result.matches.flatMap((m) => m.fills).some((x) => x.buyer === 'player')).toBe(false);
    expect(rng.state()).toEqual(before);
  });

  it.each(['manual', 'policy', 'delegated'] as const)('%s sells only signed whole loans, parts and paying pools against prior bids', (mode) => {
    const { auction } = shelf();
    const s = start();
    expect(openPeriod(s.bank.ledger)).toBe(month);
    expect(s.decisions?.month).toBe(month - 1);
    // Isolate the stock offered at lock from the played bank's other C&I loans.
    // This test stops at clearing, before any settlement or further tick.
    s.bank.loans = createLoanBook(c);
    const { material, grid } = s.bank.loans;
    const product = c.loans.findIndex((x) => x.id === 'ci_term'), tier = 2;
    const cell = (product * grid.tiers + tier) * grid.buckets;
    grid.balance[cell] = 30000;
    grid.coupon[cell] = 0.1;
    grid.remTerm[cell] = 36;
    for (const id of [1, 2]) material.loans.push({ id, product, tier, made: 1, cohort: 0, borrower: 'Willow ' + id,
      lent: 10000, balance: 10000, share: 1, participated: 0, stage: -1, health: 0, cover: 1, rating: 2,
      reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0, debtService: 0,
      industry: 0, county: 0, lead: '' });
    sign(s, { modes: { materialLoans: mode, mortgageSales: mode }, loanActions: [{ loan: 1, action: 'sell' },
      { loan: 2, action: 'participate', share: 0.5 }], poolSales: [{ product: 'ci_term', kind: 'paying', share: 0.25 }] });
    const signed = lock(s, []);
    const listings = signed.lots.map((lot): LoanListing => ({ lot, month, grade: tier, outside: false, monthlyLoss: 0,
      right: lot.whole ? 'whole' : 'part', borrower: lot.material ? 'Willow ' + lot.material : 'Pool' }));
    expect(listings.map((x) => x.lot.principal)).toEqual([10000, 5000, 2500]);
    const result = auction(signed, null, { listings })();
    expect(result.matches.flatMap((x) => x.fills.map((f) => [f.buyer, f.principal]))).toEqual([[1, 2500], [1, 10000], [1, 5000]]);
    expect(s.settings.loanActions).toEqual([]);
    expect(s.settings.poolSales).toEqual([]);
    expect(auction(lock(s, []), null, { listings })().matches.every((x) => !x.fills.length)).toBe(true);
  });
});

describe('posted rights and hidden credit quality', () => {
  for (const book of ['ci', 'creOffice']) for (const right of ['whole', 'part'] as const) {
    it('buys the displayed ' + book + ' ' + right + ' at the posted price and net coupon', () => {
      const s = start(), { post, auction, a } = shelf(right, book);
      const posted = need(post(s));
      const terms = loanOfferTerms(c, model, posted);
      expect(terms).toMatchObject({ seller: 'Alder', product: need(c.loans[a.lot.product]).id, borrower: 'Maple',
        right, price: posted.price, share: right === 'whole' ? 1 : posted.amount / a.lot.principal,
        coupon: a.lot.coupon - (right === 'part' ? 0.0025 : 0), remaining: a.lot.remaining });
      expect(Object.keys(terms)).not.toContain('odds');
      expect(Object.keys(terms)).not.toContain('lemon');
      expect(Object.isFrozen(posted.file.listing.lot)).toBe(true);
      expect(post(s)).toBeNull();
      sign(s, { participationOrders: [look(terms.id)] });
      const signed = lock(s, [posted]), result = auction(signed, null)();
      const purchase = need(result.orders[0]?.purchase);
      expect(purchase.file.listing.right).toBe(right);
      expect(purchase.fill).toEqual({ buyer: 'player', price: terms.price, principal: 5000,
        consideration: Math.round(5000 * terms.price) });
      expect(purchase.product).toBe(right === 'whole' ? a.lot.product : posted.file.product);
      expect(purchase.health).toBeUndefined();
      expect(result.purchases.byProduct[purchase.product]).toBe(5000);
      expect(result.remaining.player?.cash).toBe(player.cash - 600000 - purchase.fill.consideration);
      expect(auction(signed, null, { room: result.remaining })().orders[0]?.look).toBeNull();
    });
  }

  it('refuses changed, absent, duplicate, stale and reassigned tickets, a different right or a changed balance without a draw', () => {
    const s = start(), { a, post, auction, market } = shelf();
    const published = need(post(s));
    sign(s, { participationOrders: [look(published.id)] });
    assemble(s);
    const rng = inspect(), before = rng.state();
    const bind = (tickets = [published]) => need(lockLoanOrders(c, s, tickets, new Map()));
    const idle = (x: ReturnType<ReturnType<typeof auction>>) => {
      expect(x.purchases).toMatchObject({ bought: 0, diligence: 0, declined: 0 });
      expect(x.orders[0]?.look ?? null).toBeNull();
      expect(x.changes).toEqual([]);
      expect(rng.state()).toEqual(before);
    };
    for (const prior of [[], [published, published], [{ ...published, price: published.price + 0.01 }]])
      idle(auction(bind(prior), rng)());
    for (const changed of [{ amount: published.amount + 1 }, { expires: month - 1 }, { spread: 1 }, { borrower: 'Other' },
      { lead: 'bank:2' }, { tier: a.lot.tier + 1 }, { price: 0.01 }, { listing: { ...a, right: 'whole' } }]) {
      s.programs.participations.offers = [{ ...published.file, ...changed }];
      idle(auction(bind(), rng)());
    }
    s.programs.participations.offers = [published.file];
    const signed = bind();
    for (const changed of [{ ...a, right: 'whole' as const }, { ...a, monthlyLoss: 0.0001 },
      { ...a, borrower: 'Other' }, { ...a, lot: { ...a.lot, remaining: 1 } }])
      idle(auction(signed, rng, { listings: [changed] })());
    idle(auction(signed, rng, { month: month + 1 })());
    market.claims.set(a.lot.cell, new Map([[a.lot.tier, 1e12]]));
    idle(auction(signed, rng)());
  });

  it('uses prior dealings with this lead only and the retained population after the selected review', () => {
    const { post, auction } = shelf();
    const run = (lead: string, diligence: string) => {
      const s = start();
      s.programs.participations.bought.push({ lead, count: 5 });
      const a = need(post(s, undefined, draw(PARTICIPATION_OFFERS, 0.03, 0.12)));
      sign(s, { participationOrders: [look(a.id, 5000, diligence)] });
      const rng = inspect(), expected = new Rng(rng.state());
      expected.uniform();
      const clear = auction(lock(s, [a]), rng), result = clear();
      const order = need(result.orders[0]);
      const odds = lead === 'bank:0' ? 0.03 : 0.12;
      expect(a.file).toMatchObject({ odds, lemon: odds === 0.12 });
      if (order.purchase) {
        const catches = diligence === 'standard' ? 0.5 : diligence === 'thorough' ? 0.85 : 0;
        const risk = Math.log(1 + odds * (1 - catches) / (1 - odds * catches) * (Math.exp(1.5) - 1));
        const sd = q.material.health.sd;
        const score = sd * expected.normal() - sd * sd / 2 + (a.file.lemon ? 1.5 : 0) - risk;
        expect(order.purchase.risk).toBeCloseTo(risk, 10);
        expect(order.purchase.health).toBeCloseTo(score, 10);
      }
      expect(rng.state()).toEqual(expected.state());
      expect(clear()).toEqual(result);
      expect(rng.state()).toEqual(expected.state());
      return result;
    };
    const unchecked = run('bank:2', 'none'), checked = run('bank:2', 'standard'), regular = run('bank:0', 'standard');
    expect(need(unchecked.orders[0]?.purchase).risk).toBeGreaterThan(need(checked.orders[0]?.purchase).risk);
    expect(need(regular.orders[0]?.purchase).risk).toBeLessThan(need(checked.orders[0]?.purchase).risk);
    const declined = run('bank:2', 'thorough');
    expect(declined.purchases).toMatchObject({ bought: 0, declined: 5000, diligence: 1800000 });
    expect(declined.matches[0]?.fills[0]?.buyer).toBe(1);
    expect(declined.changes).toMatchObject([{ mode: 'manual', control: 'participation.declined' }]);
  });
});

describe('funded looks, competition and partial fills', () => {
  it('item 17 charges a performed look before the last affordable cent and distinguishes an unfunded look', () => {
    const s = start(), { post, auction, market } = shelf(), a = need(post(s));
    sign(s, { participationOrders: [look(a.id)] });
    const signed = lock(s, [a]);
    const rng = inspect(), before = rng.state();
    const take = (cash: number) => auction(signed, rng, { room: { ...market.room, player: { ...player, cash } } })();
    const short = take(599999);
    expect(short.orders[0]).toMatchObject({ look: null, shortfall: { unfunded: 5000 }, purchase: null });
    expect(short.remaining.player?.cash).toBe(599999);
    expect(short.purchases.diligence).toBe(0);
    expect(rng.state()).toEqual(before);
    const zero = take(600000);
    expect(zero.orders[0]).toMatchObject({ look: { cost: 600000, declined: false }, purchase: null });
    expect(zero.purchases).toMatchObject({ diligence: 600000, unfunded: 5000 });
    expect(zero.remaining.player?.cash).toBe(0);
    const expected = new Rng(before);
    expected.uniform();
    expect(rng.state()).toEqual(expected.state());
    const budget = 601000, partial = take(budget);
    const affordable = Math.max(...Array.from({ length: 5001 }, (_, n) => n)
      .filter((n) => Math.round(n * a.price) + 600000 <= budget));
    expect(partial.purchases).toMatchObject({ diligence: 600000, bought: affordable, unfunded: 5000 - affordable });
    expect(partial.remaining.player?.cash).toBe(1000 - Math.round(affordable * a.price));
    expect(partial.matches[0]?.fills[0]?.principal).toBe(affordable);
  });

  it('keeps the expense of a displaced look and never draws twice on a replacement clear', () => {
    const s = start(), { post, a, b, auction, industry, market } = shelf();
    // Elm bids above both tickets but spends its entire quarterly C&I
    // allowance on the first. Only the second review is performed.
    industry.loanPosture[1] = -1;
    const first = need(post(s, a)), second = need(post(s, b));
    sign(s, { participationOrders: [look(first.id, 5000, 'none'), look(second.id)] });
    const rng = inspect(), clear = auction(lock(s, [first, second]), rng,
      { room: { ...market.room, player: { ...player, cash: 601000 } } });
    const initial = clear();
    expect(initial.orders[0]?.look).toBeNull();
    expect(initial.matches[0]?.fills).toMatchObject([{ buyer: 1, principal: a.lot.partial }]);
    expect(initial.orders[1]?.look).toMatchObject({ cost: 600000, declined: false });
    const replay = rng.state();
    expect(clear()).toEqual(initial);
    expect(rng.state()).toEqual(replay);
    const failed = new Set([instId(1)]);
    const revised = clear(failed);
    expect(revised.purchases.diligence).toBe(600000);
    expect(revised.orders[0]?.purchase?.fill).toEqual(initial.orders[1]?.purchase?.fill);
    expect(revised.orders[1]?.purchase).toBeNull();
    expect(revised.orders[1]?.look).toEqual(initial.orders[1]?.look);
    expect(revised.matches.flatMap((x) => x.fills).map((x) => x.buyer)).toEqual(['player']);
    const after = rng.state();
    expect(clear(failed)).toEqual(revised);
    const lost = clear(new Set([instId(1), 'player' as const]));
    expect(lost.purchases).toMatchObject({ bought: 0, diligence: 600000 });
    expect(lost.remaining.player?.cash).toBe(1000);
    expect(lost.orders.map((x) => x.look)).toEqual(revised.orders.map((x) => x.look));
    expect(lost.matches.flatMap((x) => x.fills)).toEqual([]);
    expect(lost.changes).toEqual([]);
    expect(rng.state()).toEqual(after);
  });

  it('shares borrower and lending limits by signature order despite tape permutations and preserves seller balances', () => {
    const s = start(), { post, a, b, auction, market } = shelf();
    const same = { ...b, borrower: a.borrower };
    market.listings[1] = same;
    const first = need(post(s, a)), second = need(post(s, same));
    sign(s, { participationOrders: [look(second.id), look(first.id)] });
    const signed = lock(s, [first, second]);
    const exposure = [{ buyer: 'player' as const, borrower: a.borrower, principal: 2000 }];
    const limit = fc.integer({ min: 0, max: 13000 });
    fc.assert(fc.property(limit, limit, (principal, perBorrower) => {
      const room = { ...market.room, player: { ...player, principal, perBorrower }, exposure };
      const actual = auction(signed, null, { room })();
      expect(auction(signed, null, { room: { ...room, plans: [...room.plans].reverse() },
        listings: [...market.listings].reverse() })()).toEqual(actual);
      const total = Math.min(principal, Math.max(0, perBorrower - 2000), 10000);
      expect(actual.purchases).toMatchObject({ bought: total, diligence: 1200000 });
      expect(actual.orders.map((x) => [x.order.offer, x.purchase?.fill.principal ?? 0])).toEqual([
        [second.id, Math.min(total, 5000)], [first.id, Math.max(total - 5000, 0)]]);
      expect(actual.remaining.player?.principal).toBe(principal - total);
      expect(actual.remaining.exposure?.find((x) => x.buyer === 'player')?.principal).toBe(2000 + total);
      let paid = 1200000;
      for (const m of actual.matches) {
        const sold = m.fills.reduce((sum, f) => sum + f.principal, 0);
        expect(m.unfilled + sold).toBe(m.listing.lot.partial);
        const seller = m.listing.lot.owner;
        expect(need(actual.remaining.plans.find((x) => x.bank === seller)).saleRoom + sold)
          .toBe(need(room.plans.find((x) => x.bank === seller)).saleRoom);
        for (const fill of m.fills) if (fill.buyer === 'player') paid += Math.round(fill.principal * fill.price);
      }
      expect(actual.remaining.player?.cash).toBe(player.cash - paid);
    }));
  });
});
