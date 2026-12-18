import { bankConfig, type Offering } from '@denovo/config';
import { it, expect } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import fc from 'fast-check';
import { tiers, type Tier } from '@denovo/config';
import { classify, mustRegister, mayExit, qualifiesTier } from '../src/corporate/access';
import { floatEvidence } from '../src/corporate/access';
import { table, ownershipTest } from '../src/corporate/register';
import { commonCommand, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { settleCommon } from '../src/corporate/common';
import { noHold } from '../src/game/enforcement';
import { post, credit, debit } from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });

const play = (s: GameState, months = 3) => engine.advance(s, { target: { months }, stopOn: [] });
function fixture() {
  const s = engine.newGame({ ...setup, surplus: $(230_000_000) });
  play(s, 24);
  return s;
}
function order(s: GameState, action: Offering['action'], tier?: Tier): Offering {
  const q = engine.common(s).prices.find((x) => x.action === action)?.quote;
  return {
    authorized: true,
    issuer: s.organization.parent ? 2 : 1,
    action,
    ...(tier ? { tier } : {}),
    settle: s.meta.monthIndex + 2,
    shares: action === 'takePrivate' ? Number(s.common.registers.at(-1)?.shares) : q ? 1500000 : 0,
    price: q?.price ?? 0,
    minimum: q ? 1 : 0,
  };
}
function execute(s: GameState, t: Offering) {
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s);
  const o = s.common.orders.at(-1);
  expect(o?.status, o?.reason).toBe('settled');
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  const worker = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(worker, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  return o;
}
it('moves up both venues, delists, sells control and deregisters separately', () => {
  const s = fixture();
  const t = { ...order(s, 'ipo', 'otc'), shares: 100000 };
  const ipo = execute(s, t);
  expect(ipo?.final?.filled).toBe(100000);
  expect(ipo?.final?.requested).toBeGreaterThan(100000);
  expect(s.access.at(-1)?.records).toBeLessThan(1200);
  expect(s.access.at(-1)?.registered).toBe(true);
  execute(s, order(s, 'uplist', 'national'));
  execute(s, order(s, 'uplist', 'premier'));
  execute(s, order(s, 'delist'));
  const buy = order(s, 'takePrivate');
  buy.price = Math.ceil(buy.price * 1.1);
  execute(s, buy);
  expect(s.access.at(-1)).toMatchObject({ listing: 'takenPrivate', registered: true, records: 1 });
  execute(s, order(s, 'deregister'));
  expect(s.access.at(-1)).toMatchObject({ registered: false, total: 0 });
});
it('uses exact boundaries', () => {
  const r = bankConfig.access;
  for (const t of tiers) {
    const threshold = $(r[t].equity);
    expect(qualifiesTier(r, t, threshold - 1)).toBe(false);
    expect(qualifiesTier(r, t, threshold)).toBe(true);
  }
  expect([1999, 2000].map((n) => mustRegister(r, n))).toEqual([false, true]);
  expect([1199, 1200].map((n) => mayExit(r, n))).toEqual([true, false]);
  expect(classify(r, true, $(75000000) - 1, $(100000000))).toBe('nonaccelerated');
  expect(classify(r, true, $(75000000), $(100000000))).toBe('accelerated');
  expect(classify(r, true, $(75000000), $(100000000) - 1)).toBe('nonaccelerated');
  expect(classify(r, true, $(700000000), 0)).toBe('large');
});

