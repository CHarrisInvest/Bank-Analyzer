/** The community bank leverage ratio (10 §4.3; the owner, 29 December 2026, 9.R.1): elected by a bank that meets all four tests, with grace for one that met them and slipped. */
import { bankConfig, MANAGEMENT_STYLES } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { issue, openDesk, ticket } from '../bin/securitization';
import { setup } from '../bin/servicing';
import { cblrStatus, cblrTests, checkCapital, measureCapital, type CblrTest } from '../src/bank/capital';
import { createEngine, leafOf, type CblrStatus, type GameState } from '../src/index';
import { need } from './syndication-fixture';

const TESTS: readonly CblrTest[] = ['assets', 'offBalance', 'trading', 'leverage'];
/** An engine whose limits a test may move, as a bank that grows, lends or trades would stand to them. */
function bench() {
  const cblr = { ...bankConfig.capital.cblr }, securitization = { ...bankConfig.securitization } as { tradingLimit: number };
  const config = { ...bankConfig, capital: { ...bankConfig.capital, cblr }, securitization } as unknown as typeof bankConfig;
  const engine = createEngine(config, { checkInvariants: true }), { cblr: rule } = bankConfig.capital;
  /** Moves one limit past where the bank stands, so that it fails that test alone. */
  const fail = (s: GameState, test: CblrTest) => {
    const now = engine.capital(s).cblr.tests[test].value;
    if (test === 'assets') cblr.maxTotalAssets = now / 2;
    // This bank has promised its borrowers nothing: a limit under nothing stands for commitments past one (`capital.test.ts` has them real).
    if (test === 'offBalance') cblr.maxOffBalanceShareOfAssets = -0.01;
    if (test === 'trading') securitization.tradingLimit = now / 2;
    if (test === 'leverage') { cblr.minLeverage = now + 0.5; cblr.graceMinLeverage = now / 2; }
  };
  const mend = () => { Object.assign(cblr, rule); securitization.tradingLimit = bankConfig.securitization.tradingLimit; };
  const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
  const elect = (s: GameState, cblrElected = true) => engine.submitDecisions(s, { cblrElected });
  return { engine, cblr, fail, mend, play, elect, status: (s: GameState) => need(s.bank.capital).cblr, told: (s: GameState, kind: string) => s.alerts.filter((a) => a.kind === kind && a.month === s.meta.monthIndex - 1).length };
}
/** A bank that keeps notes of a pool it sold, which are trading assets. */
const start = (() => {
  let kept: Uint8Array | undefined;
  return (engine: ReturnType<typeof bench>['engine']) => {
    if (!kept) { const s = openDesk(); issue(s, ticket(s)); kept = engine.save(s); }
    return engine.load(kept);
  };
})();

describe('the four tests', () => {
  const { engine } = bench(), { catalog } = engine, closing = new Float64Array(catalog.chart.leaves.length), at = (code: string) => leafOf(catalog.chart, code), total = 40_000_000_000;
  const book = (trading: readonly [string, number][]) => { const b = closing.slice(); for (const [code, n] of trading) b[at(code)] = n; return b; };
  const status = (b: Float64Array, o: { totalAssets?: number; offBalanceSheet?: number; leverageRatio?: number }, before: CblrStatus) =>
    cblrStatus(catalog, b, { cblrElected: true, cblrGraceQuartersUsed: 0, cblrGraceHistory: 0, totalAssets: total, offBalanceSheet: 0, leverageRatio: 0.1, ...o }, before);
  it.each([
    ['assets', book([]), { totalAssets: 999_999_999_999 }, book([]), { totalAssets: 1_000_000_000_000 }],
    ['offBalance', book([]), { offBalanceSheet: total / 4 }, book([]), { offBalanceSheet: total / 4 + 1 }],
    // Assets and liabilities alike: notes, swaps with a gain, bonds in hand, and swaps with a loss.
    ['trading', book([['1340', 5e8], ['1345', 5e8], ['1350', 5e8], ['2375', -5e8]]), {}, book([['1340', 5e8], ['1345', 5e8], ['1350', 5e8], ['2375', -5e8 - 1]]), {}],
    ['leverage', book([]), { leverageRatio: 0.0801 }, book([]), { leverageRatio: 0.08 }],
  ] as const)('%s: met at its limit and not past it, by itself', (id, met, meets, missed, misses) => {
    const position = (o: object) => ({ totalAssets: total, offBalanceSheet: 0, leverageRatio: 0.1, ...o });
    expect(TESTS.filter((x) => !cblrTests(catalog, met, position(meets))[x].pass)).toEqual([]);
    expect(TESTS.filter((x) => !cblrTests(catalog, missed, position(misses))[x].pass)).toEqual([id]);
    for (const before of ['notElected', 'qualifying', 'grace', 'notQualifying'] as const) {
      expect(status(met, meets, before)).toBe('qualifying');
      expect(status(missed, misses, before)).toBe(before === 'qualifying' || before === 'grace' ? 'grace' : 'notQualifying');
    }
  });
  it('leave no grace at 7% or under, whichever is missed', () => {
    expect(status(book([]), { leverageRatio: 0.0701 }, 'qualifying')).toBe('grace');
    expect(status(book([]), { leverageRatio: 0.07 }, 'qualifying')).toBe('notQualifying');
    expect(status(book([]), { leverageRatio: 0.07, offBalanceSheet: total }, 'grace')).toBe('notQualifying');
  });
});

