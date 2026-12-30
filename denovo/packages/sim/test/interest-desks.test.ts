/** The desks with books of their own (07 §8.1; the owner, 25 December 2026, "Handle as recommended"): a borrower who catches up pays every month it
 * missed, also after the loan stopped accruing. Each month's interest is reckoned here loan by loan, from the loan's balance and that month's rate. */
import { bankConfig, servicingRow, type BusinessTerms, type PoolOrder, type ServicingCohort } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as abl from '../bin/abl';
import * as banks from '../bin/correspondent';
import * as funds from '../bin/ndfi';
import * as trusts from '../bin/securitization';
import * as serviced from '../bin/servicing';
import { markets as template, setup } from '../bin/treasury';
import * as lines from '../bin/warehouse';
import { reciprocal } from '../src/businesses/reciprocal';
import { collect, newPool } from '../src/businesses/servicing-economics';
import { originate, waterfall, type Pool, type Tape } from '../src/businesses/trust-pool';
import { entriesBetween } from '../src/accounting/ledger';
import { buildCatalog, createEngine, leafOf, type Engine, type GameState } from '../src/index';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';

const need = <T>(x: T | null | undefined): T => { if (x === null || x === undefined) throw Error('Missing fixture'); return x; };
const kinds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** What the month's journal shows of one product on one account, in cents. */
function booked(engine: Engine, s: GameState, product: string, code: string, line = false) {
  const month = s.meta.monthIndex - 1, account = leafOf(engine.catalog.chart, code);
  return entriesBetween(s.bank.ledger, month, month).flatMap((e) => e.lines).filter((l) => (line ? l.dims?.line : l.dims?.product) === product && l.account === account).reduce((n, l) => n + l.amount, 0);
}
/** Saved, loaded and carried on, and projected from its packet: the same game. */
function sound(engine: Engine, s: GameState) {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
  engine.advance(copy, { target: { months: 1 }, stopOn: [] });
  const next = engine.load(engine.save(s));
  engine.advance(next, { target: { months: 1 }, stopOn: [] });
  expect(engine.hash(next)).toBe(engine.hash(copy));
}

