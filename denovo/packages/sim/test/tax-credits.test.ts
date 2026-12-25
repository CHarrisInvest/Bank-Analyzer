import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { carriedCredits, closeCreditYear, creditMonth, creditRoom, earnCredits, heldSupport, restrictCredits, roomInCredits, roomSpent, shareCredits, supportedCredits, takeBack, useCredits, usedNow, type CreditYear } from '../src/bank/tax-credits';

const row = (year: number, earned: number, o: Partial<CreditYear> = {}): CreditYear => ({ year, earned, used: 0, now: 0, lost: 0, expired: 0, back: 0, ...o });
const nows = (rows: readonly CreditYear[]) => rows.map((r) => r.now);
/** Every row accounts for what it earned, and nothing is under zero. */
const whole = (rows: readonly CreditYear[]) => rows.every((r) => r.earned - r.used - r.now - r.lost - r.expired >= 0 && r.back <= r.used && Object.values(r).every((n) => Number.isSafeInteger(n) && n >= 0));

describe('one credit, used once (17 §2)', () => {
  it('pays at most three quarters of the tax and carries the rest with its year', () => {
    // 2027: $1,000.00 earned against $800.00 of tax. $600.00 is used and $200.00 is paid.
    const first = useCredits(earnCredits([], 2027, 100_000), creditRoom(80_000, 0.75));
    expect([first.used, 80_000 - first.used, carriedCredits(first.rows)]).toEqual([60_000, 20_000, 40_000]);
    const closed = closeCreditYear(first.rows, 2027, 20);
    expect(closed.rows).toEqual([row(2027, 100_000, { used: 60_000 })]);
    // 2028: another $1,000.00 against $2,000.00. The old $400.00 goes first, and $1,400.00 fits in $1,500.00.
    const second = useCredits(earnCredits(closed.rows, 2028, 100_000), creditRoom(200_000, 0.75));
    expect([second.used, nows(second.rows), carriedCredits(second.rows)]).toEqual([140_000, [40_000, 100_000], 0]);
  });
  it('gives credits back to their own year when a later loss lowers the tax, and earns nothing again', () => {
    const rows = earnCredits([row(2027, 100_000, { used: 60_000 })], 2028, 100_000);
    const june = useCredits(rows, creditRoom(200_000, 0.75));
    const september = useCredits(june.rows, creditRoom(100_000, 0.75));
    expect([september.used, nows(september.rows), carriedCredits(september.rows)]).toEqual([75_000, [40_000, 35_000], 65_000]);
    const loss = useCredits(september.rows, creditRoom(-1, 0.75));
    expect([loss.used, carriedCredits(loss.rows)]).toEqual([0, 140_000]);
    expect(useCredits(loss.rows, creditRoom(200_000, 0.75))).toEqual(june);
  });
  it('stops at the limit to the cent, and rounds it half up', () => {
    const rows = [row(2027, 75_000)];
    expect([74_999, 75_000, 75_001].map((n) => useCredits(rows, n).used)).toEqual([74_999, 75_000, 75_000]);
    expect([creditRoom(2, 0.75), creditRoom(1, 0.75), creditRoom(-5, 0.75)]).toEqual([2, 1, 0]);
  });
  it('ends what is left after twenty years, once that year has had its use', () => {
    const rows = [row(2027, 100_000, { used: 60_000 }), row(2030, 5_000)];
    expect(closeCreditYear(useCredits(rows, 0).rows, 2046, 20).rows).toEqual(rows);
    expect(closeCreditYear(useCredits(rows, 1_500).rows, 2047, 20).rows).toEqual([row(2027, 100_000, { used: 61_500, expired: 38_500 }), row(2030, 5_000)]);
  });
  it('takes back what is unused first, and only the rest as tax', () => {
    // 2028 closed with $350.00 used and $650.00 carried; 2027 was used in full.
    const rows = [row(2027, 100_000, { used: 100_000 }), row(2028, 100_000, { used: 35_000 })];
    const once = takeBack(rows, [[2027, 30_000], [2028, 70_000]]);
    expect(once.tax).toBe(35_000);
    expect(once.rows).toEqual([row(2027, 100_000, { used: 100_000, back: 30_000 }), row(2028, 100_000, { used: 35_000, lost: 65_000, back: 5_000 })]);
    expect(takeBack(once.rows, [[2027, 70_000], [2028, 30_000]]).tax).toBe(100_000);
    expect(() => takeBack(once.rows, [[2027, 70_001]])).toThrow(/more credits/);
    expect(() => takeBack(rows, [[2029, 1]])).toThrow(/more credits/);
  });
  it('takes this year’s credits back without a tax, whatever has been used of them so far', () => {
    const used = useCredits([row(2028, 50_000)], 50_000);
    const { rows, tax } = takeBack(used.rows, [[2028, 20_000]]);
    expect([tax, useCredits(rows, 50_000).used]).toEqual([0, 30_000]);
  });
  it('changes nothing it is given, and refuses a year out of order', () => {
    const rows = [row(2027, 100), row(2028, 50)];
    const before = structuredClone(rows);
    useCredits(rows, 120); takeBack(rows, [[2027, 10]]); earnCredits(rows, 2028, 5); closeCreditYear(rows, 2060, 20);
    expect(rows).toEqual(before);
    expect(() => earnCredits(rows, 2027, 1)).toThrow(/order/);
  });
});

