import { bankConfig as q } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createPlayerBank } from '../src/bank/bank';
import { playerLots } from '../src/bank/loan-inventory';
import { instId } from '../src/core/ids';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures, type FailedBank } from '../src/industry/state';
import { canTrade, concentrationOrder, industryLots, marketBook, quarterlyLoanMarket, successor } from '../src/industry/loan-market';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, ask, play, sign, desk, openDesk, need } from './syndication-fixture';

const c = engine.catalog, M = 1e6;
const product = (id: string) => c.loans.findIndex((p) => p.id === id);
function market(pooled = true, banks = FIXTURE_BANKS) {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture({ banks }), industryCreditParts(q), pooled);
  const s = createIndustryState(model, { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
    curveMonths: [3, 360], curveYields: [0.04, 0.05] });
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const ci = model.books.findIndex((x) => x.id === 'ci');
  const plan = (month = 0, stress = 1) => quarterlyLoanMarket(c, model, s, runs, month, 'game', stress);
  function rotate() {
    // Move $100M from mortgages to business loans, holding total loans at $650M.
    const per = s.loans.tiers * s.loans.buckets;
    for (const [name, held, scale] of [['mortgage', 200, 2 / 3], ['ci', 300, 1.5]] as const) {
      const k = model.books.findIndex((x) => x.id === name);
      s.sheet[need(model.books[k]).line] = held * M;
      for (let i = k * per; i < (k + 1) * per; i++) s.loans.balance[i] = Number(s.loans.balance[i]) * scale;
    }
    expect(industryFailures(model, s)).toEqual([]);
    return need(plan(3).find((x) => x.bank === 0));
  }
  return { model, s, ci, runs, plan, rotate };
}

describe('quarterly mandate on last close, in cents', () => {
  it('has no order at the limit, no appetite on an absent filing, and takes one quarter of either gap', () => {
    expect(concentrationOrder(q.loanMarket, 0, 1000, 0)).toEqual({ limit: 0, buy: 0, sell: 0 });
    for (const diff of [-100, 0, 100]) {
      expect(concentrationOrder(q.loanMarket, 0.5, 2000, 1050 + diff)).toEqual({
        limit: 1050, buy: Math.max(0, -diff * 25), sell: Math.max(0, diff * 25),
      });
    }
    expect(() => concentrationOrder(q.loanMarket, 1, 10, 11)).toThrow();
  });
  it('never crosses the target or places a second order on the same book', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 1000000 }), fc.integer({ min: 0, max: 1000000 }), (held, target) => {
      const { buy, sell } = concentrationOrder(q.loanMarket, target / 1e6, 1e6, held);
      const gap = Math.min(100000000, 105 * target) - held * 100;
      expect(Math.min(buy, sell)).toBe(0);
      expect(Math.abs((buy - sell) * 4 - gap)).toBeLessThanOrEqual(4);
    }));
  });
  it('reviews in July and October only, without borrowing, drawing, publishing other books or changing the banks', () => {
    const { model, runs, s, plan } = market();
    const snapshot = structuredClone(s);
    const july = plan();
    const first = need(july.find((x) => x.bank === 0));
    expect(first).toMatchObject({ cash: 400 * M, from: 0, expires: 3 });
    expect(july.map((x) => x.bank)).toEqual(july.map((x) => x.bank).sort((a, b) => a - b));
    expect(july.some((x) => x.bank === 3)).toBe(false);
    expect(plan(0, 2).find((x) => x.bank === 0)?.cash).toBe(200 * M);
    expect(plan(1)).toEqual([]);
    expect(plan(2)).toEqual([]);
    expect(plan(3)[0]).toEqual({ ...first, from: 3, expires: 6 });
    for (const mode of ['replay', 'forecast'] as const) expect(quarterlyLoanMarket(c, model, s, runs, 0, mode, 1)).toEqual([]);
    expect(plan()).toEqual(july);
    expect(s).toEqual(snapshot);
  });
  it.each(['closed', 'marketed', 'emergency', 'runMonths', 'enforcement'] as const)('passes over a bank marked %s', (field) => {
    const { s, plan } = market();
    s[field][0] = 1;
    expect(plan().some((x) => x.bank === 0)).toBe(false);
  });
  it('has no unfunded buying, or exposure on zero or negative capital', () => {
    const { model, runs, s, plan } = market();
    s.sheet[model.sheet.cash] = 0;
    expect(plan().find((x) => x.bank === 0)?.orders.some((x) => x.buy) ?? false).toBe(false);
    const at = model.sheet.retainedEarnings;
    s.sheet[at] = Number(s.sheet[at]) - runs.capital.measure(s, 0).totalCapital;
    for (const capital of [0, -1]) {
      s.sheet[at] = Number(s.sheet[at]) + capital;
      expect(runs.capital.measure(s, 0).totalCapital).toBeCloseTo(capital, 6);
      expect(plan().some((x) => x.bank === 0)).toBe(false);
    }
  });
});

