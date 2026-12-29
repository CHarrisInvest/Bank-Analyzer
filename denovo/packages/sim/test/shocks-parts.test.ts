/** Storms on loans of which others hold a part (C3): a credit the bank leads, a part sold by title, and guaranteed loans whose covered part is
 * sold. Each is struck in its county and followed to its end, and what its holders are told is reckoned here in whole cents. Invented banks. */
import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { launch, play as playSba, engine as sbaEngine } from '../bin/sba';
import { matchedBalances } from '../src/industry/matched-loans';
import { cellOf, PAYING } from '../src/bank/material';
import { LATE } from '../src/kernels/loan-grid';
import type { GameState } from '../src/index';
import type { BankDamage, bankDamage } from '../src/shocks/damage';
import { fileOf, landlord, parted, titleOf } from './loan-live-fixture';
import { need, propertyConfig } from './syndication-fixture';

/** The invented bank of the guaranteed loans is in no county market: there, and there alone, what struck its loans is given by hand. */
const given = vi.hoisted(() => ({ damage: null as BankDamage | null }));
vi.mock('../src/shocks/damage', async (load) => {
  const real = await load<{ bankDamage: typeof bankDamage }>();
  return { ...real, bankDamage: ((...x) => given.damage ?? real.bankDamage(...x)) as typeof real.bankDamage };
});

/** Every paying loan of the county falls behind, all of them in trouble or none. */
const storms = (config: BankConfig, troubled: number): BankConfig => ({ ...config, shocks: { ...config.shocks, late: { ...config.shocks.late, property: 10, other: 10, most: 1, troubled } } });
const strike = (s: GameState, county: number, damage = 0.3) => {
  s.shocks = { struck: [{ month: s.meta.monthIndex, county, hazard: 'hurricane', damage, value: 5e9 }] };
};
/** From sixty days on every loan of the product falls further, to its end. */
function doom(c: { credit: { roll60: ArrayLike<number>; cure60: ArrayLike<number>; roll90: ArrayLike<number>; cure90: ArrayLike<number> } }, p: number) {
  (c.credit.roll60 as Float64Array)[p] = 1; (c.credit.cure60 as Float64Array)[p] = 0;
  (c.credit.roll90 as Float64Array)[p] = 1; (c.credit.cure90 as Float64Array)[p] = 0;
}
const floorOf = (a: number, b: number, d: number) => Number((BigInt(a) * BigInt(b)) / BigInt(d));