describe('asset-based lending', () => {
  // The desk's own example with no outside company failing in its first month, whose cost would leave it unfunded.
  const markets = structuredClone(template), commercial = need(markets.loanTam.meta.loans.find((x) => x.id === 'ci'));
  commercial.flow.turnover = 1;
  commercial.products = ['ci_term', 'ci_line', 'abl', 'sba_7a', 'credit_card_business'];
  const engine = createEngine({ ...bankConfig, shocks: { ...bankConfig.shocks, suppliers: { ...bankConfig.shocks.suppliers, drawn: false } } },
    { assets: { ...fixtureAssets(), industry: industryFixture(), markets }, checkInvariants: true });
  const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
  const sign = (s: GameState, p: Parameters<Engine['submitDecisions']>[1]) => expect(engine.submitDecisions(s, p)).toMatchObject({ ok: true });
  let saved: ReturnType<Engine['save']> | undefined;
  function active() {
    if (!saved) {
      const s = engine.newGame(setup);
      sign(s, { modes: { securities: 'manual' } }); play(s);
      sign(s, { business: { month: 1, id: 1, action: 'launch', terms: abl.terms as BusinessTerms } }); play(s, 9);
      if (s.businesses.cases[0]?.status === 'expired') sign(s, { business: { month: 10, id: 1, action: 'renew' } });
      play(s);
      sign(s, { entityOrders: [{ month: 11, id: 1, action: 'commit', amount: 1000000 }] });
      play(s, 17);
      saved = engine.save(s);
    }
    return engine.load(saved);
  }
  const notice = (s: GameState, n: object) => { sign(s, { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: need(abl.desk(s)).policy, abl: { notices: [{ id: 1, ...n }] } }] } } as never); play(s); };
  const file = (s: GameState) => abl.row(s)?.abl?.book.lines.find((f) => f.id === 1);
  const month = (s: GameState, funded: number) => Math.round((funded * Math.max(0, s.rates.sofr + need(file(s)).spread)) / 12);

  it.each(kinds(5))('pays all it missed over %i months when it catches up', (months) => {
    const s = active(), funded = need(file(s)).funded;
    expect(funded).toBeGreaterThan(0);
    let owed = 0, income = 0;
    for (let m = 0; m < months; m++) {
      // Five months take one in which nothing could be settled: it counts nothing towards the charge-off, and interest runs on.
      notice(s, m === 0 ? { status: 'missed' } : { status: 'normal', ...(m === 1 && months === 5 ? { hold: true } : {}) });
      const x = need(abl.row(s)?.abl), f = need(file(s));
      expect(f.funded).toBe(funded);
      owed += month(s, funded);
      income += need(x.tape.find((t) => t.id === 1)).coupon;
      const stopped = f.late >= bankConfig.abl.stopAfter;
      expect([f.arrears, f.missed ?? 0]).toEqual(stopped ? [0, owed] : [owed, 0]);
      sound(engine, s);
    }
    expect(income).toBe(0);
    const before = need(abl.row(s)?.abl).receivable;
    notice(s, { status: 'cure', verified: true });
    const x = need(abl.row(s)?.abl), f = need(file(s)), row = need(x.tape.find((t) => t.id === 1));
    expect(f).toMatchObject({ late: 0, arrears: 0 });
    expect(f.missed).toBeUndefined();
    // The draw that waited for it goes out in the same month, and earns from then.
    expect(row.coupon).toBe(owed + month(s, funded + row.advance));
    // Cash comes in whole, and what was reversed is income again.
    const received = x.tape.reduce((n, t) => n + t.coupon, 0);
    expect(booked(engine, s, 'abl', '4120')).toBe(-(received - before + x.receivable) - x.earned);
    sound(engine, s);
    const open = f.funded;
    play(s);
    const next = need(abl.row(s)?.abl?.tape.find((t) => t.id === 1));
    expect(next.coupon).toBe(month(s, open + next.advance));
  });
  it('counts a month in which nothing could be settled after it stopped accruing', () => {
    const s = active(), funded = need(file(s)).funded;
    let owed = 0;
    for (let m = 0; m < 4; m++) {
      notice(s, { status: m ? 'normal' : 'missed', ...(m === 3 ? { hold: true } : {}) });
      owed += month(s, funded);
    }
    expect(file(s)).toMatchObject({ late: 3, arrears: 0, missed: owed });
    sound(engine, s);
    notice(s, { status: 'cure', verified: true });
    const row = need(abl.row(s)?.abl?.tape.find((t) => t.id === 1));
    expect(row.coupon).toBe(owed + month(s, funded + row.advance));
  });
  it('pays nothing it missed when it fails, nor when its collateral is sold', () => {
    const s = active();
    notice(s, { status: 'missed' }); play(s, 2);
    expect(need(file(s)).missed).toBeGreaterThan(0);
    notice(s, { status: 'failed' });
    expect(file(s)).toMatchObject({ arrears: 0, funded: 0 });
    expect(file(s)?.missed).toBeUndefined();
    expect(need(abl.row(s)?.abl?.tape.find((t) => t.id === 1)).coupon).toBe(0);
    sound(engine, s);
  });
});