describe('well-capitalized purchase headroom', () => {
  // With $68M of other assets this bank has $600M of weighted assets
  // ($500M loans, $22M cash and securities, $78M premises and other).
  function buyer(values: Record<string, number>) {
    const first = need(FIXTURE_BANKS[0]);
    const { runs, s, plan } = market(true, [{ ...first, values: { ...first.values, otherAssets: 68 * M,
      capCet1: 45 * M, capTier1: 51 * M, capTotal: 65 * M, ...values } }]);
    const cap = runs.capital.measure(s, 0);
    expect(cap.riskWeightedAssets).toBe(600 * M);
    const orders = plan()[0];
    return { category: cap.category, principal: orders?.principal ?? 0, buying: orders?.orders.some((x) => x.buy > 0) ?? false };
  }
  it.each([
    ['capCet1', 39 * M, 13],
    ['capTier1', 48 * M, 16],
    ['capTotal', 60 * M, 20],
  ] as const)('uses the binding %s test even at the last dollar of risk capacity', (field, at, step) => {
    expect(buyer({ [field]: at - 1 })).toEqual({ category: 'adequatelyCapitalized', principal: 0, buying: false });
    expect(buyer({ [field]: at })).toEqual({ category: 'wellCapitalized', principal: 0, buying: false });
    // An extra $13 at 6.5%, $16 at 8% or $20 at 10% supports exactly $200 more.
    expect(buyer({ [field]: at + step })).toEqual({ category: 'wellCapitalized', principal: 20000, buying: true });
  });
  it('requires leverage of at least 5% even with risk-based room', () => {
    expect(buyer({ capLeverageAssets: 1020 * M + 1 }).buying).toBe(false);
    expect(buyer({ capLeverageAssets: 1020 * M }).buying).toBe(true);
  });
  it('shares the $195M CRE ceiling across the office and construction books', () => {
    const first = need(FIXTURE_BANKS[0]);
    for (const gap of [-1, 0, 1]) {
      const { plan } = market(true, [{ ...first, values: { ...first.values, otherAssets: 68 * M,
        capCet1: 45 * M, capTier1: 51 * M, capTotal: 65 * M, loanCi: 55 * M + gap, loanConstruction1to4: 145 * M - gap } }]);
      const bank = need(plan()[0]);
      expect(bank.creRoom).toBe(Math.max(0, gap * 100));
      expect(bank.orders.find((x) => x.product === product('cre_nonowner_office'))?.buy ?? 0).toBe(bank.creRoom);
    }
  });
  it('refuses an incomplete or ambiguous well-capitalized row before granting room', () => {
    const { model, s, runs } = market();
    const check = (pca: typeof q.capital.pca) => quarterlyLoanMarket(
      { ...c, config: { ...q, capital: { ...q.capital, pca } } }, model, s, runs, 0, 'game', 1);
    const other = q.capital.pca.filter((r) => r.category !== 'wellCapitalized');
    const well = need(q.capital.pca.find((r) => r.category === 'wellCapitalized'));
    expect(() => check(other)).toThrow('Invalid well-capitalized thresholds');
    expect(() => check([well, well, ...other])).toThrow('Invalid well-capitalized thresholds');
    for (const field of ['cet1', 'tier1', 'total', 'leverage']) for (const value of [null, 0, -1, Infinity, Number.NaN]) {
      expect(() => check([{ ...well, [field]: value }, ...other])).toThrow('Invalid well-capitalized thresholds');
    }
  });
});

