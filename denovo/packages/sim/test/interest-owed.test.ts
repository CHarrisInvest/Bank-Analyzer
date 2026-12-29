/** A borrower who catches up pays all the interest it missed (07 §8.1; the owner, 25 December 2026). What each month's loans behind would
 * have earned is reckoned here, beside the engine: half a month at each end, at that month's rate. Paid at the cure, still owed, or never. */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need, stormAssets } from '../bin/insurer-market';
import { PREMIUM, shockBench } from '../bin/shocks';
import {
  accrueLoanInterest, assessLoans, beginLoanMonth, buildCatalog, capitalize, chargeOffLoans, checkBank, closePeriod, createLossRates, createPlayerBank, LATE, LATE_SLOTS,
  leafOf, loanParams, marketRatesFromMacro, money, originateLoans, provideForLoans, sellFromPortfolio, type GameState, type PlayerBank,
} from '../src/index';
import { savedArrearsProblem } from '../src/bank/arrears';
import { ordinarySaleMarket } from '../src/bank/sales';

const $ = money.fromDollars, TIER = 2;
const STAGES = [LATE.missed, LATE.troubled, LATE.days60, LATE.days90] as const;
const sum = (x: ArrayLike<number>) => Array.from(x).reduce((a, v) => a + v, 0);
const market = (prime: number) => marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: prime, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0395, treasury5y: 0.0405, treasury10y: 0.0434, treasury30y: 0.0486 } as never);

/** A bank that lent $10 million of one product, on a catalog of its own whose odds a test sets month by month. */
function lent(id: string, prime = () => 0.0675) {
  const c = buildCatalog(bankConfig), p = c.loans.findIndex((x) => x.id === id), bank = createPlayerBank(c, 'Test Bank'), { loans, ledger } = bank, { grid } = loans;
  capitalize(c, bank, { commonStock: $(9_000_000), surplus: $(81_000_000), preOpeningCosts: $(1_500_000) });
  const odds = (name: 'late' | 'lateCure' | 'cure60' | 'roll60' | 'cure90' | 'roll90', value: number) => ((c.credit[name] as Float64Array)[p] = value);
  const at = (stage: number) => { let n = 0; for (let k = 0; k < grid.buckets; k++) n += need(grid.late?.[((p * c.tiers + TIER) * grid.buckets + k) * LATE_SLOTS + stage]); return n; };
  /** Half a month's interest on what is behind and may catch up, by hand. */
  const half = () => {
    let n = 0;
    for (let k = 0; k < grid.buckets; k++) {
      const cell = (p * c.tiers + TIER) * grid.buckets + k;
      for (const stage of STAGES) n += (need(grid.late?.[cell * LATE_SLOTS + stage]) * need(grid.coupon[cell])) / 24;
    }
    return n;
  };
  const own = { missed: 0, paid: 0, forgone: 0 };
  let month = 0;
  function play(credit: (rates: ReturnType<typeof createLossRates>) => void = (rates) => rates.hazard.fill(0)) {
    const params = loanParams(c, market(prime()));
    beginLoanMonth(c, loans, ledger, month, month % 3 === 0, params);
    own.missed += half();
    if (month === 0) {
      const volume = new Float64Array(c.loans.length * c.tiers);
      volume[p * c.tiers + TIER] = $(10_000_000);
      originateLoans(c, loans, ledger, 0, volume, new Float64Array(volume.length).fill(0.06), new Float64Array(volume.length).fill(0.01));
    }
    const rates = createLossRates(grid);
    assessLoans(c, loans, null, rates);
    credit(rates);
    chargeOffLoans(c, loans, ledger, month, rates);
    provideForLoans(c, loans, ledger, month, rates);
    own.missed += half();
    accrueLoanInterest(c, loans, ledger, month);
    own.paid += need(loans.curedInterest[p]);
    own.forgone += need(loans.arrears.forgone[p]);
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);
    month++;
    expect(savedArrearsProblem(grid, loans.material, month)).toBeNull();
    // Nothing is owed twice, and nothing is lost on the way.
    expect(Math.abs(own.missed - own.paid - own.forgone - sum(need(grid.arrears)))).toBeLessThanOrEqual(2 * STAGES.length * month);
    expect(ledger.balances[leafOf(c.chart, c.roles.cash)]).toBeGreaterThan(0);
  }
  return { c, p, bank, loans, grid, odds, at, own, play };
}

