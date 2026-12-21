/**
 * Catalog 20, a led credit on commercial real estate through the real month runner (Phase 9 stage
 * 26, first corrective round; row 26: principal, interest, collateral proceeds and losses pass
 * through pro rata exactly once). An invented bank whose county also asks for loans on office
 * buildings (`propertyConfig`); the workout programs, the recovery months and every other figure
 * are the shipped config's. Invariants are checked every month.
 *
 * Covered here: an A/B note on a led piece (07 §8.4), whose collectible second note is shared
 * with the participants as it is collected; a default through foreclosure, with the property
 * taken in kind; and a balloon that comes due and is renewed.
 *
 * Expected figures are worked out here in whole cents (BigInt) from the piece, the credit as it
 * closed and the config's shares, not by calling the desk's own arithmetic.
 */
import { describe, expect, it } from 'vitest';
import { recoveryDue, scheduleRecoveries, collectRecoveries, type GameState } from '../src/index';
import { service, type Credit } from '../src/businesses/syndication-book';
import { PAYING } from '../src/bank/material';
import { LATE } from '../src/kernels/loan-grid';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { benchOf, desk, last, need, OFFICE, propertyConfig } from './syndication-fixture';

const { engine, play, sign, openDesk, ask } = benchOf(propertyConfig);
const c = engine.catalog;
const P = c.loans.findIndex((l) => l.id === OFFICE);
const CASH = leafOf(c.chart, c.roles.cash), CUSTODY = leafOf(c.chart, '2377');
const clone = (s: GameState) => engine.load(engine.save(s));
/** floor(a × b ÷ d) in whole numbers. */
const floorOf = (a: number, b: number, d: number) => Number((BigInt(a) * BigInt(b)) / BigInt(d));
const cashOf = (s: GameState, m: number, source: string) => s.bank.ledger.journal.filter((e) => e.period === m && e.source === source).flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((n, l) => n + l.amount, 0);
const abNote = need(c.config.workouts.programs.find((x) => x.id === 'abNote'));
const { fromMonth, toMonth } = c.credit.config.recoveries;
/** What the bank's own schedule of recoveries holds for loans on office buildings, cents. */
const owedBack = (s: GameState) => Array.from(s.bank.loans.recoveries.subarray(P * toMonth, (P + 1) * toMonth)).reduce((a, b) => a + b, 0);

// The desk is run by hand, as are the loans kept one by one; a loan on an office building of four times the legal limit is led.
const led = (() => {
  const s = openDesk();
  sign(s, { modes: { staffing: 'manual', materialLoans: 'manual' } });
  play(s, 3);
  const legal = floorOf(need(s.bank.capital).totalCapital, 15, 100);
  ask(s, OFFICE, 4 * legal);
  play(s);
  if (last(s).led.length !== 1) throw Error('No credit on property was led: ' + last(s).reason);
  return { s, legal, loan: need(last(s).led[0]).loan, credit: need(desk(s).book.credits[0]) };
})();
const piece = (s: GameState) => s.bank.loans.material.loans.find((l) => l.id === led.loan);
const rowOf = (s: GameState) => need(last(s).rows.find((r) => r.loan === led.loan));
const R = led.credit.retained, PLACED = led.credit.placed;
const theirs = (ofThePiece: number) => floorOf(PLACED, ofThePiece, R);
/** Every cent placed, once: paid, brought by collateral, lost, taken in kind, collected on a second note, still held, or still to be collected. */
function accounted(s: GameState) {
  const d = desk(s), credit = d.book.credits.find((x) => x.loan === led.loan);
  const rows = d.history.flatMap((h) => h.rows).filter((r) => r.loan === led.loan);
  return rows.reduce((n, r) => n + r.principal + r.proceeds + r.loss + r.forgiven + r.inKind + r.recovered, 0) + (credit ? theirs(credit.balance) : 0) + (rows.at(-1)?.claims ?? 0);
}