describe('a credit the bank leads, on an office building', () => {
  const rowsOf = (x: ReturnType<typeof landlord>, id: number) => need(x.s.entityBooks?.syndications?.[0]).history.flatMap((h) => h.rows.filter((r) => r.loan === id).map((r) => ({ month: h.month, ...r })));
  it('is struck with its county, and its participants bear their share of every cent of it, once', () => {
    const x = landlord(storms(propertyConfig, 1));
    const { s, c } = x;
    const id = need(x.led()[0]?.loan.primary).loan;
    const file = () => s.bank.loans.material.loans.find((l) => l.id === id);
    const credit = () => s.entityBooks?.syndications?.[0]?.book.credits.find((q) => q.loan === id);
    const { retained, placed } = need(credit());
    const theirs = (n: number) => floorOf(placed, n, retained);
    const p = need(file()).product;
    doom(c, p);
    expect(need(file()).stage).toBe(PAYING);
    // Only this credit: nothing else of the bank's is on property.
    const value = (g: GameState) => need(need(g.bank.loans.grid.value)[cellOf(g.bank.loans.grid, g.bank.loans.material, need(g.bank.loans.material.loans.find((l) => l.id === id)))]);
    const twin = x.engine.load(x.engine.save(s));
    // The whole credit but for the bank's own piece.
    const held = () => need(x.led()[0]).loan.balance - need(file()).balance;
    const [had, balance] = [held(), need(file()).balance];
    strike(s, need(file()).county);
    x.go(1, twin);
    x.go();
    // The month of the storm: in trouble, its collateral down by the 40% no insurer pays, and nobody charged anything.
    expect(need(file()).stage).toBe(LATE.troubled);
    expect(value(s) / value(twin)).toBeCloseTo(1 - 0.4 * 0.3, 6);
    expect(held()).toBe(theirs(need(file()).balance));
    expect(had - held()).toBe(theirs(balance) - theirs(need(file()).balance));
    const stages: number[] = [];
    for (let m = 0; m < 60 && (credit() || rowsOf(x, id).at(-1)?.claims); m++) {
      const before = file()?.balance ?? 0;
      const bore = s.bank.loans.workouts.properties.filter((q) => q.product === p).reduce((n, q) => n + q.cost, 0);
      x.go();
      const now = file();
      stages.push(now?.stage ?? -9);
      const row = rowsOf(x, id).at(-1);
      if (row?.month !== s.meta.monthIndex - 1) continue;
      // What left the bank's own piece this month left theirs, in proportion and to the cent.
      expect(row.principal + row.proceeds + row.loss + row.forgiven + row.inKind).toBe(theirs(before) - theirs(now?.balance ?? 0));
      if (!now && before) {
        const mine = s.bank.loans.workouts.properties.filter((q) => q.product === p).reduce((n, q) => n + q.cost, 0) - bore;
        expect(row.inKind).toBe(theirs(mine));
      }
    }
    expect(stages.slice(0, 3)).toEqual([LATE.days60, LATE.days90, LATE.liquidation]);
    expect(credit()).toBeUndefined();
    const all = rowsOf(x, id);
    // Every cent placed is accounted for once, and part of it was lost.
    expect(all.reduce((n, r) => n + r.principal + r.proceeds + r.loss + r.forgiven + r.inKind + r.recovered, 0)).toBe(placed);
    expect(all.reduce((n, r) => n + r.loss, 0)).toBeGreaterThan(0);
    expect(x.led()).toHaveLength(0);
  }, 60_000);
  it('that only misses a payment is caught up with its participants', () => {
    const x = landlord(storms(propertyConfig, 0));
    const { s } = x;
    const id = need(x.led()[0]?.loan.primary).loan;
    const file = () => need(s.bank.loans.material.loans.find((l) => l.id === id));
    strike(s, file().county);
    x.go();
    expect(file().stage).toBe(LATE.missed);
    let months = 0;
    for (; months < 40 && file().stage === LATE.missed; months++) x.go();
    expect(file().stage).toBe(PAYING);
    expect(rowsOf(x, id).reduce((n, r) => n + r.loss + r.inKind, 0)).toBe(0);
    expect(need(x.led()[0]).loan.primary?.paying).toBe(true);
  }, 60_000);
  it('sold on by title in part, on the same property: the buyers’ part follows to its end', () => {
    const x = landlord(storms(propertyConfig, 1));
    x.selldown();
    x.submit({ loanActions: [] });
    const { s, c } = x;
    const right = need(x.led().find((r) => r.loan.placements?.length));
    const id = need(right.loan.primary).loan;
    const file = () => s.bank.loans.material.loans.find((l) => l.id === id);
    if (need(file()).stage !== PAYING) throw Error('the loan is behind already');
    doom(c, need(file()).product);
    strike(s, need(file()).county);
    x.go();
    expect(need(file()).stage).toBe(LATE.troubled);
    // What every holder of the credit has, the bank's piece aside.
    const whole = () => x.led().find((r) => r.loan.id === right.loan.id)?.loan;
    const owned = () => (whole()?.balance ?? 0) - (file()?.balance ?? 0);
    let was = { mine: need(file()).balance, theirs: owned() };
    expect(was.theirs).toBeGreaterThan(5 * was.mine);
    for (let m = 0; m < 60 && x.led().some((r) => r.loan.id === right.loan.id); m++) {
      x.go();
      const now = { mine: file()?.balance ?? 0, theirs: owned() };
      // The same proportion of the whole all the way down: within a cent for each holder.
      if (now.mine) expect(Math.abs(now.theirs - (was.theirs * now.mine) / was.mine)).toBeLessThan(10);
      else expect(now.theirs).toBe(0);
      was = now;
      if (!now.mine) break;
    }
    expect(was).toEqual({ mine: 0, theirs: 0 });
  }, 60_000);
});