describe('after a change of owners (17 §4)', () => {
  // June 2028: $400.00 left of 2027 and $500.00 earned so far, $450.00 of it all used against the year's tax to date.
  const june = useCredits([row(2027, 100_000, { used: 60_000 }), row(2028, 50_000)], 45_000).rows;
  const limit = restrictCredits(june, 2028);
  const later = earnCredits(june, 2028, 50_000);
  it('holds old credits to what the yearly limit leaves after losses, at 21%, and leaves new ones free', () => {
    expect(limit).toEqual({ year: 2028, held: 50_000, prior: 45_000, used: 45_000, rest: 45_000 });
    // $1,000.00 of income is left, which covers $210.00 of credits beyond the $450.00 used before.
    expect(roomInCredits(100_000, 0.21)).toBe(21_000);
    const x = useCredits(later, 120_000, [limit], [21_000]);
    expect([x.used, nows(x.rows), x.limits[0]]).toEqual([116_000, [40_000, 76_000], { ...limit, used: 66_000, rest: 24_000 }]);
    const december = closeCreditYear(x.rows, 2028, 20, x.limits);
    expect(december).toEqual({
      rows: [row(2027, 100_000, { used: 100_000 }), row(2028, 100_000, { used: 76_000 })],
      limits: [{ year: 2028, held: 24_000, prior: 0, used: 0, rest: 24_000 }], spent: [21_000],
    });
    expect(roomSpent(21_000, 0.21)).toBe(100_000);
    // 2029: $100.00 earned. Of the old $240.00 only $30.00 fits, and the new is free.
    const next = useCredits(earnCredits(december.rows, 2029, 10_000), 30_000, december.limits, [3_000]);
    expect([next.used, nows(next.rows), carriedCredits(next.rows)]).toEqual([13_000, [0, 3_000, 10_000], 21_000]);
  });
  it('gives use before the change back first come, first used, when a loss follows', () => {
    const x = useCredits(later, 30_000, [limit], [21_000]);
    expect([x.used, nows(x.rows), x.limits[0]?.used, closeCreditYear(x.rows, 2028, 20, x.limits).spent]).toEqual([30_000, [30_000, 0], 30_000, [0]]);
  });
  it('frees what is earned after the credits it held were taken back in the same year', () => {
    // June: $500.00 held, none used. July takes it all back. November earns $500.00: it was never the old owners’.
    const held = useCredits([row(2028, 50_000)], 0).rows;
    const july = takeBack(held, [[2028, 50_000]], [restrictCredits(held, 2028)]);
    expect(july.limits).toEqual([{ year: 2028, held: 0, prior: 0, used: 0, rest: 0 }]);
    const november = useCredits(earnCredits(july.rows, 2028, 50_000), 75_000, july.limits, [0]);
    expect(november.used).toBe(50_000);
    // The same through the return's own months.
    const rules = { limit: 0.75, forward: 20 }, at = { year: 2028, yearEnd: false, earned: 0, taken: [], tax: 0, back: 0 };
    const seven = creditMonth(held, [restrictCredits(held, 2028)], [0], { ...at, taken: [[2028, 50_000]] }, rules);
    expect(creditMonth(seven.rows, seven.limits, [0], { ...at, earned: 50_000, tax: 100_000 }, rules)).toMatchObject({ used: 50_000, current: 50_000 });
    const one = creditMonth(held, [restrictCredits(held, 2028)], [0], { ...at, earned: 50_000, taken: [[2028, 50_000]], tax: 100_000 }, rules);
    expect([one.used, one.limits[0]?.held]).toEqual([50_000, 0]);
    // A part taken back comes first out of what was earned since the change.
    const mixed = takeBack([row(2028, 80_000)], [[2028, 40_000]], [{ year: 2028, held: 50_000, prior: 0, used: 0, rest: 50_000 }]);
    expect(mixed.limits[0]?.held).toBe(40_000);
    expect(useCredits(earnCredits(mixed.rows, 2028, 10_000), 1e6, mixed.limits, [0]).used).toBe(10_000);
  });
  it('spends two limits with one credit', () => {
    const rows = earnCredits([row(2028, 100_000, { used: 76_000 })], 2029, 10_000);
    const first = { year: 2028, held: 24_000, prior: 0, used: 0, rest: 24_000 };
    const both = [first, restrictCredits(rows, 2029)];
    const x = useCredits(earnCredits(rows, 2029, 7_000), 1e6, both, [8_000, 5_000]);
    expect([x.used, nows(x.rows), x.limits.map((l) => l.used), x.limits.map((l) => l.rest)]).toEqual([12_000, [5_000, 7_000], [5_000, 5_000], [19_000, 10_000]]);
  });
});