describe('the invented county lends on office buildings', () => {
  it('leads a credit on commercial real estate through the month runner, on the shipped terms of its product', () => {
    const { s, legal, credit } = led, h = last(s), loan = need(piece(s));
    expect(c.loans[P]).toMatchObject({ id: OFFICE, family: 'cre', term: { months: 120, balloon: true, refinancedShare: 0.6 } });
    expect(c.config.syndications.products).toContain(OFFICE);
    // The bank keeps half the legal limit (the house's hold) and the panel takes the rest in three parts of at most $5,000,000.
    expect(h.led).toEqual([{ loan: loan.id, asked: 4 * legal, retained: Math.floor(legal / 2), placed: 4 * legal - Math.floor(legal / 2) }]);
    expect(credit.parts.map((x) => x.original).reduce((a, b) => a + b, 0)).toBe(PLACED);
    expect(credit.parts).toHaveLength(Math.ceil(PLACED / 500_000_000));
    expect(h.fee).toBe(Number((BigInt(PLACED) * 50n + 5000n) / 10000n));
    expect(loan).toMatchObject({ product: P, agent: 1, lent: R, participated: PLACED, stage: PAYING, industry: -1 });
    expect(loan.loanToValue).toBeGreaterThan(0);
    expect(periodRecord(s.bank.ledger, h.month).closing[CUSTODY]).toBe(0);
    // The A/B note of the shipped config is for loans of this family: a quarter written off, three tenths of that expected back in months 6 to 24.
    expect(abNote).toMatchObject({ forgiven: 0.25, recovered: 0.3, families: ['cre'] });
    expect([fromMonth, toMonth]).toEqual([6, 24]);
    expect(c.programApplies[c.config.workouts.programs.indexOf(abNote)]?.[P]).toBe(true);
    expect(Number(c.credit.collections[P])).toBe(0);
  });
});