describe('an election', () => {
  it.each(TESTS)('is refused to a bank that misses one test alone, on the page, by the order and in a save: %s', (test) => {
    const b = bench(), { engine } = b, s = start(engine);
    expect(engine.capital(s).cblr).toMatchObject({ bars: [], elected: false });
    expect(Object.values(engine.capital(s).cblr.tests).map((x) => x.pass)).toEqual([true, true, true, true]);
    expect(engine.capital(s).cblr.tests.trading.value).toBeGreaterThan(0);
    b.fail(s, test);
    const { bars, tests } = engine.capital(s).cblr;
    expect(bars).toEqual([test]);
    expect(TESTS.filter((x) => !tests[x].pass)).toEqual([test]);
    expect(b.elect(s)).toEqual({ ok: false, issues: [{ control: 'cblrElected', code: 'notAllowed' }] });
    expect(s.settings.cblrElected).toBe(false);
    s.settings.cblrElected = true;
    expect(() => engine.load(engine.save(s))).toThrow('leverage ratio');
    // Nor by an election said to be in force, which the last close knows nothing of.
    s.bank.cblrElected = true;
    expect(engine.capital(s).cblr.bars).toEqual([test]);
    expect(() => engine.load(engine.save(s))).toThrow('leverage ratio');
    s.bank.cblrElected = false;
    b.mend();
    expect(engine.load(engine.save(s)).settings.cblrElected).toBe(true);
  });

  it('holds from the end of its own month, a quarter’s or not, if all four are met then too', () => {
    const b = bench(), s = start(b.engine);
    while (s.meta.monthIndex % 3) b.play(s);
    expect(b.elect(s).ok).toBe(true);
    const twin = b.engine.load(b.engine.save(s));
    b.play(s);
    expect([b.status(s), s.bank.cblrGraceHistory, need(s.bank.capital).monthsIntoQuarter]).toEqual(['qualifying', 0, 1]);
    expect(b.engine.hash(b.engine.load(b.engine.save(s)))).toBe(b.engine.hash(s));
    expect(b.engine.forecast(b.engine.loadForecast(b.engine.forecastPacket(s)), { months: 3 })).toEqual(b.engine.forecast(s, { months: 3 }));
    // Missed at that first month end, it never came in: no grace, and the player is told why.
    b.fail(twin, 'offBalance');
    b.play(twin);
    expect([b.status(twin), need(twin.bank.capital).category === 'wellCapitalized', b.told(twin, 'cblrGrace'), b.told(twin, 'cblrLeft')]).toEqual(['notQualifying', true, 0, 1]);
    expect(twin.alerts.findLast((a) => a.kind === 'cblrLeft')).toMatchObject({ severity: 'amber', policy: 'offBalance' });
    expect(need(twin.bank.capital).buffer).not.toBeNull();
    // It comes in when it meets them, with no new election.
    b.mend();
    b.play(twin);
    expect(b.status(twin)).toBe('qualifying');
  });

  it('may be made before the first close, which decides', () => {
    for (const least of [0.08, 0.999]) {
      const b = bench(), s = b.engine.newGame(setup);
      b.cblr.minLeverage = least;
      expect(b.engine.capital(s).cblr.bars).toEqual([]);
      expect(b.elect(s).ok).toBe(true);
      expect(b.engine.load(b.engine.save(s)).settings.cblrElected).toBe(true);
      b.play(s);
      expect(b.status(s)).toBe(least === 0.08 ? 'qualifying' : 'notQualifying');
      expect(s.bank.cblrGraceHistory).toBe(0);
    }
  });

  it('that stands may be sent again, or taken back and made again within the month; one given up for a month is a new one', () => {
    const b = bench(), s = start(b.engine);
    expect(b.elect(s).ok).toBe(true);
    b.play(s);
    b.fail(s, 'leverage');
    b.play(s);
    expect(b.status(s)).toBe('grace');
    expect(b.engine.capital(s).cblr.bars).toEqual([]);
    for (const elected of [true, false, true]) expect(b.elect(s, elected).ok).toBe(true);
    expect(b.elect(s, false).ok).toBe(true);
    b.play(s);
    expect(b.status(s)).toBe('notElected');
    expect(b.engine.capital(s).cblr.bars).toEqual(['leverage']);
    expect(b.elect(s).ok).toBe(false);
  });

  it('is nobody’s but the player’s: no style of the house makes it', () => {
    const b = bench();
    for (const style of MANAGEMENT_STYLES) {
      const s = b.engine.newGame({ ...setup, style });
      b.play(s, 4);
      expect([s.settings.cblrElected, s.bank.cblrElected], style).toEqual([false, false]);
    }
  });
});