describe('fund finance', () => {
  const { engine, play, desk, row, notices } = funds;
  const open = (segment: 'fund' | 'specialty', months = 5) => { const s = funds.opening({ ...funds.terms, ndfi: { ...funds.contract, segment } }); play(s, months); return s; };
  const file = (s: GameState) => row(s)?.ndfi?.book.lines.find((f) => f.id === 1);
  const month = (s: GameState, funded: number) => Math.round((funded * Math.max(0, s.rates.sofr + need(file(s)).spread)) / 12);

  it.each(kinds(5))('pays all it missed over %i months when it catches up', (months) => {
    const s = open('specialty'), funded = need(file(s)).funded;
    expect(funded).toBeGreaterThan(0);
    let owed = 0;
    for (let m = 0; m < months; m++) {
      notices(s, { notices: [m === 0 ? { id: 1, status: 'missed' } : { id: 1, status: 'normal', ...(m === 1 && months === 5 ? { hold: true } : {}) }] });
      const f = need(file(s));
      expect(f.funded).toBe(funded);
      owed += month(s, funded);
      expect([f.arrears, f.missed ?? 0]).toEqual(f.late >= bankConfig.ndfi.stopAfter ? [0, owed] : [owed, 0]);
      sound(engine, s);
    }
    notices(s, { notices: [{ id: 1, status: 'cure', verified: true }] });
    const x = need(row(s)?.ndfi);
    expect(need(x.tape.find((t) => t.id === 1)).coupon).toBe(owed + month(s, funded));
    expect(file(s)?.missed).toBeUndefined();
    expect(booked(engine, s, 'ndfi_fund_finance', '4140')).toBe(-x.interest - x.earned);
    sound(engine, s);
  });
  it('counts a month in which nothing could be settled after it stopped accruing', () => {
    const s = open('specialty'), funded = need(file(s)).funded;
    let owed = 0;
    for (let m = 0; m < 4; m++) {
      notices(s, { notices: [{ id: 1, status: m ? 'normal' : 'missed', ...(m === 3 ? { hold: true } : {}) }] });
      owed += month(s, funded);
    }
    expect(file(s)).toMatchObject({ late: 3, arrears: 0, missed: owed });
    sound(engine, s);
    notices(s, { notices: [{ id: 1, status: 'cure', verified: true }] });
    expect(need(row(s)?.ndfi?.tape.find((t) => t.id === 1)).coupon).toBe(owed + month(s, funded));
  });
  it('pays nothing it missed when it fails', () => {
    const s = open('specialty');
    notices(s, { notices: [{ id: 1, status: 'missed' }] }); play(s, 2);
    expect(need(file(s)).missed).toBeGreaterThan(0);
    notices(s, { notices: [{ id: 1, status: 'failed' }] });
    expect(file(s)?.missed).toBeUndefined();
    expect(need(row(s)?.ndfi?.tape.find((t) => t.id === 1)).coupon).toBe(0);
    sound(engine, s);
    expect(desk(s)?.id).toBe(1);
  });
  it.each(['cure', 'charge-off'])('keeps the file of a late fund whose investors repaid its principal at maturity open until %s', (end) => {
    const s = open('fund'), called = () => need(file(s)).investors.filter((i) => i.called);
    const play1 = (o: object) => notices(s, { notices: [{ id: 1, status: 'normal' }], ...o } as never);
    while (s.meta.monthIndex < need(file(s)).expires - 2) play(s);
    // The investors called two months before maturity pay as it matures, and the fund misses that month's interest.
    for (let m = 0; m < 2; m++) { expect(called().length).toBeGreaterThan(0); play1({ delayed: called().map((i) => i.id) }); }
    notices(s, { notices: [{ id: 1, status: 'missed' }] });
    const owed = need(file(s)).arrears;
    expect(file(s)).toMatchObject({ funded: 0, late: 1 });
    expect(owed).toBeGreaterThan(0);
    sound(engine, s);
    play(s, 2);
    expect(file(s)).toMatchObject({ funded: 0, arrears: 0, missed: owed });
    sound(engine, s);
    if (end === 'cure') {
      notices(s, { notices: [{ id: 1, status: 'cure', verified: true }] });
      expect(need(row(s)?.ndfi?.tape.find((t) => t.id === 1)).coupon).toBe(owed);
    } else {
      play(s, 2);
      expect(need(row(s)?.ndfi)).toMatchObject({ charged: 0 });
    }
    expect(file(s)).toBeUndefined();
    sound(engine, s);
  });
});