describe('an A/B note on a led piece is shared pro rata (R2; 07 §8.4)', () => {
  // The borrower is driven into trouble in the game, and at sixty days late the player splits the loan in two.
  const split = (() => {
    const s = clone(led.s);
    for (let k = 0; k < 12 && need(piece(s)).stage !== LATE.days60; k++) {
      need(piece(s)).health = 30;
      play(s);
    }
    const loan = need(piece(s));
    if (loan.stage !== LATE.days60) throw Error('The piece is not sixty days late');
    const before = { month: s.meta.monthIndex, balance: loan.balance, ring: owedBack(s) };
    sign(s, { loanActions: [{ loan: loan.id, action: 'restructure', program: 'abNote' }] });
    // Its fortunes are mended for the test, so that what follows is the note and not a second default.
    loan.health = -30;
    play(s);
    return { s, ...before };
  })();
  const B0 = split.balance, M = split.month;
  // The bank's own figures, in whole cents: a quarter of its piece written off, and three tenths of that still to be collected.
  const W = Number((BigInt(B0) * 25n + 50n) / 100n);
  const event = need(need(desk(split.s).history.find((h) => h.month === M)).tape.events.find((e) => e.kind === 'forgiven'));
  const BACK = need(event.back);
  const EACH = Math.floor(BACK / (toMonth - fromMonth + 1));
  /** What comes due of the bank's own share `age` months after the write-off: equal parts in months 6 to 24, the odd cents last. */
  const due = (age: number) => (age < fromMonth || age > toMonth ? 0 : age === toMonth ? BACK - EACH * (toMonth - fromMonth) : EACH);
  const dueBy = (age: number) => Array.from({ length: Math.max(0, age) }, (_, k) => due(k + 1)).reduce((a, b) => a + b, 0);

  it('writes off the participants’ parts only by their share of what is truly forgiven', () => {
    const { s } = split, h = need(desk(s).history.find((x) => x.month === M)), row = need(h.rows.find((r) => r.loan === led.loan));
    expect(event).toEqual({ loan: led.loan, kind: 'forgiven', before: B0, amount: W, back: BACK });
    // Three tenths of the write-off, to the cent it was rounded to, and exactly what the bank scheduled for itself.
    expect(Math.abs(BACK * 10 - W * 3)).toBeLessThanOrEqual(5);
    expect(split.ring).toBe(0);
    expect(owedBack(s)).toBe(BACK);
    const forgiven = s.bank.ledger.journal.filter((e) => e.period === M && e.source === 'loans.forgiven').flatMap((e) => e.lines).filter((l) => l.amount < 0).reduce((n, l) => n - l.amount, 0);
    expect(forgiven).toBe(W);
    // The participants: what came off their parts, less their share of what is still to be collected.
    const cameOff = theirs(B0) - theirs(B0 - W), claim = theirs(BACK);
    expect(row).toMatchObject({ forgiven: cameOff - claim, noted: claim, claims: claim, recovered: 0, loss: 0, proceeds: 0, inKind: 0, interest: 0, skim: 0 });
    expect(row.notes).toEqual([{ month: M, back: BACK, collected: 0 }]);
    // Pro rata of the bank's own net loss (W − BACK on its piece), to the rounding of the two floors: within two cents.
    expect(Number(BigInt(row.forgiven) * BigInt(R) - BigInt(W - BACK) * BigInt(PLACED))).toBeGreaterThanOrEqual(-2 * R);
    expect(Number(BigInt(row.forgiven) * BigInt(R) - BigInt(W - BACK) * BigInt(PLACED))).toBeLessThanOrEqual(2 * R);
    // Before the correction the whole of what came off was called lost and nothing of the second note was ever passed on.
    expect(row.forgiven).toBeLessThan(cameOff);
    expect(claim).toBeGreaterThan(cameOff * 0.29);
    // The loan pays again on its first note, and what it repaid that month is the only cash.
    const now = need(piece(s));
    expect(now).toMatchObject({ stage: PAYING, modified: true });
    expect(row.principal).toBe(theirs(B0 - W) - theirs(need(need(h.book.credits.find((x) => x.loan === led.loan)).balance)));
    expect(h.collected).toBe(h.rows.reduce((n, r) => n + r.principal + r.interest + r.proceeds + r.recovered, 0));
    expect(h.loss).toBe(h.rows.reduce((n, r) => n + r.loss + r.forgiven, 0));
    expect(h.claims).toBe(claim);
    expect(periodRecord(s.bank.ledger, M).closing[CUSTODY]).toBe(0);
    expect(accounted(s)).toBe(PLACED);
    expect(s.businesses.events.some((x) => x.id === 1 && x.month === M && /still to be collected/.test(x.message))).toBe(true);
  });

  it('collects their exact share of each later collection through custody, and closes the note', () => {
    const s = clone(split.s);
    let paid = 0;
    const seen: number[] = [];
    for (let age = 1; age <= toMonth + 1; age++) {
      const m = M + age;
      expect(s.meta.monthIndex).toBe(m);
      const l = piece(s);
      if (l) l.health = -30;
      play(s);
      const h = last(s), row = rowOf(s);
      // The bank's own share of its piece comes in on the schedule of every recovery: nothing else of this product is being collected.
      expect(Number(s.bank.loans.recovered[P])).toBe(due(age));
      // Theirs: floor(placed × all that has come due ÷ the piece kept), less what they were already paid.
      const share = theirs(dueBy(age)) - theirs(dueBy(age - 1));
      expect(row.recovered).toBe(share);
      expect(row.claims).toBe(theirs(BACK) - theirs(dueBy(age)));
      expect(row.notes).toEqual(age < toMonth ? [{ month: M, back: BACK, collected: dueBy(age) }] : []);
      paid += row.recovered;
      seen.push(row.recovered);
      // It is collected for them and remitted the same month, by part in the proportion the credit closed at, with the rest of the month's cash.
      expect(h.collected).toBe(h.rows.reduce((n, r) => n + r.principal + r.interest + r.proceeds + r.recovered, 0));
      expect(h.recovered).toBe(row.recovered);
      expect(row.remitted.reduce((a, b) => a + b, 0)).toBe(row.principal + row.proceeds + row.interest - row.skim + row.recovered);
      expect(cashOf(s, m, 'syndications.collected')).toBe(h.collected);
      expect(cashOf(s, m, 'syndications.remitted') + h.remitted).toBe(0);
      expect(h.remitted).toBe(h.collected - h.skim);
      expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
      expect(accounted(s)).toBe(PLACED);
    }
    // Nothing before month 6, nineteen collections, nothing after month 24; in all their claim to the cent.
    expect(seen.slice(0, fromMonth - 1).every((x) => x === 0)).toBe(true);
    expect(seen.slice(fromMonth - 1, toMonth).every((x) => x > 0)).toBe(true);
    expect(seen.at(-1)).toBe(0);
    expect(paid).toBe(theirs(BACK));
    expect(need(desk(s).book.credits.find((x) => x.loan === led.loan)).notes).toBeUndefined();
    // What the participants bore of the workout in the end is their share of what the bank bore of it.
    const net = desk(s).history.find((h) => h.month === M)?.rows.find((r) => r.loan === led.loan)?.forgiven ?? -1;
    expect(net).toBe(theirs(B0) - theirs(B0 - W) - paid);
  });

  it('goes on collecting for them after the piece itself is gone, and only then lets the credit go', () => {
    // After the split the borrower fails again: the first note is written down and foreclosed on while the second is still being collected.
    const s = clone(split.s);
    let gone = -1;
    const kinds = new Set<string>();
    for (let age = 1; age <= toMonth; age++) {
      const l = piece(s);
      if (l) l.health = 30;
      play(s);
      const h = last(s), row = rowOf(s);
      for (const e of h.tape.events) if (e.loan === led.loan) kinds.add(e.kind);
      if (gone < 0 && !piece(s)) gone = age;
      const credit = desk(s).book.credits.find((x) => x.loan === led.loan);
      expect(row.recovered).toBe(theirs(dueBy(age)) - theirs(dueBy(age - 1)));
      expect(periodRecord(s.bank.ledger, M + age).closing[CUSTODY]).toBe(0);
      expect(accounted(s)).toBe(PLACED);
      if (age < toMonth) {
        // The credit stays on the desk's book for its note, whatever became of the piece.
        expect(need(credit).notes).toEqual([{ month: M, back: BACK, collected: dueBy(age) }]);
        if (gone > 0) expect(credit).toMatchObject({ balance: 0, paying: false });
      } else expect(credit).toBeUndefined();
    }
    // The piece was written down and its property taken well before the last collection.
    expect(gone).toBeGreaterThan(0);
    expect(gone).toBeLessThan(toMonth - 3);
    expect([...kinds].sort()).toEqual(['charged', 'taken']);
    // A game with a credit that has only a note left saves, reloads and goes on the same.
    const again = clone(split.s);
    for (let age = 1; age <= gone + 1; age++) {
      const l = piece(again);
      if (l) l.health = 30;
      play(again);
    }
    expect(desk(again).book.credits.find((x) => x.loan === led.loan)).toMatchObject({ balance: 0 });
    const twin = clone(again);
    play(again, 3);
    play(twin, 3);
    expect(engine.hash(twin)).toBe(engine.hash(again));
  });

  it('forecasts the collections on their schedule, saves and reloads mid-note, and refuses a note that does not follow', () => {
    const s = clone(split.s);
    play(s, fromMonth);
    const age = s.meta.monthIndex - 1 - M, hash = engine.hash(s);
    expect(age).toBe(fromMonth);
    // A forecast draws nothing, and the note's collections take no draw: it projects exactly what the game then pays.
    const projected = engine.forecast(s, { months: 6 }).businesses.map((m) => need(need(need(m.find((x) => x.id === 1)).syndications).rows.find((r) => r.loan === led.loan)).recovered);
    expect(engine.hash(s)).toBe(hash);
    expect(projected).toEqual(Array.from({ length: 6 }, (_, k) => theirs(dueBy(age + k + 1)) - theirs(dueBy(age + k))));
    const bytes = engine.save(s), twin = engine.load(bytes);
    play(s, 6);
    play(twin, 6);
    expect(engine.hash(twin)).toBe(engine.hash(s));
    expect(desk(s).history.slice(-6).map((h) => need(h.rows.find((r) => r.loan === led.loan)).recovered)).toEqual(projected);
    const broken = (change: (g: GameState) => void) => () => {
      const g = engine.load(bytes);
      change(g);
      engine.load(engine.save(g));
    };
    const credit = (g: GameState) => need(desk(g).book.credits.find((x) => x.loan === led.loan)) as Credit & { notes: { month: number; back: number; collected: number }[] };
    expect(broken(() => undefined)).not.toThrow();
    expect(broken((g) => { need(credit(g).notes[0]).collected += 1; })).toThrow();
    expect(broken((g) => { need(credit(g).notes[0]).back -= 1; })).toThrow();
    expect(broken((g) => { credit(g).notes = []; })).toThrow();
    expect(broken((g) => { Reflect.deleteProperty(credit(g), 'notes'); })).toThrow();
    expect(broken((g) => { (need(last(g).rows.find((r) => r.loan === led.loan)) as { recovered: number }).recovered += 1; })).toThrow();
  });

  it('leaves the bank’s own books as the same workout on a loan it does not lead would', () => {
    // The agent passes the participants’ money through: of the month of the split and of each collection, the bank keeps only its servicing fee.
    const s = clone(split.s);
    play(s, toMonth);
    for (const h of desk(s).history.filter((x) => x.month >= M)) {
      expect(cashOf(s, h.month, 'syndications.collected') + cashOf(s, h.month, 'syndications.remitted')).toBe(h.skim);
      const custody = s.bank.ledger.journal.filter((e) => e.period === h.month && e.source.startsWith('syndications.')).flatMap((e) => e.lines).filter((l) => l.account === CUSTODY).reduce((n, l) => n + l.amount, 0);
      expect(custody).toBe(0);
    }
    // The bank collected its own second note in full and no more: nineteen receipts that add to it.
    expect(dueBy(toMonth)).toBe(BACK);
  });
});

