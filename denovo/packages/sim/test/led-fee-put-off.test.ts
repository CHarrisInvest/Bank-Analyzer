/** What an agent puts off of its fee (9.36.46, overturned by the owner; ASC
 * 310-20): where the other banks were paid some of the fee on a led loan,
 * the same rate on the piece the bank keeps waits with the fees not yet
 * earned on that loan's product. Worked by hand from the title and the
 * journals. Invented banks. Every invariant is asserted at every month end. */
import { bankConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { periodRecord } from '../src/accounting/ledger';
import { leafOf } from '../src/accounting/coa';
import { benchmarkRate } from '../src/bank/market-rates';
import { putOff, type Credit, type Left } from '../src/businesses/syndication-book';
import { syndicationsDetail } from '../src/businesses/syndications-view';
import type { GameState } from '../src/index';
import { agent, landlord, quiet } from './loan-live-fixture';
import { desk, last, need } from './syndication-fixture';

type Game = ReturnType<typeof agent>;
const FEES = '7187', WAITING = '1480', KEPT = '3210';
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);

/** A loan just led: kept, placed, the fee on what was placed and what of it went to the banks. */
const led = (loan: number, retained: number, placed: number, fee: number, passed: number, product = 3): Left =>
  ({ credit: { loan, retained, placed, product } as Credit, passed, net: fee - passed });

describe('what is put off of a fee', () => {
  it('is the rate the other banks were paid, on the piece kept, for each loan by itself', () => {
    // $4M kept and $6M placed for $30,000. $3,000 to the banks is 0.05% of theirs, and 0.05% of $4M is $2,000.
    const first = led(7, 400_000_000, 600_000_000, 3_000_000, 300_000), second = led(8, 400_000_000, 200_000_000, 1_000_000, 0, 5);
    expect(putOff([first], 1)).toEqual([{ loan: 7, product: 3, amount: 200_000 }]);
    // Nothing was paid on the second, and nothing of it waits.
    expect(putOff([second], 1)).toEqual([]);
    for (const both of [[first, second], [second, first]]) expect(putOff(both, 1)).toEqual([{ loan: 7, product: 3, amount: 200_000 }]);
  });

  it('is to the nearest cent', () => {
    // 10 × 333 ÷ 1,000 = 3.33; 10 × 350 ÷ 1,000 = 3.5; 10 × 349 ÷ 1,000 = 3.49.
    expect([333, 350, 349].map((kept) => putOff([led(7, kept, 1000, 100, 10)], 1)[0]?.amount)).toEqual([3, 4, 3]);
    expect(putOff([led(7, 49, 1000, 100, 10)], 1)).toEqual([]);
    // Beyond what a double can multiply without a slip: 9,007,199,254,741 × 3 ÷ 6 = 4,503,599,627,370.5.
    expect(putOff([led(7, 3e14, 6e14, 9_007_199_254_742 * 2, 9_007_199_254_741)], 1)[0]?.amount).toBe(4_503_599_627_371);
  });

  it('is never more than the bank has left of the fee on that loan, after a partner has its share', () => {
    // $22,400 of $30,000 passed on: $14,933.33 on the piece kept, where $7,600 is left. A partner with two fifths leaves $4,560.
    const dear = led(7, 400_000_000, 600_000_000, 3_000_000, 2_240_000), whole = led(8, 400_000_000, 600_000_000, 3_000_000, 0, 5);
    expect(putOff([dear], 1)[0]?.amount).toBe(760_000);
    expect(putOff([dear], 0.6)[0]?.amount).toBe(456_000);
    // The other loan's fee does not pay for it, whichever was led first.
    expect(putOff([dear, whole], 0.6)).toEqual([{ loan: 7, product: 3, amount: 456_000 }]);
    expect(putOff([whole, dear], 0.6)).toEqual([{ loan: 7, product: 3, amount: 456_000 }]);
    // All of it passed on: nothing is left to put off.
    expect(putOff([led(7, 400_000_000, 600_000_000, 3_000_000, 3_000_000)], 1)).toEqual([]);
    fc.assert(fc.property(fc.array(fc.record({ kept: fc.integer({ min: 1, max: 1e11 }), placed: fc.integer({ min: 1, max: 1e11 }), fee: fc.double({ min: 0, max: 0.05, noNaN: true }), part: fc.double({ min: 0, max: 1, noNaN: true }) }), { maxLength: 5 }),
      fc.double({ min: 0.01, max: 1, noNaN: true }), (rows, share) => {
        const loans = rows.map((r, i) => led(i, r.kept, r.placed, Math.floor(r.placed * r.fee), Math.floor(r.placed * r.fee * r.part))), net = sum(loans.map((l) => l.net));
        const all = putOff(loans, share);
        expect(all.every((x) => Number.isSafeInteger(x.amount) && x.amount > 0 && x.amount <= need(loans[x.loan]).net)).toBe(true);
        // What is left as income of the day is never below nothing.
        expect(sum(all.map((x) => x.amount))).toBeLessThanOrEqual(net - Math.round(net * (1 - share)));
      }));
  });
});

