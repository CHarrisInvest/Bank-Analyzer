/** Who is paid what is left of a pool's interest once the residual has been written off (12 §4.3, 9.24.7; the review of Phase 9, 3.1): its owners.
 * All of it is the bank's on secured funding, and the share it keeps on a sale. What outside investors are due is reckoned here from their notes. */
import { bankConfig, type PoolOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { arranger, reserves, route, ticket } from '../bin/securitization';
import { setup } from '../bin/servicing';
import { entriesBetween } from '../src/accounting/ledger';
import { exposure, originate, waterfall, type Pool, type Tape } from '../src/businesses/trust-pool';
import { consensusPath, createEngine, leafOf, reshapePath, type DecisionPatch, type Engine, type GameState, type NewGameSetup } from '../src/index';
import { fixtureAssets } from './macro-fixture';

const need = <T>(x: T | null | undefined): T => { if (x === null || x === undefined) throw Error('Missing fixture'); return x; };
const sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
const q = bankConfig.securitization, at = (stress: number) => ({ base: 0.04, stress, noise: 0 });
const tape: Tape = { product: 'auto_direct', kind: 'auto', amount: 1e10, weight: 1, severity: 0.5, coupon: 0.08, loss: 0.006, remaining: 48, weak: 0, prepay: 0.08, fees: 0, costs: 0, acl: 6e7 };
const order: PoolOrder = { product: tape.product, senior: 0.8, mezzanine: 0.1, retain: 0.05, limit: 0.15, isolated: true, exchange: true, control: false, fundInstead: true,
  bid: q.demand, trustee: 'trustee', rating: 'A', servicing: 'retained', picks: [{ tier: 1, vintage: 0, amount: tape.amount }] };
function issued(sale: boolean, retain = 0.05): Pool {
  const z = originate(q, tape, { ...order, isolated: sale, retain }, at(1));
  expect([z.reason, z.pool.sale]).toEqual(['', sale]);
  return z.pool;
}

/** What outside investors are due of a month's interest on the two notes that promise a coupon: safest first, each by what it holds, as far as `cash` goes. */
function coupons(p: Pool, cash: number) {
  let outside = 0;
  for (const note of p.notes.slice(0, 2)) {
    const paid = Math.min(cash, Math.round((note.par * note.coupon) / 12));
    cash -= paid;
    outside += paid - (note.par ? Math.round((paid * note.held) / note.par) : 0);
  }
  return { outside, left: cash };
}
/** Of what is left, what goes to outside owners of the residual: by what they hold of it, or what they bought of it once it is written off. */
const residual = (p: Pool, left: number) => { const n = need(p.notes[2]); return p.sale ? left - (n.par ? Math.round((left * n.held) / n.par) : Math.ceil(left * p.retained)) : 0; };

describe('what is left of the interest once the residual is written off', () => {
  it('stays with a bank that borrowed on the loans: sixteen months of stress, then none, and investors get their coupons and no more', () => {
    let p = issued(false), after = 0, over = 0;
    for (let month = 1; p.stock + p.due; month++) {
      const f = waterfall(q, p, at(month <= 16 ? 3 : 1)), gone = need(p.notes[2]).par === 0;
      if (gone) { after += need(f.out[2]).interest; over += f.expense - coupons(p, f.f.interest - f.fee).outside; }
      p = f.pool;
    }
    // Before the review all of it but the bank's own notes went to investors: $966,171.57.
    expect([after, over]).toEqual([96617157, 0]);
  });

  const paths: readonly [string, (month: number) => number, boolean][] = [
    ['no stress', () => 1, false], ['sixteen months of stress', (m) => (m <= 16 ? 3 : 1), true], ['stress to the end', () => 3, true],
    ['stress that comes late', (m) => (m > 6 ? 3 : 1), true], ['stress that comes and goes', (m) => (m % 6 < 4 ? 3 : 1), true],
  ];
  const cases = [false, true].flatMap((sale) => [0.05, 0.2].flatMap((retain) => paths.map(([name, stress, gone]) => ({ way: sale ? 'a sale' : 'secured funding', sale, retain, name, stress, gone }))));
  it.each(cases)('is shared out to the cent every month of $way with $retain kept: $name', ({ sale, retain, stress, gone }) => {
    let p = issued(sale, retain), months = 0, shared = 0;
    for (let month = 1; p.stock + p.due; month++) {
      const f = waterfall(q, p, at(stress(month))), { outside, left } = coupons(p, f.f.interest - f.fee), theirs = residual(p, left);
      expect(need(f.out[2]).interest).toBe(left);
      expect(f.expense).toBe(outside + theirs);
      expect(f.f.interest).toBe(f.fee + outside + theirs + f.earned);
      for (const x of f.out) { expect(x.keptInterest).toBeGreaterThanOrEqual(0); expect(x.keptInterest).toBeLessThanOrEqual(x.interest); }
      if (!need(p.notes[2]).par && left) {
        months++; shared += theirs;
        const kept = need(f.out[2]).keptInterest;
        if (sale) { expect(kept).toBeGreaterThanOrEqual(left * retain); expect(kept).toBeLessThan(left * retain + 1); } else expect(kept).toBe(left);
      }
      p = f.pool;
    }
    expect(months > 0).toBe(gone);
    expect(shared > 0).toBe(gone && sale);
  });

  it('is in what the bank’s part of a sale is worth, at the full charge for a first loss, and runs down to nothing', () => {
    let p = issued(true);
    for (let month = 1; need(p.notes[2]).par; month++) p = waterfall(q, p, at(month <= 16 ? 3 : 1)).pool;
    const note = need(p.notes[2]);
    let worth = 0, live = p;
    for (let month = 1; live.stock + live.due; month++) {
      const f = waterfall(q, live, at(1));
      worth += need(f.out[2]).keptInterest / (1 + note.yield / 12) ** month;
      live = f.pool;
    }
    expect(note.value).toBe(Math.round(worth));
    expect(note.value).toBeGreaterThan(4e6);
    expect([note.held, note.price, note.offered > note.value]).toEqual([0, 0, true]);
    expect(note.weight).toBe(1 / q.capitalRate);
    const others = p.notes.slice(0, 2);
    expect(exposure(p)).toMatchObject({ value: sum(p.notes.map((n) => n.value)), rwa: sum(others.map((n) => n.value * n.weight)) + note.value / q.capitalRate });
    expect(exposure(live)).toEqual({ value: 0, debt: 0, balance: 0, rwa: 0 });
  });
});

describe('in a game', () => {
  const assets = fixtureAssets(), checked = createEngine(bankConfig, { assets, checkInvariants: true }), unchecked = createEngine(bankConfig, { assets, checkInvariants: false });
  const play = (engine: Engine, s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
  const sign = (engine: Engine, s: GameState, p: DecisionPatch) => expect(engine.submitDecisions(s, p)).toMatchObject({ ok: true });
  /** A month in which money is cheap, and buyers of credit are as wary as they get, or not at all. */
  function given(engine: Engine, s: GameState, wary: boolean) {
    const { layout } = engine.catalog.macro, path = { ...consensusPath(need(s.macro).outlook), start: s.meta.monthIndex };
    engine.playAlong(s, reshapePath(engine.catalog.macro, path, (row) => { for (const k of layout.yieldAt) row[k] = 0.01; row[layout.at.bbbSpread] = wary ? 0.2 : 0.014; }), 1);
  }
  let saved: ReturnType<Engine['save']> | undefined;
  function opened(engine: Engine) {
    if (!saved) {
      // The starting data has its own rates.
      const start = { ...setup } as { -readonly [K in keyof NewGameSetup]: NewGameSetup[K] };
      delete start.rates;
      const s = checked.newGame(start);
      sign(checked, s, reserves); play(checked, s);
      sign(checked, s, { business: { month: 1, id: 1, action: 'launch', terms: { line: 'securitization', arranger, route } } }); play(checked, s, 9);
      if (s.businesses.cases[0]?.status === 'expired') sign(checked, s, { business: { month: 10, id: 1, action: 'renew' } });
      play(checked, s);
      sign(checked, s, { entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: route.platformCents }] });
      play(checked, s, 6);
      saved = checked.save(s);
    }
    return engine.load(saved);
  }
  /** Saved, loaded and carried on, and projected from its packet: the same game, whether the invariants are checked or not. */
  function sound(engine: Engine, s: GameState) {
    const copies = [engine.load(engine.save(s)), checked.load(engine.save(s)), unchecked.load(engine.save(s))];
    for (const copy of copies) expect(engine.hash(copy)).toBe(engine.hash(s));
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 2 })).toEqual(engine.forecast(s, { months: 2 }));
    const own = structuredClone(s);
    play(engine, own); play(engine, need(copies[0])); play(checked, need(copies[1])); play(unchecked, need(copies[2]));
    for (const copy of copies) expect(engine.hash(copy)).toBe(engine.hash(own));
  }

  it.each([[false, true], [false, false], [true, true], [true, false]])('is posted as it is paid, sold %s and checked %s, after the residual is written off', (sale, checks) => {
    const engine = checks ? checked : unchecked, s = opened(engine), { roles, chart } = engine.catalog;
    sign(engine, s, { securitization: { id: 1, month: s.meta.monthIndex, issue: { ...ticket(s), senior: 0.8, mezzanine: 0.17, isolated: sale, fundInstead: true } } });
    given(engine, s, false);
    const last = () => need(need(s.entityBooks?.trusts?.[0]).history.at(-1));
    expect([last().reason, need(last().placed).result.pool.sale]).toEqual(['', sale]);
    const posted = (source: string, code: string) => entriesBetween(s.bank.ledger, last().month, last().month).filter((e) => e.source === source)
      .flatMap((e) => e.lines).filter((l) => l.dims?.line === 'business.1' && l.account === leafOf(chart, code)).reduce((n, l) => n + l.amount, 0);
    let months = 0;
    for (let k = 1; ; k++) {
      if (k > 60) throw Error('It never closed');
      if (k <= 17) given(engine, s, true); else play(engine, s);
      const [r] = last().receipts;
      if (!r) break;
      const p = r.opening.pool, { flow } = r, gone = need(p.notes[2]).par === 0, { outside, left } = coupons(p, flow.f.interest - flow.fee), theirs = residual(p, left);
      if (sale) {
        const kept = flow.f.interest - flow.fee - outside - theirs;
        expect([posted('trust.interest', '4226'), posted('trust.interest', roles.cash)]).toEqual([0 - kept, kept]);
        expect(need(s.bank.ledger.periods.at(-1)).closing[leafOf(chart, '1340')]).toBe(sum(flow.pool.notes.map((n) => n.value)));
      } else {
        expect([posted('trust.coupon', '5240'), posted('trust.coupon', roles.cash)]).toEqual([outside, 0 - outside - flow.fee]);
        expect(posted('trust.interest', roles.cash)).toBe(flow.f.interest);
        expect(need(s.bank.ledger.periods.at(-1)).closing[leafOf(chart, '2235')]).toBe(0 - sum(flow.pool.notes.map((n) => n.par - n.held)));
      }
      const balance = need(engine.statements(s).balance);
      expect(balance.totalAssets).toBe(balance.totalLiabilities + balance.totalEquity);
      // The first month without a residual, and one long after.
      if (gone && left) { months++; if (months === 1 || months === 20) sound(engine, s); }
    }
    expect(months).toBeGreaterThan(20);
    expect(s.bank.trustPositions).toEqual([]);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
  });
});