describe('warehouse lines', () => {
  const { engine, play, row, notices } = lines;
  const active = () => { const s = lines.opening(); play(s, 10); return s; };
  const late = (s: GameState) => need(row(s)?.warehouse?.book.lines.find((f) => f.id === 1)).parcels.filter((r) => r.late);

  it.each(kinds(3))('pays all it missed over %i months when it catches up, at each month’s rate', (months) => {
    const s = active(), owed = new Map<string, number>();
    for (let m = 0; m < months; m++) {
      notices(s, { notices: [{ id: 1, status: 'missed' }] });
      const tape = need(row(s)?.warehouse).tape.filter((r) => r.owner === 1 && r.action === 'delinquent');
      expect(tape.length).toBeGreaterThan(0);
      for (const r of late(s)) {
        // A late loan is out the whole month: thirty days at the month's SOFR and its own spread.
        owed.set(r.id, (owed.get(r.id) ?? 0) + Math.round((r.amount * (s.rates.sofr + r.spread) * 30) / 360));
        expect(r.missed).toBe(owed.get(r.id));
      }
      expect(tape.every((r) => r.interest === 0)).toBe(true);
      sound(engine, s);
    }
    const spread = new Map(late(s).map((r) => [r.id, r.spread]));
    notices(s, { notices: [{ id: 1, status: 'cure' }] });
    const x = need(row(s)?.warehouse), paid = x.tape.filter((r) => owed.has(r.id));
    expect(paid.length).toBe(owed.size);
    for (const r of paid) expect(r.interest).toBe(need(owed.get(r.id)) + Math.round((r.amount * (s.rates.sofr + need(spread.get(r.id))) * r.days) / 360));
    expect(booked(engine, s, 'ndfi_warehouse', '4140')).toBe(-x.tape.reduce((n, r) => n + r.interest, 0) - x.earned);
    expect(late(s)).toEqual([]);
    expect(x.book.lines.flatMap((f) => f.parcels).some((r) => r.missed !== undefined)).toBe(false);
    sound(engine, s);
  });
  it('pays it once, where the loan itself cannot be settled in the month it catches up', () => {
    const s = active();
    notices(s, { notices: [{ id: 1, status: 'missed' }] });
    const owed = new Map(late(s).map((r) => [r.id, need(r.missed)]));
    expect(owed.size).toBeGreaterThan(0);
    s.incidents.tail = 1;
    notices(s, { notices: [{ id: 1, status: 'cure' }] });
    const month = (id: string) => { const r = need(row(s)?.warehouse?.tape.find((t) => t.id === id)); return { ...r, own: Math.round((r.amount * r.rate * r.days) / 360) }; };
    for (const [id, missed] of owed) expect(month(id)).toMatchObject({ action: 'carry', interest: month(id).own + missed });
    s.incidents.tail = 0;
    play(s);
    for (const id of owed.keys()) expect(month(id).interest).toBe(month(id).own);
    sound(engine, s);
  });
  it('pays nothing it missed when the line fails', () => {
    const s = active();
    notices(s, { notices: [{ id: 1, status: 'missed' }] });
    expect(late(s).length).toBeGreaterThan(0);
    notices(s, { notices: [{ id: 1, status: 'failed' }] });
    expect(need(row(s)?.warehouse).tape.filter((r) => r.owner === 1 && r.action === 'charge').every((r) => r.interest === 0)).toBe(true);
    sound(engine, s);
  });
});