/** Brings a borrower for three times the bank's limit, a tenth of a point under the market's rate, until a loan is led. */
function short(x: Game) {
  const old = new Set(x.led().map((r) => r.loan.id)), { s, c, product: p } = x, slots = c.pipelineSlots;
  for (let m = 0; m < 8; m++) {
    x.ask();
    const { pipeline } = s.bank.loans, { rate, credit } = need(c.loans[p]);
    for (let tier = 0; tier < c.tiers; tier++) for (let i = (p * c.tiers + tier) * slots; i < (p * c.tiers + tier + 1) * slots; i++) if (Number(pipeline.volume[i]) > 0)
      pipeline.coupon[i] = benchmarkRate(s.rates, rate.benchmark) + rate.spread + Number(c.config.tiers[credit.tiers].rateAdd[tier]) - 0.001;
    const before = Number(s.bank.loans.deferredFees[p]);
    x.go();
    const title = x.led().find((r) => !old.has(r.loan.id))?.loan;
    if (!title) continue;
    const month = s.meta.monthIndex - 1, [own, ...parts] = title.shares, kept = need(own).face, { partial: placed } = title.listing.lot;
    const passed = sum(parts.map((y) => y.face - y.cost)), waits = Number((2n * BigInt(passed) * BigInt(kept) + BigInt(placed)) / (2n * BigInt(placed)));
    x.submit({ syndications: { month: s.meta.monthIndex, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } });
    return { ...x, title, id: need(title.primary).loan, month, before, kept, placed, passed, waits };
  }
  throw Error('Not led in eight months');
}
type Led = ReturnType<typeof short>;
/** Lines of a source on an account in a month, by what they name. */
function lines(x: Led, source: string, code: string, m = x.s.meta.monthIndex - 1, g: GameState = x.s) {
  const at = leafOf(x.c.chart, code);
  return g.bank.ledger.journal.filter((e) => e.period === m && e.source === source).flatMap((e) => e.lines).filter((l) => l.account === at);
}
/** What of the product's fees the month took to its interest. */
const earned = (x: Led, g: GameState = x.s) => -sum(g.bank.ledger.journal.filter((e) => e.period === g.meta.monthIndex - 1 && e.source === 'loans.feesEarned').flatMap((e) => e.lines)
  .filter((l) => l.dims?.product === x.c.loans[x.product]?.id).map((l) => l.amount));
const waiting = (x: Led, g: GameState = x.s) => Number(g.bank.loans.deferredFees[x.product]);
const fileOf = (x: Led, g: GameState = x.s) => g.bank.loans.material.loans.find((l) => l.id === x.id);
/** An office lender: nothing else of the product is on the books but the loans it led, and the first of those is told to leave. */
function alone() {
  const x = landlord(), first = need(x.led()[0]?.loan.primary).loan, { material } = x.c.config, secure = material.actions.secure as { leaves: number }, was = secure.leaves;
  x.submit({ modes: { materialLoans: 'manual' }, loanActions: [{ loan: first, action: 'secure' }] });
  secure.leaves = 1;
  x.go();
  secure.leaves = was;
  x.submit({ loanActions: [] });
  expect(x.led()).toEqual([]);
  expect(Number(x.s.bank.loans.deferredFees[x.product])).toBe(0);
  return short(x);
}
/** Every borrower asked for more collateral takes the loan elsewhere: the piece is repaid whole. */
function payOff(x: Led) {
  const secure = x.c.config.material.actions.secure as { leaves: number }, was = secure.leaves;
  secure.leaves = 1;
  x.submit({ modes: { materialLoans: 'manual' }, loanActions: [{ loan: x.id, action: 'secure' }] });
  x.go();
  secure.leaves = was;
  x.submit({ loanActions: [] });
  expect(fileOf(x)).toBeUndefined();
}