describe('a part of a loan the bank made alone, sold by title', () => {
  it('is struck once with the bank’s own file, and holds its exact share of it every month to the end', () => {
    const x = parted({ config: storms(bankConfig, 1) });
    const { s, c } = x;
    let { placed, kept } = need(need(titleOf(x)).follows);
    doom(c, x.file.product);
    expect(need(fileOf(x)).stage).toBe(PAYING);
    strike(s, need(fileOf(x)).county);
    const stages: number[] = [];
    for (let m = 0; m < 60; m++) {
      x.go();
      const [title, file] = [titleOf(x), fileOf(x)];
      stages.push(file?.stage ?? -9);
      expect(title?.balance ?? 0).toBe(file ? floorOf(placed, file.balance, kept) : 0);
      if (title) expect(matchedBalances(title).reduce((n, q) => n + q, 0)).toBe(title.balance);
      if (!title) break;
      ({ placed, kept } = need(title.follows));
    }
    expect(stages.slice(0, 4)).toEqual([LATE.troubled, LATE.days60, LATE.days90, LATE.liquidation]);
    expect(titleOf(x)).toBeUndefined();
    expect(fileOf(x)).toBeUndefined();
  }, 60_000);
});

describe('guaranteed loans whose covered part is sold (SBA)', () => {
  const c = sbaEngine.catalog;
  const p = c.loans.findIndex((l) => l.id === 'sba_7a');
  const OWN = 60_000_000;
  const ready = (() => {
    const s = launch();
    playSba(s, 6);
    // One loan large enough to be kept by itself, made with the month's others.
    s.bank.loans.material.forming[p] = s.bank.loans.material.pending[p] = OWN;
    playSba(s, 1);
    return sbaEngine.save(s);
  })();
  const total = (s: GameState, k: 'sold' | 'defaulted' | 'reimbursed' | 'prepaid' | 'scheduled') => need(s.entityBooks?.sba?.[0]).history.reduce((n, h) => n + h[k], 0);
  const hit = (s: GameState): BankDamage => ({
    counties: new Map([[need(s.bank.loans.material.loans.find((l) => l.product === p)).county, 0.05]]),
    destroyed: new Float64Array(c.loans.length), late: Float64Array.from(c.loans, (_, i) => (i === p ? 0.25 : 0)),
  });
  it('are struck by the whole file, the investors’ part and the bank’s: what defaults of theirs is bought back once', () => {
    const [s, calm] = [sbaEngine.load(ready), sbaEngine.load(ready)];
    const file = need(s.bank.loans.material.loans.find((l) => l.lent === OWN));
    expect(file.sbaSold).toBeGreaterThan(0);
    expect(file.sbaSeverity).toBeGreaterThan(0);
    given.damage = hit(s);
    try { playSba(s); } finally { given.damage = null; }
    playSba(calm);
    const last = (x: GameState) => need(need(x.entityBooks?.sba?.[0]).history.at(-1));
    // More of the bank's part and of the investors' is behind, file by file in one proportion.
    const [mine, theirs] = [last(s).arrears - last(calm).arrears, last(s).late - last(calm).late];
    expect(mine).toBeGreaterThan(0);
    expect(theirs).toBeGreaterThan(0);
    expect(last(s).late).toBe(need(s.bank.loans.sba).reduce((n, q) => n + (q.held > q.liquidating ? Math.round((q.sold * (q.late - q.liquidating)) / (q.held - q.liquidating)) : 0), 0));
    // Its collateral is the business's own: no land or building, so its own loss on a default does not move.
    expect(file.cover).toBe(1);
    expect(last(s).chargeOff).toBe(last(calm).chargeOff);
    playSba(s, 30); playSba(calm, 30);
    expect(total(s, 'defaulted')).toBeGreaterThan(total(calm, 'defaulted'));
    for (const x of [s, calm]) {
      const h = last(x);
      // Every cent sold was paid, bought back or is still out; and what was bought back was bought back once.
      expect(total(x, 'prepaid') + total(x, 'scheduled') + total(x, 'defaulted') + h.stock).toBe(total(x, 'sold'));
      expect(total(x, 'reimbursed') + h.claim).toBe(total(x, 'defaulted'));
    }
    expect(sbaEngine.hash(sbaEngine.load(sbaEngine.save(s)))).toBe(sbaEngine.hash(s));
  }, 60_000);
  it('one kept by itself falls behind by its own draw and goes to its end with the investors’ part', () => {
    const s = sbaEngine.load(ready);
    const id = need(s.bank.loans.material.loans.find((l) => l.lent === OWN)).id;
    const file = () => s.bank.loans.material.loans.find((l) => l.id === id);
    const place = () => s.bank.loans.sba?.find((x) => x.loan === id);
    // Storm after storm until its own draw takes it.
    for (let m = 0; m < 40 && need(file()).stage === PAYING; m++) {
      given.damage = { ...hit(s), counties: new Map([[need(file()).county, 1]]) };
      try { playSba(s); } finally { given.damage = null; }
    }
    expect([LATE.missed, LATE.troubled]).toContain(need(file()).stage);
    expect(place()).toMatchObject({ held: need(file()).balance, late: need(file()).balance });
    const sold = need(place()).sold;
    expect(sold).toBeGreaterThan(0);
    const c60 = [c.credit.roll60, c.credit.cure60, c.credit.roll90, c.credit.cure90].map((list) => need(list[p]));
    const { lateCure } = c.credit;
    const kept = need(lateCure[p]);
    try {
      doom(c, p);
      // A loan that has only missed a payment is put in trouble here, to be followed to its end.
      const loan = need(file());
      if (loan.stage === LATE.missed) {
        const slot = cellOf(s.bank.loans.grid, s.bank.loans.material, loan) * 5;
        const late = need(s.bank.loans.grid.late);
        late[slot + LATE.missed] = need(late[slot + LATE.missed]) - loan.balance;
        late[slot + LATE.troubled] = need(late[slot + LATE.troubled]) + loan.balance;
        // What it has missed goes with it.
        const arrears = need(s.bank.loans.grid.arrears), missed = Math.round(need(loan.arrears).interest);
        arrears[slot + LATE.missed] = need(arrears[slot + LATE.missed]) - missed;
        arrears[slot + LATE.troubled] = need(arrears[slot + LATE.troubled]) + missed;
        loan.stage = LATE.troubled;
      }
      const before = total(s, 'defaulted');
      let bought = 0;
      for (let m = 0; m < 60 && place(); m++) {
        const was = need(place()).sold;
        playSba(s);
        if (was && !(place()?.sold ?? 0)) bought += was;
      }
      expect(bought).toBe(sold);
      expect(total(s, 'defaulted') - before).toBeGreaterThanOrEqual(sold);
      expect(file()).toBeUndefined();
      expect(place()).toBeUndefined();
    } finally {
      const [r60, k60, r90, k90] = c60;
      Object.assign(c.credit.roll60, { [p]: r60 }); Object.assign(c.credit.cure60, { [p]: k60 });
      Object.assign(c.credit.roll90, { [p]: r90 }); Object.assign(c.credit.cure90, { [p]: k90 });
      expect(lateCure[p]).toBe(kept);
    }
  }, 60_000);
});