describe('loans to other banks', () => {
  const { engine, play, row, notices } = banks;
  const first = (s: GameState) => need(row(s)?.interbank?.banks.find((x) => x.id === 1));
  const notice = (s: GameState, status: string) => notices(s, { recall: false, notices: [{ id: 1, status }] } as never);
  const month = (s: GameState) => Math.round((first(s).drawn * need(row(s)?.interbank).lending) / 12);

  it.each(['missed', 'nonaccrual'].flatMap((how) => kinds(5).map((n) => [how, n] as const)))('after %s, pays all of %i months when it catches up', (how, months) => {
    const s = banks.opening(); play(s, 4);
    let owed = 0;
    for (let m = 0; m < months; m++) {
      if (m === 0) notice(s, how); else play(s);
      owed += month(s);
      const x = first(s);
      expect([x.loanDue, x.missed ?? 0]).toEqual(x.nonaccrual ? [0, owed] : [owed, 0]);
      sound(engine, s);
    }
    notice(s, 'current');
    const x = need(row(s)?.interbank);
    expect(need(x.tape.find((t) => t.id === 1)).collected).toBe(owed + month(s));
    expect(first(s)).toMatchObject({ loanDue: 0, late: 0, nonaccrual: false });
    expect(first(s).missed).toBeUndefined();
    expect(booked(engine, s, 'business.1', '4140', true)).toBe(-x.interest);
    sound(engine, s);
  });
  it('counts a month in which nothing could be settled after it stopped accruing', () => {
    const s = banks.opening(); play(s, 4);
    notice(s, 'nonaccrual');
    let owed = month(s);
    notice(s, 'blocked');
    owed += month(s);
    expect(first(s)).toMatchObject({ blocked: true, nonaccrual: true, loanDue: 0, missed: owed });
    sound(engine, s);
    notice(s, 'current');
    expect(need(row(s)?.interbank?.tape.find((t) => t.id === 1)).collected).toBe(owed + month(s));
  });
  it('are held to the other bank’s own reckoning of what it missed', () => {
    const s = banks.opening(); play(s, 4);
    notice(s, 'nonaccrual');
    const x = need(row(s)?.interbank), at = s.meta.monthIndex - 1;
    const by = (more: number) => () => reciprocal(x.tape, x.rate, x.lending, x.placement, x.fees, at, x.banks.map((r) => (r.id === 1 ? { ...r, missed: need(r.missed) + more } : r)));
    expect(by(0)()).toEqual(x.mirror);
    expect(by(1)).toThrow('Unreconciled respondent 1');
    expect(by(-1)).toThrow('Unreconciled respondent 1');
  });
  it('keeps what it owes while nothing can be settled, and pays nothing of it if it fails', () => {
    const s = banks.opening(); play(s, 4);
    notice(s, 'nonaccrual');
    const owed = first(s).missed;
    expect(owed).toBe(month(s));
    s.incidents.tail = 1;
    notice(s, 'current');
    // Back on accrual, and nothing paid: what it missed stays off income until it is.
    expect(first(s)).toMatchObject({ missed: owed, loanDue: month(s), blocked: true });
    sound(engine, s);
    s.incidents.tail = 0;
    const paid = engine.load(engine.save(s)), due = first(s).loanDue;
    play(paid);
    expect(need(row(paid)?.interbank?.tape.find((t) => t.id === 1)).collected).toBe(need(owed) + due + month(paid));
    const stopped = engine.load(engine.save(s));
    stopped.incidents.tail = 1;
    notice(stopped, 'failed');
    expect(first(stopped)).toMatchObject({ failed: true, blocked: true, loanDue: 0 });
    expect(first(stopped).missed).toBeUndefined();
    notice(s, 'failed');
    expect(first(s).missed).toBeUndefined();
    expect(need(row(s)?.interbank).tape.find((t) => t.id === 1)).toMatchObject({ collected: 0, defaulted: true });
    sound(engine, s);
  });
});