describe('the support of next year’s tax (17 §4)', () => {
  const rows = [row(2028, 100_000, { used: 76_000 }), row(2029, 10_000)];
  it('is three quarters of the tax on what timing differences and losses leave', () => {
    // $1,000.00 of income is $210.00 of tax, of which credits may pay $157.50.
    expect([100_000, 0, -1, 1e9].map((n) => supportedCredits(rows, n, 0.21, 0.75))).toEqual([15_750, 0, 0, 34_000]);
  });
  it('counts credits held at a change of owners only as far as its room', () => {
    const limit = { year: 2028, held: 24_000, prior: 0, used: 0, rest: 24_000 };
    expect(supportedCredits(rows, 1e9, 0.21, 0.75, [limit], [3_000])).toBe(13_000);
    expect(supportedCredits(rows, 50_000, 0.21, 0.75, [limit], [3_000])).toBe(7_875);
  });
  it('counts nothing at a December review that lapses in that December', () => {
    // $400.00 of 2027 is left in December 2047 and there is no tax to use it on; $50.00 of 2030 is carried on.
    const old = [row(2027, 100_000, { used: 60_000 }), row(2030, 5_000)];
    const month = (yearEnd: boolean) => creditMonth(old, [], [], { year: 2047, yearEnd, earned: 0, taken: [], tax: 0, back: 0 }, { limit: 0.75, forward: 20 });
    const [november, december] = [month(false), month(true)];
    expect([carriedCredits(november.rows), supportedCredits(november.rows, 1e9, 0.21, 0.75)]).toEqual([45_000, 45_000]);
    expect([carriedCredits(december.rows), supportedCredits(december.rows, 1e9, 0.21, 0.75), december.rows[0]?.expired]).toEqual([5_000, 5_000, 40_000]);
  });
  it('only falls between reviews', () => {
    expect([heldSupport(100, 300, 350), heldSupport(100, 300, 260), heldSupport(100, 300, 50), heldSupport(100, 300, 120)]).toEqual([100, 60, 0, 0]);
  });
});

describe('a month of the return', () => {
  const rules = { limit: 0.75, forward: 20 };
  it('taxes what is taken back in full, in a year whose loss leaves no room for a credit', () => {
    const rows = [row(2027, 100_000, { used: 100_000 }), row(2028, 40_000)];
    const july = creditMonth(rows, [], [], { year: 2028, yearEnd: false, earned: 0, taken: [[2027, 20_000], [2028, 30_000]], tax: 0, back: 0 }, rules);
    expect([july.used, july.back, july.current, carriedCredits(july.rows)]).toEqual([0, 20_000, 20_000, 10_000]);
    // It stays in the year's tax each month after, and a credit is measured against the tax without it.
    const december = creditMonth(july.rows, [], [], { year: 2028, yearEnd: true, earned: 0, taken: [], tax: 8_000, back: july.back }, rules);
    expect([december.used, december.current, december.rows[1]?.used, december.rows[1]?.now]).toEqual([6_000, 22_000, 6_000, 0]);
  });
  it('gives back room and rounds against the bank, to the cent', () => {
    // 21% of 104 cents is 21.84 and of 99 is 20.79; 21 cents of credit cover 100 cents of income, 22 cover 105.
    expect([104, 99, 100, -5].map((n) => roomInCredits(n, 0.21))).toEqual([21, 20, 21, 0]);
    expect([21, 22, 20, 0].map((n) => roomSpent(n, 0.21))).toEqual([100, 105, 96, 0]);
  });
  it('lets the narrowest of nested limits decide what is supported', () => {
    const rows = [row(2028, 24_000), row(2029, 10_000)];
    const limits = [{ year: 2028, held: 24_000, prior: 0, used: 0, rest: 24_000 }, { year: 2029, held: 10_000, prior: 0, used: 0, rest: 10_000 }];
    // Both stand under the second: 5,000. The first alone would leave 10,000 free beside its 3,000.
    expect(supportedCredits(rows, 1e9, 0.21, 0.75, limits, [3_000, 5_000])).toBe(5_000);
    expect(supportedCredits(rows, 1e9, 0.21, 0.75, limits, [3_000, 30_000])).toBe(13_000);
  });
});

