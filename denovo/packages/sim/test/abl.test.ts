import { ablCurves } from '../src/businesses/abl-economics';
import { study } from '../bin/abl-study';
import { hex64, hashString } from '../src/core/hash';
import { expect, it } from 'vitest';
import fc from 'fast-check';
import { bankConfig as cfg, businessCommandSchema, DECISION_AREAS, ablSchema, ablOrders } from '@denovo/config';
import { contract, engine, opening, play, sign, desk, row, terms, notices, line, installed } from '../bin/abl';
import { setup } from '../bin/treasury';
import { consensusPath, delegationDigest, type GameState } from '../src/index';
import { basis, borrowingBase, clearAbl, ablProduct as product } from '../src/businesses/abl';
import { postMortemView } from '../src/game/failure-views';
import { leafOf } from '../src/accounting/coa';
import { entriesBetween, post, debit, credit } from '../src/accounting/ledger';
import { cents } from '../src/core/money';

const c = engine.catalog, i = c.loans.findIndex(p => p.id === product);
function need<T>(v: T | null | undefined) {
  if (v === null || v === undefined) throw Error('Missing abl evidence');
  return v;
}
const statement = (s: GameState) => need(row(s)?.abl);
let saved: ReturnType<typeof engine.save> | undefined;
function active() {
  if (!saved) {
    const s = opening();
    // A month sooner since the review of Phase 9 (2.5): held inside its board's floor the bank opens its first line in month 20, not 21, and the file is
    // the same a month earlier. The months below are one less for it.
    play(s, 15);
    saved = engine.save(s);
  }
  return engine.load(saved);
}
it('keeps eight-month consent distinct from the six-month build, effectiveness and funding', () => {
  const s = engine.newGame(setup);
  play(s); sign(s, { business: { id: 1, month: 1, action: 'launch', terms } });
  play(s, 8);
  expect(s.businesses.cases[0]).toMatchObject({ filed: 1, earliest: 9, effective: null });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('expired');
  sign(s, { business: { id: 1, month: 10, action: 'renew' } }); play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  expect(engine.businesses(s).cases[0]?.abl?.recommended).toBe(false);
  expect(desk(s)).toBeUndefined();
  expect(s.bank.loans.grid.abl).toBeUndefined();
  expect(engine.forecast(s, { months: 1 }).months).toHaveLength(1);
});
it('refuses the provider, leaves a Buy as proposed terms, and blocks unreviewed intake', () => {
  const refused = opening({ ...terms, abl: { ...contract, accepted: false } });
  expect(refused.businesses.cases[0]?.status).toBe('refused');
  engine.load(engine.save(refused));
  const buy = opening({ ...terms, route: { mode: 'buy', seller: 'other', priceCents: 100000, incomingBookCents: 5000000, integrationCents: 5000, integrationRisk: 0.1 } });
  expect(buy.businesses.cases[0]?.status).toBe('marketplace');
  expect(desk(buy)).toBeUndefined();
  const s = opening({ ...terms, abl: { ...contract, reviewed: false } });
  play(s, 9);
  expect(statement(s)).toMatchObject({ balance: 0, unused: 0, fees: 0, draw: 0 });
});
it('does not lend the policy floor or the matched funding credit', () => {
  const s = opening(terms, false);
  play(s, 16);
  expect(statement(s)).toMatchObject({ input: { cash: 0 }, draw: 0, won: 0 });
});
it('replays a signed hold once, preserves style, policy, manual overrides and preview isolation', () => {
  const s = active();
  sign(s, { style: 'chair' }); play(s);
  expect(row(s)?.policy.mode).toBe('delegated');
  sign(s, { modes: Object.fromEntries(DECISION_AREAS.map(k => [k, 'policy'])) }); play(s);
  expect(row(s)?.policy.mode).toBe('policy');
  const service = { month: s.meta.monthIndex, lines: [{ id: 1, policy: { ...cfg.service.defaults, producers: 0 }, abl: { notices: [{ id: 1, status: 'normal' as const, hold: true }] } }] };
  const hash = engine.hash(s), preview = engine.previewService(s, service, { months: 2 });
  expect(engine.hash(s)).toBe(hash);
  sign(s, { service });
  expect(engine.submitDecisions(s, { service }).ok).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 2 })).toEqual(preview.forecast);
  play(s); play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(row(s)?.queue).toBeGreaterThan(0);
  expect(s.changes.some(x => x.control === 'business.abl.service')).toBe(true);
  sign(s, { style: 'chair' }); play(s);
  expect(delegationDigest(s).some(x => x.control === 'business.abl.service')).toBe(true);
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
    (s: GameState) => need(statement(s).book.lines[0]).inventory++,
    (s: GameState) => statement(s).tape.push(need(statement(s).tape[0])),
    (s: GameState) => need(desk(s)?.history[5]?.abl).earned++,
    (s: GameState) => need(s.bank.loans.grid.abl).unused++,
    (s: GameState) => need(row(s)?.reserves).acl++,
    (s: GameState) => { const l = need(s.bank.ledger.journal.flatMap(e => e.lines).find(l => l.dims?.product === product)); Object.assign(l, { amount: l.amount + 1 }); }
  ]) {
    const s = active(); change(s);
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('carries retained draws through conversion and bars a double commitment', () => {
  const s = active();
  sign(s, { business: { action: 'convert', month: 27, id: 1, counterparty: 'provider', bankShare: 0.7, setupCents: 10000 } });
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('runoff');
  expect(s.businesses.cases[1]?.terms.abl).toEqual(contract);
  expect(statement(s).won).toBe(0);
  expect(statement(s).balance).toBeGreaterThan(0);
  expect(engine.businesses(s).cases[0]?.economics?.sale.availableProceeds).toBe(0);
  play(s, 6);
  expect(engine.submitDecisions(s, { entityOrders: [{ month: 34, id: 2, action: 'commit', amount: 10000 }] }).ok).toBe(false);
  engine.load(engine.save(s));
});
it('keeps abl claims on bank failure without resolving independent lenders', () => {
  const s = active(), amount = cents(100000000000);
  post(c.chart, s.bank.ledger, { period: 27, phase: 'opex', source: 'test.loss', lines: [debit('8390', amount), credit(c.roles.cash, amount)] });
  play(s);
  expect(s.failure).toBeTruthy();
  const x = statement(s);
  expect(postMortemView(c, s)?.abl).toMatchObject({ funded: x.balance / 100, unused: x.unused / 100 });
  expect(x.charged).toBe(0);
});
it('holds the product, three-year committed conversion, material sizing and lien requirements', () => {
  expect(c.loans[i]).toMatchObject({
    rate: { type: 'floating', benchmark: 'sofr', spread: 0.0225 }, marketShare: 0.098,
    fees: { upfront: 0.0075 }, riskWeight: 1, credit: { ttcNco: 0.004, severeNco: 0.02, lgd: 0.25 },
    term: { months: 36, amortMonths: 60, ioMonths: 36, balloon: true, refinancedShare: 0.8 },
    prepayment: { cpr: 0 }, ledger: { balance: '1423', interestIncome: '4120' }, callReport: { rcLine: 'RC-C 4', y9cLine: 'HC-C 4' }
  });
  expect(c.loanCommitmentConversion[i]).toBe(0.5);
  expect(cfg.material.sizes.abl).toEqual({ median: 2000000, sigma: 0.8 });
  expect(ablSchema.safeParse({ ...cfg.abl, extra: 0 }).success).toBe(false);
  for (const patch of [{ owned: false }, { perfected: false }, { firstLien: false }, { inventory: 0.500001 }, { receivable: 0.800001 }, { pledge: 'ci/1' }])
    expect(businessCommandSchema.safeParse({ id: 1, month: 1, action: 'launch', terms: { ...terms, abl: { ...contract, ...patch } } }).success).toBe(false);
  expect(ablOrders.safeParse({ notices: [{ id: 1, status: 'liquidate', failedAt: 10, proceeds: 1 }] }).success).toBe(false);
});
it('floors advance cents and takes each concentration, exclusion, stock cap and reserve once', () => {
  expect([4, 5, 6].map(n => basis(n, 0.8))).toEqual([3, 4, 4]);
  fc.assert(fc.property(fc.integer({ min: 0, max: 400000000 }), fc.integer({ min: 0, max: 400000000 }), (ar, stock) => {
    const excess = Math.floor(ar * 3 / 10) - Math.floor(ar / 4);
    const invoices = Math.floor(Math.floor((ar - excess) * 95 / 100) * 4 / 5);
    const goods = Math.min(70000000, Math.floor(Math.floor(stock * 92 / 100) / 2));
    const value = borrowingBase(cfg.abl, contract, ar, stock, 1, 0, true);
    expect(value.available).toBe(Math.min(200000000, invoices + goods - Math.round((invoices + goods) * 0.03)));
    expect(borrowingBase(cfg.abl, contract, ar, stock, 0.5, 1, true).available).toBeLessThanOrEqual(value.available);
    expect(borrowingBase(cfg.abl, contract, ar, stock, 1, 0, false).available).toBe(0);
  }));
});
it('reconstructs file, closing, principal, interest, fees, audits, provision and RWA from separate records', () => {
  const s = active(), h = need(row(s)), x = statement(s), prior = need(desk(s)?.history.at(-2)), old = need(prior.abl);
  const lines = entriesBetween(s.bank.ledger, 26, 26).flatMap(e => e.lines);
  const sum = (code: string, key = 'abl') => lines.filter(l => (l.dims?.product === key || l.dims?.line === key) && l.account === leafOf(c.chart, code)).reduce((v, l) => v + l.amount, 0);
  expect(x.book.lines[0]).toMatchObject({ ar: [110149547, 56642191, 30383914], funded: 56971104, pending: 73028896, inventory: 120000000 });
  expect(x.tape[0]).toMatchObject({
    collected: 73028896, aged: 35005191, written: 2231437, advance: 76921817,
    pool: { excess: 9858782, eligible: 177951026, value: 110400000, invoices: 142360820, goods: 55200000, reserve: 5926825, available: 191633995 }
  });
  // Two borrowers, not three, since the review of Phase 9 (2.5): the third came in the month that is now the next. The first is as above; the second has
  // drawn $400,000 of $2,000,000, and nothing else is owed. The figures marked * follow from it.
  expect(x.balance).toBe(56971104 + 40000000);
  expect(sum('1423')).toBe(x.balance - old.balance);
  expect(sum('4120')).toBe(-x.interest - x.earned);
  expect(sum(c.roles.cash)).toBe(x.paid + x.received + x.fees - x.draw);
  expect(sum(c.roles.deferredLoanFees)).toBe(old.deferred - x.deferred);
  expect(x.cost).toBe(Math.round(1 * 150000 * h.prices)); // * One audit: the first borrower's.
  expect(-sum(c.roles.cash, 'business.1')).toBe(h.fixed + h.payroll + h.shared + x.cost + Math.round(2 * 30000 * h.prices)); // * Two files serviced.
  expect(x.interest).toBe(old.book.lines.reduce((v, f) => v + Math.round((f.funded + f.pending) * (x.input.sofr + 0.0225) / 12), 0));
  // * The expected loss of three years at 0.4% on what is owed, and on what may still be drawn.
  expect(h.reserves).toMatchObject({ acl: 1163653, unused: 3636347, provision: 0 });
  // * Half of what is undrawn and not yet earned: $4,000,000 of lines, less what is drawn.
  expect(x.unused).toBe(400000000 - 96971104);
  expect(s.bank.capital?.items.find(r => r.id === 'commitment:abl')).toMatchObject({ exposure: x.unused / 2, weight: 1 });
  expect(s.bank.capital?.items.find(r => r.id === 'loan:abl')?.exposure).toBe(x.balance - x.deferred);
  for (const h of need(desk(s)).history) {
    const z = need(h.abl);
    expect(z.input.flow).toBe(z.input.sources.reduce((v, r) => v + Math.floor(r.before * 98 / 1000), 0));
    expect(z.input.sources.every(r => r.before - r.after === Math.floor(r.before * 98 / 1000))).toBe(true);
    expect(z.fees).toBe(z.tape.filter(t => !old.book.lines.some(f => f.id === t.id && f.expires - 36 < h.month)).reduce((n, t) => n + Math.round(t.limit * 0.0075), 0));
  }
});
it('holds stale, disputed, unowned, junior and audit-failed collateral without inventing arrears', () => {
  for (const collateral of ['disputed', 'junior', 'unowned', 'auditFailed', 'stale', 'aged'] as const) {
    const s = active(), f = need(statement(s).book.lines[0]);
    notices(s, { notices: [{ id: 1, status: 'normal', collateral, mark: 0 }] });
    notices(s, { notices: [{ id: 1, status: 'normal', collateral }] });
    const x = statement(s);
    expect(x.book.lines[0]).toMatchObject({ funded: f.funded, pending: f.pending, late: 0, deficiency: f.funded });
    expect(x.tape[0]?.pool.available).toBe(0);
    expect(x.tape[0]?.advance).toBe(0);
    notices(s, { notices: [{ id: 1, status: 'cure', verified: true, collateral: 'verified', mark: 1 }] });
    expect(statement(s).book.lines[0]?.deficiency).toBe(0);
    engine.load(engine.save(s));
  }
});
it('revalues before funding and carries dated releases through interruption', () => {
  const s = active(), f = need(statement(s).book.lines[0]);
  notices(s, { notices: [{ id: 1, status: 'normal', mark: 0, dilution: 1 }] });
  expect(statement(s).tape[0]?.advance).toBe(0);
  expect(statement(s).tape[0]?.pool.available).toBe(0);
  s.incidents.tail = 1;
  notices(s, { notices: [{ id: 1, status: 'withdraw', verified: true }] });
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(statement(s)).toMatchObject({ queued: f.pending, late: 0, draw: 0 });
  s.incidents.tail = 0; play(s);
  expect(statement(s).discharged).toBe(f.pending);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'restart' } }); play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
});
it('separates missed interest, reversal, gross failure and verified liquidation from frozen tenders', () => {
  const s = active(), f = need(statement(s).book.lines[0]);
  notices(s, { notices: [{ id: 1, status: 'missed' }] });
  const due = statement(s).receivable;
  expect(due).toBeGreaterThan(0);
  expect(s.bank.loans.grid.abl?.positions[0]?.nonaccrual).toBe(false);
  play(s, 2);
  expect(statement(s).receivable).toBe(0);
  expect(s.bank.loans.grid.abl?.positions[0]?.nonaccrual).toBe(true);
  notices(s, { notices: [{ id: 1, status: 'failed', hold: true }] });
  expect(statement(s)).toMatchObject({ estate: f.funded, charged: f.funded, frozen: f.pending, recovered: 0 });
  const failedAt = s.meta.monthIndex - 1;
  notices(s, { notices: [{ id: 1, status: 'liquidate', failedAt, verified: true, proceeds: f.funded, mark: 0.1 }] });
  expect(statement(s).recovered).toBe(9384000);
  notices(s, { notices: [{ id: 1, status: 'discharge', verified: true, failedAt, hold: true }] });
  expect(statement(s).queued).toBe(f.pending);
  play(s);
  expect(statement(s)).toMatchObject({ discharged: f.pending, estate: 0, recovered: 0 });
  expect(statement(s).book.lines.some(r => r.id === 1)).toBe(false);
  engine.load(engine.save(s));
});
it.each(['partner', 'liftout'] as const)('uses the %s route without a second advance or fee', mode => {
  const route = mode === 'partner' ? { mode, counterparty: 'processor', bankShare: 0.7, setupCents: 10000 } :
    { mode, producers: 1, rampMonths: 1, signingCents: 10000, guaranteesCents: 20000, portableClients: 10, disputeRisk: 0.2, attrition: 0.25 };
  const s = opening({ ...terms, route });
  play(s, 18);
  const rows = need(desk(s)).history;
  const signed = rows.reduce((n, h) => n + need(h.abl).consumed, 0);
  expect(signed).toBeGreaterThan(0);
  expect(statement(s).balance).toBeGreaterThan(0);
  expect(rows.reduce((n, h) => n + need(h.abl).fees + need(h.abl).partner, 0)).toBe(Math.round(signed * 0.0075));
  if (mode === 'partner') {
    expect(s.businesses.cases[0]?.earliest).toBe(6);
    expect(rows.some(h => need(h.abl).partner > 0)).toBe(true);
  } else {
    expect(rows.every(h => h.moved <= h.won)).toBe(true);
    expect(rows.reduce((v,h)=>v+h.moved,0)).toBe(1);
  }
  engine.load(engine.save(s));
});
it('renews only on express clean authority and atomically rejects exit conflicts', () => {
  // 2026-12-26, Stage 34, on the owner’s word: with its businesses’ share of the common costs told, this bank has no capital left to renew a line in
  // month 57, now 56 (its room was $544,066, and is $304,239 short). Its owners put in $850,000 the month before, about what the telling takes. What the test
  // expects is as it was.
  const s = active(); play(s, 28);
  const paidIn = cents(85_000_000);
  post(c.chart, s.bank.ledger, {
    period: s.meta.monthIndex, phase: 'lockDecisions', source: 'test.capital', lines: [debit(c.roles.cash, paidIn), credit(c.roles.surplus, paidIn)]
  });
  play(s);
  const service = { month: 56, lines: [{ id: 1, policy: need(desk(s)).policy, abl: { notices: [{ id: 1, status: 'renew' as const }] } }] };
  const business = { id: 1, month: 56, action: 'runoff' as const };
  for (const first of [null, { service }, { business }]) {
    const copy = engine.load(engine.save(s));
    if (first) sign(copy, first);
    const hash = engine.hash(copy);
    expect(engine.submitDecisions(copy, !first ? { service, business } : first.service ? { business } : { service }).ok).toBe(false);
    expect(engine.hash(copy)).toBe(hash);
  }
  const copy = engine.load(engine.save(s));
  play(copy);
  expect(statement(copy).book.lines.some(f => f.id === 1)).toBe(false);
  sign(s, { service }); play(s);
  expect(statement(s).renewed).toBe(1);
  expect(statement(s).book.lines[0]?.expires).toBe(92);
});
it('keeps a blocked draw inside unused through maturity and permits verified withdrawal during runoff', () => {
  const s = active(); play(s, 29);
  const prior = need(statement(s).book.lines[0]);
  sign(s, { business: { month: 56, id: 1, action: 'runoff' } });
  notices(s, { notices: [{ id: 1, status: 'normal', collateral: 'junior', hold: true }] });
  const x = statement(s);
  expect(x.book.lines[0]?.pending).toBe(prior.pending);
  expect(x.unused).toBe(x.book.lines.reduce((v, f) => v + (f.expires <= 56 ? f.pending : f.limit - f.funded), 0));
  notices(s, { notices: [{ id: 1, status: 'withdraw', verified: true }], successor: { name: 'successor', consent: true, accepted: true } });
  expect(statement(s).discharged).toBe(prior.pending);
  expect(statement(s).transfer).toBe(true);
  expect(statement(s).book.lines.some(f => f.id === 1)).toBe(false);
  engine.load(engine.save(s));
});
it('rejects double liens, forged releases and independent funding-limit corruption', () => {
  for (const change of [
    (x: ReturnType<typeof statement>) => { need(x.book.lines[1]).pledge = need(x.book.lines[0]).pledge; },
    (x: ReturnType<typeof statement>) => { need(x.book.lines[0]).releaseAt = 25; },
    (x: ReturnType<typeof statement>) => { x.input.cash++; },
    (x: ReturnType<typeof statement>) => { x.input.cet1++; },
    (x: ReturnType<typeof statement>) => { x.input.underwriting.netCash++; },
  ]) {
    const s = active(), x = statement(s);
    change(x);
    x.inputCheck = hex64(hashString(JSON.stringify(x.input)));
    expect(() => engine.load(engine.save(s))).toThrow();
  }
});
it('reconstructs the stress reserve and never draws beyond revised collateral or unused room', () => {
  const s = active(), h = need(row(s)), b = need(s.businesses.cases[0]), old = need(desk(s)?.history.at(-2)?.abl);
  fc.assert(fc.property(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), (mark, dilution) => {
    const x = clearAbl(c, b, h, old.book, { ...statement(s).input, stress: 1, orders: { notices: [{ id: 1, status: 'normal', mark: mark / 100, dilution: dilution / 100 }] } });
    expect(x.reserve).toBe(Math.round(x.unused * 0.02 * 3));
    expect(x.acl).toBe(Math.round(x.balance * 0.02 * 3));
    expect(x.draw).toBeLessThanOrEqual(old.pending);
    for (const t of x.tape) if (t.advance) expect(t.advance + need(old.book.lines.find(r => r.id === t.id)).funded).toBeLessThanOrEqual(t.pool.available);
  }));
});
it('reconciles the bank desk through a holding company, including parent eliminations and dated peers', () => {
  const s = active();
  sign(s, { filings: { bhc: true } }); play(s, 6);
  expect(engine.organization(s).structure).toBe('bhc');
  // Consolidation starts at legal formation. Reconcile the partial span
  // separately, then compare four full common periods.
  const initial = engine.profitability(s, { scope: 'consolidated', span: 'trailing' });
  expect(initial.from).toBeGreaterThan(engine.profitability(s, { scope: 'bank', span: 'trailing' }).from);
  expect(initial.health.find(x => x.name === line)?.interestIncome).toBe(need(desk(s)).history.filter(h => h.month >= initial.from)
    .reduce((n, h) => n + need(h.abl).interest + need(h.abl).earned, 0));
  play(s, 12);
  for (const method of ['revenue', 'rwa'] as const) for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) {
    const consolidated = engine.profitability(s, { scope: 'consolidated', span, method });
    const group = consolidated.health.find(x => x.name === line);
    expect(group).toBeDefined();
    const bank = engine.profitability(s, { scope: 'bank', span, method });
    expect(bank.health.find(x => x.name === line)?.interestIncome).toBe(group?.interestIncome);
    expect(bank.totals.net).toBe(bank.statement.income.totals.netIncome);
    expect(bank.totals.ftp).toBe(0);
    const records = need(desk(s)).history.filter(h => h.month >= bank.from && h.month <= bank.to);
    expect(group?.interestIncome).toBe(records.reduce((n, h) => n + need(h.abl).interest + need(h.abl).earned, 0));
    expect(group?.provision).toBe(records.reduce((n, h) => n + need(h.reserves).provision, 0));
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
it('finds every step crossing and reversal, never funds from FTP and independently prices a full ramp', () => {
  const live = statement(active());
  const model = { capacity: 32, prices: 1, current: 0, ramp: 1, share: 1, upfront: 10000, fixed: 3000000 };
  const quote = { live, ...contract, sofr: 0.04, ftp: 0.04, months: 36, growth: 32, utilization: 1 };
  Object.assign(live.input, { flow: 1e10, aggregate: 1e10, cash: 1e10, capital: 1e10, cet1: 1e10, total: 1e10, leverage: 1e10 });
  const normal = () => need(ablCurves(cfg, model, quote)[2]);
  expect(normal().crossings.map(k => k.volume)).toEqual([19, 20, 23]);
  expect(study([model, model], quote).funded).toBeGreaterThan(0);
  live.input.cash = 0;
  expect(normal().attainableFirst).toBeNull();
  expect(normal().proof.every(p => p.funded === null && p.cashGap > 0)).toBe(true);
});
it('tests 36 actual installation months with simultaneous respondent lending and cash refusals', () => {
  const x = installed(true);
  expect(x.months).toHaveLength(36);
  expect(x.months.some(h => h.claims > 0 && h.balance > 0 && Number(h.otherCredit) > 0)).toBe(true);
  // 2026-12-26 (Stage 34, U4): this read "some month's settlement tells 'Insufficient free cash'". An order the last close shows the bank has no
  // room for is refused as it is signed now, with that reason; one that is signed is stopped by the month's own news alone, and its settlement says so.
  // The board asks this bank for more liquid assets than it has at nearly every close, so the second line opens once the board lowers the floor.
  const FLOOR = 'Insufficient free cash: Bank liquidity floor';
  const held = installed(true, true, Infinity);
  expect(held.months).toHaveLength(36);
  for (const [run, opens] of [[x, 33], [held, Infinity]] as const) {
    expect(run.asked.map(a => a.month)).toEqual(run.months.map(m => m.month).filter(m => m >= 31 && m <= opens));
    for (const { month, free, refused } of run.asked) {
      const told = run.events.filter(e => e.month === month && e.message.includes('commit 10000 cents')).map(e => e.message);
      expect([refused, told]).toEqual(free < 10000 ? [FLOOR, []] : [null, [expect.stringContaining(month === opens ? 'settled' : FLOOR)]]);
    }
  }
  expect(held.asked.filter(a => a.refused).length).toBeGreaterThan(10);
  expect(held.asked.some(a => !a.refused)).toBe(true);
  expect(x.results.map(r => r.fundedRecovery)).toEqual([null, null]);
});
it('keeps a documented miss distinct from a simultaneous processing hold', () => {
  const s = active();
  notices(s, { notices: [{ id: 1, status: 'missed', hold: true }, { id: 2, status: 'normal', hold: true }] });
  const x = statement(s);
  expect(x.book.lines[0]?.late).toBe(1);
  expect(x.book.lines[1]?.late).toBe(0);
  expect(x.tape.slice(0, 2).every(t => !t.advance && !t.receipt && !t.coupon)).toBe(true);
  expect(x.receivable).toBeGreaterThan(0);
  engine.load(engine.save(s));
});