describe('securitized loans', () => {
  const q = bankConfig.securitization, market = { base: 0.04, stress: 1, noise: 0 };
  const tape: Tape = { product: 'auto_direct', kind: 'auto', amount: 1e10, weight: 1, severity: 0.5, coupon: 0.08, loss: 0.03, remaining: 48, weak: 0, prepay: 0.1, fees: 0, costs: 0, acl: 1e8 };
  const order: PoolOrder = { product: tape.product, senior: 0.8, mezzanine: 0.1, retain: 0.05, limit: 0.15, isolated: true, exchange: true, control: false, fundInstead: false,
    bid: 1e11, trustee: 'trustee', rating: 'A', servicing: 'retained', picks: [{ tier: 1, vintage: 0, amount: tape.amount }] };

  it.each([false, true])('pay what they missed into the trust, kept on the books %s, and its holders have their share', (kept) => {
    let p: Pool = originate(q, tape, { ...order, control: kept, fundInstead: kept }, market).pool, total = 0;
    // The late loans by the months each has missed. Those that catch up and those that default are drawn alike from all of them.
    let behind: number[] = [];
    for (let month = 1; p.stock + p.due; month++) {
      const f = waterfall(q, p, market), cure = p.late ? f.f.cured / p.late : 0, gone = p.late ? f.f.defaults / p.late : 0;
      const paid = behind.reduce((n, amount, i) => n + (amount * cure * (i + 1) * tape.coupon) / 12, 0);
      const paying = p.stock - p.late + f.f.cured - f.f.missed;
      expect(Math.abs(f.f.interest - Math.round((paying * tape.coupon) / 12) - paid)).toBeLessThan(3);
      total += paid;
      behind = [f.f.missed, ...behind.map((amount) => amount * (1 - cure - gone))];
      const owed = behind.reduce((n, amount, i) => n + (amount * (i + 1) * tape.coupon) / 12, 0);
      expect(Math.abs((f.pool.missed ?? 0) - owed)).toBeLessThan(3);
      // All of it is distributed: the servicer's fee, the promised coupons, then the residual, each holder by what it holds.
      expect(f.out.reduce((n, x) => n + x.interest, 0) + f.fee).toBe(f.f.interest);
      // 2026-12-29, the review of Phase 9, 3.1: a residual written off is still its owners', all the bank's where it borrowed. Was nothing to the bank.
      f.out.forEach((x, i) => expect(x.keptInterest).toBe(need(p.notes[i]).par ? Math.round((x.interest * need(p.notes[i]).held) / need(p.notes[i]).par) : Math.ceil(x.interest * (kept && i === 2 ? 1 : order.retain))));
      p = f.pool;
    }
    expect(p.missed).toBeUndefined();
    expect(total).toBeGreaterThan(1e6);
  });
  it('are worth what they will pay, and a pool in a game saves, loads and pays it in cash', () => {
    const { engine, play } = serviced, s = trusts.openDesk();
    expect(trusts.issue(s, trusts.ticket(s)).reason).toBe('');
    let caught = 0;
    for (let m = 0; m < 10; m++) {
      play(s);
      const r = need(need(s.entityBooks?.trusts?.[0]?.history.at(-1)).receipts[0]), { pool } = r.opening, { f } = r.flow;
      caught += f.interest - Math.round(((pool.stock - pool.late + f.cured - f.missed) * pool.t.coupon) / 12);
      expect(booked(engine, s, 'business.1', '4226', true)).toBe(-r.flow.earned);
      if (m % 3 === 0) sound(engine, s);
    }
    expect(caught).toBeGreaterThan(0);
  });
});