it('preserves votes and cost layers without counting a retail pool as one controlling affiliate', () => {
  const s = fixture(),
    t = { ...order(s, 'ipo', 'national'), shares: 3000000 };
  const original = engine.hash(s),
    before = s.valuation.appraisals.at(-1);
  const preview = engine.previewCommon(s, t, { months: 12 });
  expect(engine.hash(s)).toBe(original);
  expect(preview.comparison?.executed).toBe(true);
  expect(preview.comparison?.path[0]?.shares).toBeGreaterThan(0);
  const o = execute(s, t);
  const a = s.access.at(-1),
    b = o?.final;
  if (!a || !b || !o?.result) throw Error('Missing access settlement');
  expect(a.records).toBe(4088);
  expect(s.access[0]?.fixed).toBe($(300000));
  expect(a.entry).toBe($(75000));
  expect(a.recurring).toBe(Object.values(a.charges).reduce((n, x) => n + x, 0));
  expect(a.registered).toBe(true);
  expect(a.through).toBe(t.settle - 1);
  expect(s.trading.rows.at(-1)?.fair).toBe(s.valuation.history[t.settle - 1]?.result.price);
  expect(a.evidence).toMatchObject({value:null,quote:null,float:null});
  expect(a.filer).toBe('unmeasured');
  expect(b.filled).toBeLessThan(t.shares);
  expect(b.filled).toBeGreaterThan(0);
  expect(b.net).toBe(b.gross - Math.round(b.gross * 0.05));
  expect(o.result.dilution).toBe(1 - 3000000 / (3000000 + b.filled));
  expect(s.closes[t.settle]?.bank.flows.financing.capitalAndDistributions).toBe(b.net);
  expect(engine.common(s).holders.reduce((n, x) => n + x.votes, 0)).toBe(o.result.after);
  expect(engine.submitDecisions(s, { common: order(s, 'repurchase') }).ok).toBe(false);
  expect(engine.submitDecisions(s, { common: order(s, 'deregister') }).ok).toBe(false);
  execute(s, order(s, 'rights'));
  expect(engine.common(s).count).toBe(a.records);
  play(s, 7);
  expect(s.valuation.appraisals.at(-1)).toEqual(before);
  expect(engine.load(engine.save(s)).access).toEqual(s.access);
});

it('separates a funded parent IPO from bank capital', () => {
  const s = engine.newGame({ ...setup, surplus: $(230000000) });
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 6);
  expect(s.organization.issuer).toBe(2);
  execute(s, order(s, 'placement'));
  play(s, 15);
  const t = order(s, 'ipo', 'otc');
  const o = execute(s, t);
  expect(o?.result?.bankCash).toBe(0);
  expect(o?.result?.parentCash).toBeGreaterThan(0);
  expect(s.closes[t.settle]?.bank.flows.financing.capitalAndDistributions).toBe(0);
  expect(s.closes[t.settle]?.parent?.flows.financing.capitalAndDistributions).toBe(o?.result?.net);
  expect(s.access.at(-1)?.issuer).toBe(2);
  const buy = order(s, 'takePrivate');
  buy.price = Math.ceil(buy.price * 1.1);
  const sale = execute(s, buy);
  expect(sale?.result?.bankLimit).toBeTruthy();
  expect(sale?.result?.parentLimit).toBeTruthy();
  expect(sale?.result?.net).toBe(0);
  expect(sale?.final?.sponsor?.sellerProceeds).toBe(buy.price * buy.shares);
  expect(s.organization.parent?.tax.limits).not.toEqual(s.bank.tax.limits);
});