describe('a bank the framework holds', () => {
  const held = () => { const b = bench(), s = start(b.engine); expect(b.elect(s).ok).toBe(true); do b.play(s); while (s.meta.monthIndex % 3); expect(b.status(s)).toBe('qualifying'); return { ...b, s }; };

  it.each(TESTS)('is in grace when it slips on one test alone, for four quarters and no more: %s', (test) => {
    const { s, ...b } = held();
    b.fail(s, test);
    b.play(s);
    expect([b.status(s), need(s.bank.capital).wellCapitalized, b.told(s, 'cblrGrace'), s.bank.cblrGraceQuartersUsed]).toEqual(['grace', true, 1, 0]);
    for (let k = 1; k < 12; k++) { b.play(s); b.fail(s, test); expect(b.status(s), `month ${k}`).toBe('grace'); }
    expect([s.bank.cblrGraceQuartersUsed, s.bank.cblrGraceHistory]).toEqual([4, 0b1111]);
    b.play(s);
    expect([b.status(s), b.told(s, 'cblrLeft')]).toEqual(['notQualifying', 1]);
    b.mend();
    b.play(s);
    expect(b.status(s)).toBe('qualifying');
  }, 60_000);

  it('is out at once at or under the lower line, and comes back by meeting all four, not by way of grace', () => {
    const { s, ...b } = held(), leverage = () => need(s.bank.capital).leverageRatio;
    Object.assign(b.cblr, { minLeverage: leverage() + 0.5, graceMinLeverage: leverage() + 0.4 });
    b.play(s);
    expect([b.status(s), b.told(s, 'cblrLeft')]).toEqual(['notQualifying', 1]);
    b.cblr.graceMinLeverage = 0.01;
    b.play(s, 2);
    expect([b.status(s), s.bank.cblrGraceHistory]).toEqual(['notQualifying', 0]);
    b.mend();
    b.play(s);
    expect(b.status(s)).toBe('qualifying');
    b.fail(s, 'offBalance');
    b.play(s);
    expect(b.status(s)).toBe('grace');
  });

  it('cannot be saved as in grace where it never was, nor out where it is', () => {
    const { s, ...b } = held();
    b.fail(s, 'offBalance');
    const alter = (cblr: CblrStatus, before?: CblrStatus) => {
      const x = structuredClone(s), last = need(x.closes.at(-1)).bank;
      if (before) { const was = need(x.closes.at(-2)).bank; Object.assign(was, { capital: { ...was.capital, cblr: before } }); }
      Object.assign(last, { capital: { ...last.capital, cblr } });
      x.bank.capital = { ...need(x.bank.capital), cblr };
      return () => b.engine.load(b.engine.save(x));
    };
    b.mend();
    expect(() => b.engine.load(b.engine.save(s))).not.toThrow();
    for (const other of ['grace', 'notQualifying', 'notElected'] as const) expect(alter(other)).toThrow();
    expect(alter('qualifying', 'grace')).toThrow();
  });

  it('cannot be saved with a position of its own beside its last close', () => {
    const b = bench(), s = start(b.engine), { catalog } = b.engine;
    expect(b.elect(s).ok).toBe(true);
    b.fail(s, 'leverage');
    b.play(s);
    expect([b.status(s), need(s.bank.capital).monthsIntoQuarter < 3]).toEqual(['notQualifying', true]);
    expect(b.engine.load(b.engine.save(s)).bank.capital).toEqual(s.bank.capital);
    // The same month measured as if the framework had held the bank: every figure of the position agrees with the rest, and the close alone does not.
    const x = structuredClone(s), { period, monthsIntoQuarter, monthsOpen, directive, heldToMaturityGain, taxRate } = need(x.bank.capital);
    x.bank.capital = { ...need(x.bank.capital), cblr: 'qualifying' };
    expect(measureCapital(catalog, x.bank, period, { monthsIntoQuarter, monthsOpen, directive, heldToMaturityGain, taxRate }).cblr).toBe('grace');
    expect(checkCapital(catalog, x.bank)).toEqual([]);
    expect(() => b.engine.load(b.engine.save(x))).toThrow();
  });
});