describe('home loans serviced for others', () => {
  const stages = [['30 days', 'miss'], ['60 days', 'sixty'], ['90 days', 'ninety']] as const;
  const q = bankConfig.servicing;
  /** $200,000 delivered in month 0, on a catalog whose odds a test sets. Half falls behind in month 1 (30 days), or some is in trouble. */
  function lent(ginnie: boolean, external = false) {
    const c = buildCatalog(bankConfig), p = c.loans.findIndex((x) => x.id === (ginnie ? 'res_fha_va' : 'res_1st_fixed30'));
    const x: ServicingCohort = newPool(c, 0, p, external ? 'external' : 'direct', ginnie, 0.06, 20000000);
    const odds = (o: Partial<Record<'late' | 'lateCure' | 'cure60' | 'roll60' | 'cure90' | 'roll90', number>>) => { for (const [k, v] of Object.entries(o)) (c.credit[k as 'late'] as Float64Array)[p] = v; };
    let month = 0;
    const play = (stress = 0) => { const h = servicingRow(++month); collect(c, x, h, 0.06, 0.04, stress, false); expect(h.collections + h.advanced - h.fees).toBe(h.remitted); return h; };
    odds({ late: 0, lateCure: 0, cure60: 0, roll60: 0, cure90: 0, roll90: 0 });
    return { x, odds, play, behind: () => x.miss + x.trouble + x.sixty + x.ninety };
  }
  it.each(stages.flatMap(([name, stage]) => kinds(5).flatMap((months) => [false, true].map((ginnie) => [name, stage, months, ginnie] as const))).filter(([, stage, months]) => months >= { miss: 1, sixty: 2, ninety: 3 }[stage]))(
    'at %s (%s) for %i months earn the fee of each month missed, government %s', (_, stage, months, ginnie) => {
      const { x, odds, play, behind } = lent(ginnie), strip = ginnie ? q.ginnie : q.conventional;
      if (stage === 'miss') odds({ late: 0.5 });
      play(stage === 'miss' ? 0 : 40);
      odds({ late: 0 });
      const amount = behind();
      expect(amount).toBeGreaterThan(100000);
      // The month it catches up is the last it does not pay: it was late as that month opened.
      for (let m = 1; m <= months; m++) {
        if (stage === 'ninety' && m === 2) odds({ roll60: 1 });
        if (stage === 'ninety' && m === 3) odds({ roll60: 0 });
        if (m === months) odds({ lateCure: 1, cure60: stage === 'sixty' ? 1 : 0, cure90: 1 });
        // Trouble is one month from sixty days, and two from ninety.
        const paying = x.par - behind(), h = play();
        const cured = h.cured;
        expect(cured).toBe(m === months ? amount : 0);
        expect(h.fees).toBe(Math.round((paying * strip) / 12) + (cured ? Math.round((amount * months * strip) / 12) : 0));
      }
    });
  it('earn nothing on those that default, and all of it on those paid off at the end', () => {
    const { x, odds, play } = lent(false);
    odds({ late: 0.5 }); play(); odds({ late: 0 });
    const amount = x.miss;
    for (let m = 2; m < 360; m++) play();
    const paying = x.par - x.miss, h = play();
    expect(x.par).toBe(0);
    expect(h.fees).toBe(Math.round((paying * q.conventional) / 12) + Math.round((amount * 359 * q.conventional) / 12));
    const y = lent(false);
    y.play(40); y.play(); y.odds({ roll60: 1 }); y.play();
    expect(y.x.ninety).toBeGreaterThan(0);
    y.odds({ roll90: 1 });
    const left = y.x.par - y.behind(), gone = y.play();
    expect(gone.defaults).toBeGreaterThan(0);
    expect(gone.fees).toBe(Math.round((left * q.conventional) / 12));
    expect(y.x.missed).toBeUndefined();
  });
  it('for a fee per file bring the servicer no more, and the investors their interest', () => {
    const { x, odds, play } = lent(false, true);
    odds({ late: 0.5 }); play(); odds({ late: 0 }); play();
    odds({ lateCure: 1 });
    const amount = x.miss, before = x.par - amount, h = play();
    expect(h.fees).toBe(0);
    expect(h.collections - h.scheduled - h.prepaid).toBe(Math.round((before * 0.06) / 12) + Math.round((amount * 2 * 0.06) / 12));
  });
  it('are kept by a save and refused where they cannot be', () => {
    const { engine, funded, play } = serviced, s = funded();
    let seen = 0;
    for (let m = 0; m < 12; m++) {
      play(s);
      const copy = engine.load(engine.save(s));
      seen += need(s.entityBooks?.servicing?.[0]).cohorts.filter((x) => x.missed).length;
      expect(engine.hash(copy)).toBe(engine.hash(s));
    }
    expect(seen).toBeGreaterThan(0);
    for (const spoil of [
      (x: ServicingCohort) => { need(x.missed)[1] = 1; },
      (x: ServicingCohort) => { need(x.missed)[0] = x.miss * 400; },
      (x: ServicingCohort) => { need(x.missed)[2] = Math.max(0, x.sixty - 1); },
      (x: ServicingCohort) => { need(x.missed)[0] = 0.5; },
    ]) {
      const bad = structuredClone(s), x = need(need(bad.entityBooks?.servicing?.[0]).cohorts.find((y) => y.missed && y.sixty));
      spoil(x);
      expect(() => engine.load(engine.save(bad))).toThrow();
    }
  });
});