describe('interest missed', () => {
  it.each([1, 2, 3, 4, 5])('by a loan %i months behind on a missed payment is paid in full when it catches up, across a quarter’s roll', (months) => {
    const x = lent('auto_direct');
    x.play();
    x.odds('late', 0.2); x.odds('lateCure', 0);
    x.play();
    const behind = x.at(LATE.missed);
    expect(behind).toBeGreaterThan($(1_900_000));
    x.odds('late', 0);
    for (let m = 1; m < months; m++) { x.play(); expect(x.loans.curedInterest[x.p]).toBe(0); }
    x.odds('lateCure', 1);
    x.play();
    expect(x.at(LATE.missed)).toBe(0);
    // Whole months at the contract's 6%, and it is income of the month, in cash.
    expect(Math.abs(need(x.loans.curedInterest[x.p]) - (behind * 0.06 * months) / 12)).toBeLessThanOrEqual(2 * months);
    const posted = x.bank.ledger.journal.filter((e) => e.source === 'loans.interestOnCatchingUp').flatMap((e) => e.lines).filter((l) => l.account === leafOf(x.c.chart, x.c.roles.cash)).reduce((n, l) => n + l.amount, 0);
    expect(posted).toBe(x.loans.curedInterest[x.p]);
    x.play();
    expect(x.loans.curedInterest[x.p]).toBe(0);
  });

  it.each([[LATE.days60, 2], [LATE.days60, 4], [LATE.days90, 3], [LATE.days90, 5]] as const)('by loans in trouble that catch up from stage %i after %i months is paid in full', (stage, months) => {
    const x = lent('auto_direct');
    x.play();
    for (const name of ['late', 'lateCure', 'cure60', 'cure90'] as const) x.odds(name, 0);
    x.odds('roll90', 1e-12);
    x.odds('roll60', stage === LATE.days90 ? 1 : 0);
    x.play((rates) => rates.hazard.fill(0.1));
    const behind = x.at(LATE.troubled);
    expect(behind).toBeGreaterThan($(100_000));
    let [back, held] = [0, behind];
    for (let m = 1; m <= months; m++) {
      if (m === months) x.odds(stage === LATE.days60 ? 'cure60' : 'cure90', 1);
      x.play((rates) => rates.hazard.fill(0));
      if (m < months) expect(x.loans.curedInterest[x.p]).toBe(0);
      held -= need(x.loans.workouts.done.modified[x.p]);
      back = need(x.loans.curedInterest[x.p]);
    }
    // What a program took never pays; the rest pays every month it missed.
    expect(held).toBeGreaterThan(0);
    expect(Math.abs(back - (held * 0.06 * months) / 12)).toBeLessThanOrEqual(4 * months);
    expect(x.at(stage)).toBe(0);
  });

  it('follows a rate that moves while the loan is behind', () => {
    let prime = 0.0675;
    const id = need(buildCatalog(bankConfig).loans.find((q) => q.rate.type === 'floating' && q.rate.benchmark === 'prime' && !q.id.startsWith('credit_card_') && !q.term.balloon)).id, x = lent(id, () => prime);
    x.play();
    x.odds('late', 0.2); x.odds('lateCure', 0);
    x.play();
    x.odds('late', 0);
    const behind = x.at(LATE.missed), coupons: number[] = [], cell = (x.p * x.c.tiers + TIER) * x.grid.buckets;
    coupons.push(need(x.grid.coupon[cell]));
    for (const rate of [0.08, 0.1, 0.05]) { prime = rate; x.play(); coupons.push(need(Array.from(x.grid.coupon.slice(cell, cell + x.grid.buckets)).find((n) => n > 0))); }
    x.odds('lateCure', 1);
    prime = 0.09;
    x.play();
    coupons.push(need(Array.from(x.grid.coupon.slice(cell, cell + x.grid.buckets)).find((n) => n > 0)));
    expect(new Set(coupons).size).toBe(5);
    // Half a month at the first rate and at the last, a month at each between.
    const [first = 0, a = 0, b = 0, d = 0, last = 0] = coupons;
    expect(Math.abs(need(x.loans.curedInterest[x.p]) - (behind * (first / 2 + a + b + d + last / 2)) / 12)).toBeLessThanOrEqual(8);
  });

  it('over 24 months of ordinary cures, charge-offs and programs is all paid, still owed, or never to be paid', () => {
    for (const id of ['auto_direct', 'ci_term', 'res_1st_fixed30', 'cre_nonowner_office']) {
      const x = lent(id);
      x.odds('late', 0.03);
      for (let m = 0; m < 24; m++) x.play((rates) => rates.hazard.fill(0.02));
      for (const n of [x.own.paid, x.own.forgone, sum(need(x.grid.arrears))]) expect(n, id).toBeGreaterThan(0);
    }
  });

  it('goes on being owed as the oldest cohort kept joins all that are older', () => {
    const x = lent('auto_direct'), oldest = ((x.p * x.c.tiers + TIER) * x.grid.buckets + x.grid.buckets - 2) * LATE_SLOTS + LATE.missed, all = oldest + LATE_SLOTS;
    x.play();
    x.odds('late', 0.2); x.odds('lateCure', 0);
    // Its loans repaid very little meanwhile, and all of them that missed a payment still behind.
    while (need(x.grid.arrears)[oldest] === 0) { x.play(); x.odds('late', 0); }
    while (need(x.grid.arrears)[oldest] !== 0) {
      const before = sum(need(x.grid.arrears));
      x.play();
      expect(sum(need(x.grid.arrears))).toBeGreaterThan(before);
      expect(sum(x.loans.arrears.begin)).toBe(before);
    }
    expect(need(x.grid.arrears)[all]).toBeGreaterThan(0);
  });

  it('goes with a loan sold in default', () => {
    const x = lent('auto_direct');
    x.play();
    for (const name of ['cure60', 'cure90'] as const) x.odds(name, 0);
    x.odds('roll90', 1e-12);
    x.odds('roll60', 1);
    x.play((rates) => rates.hazard.fill(0.1));
    for (let m = 0; m < 2; m++) x.play((rates) => rates.hazard.fill(0));
    const owed = () => { let n = 0; for (let k = 0; k < x.grid.buckets; k++) n += need(x.grid.arrears?.[((x.p * x.c.tiers + TIER) * x.grid.buckets + k) * LATE_SLOTS + LATE.days90]); return n; };
    const before = owed();
    expect(before).toBeGreaterThan(0);
    let gone = 0;
    x.play((rates) => {
      const open = owed();
      sellFromPortfolio(x.c, x.loans, x.bank.ledger, 4, [{ product: x.p, share: 0.5, kind: 'defaulted' }], rates, market(0.0675), ordinarySaleMarket(x.c));
      gone = open - owed();
      expect(Math.abs(gone - open / 2)).toBeLessThanOrEqual(1);
    });
    expect(x.loans.arrears.forgone[x.p]).toBeGreaterThanOrEqual(gone);
  });

  it('of a storm’s loans ties month by month in a game, saved and loaded, and an altered save is refused', () => {
    const b = shockBench({ assets: stormAssets(1.2, 0.05, PREMIUM) });
    let s: GameState = b.play(b.open(), 12);
    const stocks = [sum(need(s.bank.loans.grid.arrears))];
    for (let m = 0; m < 24; m++) {
      b.play(s);
      const { arrears } = s.bank.loans, total = (x: Float64Array) => sum(x);
      expect(total(arrears.begin)).toBe(stocks.at(-1));
      expect(total(arrears.paid)).toBe(sum(s.bank.loans.curedInterest));
      stocks.push(sum(need(s.bank.loans.grid.arrears)));
      expect(stocks.at(-1)).toBe(total(arrears.begin) + total(arrears.missed) - total(arrears.paid) - total(arrears.forgone));
      const again = b.engine.load(b.engine.save(s));
      expect(b.engine.hash(again)).toBe(b.engine.hash(s));
      s = again;
    }
    expect(Math.max(...stocks)).toBeGreaterThan(3 * need(stocks[0]));
    const refused = (change: (bank: PlayerBank) => void) => {
      const copy = b.engine.load(b.engine.save(s));
      change(copy.bank);
      expect(() => b.engine.load(b.engine.save(copy))).toThrow();
    };
    const slot = need(s.bank.loans.grid.arrears).findIndex((n) => n > 0), product = Math.floor(slot / (s.bank.loans.grid.tiers * s.bank.loans.grid.buckets * LATE_SLOTS));
    refused((bank) => { const a = need(bank.loans.grid.arrears); a[slot] = need(a[slot]) + 1; });
    refused((bank) => { const a = need(bank.loans.grid.arrears), { begin } = bank.loans.arrears; begin[product] = need(begin[product]) - need(a[slot]); a[slot] = 0; });
    refused((bank) => { const a = need(bank.loans.grid.arrears), { missed } = bank.loans.arrears; missed[product] = need(missed[product]) + 1e10; a[slot] = need(a[slot]) + 1e10; });
    refused((bank) => { bank.loans.arrears.paid[product] = need(bank.loans.arrears.paid[product]) + 1; });
  });
});