describe('what comes due of an amount written off (07 §9)', () => {
  it('is what the recovery schedule holds for one amount, month by month', () => {
    const model = c.credit, products = c.loans.length;
    for (const amount of [1, 18, 19, 20, 3_610_441, 14_439_963]) {
      const ring = new Float64Array(products * toMonth), flows = { recoverable: new Float64Array(products) }, out = new Float64Array(products);
      // As a workout ordered on one loan schedules it: after the month's own collection has been taken.
      collectRecoveries(model, ring, out);
      flows.recoverable[P] = amount;
      scheduleRecoveries(model, ring, flows, true);
      const collected: number[] = [];
      for (let age = 1; age <= toMonth + 2; age++) {
        collectRecoveries(model, ring, out);
        collected.push(Number(out[P]));
      }
      expect(collected).toEqual(Array.from({ length: toMonth + 2 }, (_, k) => recoveryDue(model, amount, k + 1)));
      expect(collected.reduce((a, b) => a + b, 0)).toBe(amount);
      expect(recoveryDue(model, amount, 0)).toBe(0);
    }
    expect(recoveryDue(model, 0, fromMonth)).toBe(0);
  });

  it('refuses arithmetic that would pay a note out twice or more than was written off', () => {
    const credit: Credit = { loan: 5, borrower: 'x', product: P, tier: 1, opened: 1, asked: 500, retained: 100, placed: 400, parts: [{ member: 1, original: 400 }], balance: 80, paying: false, rate: 0.06 };
    const collections = { month: 10, due: (amount: number, age: number) => recoveryDue(c.credit, amount, age) };
    // More expected back than was written off, and a note serviced without its month.
    expect(() => service(credit, [{ loan: 5, kind: 'forgiven', before: 80, amount: 20, back: 21 }], { balance: 60, paying: true, rate: 0.06 }, 0.0025, collections)).toThrow(RangeError);
    expect(() => service(credit, [{ loan: 5, kind: 'forgiven', before: 80, amount: 20, back: 6 }], { balance: 60, paying: true, rate: 0.06 }, 0.0025)).toThrow(RangeError);
    expect(() => service({ ...credit, notes: [{ month: 4, back: 6, collected: 0 }] }, [], { balance: 80, paying: false, rate: 0.06 }, 0.0025)).toThrow(RangeError);
    // By hand: 20 written off the piece, 6 expected back. Their parts fall by 4 × 20 = 80, of which 4 × 6 = 24 is a claim and 56 is lost.
    const month = service(credit, [{ loan: 5, kind: 'forgiven', before: 80, amount: 20, back: 6 }], { balance: 60, paying: true, rate: 0.06 }, 0.0025, collections);
    expect(month).toMatchObject({ forgiven: 56, noted: 24, claims: 24, recovered: 0, outstanding: 240, notes: [{ month: 10, back: 6, collected: 0 }] });
    // Month 16 is the first collection: 6 over nineteen months is nothing a month and all 6 in the last.
    const later = service({ ...credit, balance: 60, notes: month.notes }, [], { balance: 60, paying: false, rate: 0.06 }, 0.0025, { ...collections, month: 10 + toMonth });
    expect(later).toMatchObject({ recovered: 24, claims: 0, notes: [], remitted: [24] });
  });
});

