import { expect, it } from 'vitest';
import fc from 'fast-check';
import { bankConfig as cfg, businessCommandSchema, DECISION_AREAS, warehouseSchema, warehouseOrders } from '@denovo/config';
import { contract, engine, opening, play, sign, desk, row, terms, notices, line, example } from '../bin/warehouse';
import { setup } from '../bin/treasury';
import { consensusPath, delegationDigest, type GameState } from '../src/index';
import { basis, clearWarehouse, warehouseProduct as product } from '../src/businesses/warehouse';
import { warehouseCurves } from '../src/businesses/warehouse-economics';
import { postMortemView } from '../src/game/failure-views';
import { leafOf } from '../src/accounting/coa';
import { entriesBetween, periodRecord, post, debit, credit } from '../src/accounting/ledger';
import { cents } from '../src/core/money';

const c = engine.catalog, i = c.loans.findIndex(p => p.id === product);
function need<T>(v: T | null | undefined) {
  if (v === null || v === undefined) throw Error('Missing warehouse evidence');
  return v;
}
const statement = (s: GameState) => need(row(s)?.warehouse);
let saved: ReturnType<typeof engine.save> | undefined;
function active() {
  if (!saved) {
    const s = opening();
    play(s, 10);
    saved = engine.save(s);
  }
  return engine.load(saved);
}
it('requires an independent closed pool, perfected lien and a signed advance ceiling', () => {
  expect(warehouseSchema.safeParse({ ...cfg.warehouse, unknown: 1 }).success).toBe(false);
  for (const patch of [{ independent: false }, { closed: false }, { perfected: false }, { advance: 0.950001 }, { limit: 100000001 }]) {
    expect(businessCommandSchema.safeParse({ id: 1, month: 1, action: 'launch', terms: { ...terms, warehouse: { ...contract, ...patch } } }).success).toBe(false);
  }
  expect(c.loans[i]).toMatchObject({
    rate: { type: 'floating', benchmark: 'sofr', spread: 0.0225 }, term: { months: 3 },
    fees: { upfront: 0.00125 }, credit: { ttcNco: 0.0005, severeNco: 0.005, lgd: 0.1 }, riskWeight: 1,
    ledger: { balance: '1473', interestIncome: '4140' }, callReport: { rcLine: 'RC-C 9.a', y9cLine: 'HC-C 9.a' }
  });
  expect(c.loanCommitmentConversion[i]).toBe(0.2);
});
it('holds to advance cents even just below a divisible principal', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 1e9 }), fc.integer({ min: 10, max: 950 }), (face, mills) => {
    expect(basis(face, mills / 1000)).toBe(Math.floor(face * mills / 1000));
  }));
  expect([19, 20, 21].map(v => basis(v, 0.95))).toEqual([18, 19, 19]);
});
it('keeps eight-month consent distinct from the six-month build, effectiveness and funding', () => {
  const s = engine.newGame(setup);
  play(s); sign(s, { business: { id: 1, month: 1, action: 'launch', terms } });
  play(s, 8);
  expect(s.businesses.cases[0]).toMatchObject({ filed: 1, earliest: 9, effective: null });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  sign(s, { business: { id: 1, month: 10, action: 'renew' } }); play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(engine.businesses(s).cases[0]?.warehouse?.recommended).toBe(false);
  expect(desk(s)).toBeUndefined();
  expect(s.bank.loans.grid.warehouse).toBeUndefined();
  expect(engine.forecast(s, { months: 1 }).months).toHaveLength(1);
});
it('refuses the provider, leaves a Buy as proposed terms, and blocks unreviewed intake', () => {
  const refused = opening({ ...terms, warehouse: { ...contract, accepted: false } });
  expect(refused.businesses.cases[0]?.status).toBe('refused');
  engine.load(engine.save(refused));
  const buy = opening({ ...terms, route: { mode: 'buy', seller: 'other', priceCents: 100000, incomingBookCents: 5000000, integrationCents: 5000, integrationRisk: 0.1 } });
  expect(buy.businesses.cases[0]?.status).toBe('marketplace');
  expect(desk(buy)).toBeUndefined();
  const s = opening({ ...terms, warehouse: { ...contract, reviewed: false } });
  play(s, 9);
  expect(statement(s)).toMatchObject({ balance: 0, unused: 0, fees: 0, draw: 0 });
});
it('does not lend the policy floor or the matched funding credit', () => {
  const s = opening(terms, false);
  play(s, 10);
  expect(statement(s)).toMatchObject({ input: { cash: 0 }, draw: 0, won: 0 });
});
it.each(['partner', 'liftout'] as const)('uses the %s agreement once and retains bank principal', mode => {
  const route = mode === 'partner' ? { mode, counterparty: 'processor', bankShare: 0.7, setupCents: 10000 } :
    { mode, producers: 1, rampMonths: 1, signingCents: 10000, guaranteesCents: 20000, portableClients: 10, disputeRisk: 0.2, attrition: 0.25 };
  const s = opening({ ...terms, route });
  play(s, 10);
  const x = statement(s);
  expect(x.draw).toBeGreaterThan(0);
  if (mode === 'partner') {
    expect(s.businesses.cases[0]?.earliest).toBe(6);
    expect(x.fees + x.partner).toBe(x.tape.reduce((n, r) => n + (['draw', 'turn'].includes(r.action) ? Math.round(r.amount / 800) : 0), 0));
    expect(x.partner).toBeGreaterThan(0);
  } else expect(desk(s)?.history.reduce((v, h) => v + h.moved, 0)).toBe(6);
});
// 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: -13561010.
it('rebuilds day weights and matches actual principal, deferred fees, FTP, RWA and both reserve legs', () => {
  const s = active(), x = statement(s), h = need(row(s)), prior = need(desk(s)?.history.at(-2));
  const r = periodRecord(s.bank.ledger, 21);
  const lines = entriesBetween(s.bank.ledger, 21, 21).flatMap(e => e.lines).filter(l => l.dims?.product === product);
  const sum = (code: string, dir: number) => lines.reduce((n, l) => n + (l.account === leafOf(c.chart, code) && Math.sign(l.amount) === dir ? l.amount : 0), 0);
  expect(x).toMatchObject({
    stock: 13, draw: 1279291197, paid: 1214247585, balance: 672431123, unused: 627568877,
    interest: 4714675, fees: 1599114, earned: 1574569, deferred: 379060, average: 798054028
  });
  expect(x.tape[0]).toMatchObject({ amount: 36204526, days: 15, interest: 106943, action: 'repay' });
  for (const r of x.tape) {
    expect(r.interest).toBe(Math.round(r.amount * (s.rates.sofr + 0.0225) * r.days / 360));
    expect(r.amount).toBeLessThanOrEqual(Math.floor(r.face * 95 / 100));
  }
  expect(x.balance + x.unused).toBe(13e8);
  expect(r.closing[leafOf(c.chart, '1473')]).toBe(x.balance);
  expect(sum('1473', 1)).toBe(x.draw);
  expect(sum('1473', -1)).toBe(-x.paid);
  expect(sum('4140', -1)).toBe(-6289244);
  expect(sum(c.roles.cash, 1)).toBe(x.paid + x.interest + x.fees);
  expect(sum(c.roles.cash, -1)).toBe(-x.draw);
  expect(s.bank.loans.deferredFees[i]).toBe(need(prior.warehouse).deferred + x.fees - x.earned);
  expect(h.reserves).toMatchObject({ acl: 85725, unused: 320021, provision: -16483 });
  expect(s.bank.capital?.items).toEqual(expect.arrayContaining([
    { id: 'loan:' + product, exposure: 672052063, weight: 1 },
    { id: 'commitment:' + product, exposure: 125513775, weight: 1, offBalance: true }
  ]));
  expect(s.bank.loans.flows.originated[i]).toBe(0);
  expect(s.bank.loans.sales.cost[i]).toBe(0);
  expect(s.bank.loans.grid.interbank).toBeUndefined();
  expect(engine.profitability(s, { span: 'month', method: 'revenue' }).health.find(f => f.name === line)).toMatchObject({
<<<<<<< 9803f736c6099098c28fbc0dd4240c76cffa085e
    // 2026-12-25, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes): pretax was -13561010; with repair 1
    // alone -13560907.
    ftp: -3284825, interestIncome: 6289244, fees: 0, rwa: 797565838, provision: -16483, pretax: -13560443, operational: 11320639
=======
    ftp: -3284825, interestIncome: 6289244, fees: 0, rwa: 797565838, provision: -16483, pretax: -13514292, operational: 11320639
>>>>>>> 25fecacddf65d208aa7c8a1c01c9ee5af72bc36b
  });
});
it('conserves rival demand, unique pledged pools and simultaneous opening and takeout capacity', () => {
  const s = active(), h = need(row(s)), x = statement(s), b = need(s.businesses.cases[0]);
  fc.assert(fc.property(fc.integer({ min: 0, max: 1000000000 }), fc.integer({ min: 0, max: 100 }), fc.boolean(), (flow, stress, held) => {
    const r = clearWarehouse(c, b, { ...h, room: 0, month: 22 }, x.book, { ...x.input, flow, stress: stress / 100, disrupted: held });
    expect(r.consumed).toBeLessThanOrEqual(Math.floor(flow / 3));
    expect(r.outside + r.consumed).toBe(flow);
    expect(r.pending).toBeLessThanOrEqual(r.unused);
    expect(new Set(r.tape.map(t => t.id)).size).toBe(r.tape.length);
    expect(r.balance).toBe(x.balance + r.draw - r.paid);
    for (const f of r.book.lines) {
      const tape = r.tape.filter(t => t.owner === f.id);
      for (const time of [0, 20]) expect(tape.reduce((n, t) => n + (t.start <= time && (t.start + t.days > time || t.action === 'pending') ? t.amount : 0), 0)).toBeLessThanOrEqual(1e8);
    }
  }), { numRuns: 45 });
});
it('holds delayed takeout outside delinquency through contractual maturity, then stops accrual and accepts cure', () => {
  const s = active();
  for (let n = 0; n < 3; n++) {
    notices(s, { notices: [{ id: 1, status: 'delay' }] });
    expect(statement(s).late).toBe(0);
  }
  expect(statement(s).deficiency).toBeGreaterThan(0);
  notices(s, { notices: [{ id: 1, status: 'delay' }] });
  expect(statement(s).late).toBeGreaterThan(0);
  expect(statement(s).tape.find(r => r.owner === 1)?.interest).toBe(0);
  notices(s, { notices: [{ id: 1, status: 'cure' }] });
  expect(statement(s).late).toBe(0);
});
it('separates interrupted payments, failed lender, frozen obligations and verified releases', () => {
  const s = active();
  s.incidents.tail = 1; play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  const x = statement(s);
  expect(x.draw + x.late + x.charged).toBe(0);
  expect(x.pending).toBeGreaterThan(0);
  s.incidents.tail = 0;
  notices(s, { notices: [{ id: 2, status: 'failed' }] });
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(statement(s).frozen).toBeGreaterThan(0);
  expect(statement(s).estate).toBe(statement(s).charged);
  expect(warehouseOrders.safeParse({ notices: [{ id: 2, status: 'discharge', failedAt: 23 }] }).success).toBe(false);
  sign(s, { business: { id: 1, month: 24, action: 'restart' } });
  notices(s, { notices: [{ id: 2, status: 'discharge', failedAt: 23, verified: true }] });
  expect(statement(s).recovered).toBeGreaterThan(0);
  expect(statement(s).pending).toBe(0);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  engine.load(engine.save(s));
});
it('requires explicit annual renewal and rechecks the installment against authority', () => {
  const s = opening();
  sign(s, { service: { month: 12, lines: [{ id: 1, policy: { ...cfg.service.defaults, growth: 2, producers: 1, utilization: 0.25 } }] } });
  play(s, 10);
  const due = need(statement(s).book.lines[0]).expires;
  play(s, due - s.meta.monthIndex);
  notices(s, { notices: [{ id: 1, status: 'renew' }] });
  expect(statement(s).book.lines.find(f => f.id === 1)?.expires).toBe(due + 12);
  expect(statement(s).book.lines.some(f => f.id === 2)).toBe(false);
});
it('replays a signed hold once, preserves style, policy, manual overrides and preview isolation', () => {
  const s = active();
  sign(s, { style: 'chair' }); play(s);
  expect(row(s)?.policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map(k => [k, 'policy'])) }); play(s);
  expect(row(s)?.policy.mode).toBe('policy');
  const service = { month: s.meta.monthIndex, lines: [{ id: 1, policy: { ...cfg.service.defaults, producers: 0 }, warehouse: { notices: [{ id: 1, status: 'hold' as const }] } }] };
  const hash = engine.hash(s), preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 })).toEqual(preview.forecast);
  play(s); play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(row(s)?.queue).toBeGreaterThan(0);
  expect(s.changes.some(x => x.control === 'business.warehouse_lending.service')).toBe(true);
  sign(s, { style: 'chair' }); play(s);
  expect(delegationDigest(s).some(x => x.control === 'business.warehouse_lending.service')).toBe(true);
});
it('protects a long active history, bounded packet and forced outlook without new random failures', () => {
  const s = active(); play(s, 37);
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(need(desk(packet)).history.length).toBeLessThan(need(desk(s)).history.length);
  expect(engine.forecast(packet, { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  engine.playAlong(s, consensusPath(need(s.macro).outlook), 1);
  expect(statement(s).input.defaults).toEqual([]);
  play(s);
  engine.load(engine.save(s));
});
it('rejects altered collateral, duplicate cash, history, unused, fee and reserve evidence', () => {
  for (const change of [
    (s: GameState) => need(statement(s).book.lines[0]?.parcels[0]).face++,
    (s: GameState) => statement(s).tape.push(need(statement(s).tape[0])),
    (s: GameState) => need(desk(s)?.history[5]?.warehouse).earned++,
    (s: GameState) => need(s.bank.loans.grid.warehouse).unused++,
    (s: GameState) => need(row(s)?.reserves).acl++,
    (s: GameState) => { const l = need(s.bank.ledger.journal.flatMap(e => e.lines).find(l => l.dims?.product === product)); Object.assign(l, { amount: l.amount + 1 }); }
  ]) {
    const s = active(); change(s);
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('carries retained draws through conversion and bars a double commitment', () => {
  const s = active();
  sign(s, { business: { action: 'convert', month: 22, id: 1, counterparty: 'provider', bankShare: 0.7, setupCents: 10000 } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(s.businesses.cases[1]?.terms.warehouse).toEqual(contract);
  expect(statement(s).won).toBe(0);
  expect(statement(s).balance).toBeGreaterThan(0);
  expect(engine.businesses(s).cases[0]?.economics?.sale.availableProceeds).toBe(0);
  play(s, 6);
  expect(engine.submitDecisions(s, { entityOrders: [{ month: 29, id: 2, action: 'commit', amount: 10000 }] }).ok).toBe(false);
  engine.load(engine.save(s));
});
it('keeps warehouse claims on bank failure without resolving independent lenders', () => {
  const s = active(), amount = cents(100000000000);
  post(c.chart, s.bank.ledger, { period: 22, phase: 'opex', source: 'test.loss', lines: [debit('8390', amount), credit(c.roles.cash, amount)] });
  play(s);
  expect(s.failure).toBeTruthy();
  const x = statement(s);
  expect(postMortemView(c, s)?.warehouse).toMatchObject({ funded: x.balance / 100, unused: x.unused / 100 });
  expect(x.charged).toBe(0);
});
it('checks all four periods, two allocation methods, frozen misses, transfer and final discharge', () => {
  const x = example();
  expect(x.evidence.filter(e => e.line)).toHaveLength(8);
  expect(x.grid).toMatchObject({ count: 72, crossings: 0, attainable: 0, sustained: 0, funded: 0 });
  expect(x.adverse?.warehouse).toMatchObject({ late: 57031300, pending: 39404244 });
  expect(x.failure?.warehouse).toMatchObject({ charged: 60595756, frozen: 39404244 });
  expect(x.recovery?.warehouse).toMatchObject({ recovered: 54536180, discharged: 39404244 });
  expect(x.transfer?.warehouse?.book.successor).toBe('successor');
  expect(x.completed).toBe(32);
  expect(x.final?.warehouse).toMatchObject({ balance: 0, unused: 0, estate: 0, face: 0 });
});
it('separates economic crossings from funded recovery, captures steps and denies FTP cash', () => {
  const live = structuredClone(statement(active()));
  const m = { capacity: 24, prices: 1, current: 0, ramp: 1, share: 1, upfront: 10000, fixed: 200000 };
  const v = { live, limit: 100000000, advance: 0.95, sofr: 0.04, ftp: 0.04, months: 12, growth: 24, utilization: 1 };
  const normal = () => need(warehouseCurves(cfg, m, v)[2]);
  const a = normal();
  expect(a.first).toBe(1);
  // $45 monthly after costs against $100 up front.
  expect(a.proof[0]?.funded).toBe(3);
  live.input.cash = 0;
  const b = normal();
  expect(b.first).toBe(1);
  expect(b.proof[0]?.funded).toBeNull();
  expect(b.proof[0]?.cashGap).toBeGreaterThan(0);
  m.fixed = 3400000;
  expect(normal().crossings.length).toBeGreaterThan(1);
});

it('reconciles the bank desk through a holding company, including parent eliminations and dated peers', () => {
  const s = active();
  sign(s, { filings: { bhc: true } }); play(s, 6);
  expect(engine.organization(s).structure).toBe('bhc');
  for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
    const consolidated = engine.profitability(s, { scope: 'consolidated', span });
    const group = consolidated.health.find(x => x.name === line);
    expect(group).toBeDefined();
    const parent = engine.profitability(s, { scope: 'parent', span });
    expect(parent.health.some(x => x.name === line)).toBe(false);
    expect(consolidated.totals.net).toBe(consolidated.statement.income.totals.netIncome);
    expect(consolidated.totals.ftp + consolidated.totals.allocated + consolidated.totals.overhead).toBe(0);
    if (consolidated.peer) expect(consolidated.peer.published).toBeLessThanOrEqual(consolidated.to);
    const productRows = engine.profitability(s, { span, scope: 'consolidated', dimension: 'product' }).health;
    expect(productRows.find(x => x.name === product)?.interestIncome).toBe(group?.interestIncome);
    expect(consolidated.statement.cashFlow.opening + consolidated.totals.cash).toBe(consolidated.statement.cashFlow.closing);
  }
  engine.load(engine.save(s));
});
it('clears an external domestic desk and independent mortgage facilities against the same cash and shared interest leaf', () => {
  const s = active();
  sign(s, {
    business: {
      month: 22, id: 2, action: 'launch', terms: {
        line: 'correspondent_banking', route: { mode: 'partner', counterparty: 'vendor', bankShare: 0.7, setupCents: 10000 },
        correspondent: { domestic: true, accepted: true, expires: 180, reviewed: true, limit: 10000000, placement: 5000000 }
      }
    }
  });
  play(s, 8);
  sign(s, { entityOrders: [{ id: 2, month: 30, action: 'commit', amount: 10000 }] });
  play(s, 9);
  const other = need(s.entityBooks?.services?.desks[1]?.history.at(-1)?.interbank);
  const x = statement(s);
  expect(x.balance).toBeGreaterThan(0);
  expect(other.drawn).toBeGreaterThan(0);
  const r = periodRecord(s.bank.ledger, 38);
  expect(r.activity[leafOf(c.chart, '4140')]).toBe(-x.interest - x.earned - other.interest);
  expect(r.closing[leafOf(c.chart, '1473')]).toBe(x.balance);
  expect(r.closing[leafOf(c.chart, '1475')]).toBe(other.drawn);
  engine.load(engine.save(s));
});