describe('whose funds brought what', () => {
  const flow = (id: number, earned: number, o: { taken?: [number, number][]; losses?: number } = {}) => ({ id, earned, taken: o.taken ?? [], losses: o.losses ?? 0 });
  const at = (rows: CreditYear[], o: { support?: number; saved?: number; yearEnd?: boolean } = {}) => ({ year: 2028, yearEnd: false, rows, support: 0, saved: 0, ...o });
  it('shares use, what is recognized and what losses saved by what each desk’s funds brought', () => {
    // Desk 1 brings 300 and desk 2 brings 100; 200 are used, 80 of the other 200 are recognized, and losses of 50 and 150 saved 56.
    const one = shareCredits([], [flow(1, 300, { losses: 50 }), flow(2, 100, { losses: 150 })], at([row(2028, 400, { now: 200 })], { support: 80, saved: 56 }));
    // 150 used, 60 recognized and 14 saved, against 50, 20 and 42.
    expect(one.map((d) => d.expense)).toEqual([-224, -112]);
    // Nothing moves in a month that brings nothing and uses nothing more, and with no desk there is nothing to share.
    const still = shareCredits(one, [], at([row(2028, 400, { now: 200 })], { support: 80, saved: 56 }));
    expect(still.map((d) => d.expense + 0)).toEqual([0, 0]);
    expect(shareCredits([], [], at([row(2028, 400, { now: 200 })]))).toEqual([]);
  });
  it('charges a taking back to the desk whose fund failed', () => {
    const before = shareCredits([], [flow(1, 200), flow(2, 200)], at([row(2028, 400, { used: 400 })]));
    expect(before.map((d) => d.expense)).toEqual([-200, -200]);
    const after = shareCredits(before, [flow(1, 0, { taken: [[2028, 200]] })], at([row(2028, 400, { used: 400, back: 200 })]));
    expect(after.map((d) => d.expense + 0)).toEqual([200, 0]);
  });
  it('starts each year’s losses afresh', () => {
    const december = shareCredits([], [flow(1, 0, { losses: 100 })], at([], { saved: 27, yearEnd: true }));
    expect(december[0]).toMatchObject({ expense: -27, losses: 0, saved: 0 });
    expect(shareCredits(december, [flow(1, 0, { losses: 100 })], { ...at([], { saved: 27 }), year: 2029 })[0]?.expense).toBe(-27);
  });
});

it('accounts for every cent of every year under any order of events', () => {
  const event = fc.record({ earned: fc.nat(5000), tax: fc.integer({ min: -3000, max: 9000 }), back: fc.nat(100), change: fc.boolean(), room: fc.nat(2000), turn: fc.nat(3) });
  fc.assert(fc.property(fc.array(event, { maxLength: 60 }), (events) => {
    let rows: CreditYear[] = [], limits: ReturnType<typeof restrictCredits>[] = [], year = 2027, earned = 0, paid = 0, back = 0;
    for (const e of events) {
      if (e.change && limits.length < 4) limits.push(restrictCredits(rows, year));
      rows = earnCredits(rows, year, e.earned); earned += e.earned;
      const old = rows[0];
      if (old && e.back) {
        const n = Math.floor((old.earned - old.lost - old.expired - old.back) * e.back / 100), x = takeBack(rows, [[old.year, n]], limits);
        ({ rows, limits } = x); back += x.tax;
      }
      const room = creditRoom(e.tax, 0.75), x = useCredits(rows, room, limits, limits.map(() => e.room));
      const free = useCredits(rows, room);
      ({ rows, limits } = x);
      expect(whole(rows)).toBe(true);
      expect(x.used).toBe(usedNow(rows));
      expect(x.used).toBeLessThanOrEqual(free.used);
      expect(free.used).toBe(Math.min(room, carriedCredits(rows) + x.used));
      limits.forEach((l) => { expect(l.used).toBeLessThanOrEqual(e.room + l.prior); expect(l.rest).toBeGreaterThanOrEqual(0); });
      const support = supportedCredits(rows, e.tax * 5, 0.21, 0.75, limits, limits.map(() => e.room));
      expect(support >= 0 && support <= carriedCredits(rows)).toBe(true);
      if (!e.turn) { paid += x.used; ({ rows, limits } = closeCreditYear(rows, year, 3, limits)); year++; }
    }
    const sum = (f: (r: CreditYear) => number) => rows.reduce((n, r) => n + f(r), 0);
    expect(sum((r) => r.earned)).toBe(earned);
    expect(sum((r) => r.used)).toBe(paid);
    expect(sum((r) => r.back)).toBe(back);
  }));
});