describe('title to the offered loan', () => {
  it('reserves shared selling capacity and rejects corrupt mandates, claims and tier mix', () => {
    const { s, model, ci, rotate } = market();
    const plan = rotate();
    const lots = (saleRoom: number) => industryLots(c, model, s, { ...plan, saleRoom }, ci, 3, new Map());
    expect(lots(0)).toEqual([]);
    expect(lots(1)).toMatchObject([{ principal: 1 }]);
    expect(() => lots(1.5)).toThrow('Invalid loan mandate');
    const { cell, tier } = need(lots(1)[0]);
    expect(() => industryLots(c, model, s, plan, ci, 3, new Map([[cell, new Map([[tier, 1.5]])]]))).toThrow('Invalid loan claim');
    s.loans.fresh[ci] = Number(s.loans.balance[ci * s.loans.buckets]);
    expect(lots(1)).toMatchObject([{ bucket: 1 }]);
    s.tierMix.fill(0, ci * model.tiers, (ci + 1) * model.tiers);
    expect(() => lots(1)).toThrow('Invalid tier weights');
  });
  it.each([true, false])('limits the actual C&I grid by the sale and by paying stock (pooled %s)', (pooled) => {
    const { s, model, ci, rotate } = market(pooled);
    const plan = rotate();
    // A $210M limit on a $300M book. $22.5M for sale, but only $10M current.
    expect(plan.orders.find((x) => x.book === ci)).toMatchObject({ sell: 2250 * M, buy: 0 });
    expect(plan.orders.some((x) => x.product === product('res_1st_fixed30') && x.buy > 0)).toBe(true);
    s.late[ci * LATE_SLOTS + LATE.days60] = 290 * M;
    const lots = (month = 3) => industryLots(c, model, s, plan, ci, month, new Map());
    const offered = lots();
    const total = offered.reduce((n, x) => n + x.principal, 0);
    expect(total).toBeLessThanOrEqual(1000 * M);
    expect(total).toBeGreaterThanOrEqual(1000 * M - 2 * model.tiers);
    const blocked = new Map<number, Map<number, number>>();
    for (const x of offered) {
      expect(x).toMatchObject({ owner: 0, product: product('ci_term'), whole: true });
      expect(x.bucket).toBeLessThan(2);
      expect(x.partial).toBeGreaterThan(0);
      expect(x.coupon).toBe(Number(s.loans.coupon[x.cell]));
      expect(canTrade(x, instId(0))).toBe(false);
      expect(canTrade(x, 'player')).toBe(true);
      const reserved = blocked.get(x.cell) ?? new Map<number, number>();
      expect(reserved.has(x.tier)).toBe(false);
      reserved.set(x.tier, x.principal);
      blocked.set(x.cell, reserved);
    }
    expect(industryLots(c, model, s, plan, ci, 3, blocked)).toEqual([]);
    expect(lots(5)).toEqual(offered);
    expect(lots(2)).toEqual([]);
    expect(lots(6)).toEqual([]);
    s.late[ci * LATE_SLOTS + LATE.days60] = 300 * M;
    expect(lots()).toEqual([]);
    s.loans.balance[need(offered[0]).cell] = Number.NaN;
    expect(() => lots()).toThrow();
  });
  it('assumes loans through a whole-bank chain only, never through a deposit purchase or a stale identity', () => {
    const { s } = market();
    const failure: FailedBank = { bank: 0, month: 1, buyer: 1, kind: 'wholeBank', reason: 'capital',
      lossShare: false, systemic: false, marketedMonths: 0, bids: 1, assets: M, deposits: M, uninsured: 0, cost: 0, payoffCost: 0 };
    s.closed[0] = 1;
    expect(successor(s, instId(0))).toBeNull();
    s.failures.push(failure);
    expect(successor(s, instId(0))).toBe(1);
    s.closed[1] = 2;
    s.failures.push({ ...failure, bank: 1, month: 2, buyer: 2 });
    expect(successor(s, instId(0))).toBe(2);
    s.closed[1] = 0;
    s.failures[1] = { ...failure, bank: 1, month: 0, buyer: 2 };
    expect(successor(s, instId(0))).toBeNull();
    s.closed[1] = 2;
    s.failures[1] = { ...failure, bank: 1, month: 2, buyer: 2, kind: 'allDeposits' };
    expect(successor(s, instId(0))).toBeNull();
  });
  it('requires a signed pool, removes fresh, modified, late, reserved and pledged stock once', () => {
    const bank = createPlayerBank(c, 'Fixture'), g = bank.loans.grid;
    const state = { bank, meta: { monthIndex: 4 } };
    const auto = product('auto_direct'), row = auto * g.tiers + 2, cell = row * g.buckets;
    const sale = { kind: 'paying', product: auto, share: 0.5 } as const;
    const list = (reserved = 100) => playerLots(c, state, { loanActions: [], poolSales: [sale, sale] }, new Map([[cell, reserved]]));
    expect(list()).toEqual([]);
    g.balance[cell] = 5000;
    g.fresh[row] = 500;
    need(g.late)[cell * LATE_SLOTS + LATE.missed] = 200;
    need(g.modified)[cell] = 300;
    g.remTerm[cell] = 24;
    g.coupon[cell] = 0.08;
    expect(playerLots(c, state, { loanActions: [], poolSales: [] }, new Map())).toEqual([]);
    expect(list()).toMatchObject([{ owner: 'player', tier: 2, principal: 1950, whole: true, partial: 0 }]);
    expect(list(4000)).toEqual([]);
    bank.borrowings.discountWindow = 3000;
    expect(list()).toEqual([]);
    g.balance[cell] = 1.5;
    expect(() => list()).toThrow();
  });
  it('keeps ordinary and specialist routes separate', () => {
    expect(marketBook(c, product('student_private'))).toBe('personal');
    for (const id of ['participation_purchased_ci', 'sba_7a', 'ndfi_warehouse', 'equipment_lease', 'credit_card_business', 'abl']) {
      expect(marketBook(c, product(id))).toBeUndefined();
    }
  });
  it('offers only the retained piece of a real led credit after skin, never its participants or the same stock in a pool', () => {
    const s = openDesk();
    sign(s, { modes: { staffing: 'manual', materialLoans: 'manual' } });
    play(s, 3);
    const legal = Math.floor(need(s.bank.capital).totalCapital * 0.15);
    const p = ask(s, 'ci_term', legal * 2);
    play(s);
    const led = need(desk(s).book.credits[0]);
    const x = need(s.bank.loans.material.loans.find((l) => l.id === led.loan));
    const action = { loan: led.loan, action: 'participate', share: 0.99 } as const;
    const before = engine.save(s);
    const lots = () => playerLots(c, s, { loanActions: [action, action], poolSales: [{ product: p, kind: 'paying', share: 1 }] }, new Map());
    const offered = lots().filter((l) => l.material === x.id);
    expect(offered).toMatchObject([{ agent: desk(s).id, principal: x.balance - Math.ceil(led.asked / 10), whole: false }]);
    expect(lots().some((l) => l.cell === offered[0]?.cell && !l.material)).toBe(false);
    expect(engine.save(s)).toEqual(before);
    const agent = need(x.agent);
    delete x.agent;
    expect(() => lots()).toThrow('Invalid syndication owner');
    x.agent = agent;
    x.balance -= 1;
    expect(() => lots()).toThrow();
  });
});