describe('the fee put off on a led loan', () => {
  it('leaves the desk’s income and joins the product’s fees not yet earned, once, on both books of the entry', () => {
    const x = short(agent({ config: quiet(bankConfig) })), { s, c, waits, passed, month } = x, h = last(s);
    expect(x.c.loans[x.product]?.id).toBe('ci_term');
    expect(waits).toBeGreaterThan(0);
    expect(lines(x, 'syndications.putOff', FEES).map((l) => l.amount)).toEqual([waits]);
    expect(lines(x, 'syndications.putOff', WAITING).map((l) => l.amount)).toEqual([-waits]);
    // The product's fees: those that stood, what of them the month earned, the closing fees of its loans, and this.
    const closing = -sum(lines(x, 'loans.originated', WAITING).filter((l) => l.dims?.product === 'ci_term').map((l) => l.amount));
    expect(waiting(x)).toBe(x.before - earned(x) + closing + waits);
    // Nothing of it was earned in the month it was put off: the ledger holds all products' fees, this among them.
    expect(-Number(periodRecord(s.bank.ledger, month).closing[leafOf(c.chart, WAITING)])).toBe(sum(Array.from(s.bank.loans.deferredFees)));
    const income = h.fee - passed - h.partner - waits;
    expect(income).toBeGreaterThan(0);
    expect(-Number(periodRecord(s.bank.ledger, month).activity[leafOf(c.chart, FEES)])).toBe(income);
    expect(h.revenue).toBe(income + h.skim);
    expect(JSON.stringify(s.businesses)).toContain('Put off ' + waits + ' cents of the arrangement fee');
    // The log and the desk's page tell the same: the fee less what waits, and what waits.
    expect(JSON.stringify(s.businesses)).toContain('placed ' + x.placed + ' cents for a fee of ' + income + '. ');
    expect(syndicationsDetail(c, s, need(need(s.businesses).cases.find((b) => b.id === 1)))?.months.at(-1)).toMatchObject({ fee: h.fee, passed, putOff: waits });
    // The loan is carried, and weighed, less what waits.
    const items = need(s.bank.capital).items, item = need(items.find((i) => i.id === 'loan:ci_term')), { grid } = s.bank.loans, n = grid.tiers * grid.buckets;
    const owed = sum(Array.from(grid.balance.slice(x.product * n, (x.product + 1) * n))) + Number(s.bank.loans.matched?.products[x.product]?.face ?? 0);
    const late = sum(items.filter((i) => i.id === 'pastDue:ci_term').map((i) => i.exposure));
    expect(item.exposure + late).toBe(owed - waiting(x) + Number(s.bank.loans.sales.deferredCosts[x.product]));
  });

  it.each(['payoff', 'write-off', 'sale'] as const)('is earned to the last cent once the piece is gone, by %s', (end) => {
    const x = alone(), { s, waits } = x, closing = waiting(x) - waits, start = s.meta.monthIndex;
    expect(waits).toBeGreaterThan(0);
    expect(closing).toBe(Math.round(x.kept * need(x.c.loans[x.product]).fees.upfront));
    let interest = 0, sold = 0;
    // It pays on time but where it is to be lost.
    const { late } = x.c.credit, odds = need(late[x.product]);
    late[x.product] = 0;
    const month = () => {
      const was = waiting(x);
      interest += earned(x);
      return was;
    };
    // Two ordinary months: a share with each payment, and never a month without one.
    for (let m = 0; m < 2; m++) {
      const was = waiting(x);
      need(fileOf(x)).health = -30;
      x.go();
      month();
      expect(earned(x)).toBeGreaterThan(0);
      expect(waiting(x)).toBe(was - earned(x));
    }
    if (end === 'payoff') { payOff(x); month(); }
    if (end === 'sale') {
      for (let m = 0; m < 9 && !sold; m++) {
        // A borrower on watch, whose loan the bank gives up for less, and banks as short of loans as a bank can be: no other
        // two meet over a loan made under the market's rate.
        need(fileOf(x)).health = 1.5;
        need(s.industry).loanPosture.fill(-1.5);
        x.submit({ loanActions: [{ loan: x.id, action: 'participate', share: 0.2 }] });
        const was = waiting(x);
        x.go();
        month();
        sold = sum(lines(x, 'loans.poolSold', WAITING).map((l) => l.amount));
        if (!sold) continue;
        // A part of the piece takes its part of what waits, into the gain of its sale.
        const principal = -sum(lines(x, 'loans.poolSold', need(x.c.loans[x.product]).ledger.balance).map((l) => l.amount));
        const held = need(fileOf(x)).balance + principal, had = was - earned(x);
        expect(sold).toBe(Math.round((had * principal) / held));
        expect(waiting(x)).toBe(had - sold);
      }
      expect(sold).toBeGreaterThan(0);
    }
    late[x.product] = odds;
    // What is left after the sale is lost, as the whole piece is where nothing of it was sold.
    if (end !== 'payoff') for (let m = 0; m < 80 && fileOf(x); m++) {
      need(fileOf(x)).health = 30;
      x.go();
      month();
    }
    expect(fileOf(x)).toBeUndefined();
    const lost = sum(desk(s).history.flatMap((h) => h.rows).filter((row) => row.loan === x.id).map((row) => row.loss));
    expect(lost > 0).toBe(end !== 'payoff');
    expect(waiting(x)).toBe(0);
    expect(interest + sold).toBe(closing + waits);
    // The desk took no more of it, then or later.
    expect(sum(desk(s).history.filter((h) => h.month >= start).map((h) => h.fee + h.partner))).toBe(0);
    expect(desk(s).history.filter((h) => h.deferred).map((h) => h.month)).toEqual([x.month]);
  }, 20_000);

  it('is earned in a forecast as in the game, goes on the same from a save, and is refused where it was altered', () => {
    const x = alone(), { s, engine, waits } = x, hash = engine.hash(s);
    const { reports: ahead } = engine.forecast(s, { months: 24 });
    expect(engine.hash(s)).toBe(hash);
    // Beside the same bank had it taken the fee at once: the same loans, and a part of what waits more interest each month.
    const atOnce = engine.load(engine.save(s)), { ledger, loans } = atOnce.bank, closed = need(ledger.periods.at(-1)).closing;
    loans.deferredFees[x.product] = waiting(x, atOnce) - waits;
    for (const books of [ledger.balances, closed]) for (const [code, by] of [[WAITING, waits], [KEPT, -waits]] as const) {
      const at = leafOf(x.c.chart, code);
      books[at] = Number(books[at]) + by;
    }
    const without = engine.forecast(atOnce, { months: 24 }).reports, more = ahead.map((r, i) => r.netInterestIncome - need(without[i]).netInterestIncome);
    expect(ahead.map((r) => r.loans)).toHaveLength(24);
    expect(more.every((n) => n > 0)).toBe(true);
    expect(sum(more)).toBeGreaterThan(waits * 24 / 360);
    expect(sum(more)).toBeLessThanOrEqual(waits);
    const copy = engine.load(engine.save(s));
    x.go(4);
    x.go(2, copy);
    const again = engine.load(engine.save(copy));
    x.go(2, again);
    expect(engine.hash(again)).toBe(engine.hash(s));
    const forged = (change: (h: { deferred?: { loan: number; product: number; amount: number }[] }) => void) => {
      const g = engine.load(engine.save(s));
      change(need(desk(g).history.find((h) => h.deferred)) as never);
      return () => engine.load(engine.save(g));
    };
    expect(need(desk(s).history.find((h) => h.deferred)).deferred).toEqual([{ loan: x.id, product: x.product, amount: waits }]);
    expect(forged(() => undefined)).not.toThrow();
    expect(forged((h) => { need(h.deferred?.[0]).amount += 1; })).toThrow();
    expect(forged((h) => { need(h.deferred?.[0]).amount -= 1; })).toThrow();
    expect(forged((h) => { need(h.deferred?.[0]).product = 0; })).toThrow();
    expect(forged((h) => { delete h.deferred; })).toThrow();
    // And the fees that wait are the ledger's.
    const g = engine.load(engine.save(s));
    g.bank.loans.deferredFees[x.product] = waiting(x, g) + 1;
    expect(() => engine.load(engine.save(g))).toThrow();
  });
});