it('decouples quotation, registration and reporting after an exchange', () => {
  const s = fixture();
  execute(s, order(s, 'list', 'otc'));
  expect(s.access.at(-1)?.registered).toBe(false);
  const prior = s.common.registers.at(-1);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 6);
  expect(s.organization.issuer).toBe(2);
  expect(s.common.registers.at(-1)).toEqual(prior);
  expect(s.access.at(-1)).toMatchObject({ issuer: 2, listing: 'otc' });
  expect(s.organization.parent?.unpaidSince).not.toBeNull();
  expect(engine.load(engine.save(s)).access).toEqual(s.access);
});
it('loses a deficient venue after cure without terminating registration', () => {
  const s = fixture();
  execute(s, order(s, 'list', 'premier'));
  const { roles, chart } = engine.catalog;
  const loss = $(55000000);
  const line = bankConfig.opex.lines.find((x) => x.id === 'professional');
  if (!line) throw Error('Missing line');
  post(chart, s.bank.ledger, {
    period: s.meta.monthIndex,
    phase: 'accrual',
    source: 'fixture.loss',
    lines: [debit(line.account, loss), credit(roles.cash, loss)],
  });
  play(s, 2);
  expect(s.access.at(-1)?.deficient).toBe(s.meta.monthIndex - 1);
  play(s, bankConfig.access.cure);
  expect(s.access.at(-1)).toMatchObject({ listing: 'unlisted', registered: true });
  expect(engine.load(engine.save(s)).organization.listing).toBe('unlisted');
});
it.each(['failed', 'cancelled', 'expired'] as const)('retains preparation but no proceeds when %s', (status) => {
  const s = fixture(),
    t = order(s, 'ipo', 'premier');
  if (status === 'expired') t.settle = s.meta.monthIndex + bankConfig.governance.expires;
  if (status === 'failed') t.minimum = t.shares * t.price;
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 1);
  if (status === 'cancelled')
    expect(engine.submitDecisions(s, { common: { action: 'cancel', authorized: true, id: 1 } }).ok).toBe(true);
  const recovered = engine.load(engine.save(s));
  play(s, 9);
  play(recovered, 9);
  expect(engine.hash(recovered)).toBe(engine.hash(s));
  expect(s.common.orders[0]).toMatchObject({ status, result: null });
  expect(s.access.reduce((n, x) => n + x.total, 0)).toBe($(300000));
  expect(s.common.registers).toHaveLength(1);
  expect(s.organization.listing).toBe('private');
});
it('requires authorization and clearance through execution and refuses unsupported and unfunded mandates', () => {
  const s = fixture(),
    t = order(s, 'ipo', 'otc');
  expect(commonCommand.safeParse({ ...t, authorized: false }).success).toBe(false);
  expect(commonCommand.safeParse({ ...t, shares: 0.5 }).success).toBe(false);
  expect(engine.submitDecisions(s, { common: { ...t, price: t.price * 2 } }).ok).toBe(false);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 2);
  expect(s.common.orders[0]?.clearance).toBe('approved');
  for (const kind of ['formal', 'failed', 'changed']) {
    const x = structuredClone(s);
    if (kind === 'formal') x.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    if (kind === 'failed') x.status = 'failed';
    const o = x.common.orders[0];
    if (o && kind === 'changed') o.terms.price++;
    settleCommon(engine.catalog, x, t.settle, noHold());
    expect(o?.result).toBeNull();
    expect(x.common.registers).toHaveLength(1);
  }
  play(s, 1);
  const buy = order(s, 'takePrivate');
  expect(engine.submitDecisions(s, { common: { ...buy, price: $(500) } }).ok).toBe(false);
  const a = s.access.at(-1);
  if (a) a.total++;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('separates a dispersed public §382 group from individual float holders', () => {
  fc.assert(
    fc.property(fc.integer({ min: 2000, max: 1000000 }), (n) => {
      const prior = {
        positions: [{ id: 'a', holder: 'organizers' as const, shares: n }],
        month: -1,
        shares: n,
        change: false,
      };
      const row = {
        positions: [...prior.positions, { id: 'b', holder: 'retail' as const, shares: n + 1, records: 2000 }],
        month: 5,
        shares: 2 * n + 1,
        change: false,
      };
      expect(table(row).count).toBe(2001);
      expect(table(row).largest).toBe(n / row.shares);
      expect(floatEvidence(bankConfig.access, row, row.shares, row.shares).float).toBe(n + 1);
      expect(ownershipTest([prior], row, bankConfig.common).change).toBe(true);
    }),
  );
});

it('registers unlisted private common at exactly 2,000 records and persists the quarterly evidence', () => {
  const independent = createEngine(
    { ...bankConfig, common: { ...bankConfig.common, community: 1968 } },
    { checkInvariants: true },
  );
  const s = independent.newGame(setup);
  independent.advance(s, { target: { months: 13 }, stopOn: [] });
  expect(s.access[0]).toMatchObject({
    month: 0,
    records: 2000,
    registered: true,
    listing: 'private',
    filer: 'unmeasured',
  });
  expect(s.access.at(-1)?.revenue).not.toBeNull();
  expect(independent.load(independent.save(s)).access).toEqual(s.access);
  expect(independent.loadForecast(independent.forecastPacket(s)).access).toEqual(s.access.slice(-1));
});
it('steps SOX up and back down as dated revenue and float change', () => {
  const s = fixture();
  execute(s, order(s, 'list', 'national'));
  const { chart, roles } = engine.catalog;
  function fees(dollars: number, months: number) {
    for (let i = 0; i < months; i++) {
      post(chart, s.bank.ledger, {
        period: s.meta.monthIndex,
        phase: 'accrual',
        source: 'fixture.fees',
        lines: [debit(roles.cash, $(dollars)), credit(roles.serviceCharges, $(dollars))],
      });
      play(s, 1);
    }
  }
  fees(7500000, 12);
  fees(1000, 1);
  expect(s.access.at(-1)).toMatchObject({ sox: true, filer: 'accelerated' });
  expect(s.access.at(-1)?.charges.attestation).toBe($(15000));
  fees(30000000, 12);
  play(s, 1);
  expect(s.access.at(-1)).toMatchObject({ sox: true, filer: 'large' });
  expect(s.access.at(-1)?.charges.largeSupplement).toBeGreaterThan(0);
  play(s, 15);
  expect(s.access.at(-1)).toMatchObject({ sox: false, filer: 'nonaccelerated' });
  expect(engine.load(engine.save(s)).access).toEqual(s.access);
});

it('denies an application if pre-money equity falls before approval and never spends the proposed raise', () => {
  const s = fixture();
  const t = order(s, 'ipo', 'premier');
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  const { roles, chart } = engine.catalog;
  const account = bankConfig.opex.lines.find((x) => x.id === 'professional')?.account;
  if (!account) throw Error('Missing line');
  const loss = $(55000000);
  post(chart, s.bank.ledger, {
    period: s.meta.monthIndex,
    phase: 'accrual',
    source: 'fixture.loss',
    lines: [debit(account, loss), credit(roles.cash, loss)],
  });
  play(s, 2);
  const copy = engine.load(engine.save(s));
  expect(copy.common.orders[0]?.review?.denial).toContain('Insufficient prior');
  play(copy, 1);
  expect(copy.common.orders[0]?.clearance).toBe('denied');
  expect(copy.common.orders[0]?.result).toBeNull();
  expect(copy.access.at(-1)?.registered).toBe(false);
  expect(copy.closes[t.settle]?.bank.flows.financing.capitalAndDistributions).toBe(0);
});

it('keeps the bank certificate and a newly signed upstream policy after a parent split', () => {
  const s = engine.newGame({ ...setup, surplus: $(230000000) });
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 6);
  execute(s, order(s, 'placement'));
  play(s, 15);
  execute(s, order(s, 'ipo', 'premier'));
  const bankShares = Number(s.organization.entities[0]?.shares);
  execute(s, { ...order(s, 'split'), shares: Number(s.organization.parent?.shares), price: 0, minimum: 0 });
  expect(s.organization.entities[0]?.shares).toBe(bankShares);
  const dividend = { action: 'policy', entity: 1, authorized: true, lag: 1, seekExcess: true,
    mode: 'policy', policy: { kind: 'fixed', cents: 1 }, limit: $(100000) } as const;
  expect(engine.submitDecisions(s, { dividend }).ok).toBe(true);
  const copy = engine.load(engine.save(s));
  play(s, 6);
  play(copy, 6);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(s.distributions.mandates[0]?.command).toEqual(dividend);
  expect(s.distributions.orders.at(-1)).toMatchObject({ internal: true, amount: bankShares });
  expect(engine.distributions(s).bank.years.at(-1)?.regularDps).toBe(2);
  expect(engine.statements(s, { scope: 'bank', to: 35, span: 'quarter' }).distributions.dps).toBe(1);
  expect(engine.statements(s, { scope: 'company', to: 35, span: 'quarter' }).distributions.dps).toBe(0);
});