describe('a led piece on property through foreclosure and a balloon (rA N2)', () => {
  it('shares a default through foreclosure: written down, then the property taken in kind', () => {
    const s = clone(led.s);
    const totals = { principal: 0, interest: 0, proceeds: 0, loss: 0, inKind: 0, forgiven: 0, recovered: 0 };
    const events: [number, string, number, number][] = [];
    let oreo = 0, months = 0, forecast: { balance: number }[] | null = null;
    const borrower = need(piece(s)).borrower;
    while (desk(s).book.credits.some((x) => x.loan === led.loan)) {
      if (++months > 90) throw Error('The foreclosure never completed');
      const l = need(piece(s)), stage = l.stage, before = l.balance, m = s.meta.monthIndex;
      l.health = 30;
      play(s);
      const h = last(s), row = rowOf(s), mine = h.tape.events.filter((e) => e.loan === led.loan);
      for (const e of mine) events.push([m, e.kind, e.before, e.amount]);
      for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += row[key];
      // Each month's share, from the piece alone: what came off it by a write-down is lost, by the property taken is theirs in kind.
      const charged = mine.filter((e) => e.kind === 'charged'), taken = mine.filter((e) => e.kind === 'taken');
      expect(row.loss).toBe(charged.reduce((n, e) => n + theirs(e.before) - theirs(e.before - e.amount), 0));
      expect(row.inKind).toBe(taken.reduce((n, e) => n + theirs(e.before) - theirs(e.before - e.amount), 0));
      if (taken.length) {
        // The bank books its own share of the property and no more; the participants' share never touches its books, and no cash moves for it.
        const property = need(s.bank.loans.workouts.properties.find((x) => x.name === borrower));
        oreo = property.cost;
        expect(property).toMatchObject({ product: P, taken: m, cost: need(taken[0]).amount });
        expect(row.proceeds).toBe(0);
        expect(h.collected).toBe(h.rows.reduce((n, r) => n + r.principal + r.interest + r.proceeds, 0));
        expect(piece(s)).toBeUndefined();
      }
      if (stage !== PAYING) expect(row).toMatchObject({ interest: 0, skim: 0 });
      if (stage === LATE.liquidation && !taken.length) expect(need(piece(s)).balance).toBe(before);
      const waiting = piece(s);
      if (waiting?.stage === LATE.liquidation && !forecast) {
        // Written down and awaiting its foreclosure: a forecast, which draws nothing, completes none. The piece and the participants' share are held as they stand.
        const hash = engine.hash(s);
        forecast = engine.forecast(s, { months: 6 }).businesses.map((x) => need(need(need(x.find((y) => y.id === 1)).syndications).rows.find((r) => r.loan === led.loan)));
        expect(engine.hash(s)).toBe(hash);
        for (const r of forecast) expect(r).toMatchObject({ balance: waiting.balance, outstanding: theirs(waiting.balance), paying: false, principal: 0, interest: 0, proceeds: 0, loss: 0, inKind: 0 });
      }
      expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
      expect(accounted(s)).toBe(PLACED);
    }
    // Written down once at ninety days; then, when the foreclosure was done, the shortfall written off and the property taken.
    expect(events.map((e) => e[1])).toEqual(['charged', 'charged', 'taken'].slice(events.length === 2 ? 1 : 0));
    expect(events.at(-1)?.[1]).toBe('taken');
    expect(forecast).toHaveLength(6);
    expect(totals.inKind).toBeGreaterThan(0);
    expect(totals.loss).toBeGreaterThan(0);
    expect(totals).toMatchObject({ proceeds: 0, forgiven: 0, recovered: 0 });
    expect(totals.principal + totals.loss + totals.inKind).toBe(PLACED);
    expect(oreo).toBeGreaterThan(0);
    // In kind is pro rata of what the bank itself took: within a cent of placed ÷ kept.
    expect(Math.abs(totals.inKind - theirs(oreo))).toBeLessThanOrEqual(1);
    const text = s.businesses.events.filter((x) => x.id === 1).map((x) => x.message).join(' ');
    expect(text).toMatch(/took \d+ in kind/);
    engine.load(engine.save(s));
  });

  it('carries a led piece through its balloon: the share its product renews stays, the rest is repaid to the cent', () => {
    const s = clone(led.s);
    const at = Number(c.loanRules.balloonQuarter[P]), cohort = need(piece(s)).cohort;
    expect(at).toBe(40);
    let renewed: { month: number; before: number; kept: number } | null = null;
    for (let k = 0; k < 126 && !renewed; k++) {
      const l = need(piece(s)), before = l.balance, m = s.meta.monthIndex;
      // The borrower's own fortunes are kept sound for ten years, so that the loan reaches its term.
      l.health = -30;
      play(s);
      const now = need(piece(s)), row = rowOf(s);
      if (now.cohort !== cohort) renewed = { month: m, before, kept: Number((BigInt(before) * 6n + 5n) / 10n) };
      else {
        expect(row.principal).toBe(theirs(before) - theirs(now.balance));
        expect(now.balance).toBeGreaterThan(before * 0.9);
      }
      expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
    }
    const r = need(renewed), now = need(piece(s)), h = last(s), row = rowOf(s);
    // Forty quarters after its cohort's, at a quarter's start; three fifths of what it owed renewed into the new quarter's cohort.
    expect(now.cohort - cohort).toBeGreaterThanOrEqual(at);
    expect(now.cohort).toBe(s.bank.loans.material.quarter);
    expect(now).toMatchObject({ stage: PAYING, agent: 1, lent: R, participated: PLACED });
    expect(now.balance).toBeLessThanOrEqual(r.kept);
    expect(now.balance).toBeGreaterThan(r.kept * 0.98);
    // The participants are repaid their share of the two fifths that came due and of the month's payments, in cash, and hold the rest of the same credit.
    expect(row.principal).toBe(theirs(r.before) - theirs(now.balance));
    expect(row.principal).toBeGreaterThanOrEqual(theirs(r.before) - theirs(r.kept));
    expect(row).toMatchObject({ paying: true, loss: 0, proceeds: 0, inKind: 0, forgiven: 0, outstanding: theirs(now.balance) });
    expect(row.interest).toBeGreaterThan(row.skim);
    expect(h.remitted).toBe(h.collected - h.skim);
    expect(need(desk(s).book.credits.find((x) => x.loan === led.loan))).toMatchObject({ balance: now.balance, retained: R, placed: PLACED, opened: led.credit.opened });
    expect(accounted(s)).toBe(PLACED);
    // It is serviced on as before, and the game saves and reloads.
    const twin = clone(s);
    play(s, 2);
    play(twin, 2);
    expect(engine.hash(twin)).toBe(engine.hash(s));
    expect(rowOf(s).principal).toBeGreaterThan(0);
    expect(accounted(s)).toBe(PLACED);
  });
});
