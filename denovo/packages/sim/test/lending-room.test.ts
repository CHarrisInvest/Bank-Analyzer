/**
 * The money a bank may lend in a game (`moneyToLend`, and the month's lending that reads it: the review of Phase 9, 2.5). The rule itself is tested on
 * invented banks in funding.test.ts; here, that a game hands it what it needs, and what the month sets aside before it lends.
 */
import { expect, it } from 'vitest';
import * as abl from '../bin/abl';
import * as ndfi from '../bin/ndfi';
import { shockBench } from '../bin/shocks';
import { setup } from '../bin/treasury';
import { credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { cashBalance } from '../src/bank/bank';
import { fundBank, houseFundingPlan, operatingMinimum } from '../src/bank/funding';
import { fundingMix } from '../src/bank/liquidity';
import { totalDeposits } from '../src/bank/measures';
import { collateralPosition } from '../src/bank/pledging';
import { cents, roundHalfAway } from '../src/core/money';
import { moneyToLend } from '../src/game/lending-room';
import { fundingStandingOf } from '../src/game/sales';
import type { GameState, PlayerDecisions } from '../src/index';

const { engine } = abl, c = engine.catalog;
function need<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw Error('Missing from the game');
  return value;
}
/** The bank of the asset-based desk with its cash invested, a member of the Home Loan Bank, four years on: its securities are what its advances rest on. */
let kept: ReturnType<typeof engine.save> | undefined;
const invested = (): GameState => {
  if (!kept) {
    const s = abl.opening(abl.terms, false);
    abl.play(s, 40);
    kept = engine.save(s);
  }
  return engine.load(kept);
};
const chosen = (s: GameState, over: Partial<PlayerDecisions> = {}): PlayerDecisions => ({ ...need(s.decisions), ...over });
/** By how much the bank is over the floor, cents, once it has lent an amount and the month's funding has run, with `asked` then paid out. */
function over(s: GameState, d: PlayerDecisions, amount: number, asked = 0): number {
  const bank = structuredClone(s.bank), standing = fundingStandingOf(c, s), period = openPeriod(bank.ledger), sum = cents(amount);
  bank.deposits.inflow.fill(0);
  if (amount > 0) post(c.chart, bank.ledger, { period, phase: 'originations', source: 'test.lent', lines: [debit('1690', sum), credit(c.roles.cash, sum)] });
  fundBank(c, bank, period, s.rates, standing, { ...houseFundingPlan(c, operatingMinimum(c, bank, d.minimumCashShareOfDeposits)), steps: d.waterfall });
  const end = fundingMix(c, bank, s.rates, collateralPosition(c, bank, s.rates, undefined, standing.facility === true));
  return end.liquidAssets - asked - d.liquidityLimits.liquidity * end.totalAssets;
}

it('lends no further than leaves the bank at its floor once the month has been funded, with what is pledged counted and what is asked for paid', () => {
  const s = invested(), asked = need(s.bank.loans.grid.abl).pending;
  expect(asked).toBeGreaterThan(1e8);
  expect(s.bank.borrowings.member).toBe(true);
  // A floor low enough for the bank to go through its lines and into advances against its securities.
  const d = chosen(s, { liquidityLimits: { ...need(s.decisions).liquidityLimits, liquidity: 0.08, wholesale: 1 } });
  for (const due of [0, asked]) {
    const { capacity, held } = moneyToLend(c, s, d, Infinity, due), near = 2e-4 * need(s.summaries.at(-1)).totalAssets;
    expect(held).toBe('liquidity');
    expect(Math.abs(over(s, d, capacity, due))).toBeLessThan(near);
  }
});

it('keeps room in a game for the draws asked for already, in every month it is held to its floor', () => {
  // The same bank keeping its cash. Each month that borrowers are turned away for the floor ends with what is asked for, paid as the next opens, over it.
  const s = abl.opening();
  abl.play(s, 22);
  let held = 0;
  for (let month = 0; month < 18; month++) {
    abl.play(s);
    if (!s.alerts.some((one) => one.kind === 'loansTurnedAway' && one.limit === 'liquidity')) continue;
    held += 1;
    const mix = fundingMix(c, s.bank, s.rates, collateralPosition(c, s.bank, s.rates));
    expect(mix.liquidAssets - need(s.bank.loans.grid.abl).pending, String(s.meta.monthIndex)).toBeGreaterThanOrEqual(0.15 * mix.totalAssets);
  }
  expect(held).toBeGreaterThan(5);
});

it('sells what it holds to lend, and says so whatever holds its growth', () => {
  const s = invested(), manual = chosen(s, { limitsBind: false }), own = cashBalance(c, s.bank) - roundHalfAway(totalDeposits(c, s.bank.ledger.balances) * manual.minimumCashShareOfDeposits);
  const free = moneyToLend(c, s, manual, Infinity).capacity;
  // A hold that leaves more room than the bank could use holds nothing; one that leaves $1M leaves its own cash and that.
  expect(moneyToLend(c, s, manual, 1e13).capacity).toBe(free);
  expect(moneyToLend(c, s, manual, 1e8)).toMatchObject({ capacity: own + 1e8, cover: own + 1e8 });
  // With no lines to borrow on, it is the securities alone.
  const alone = chosen(s, { limitsBind: false, waterfall: need(s.decisions).waterfall.map(({ step }) => ({ step, use: step === 'sellSecurities' })) });
  expect(moneyToLend(c, s, alone, 1e13).capacity).toBe(own + collateralPosition(c, s.bank, s.rates).freeToSell);
});

it('never plans to lend on its last resorts: brokered certificates and the discount window', () => {
  const s = invested(), limits = { ...need(s.decisions).liquidityLimits, liquidity: 0, wholesale: 1 }, { waterfall } = need(s.decisions), last = ['brokered', 'discountWindow'];
  expect(waterfall.filter(({ step, use }) => use && last.includes(step))).toHaveLength(2);
  const may = (steps: typeof waterfall, limitsBind: boolean) => moneyToLend(c, s, chosen(s, { waterfall: steps, limitsBind, liquidityLimits: limits }), Infinity).capacity;
  const without = waterfall.map(({ step, use }) => ({ step, use: use && !last.includes(step) })), first = [...waterfall].sort((a, b) => Number(last.includes(b.step)) - Number(last.includes(a.step)));
  // With no limit near, it may lend the same with them, without them, and with them first in the waterfall; by hand and by policy.
  for (const steps of [waterfall, without, first]) for (const limitsBind of [true, false]) expect(may(steps, limitsBind)).toBe(may(waterfall, false));
  // And with them alone to turn to, its own cash and no more.
  const own = cashBalance(c, s.bank) - roundHalfAway(totalDeposits(c, s.bank.ledger.balances) * need(s.decisions).minimumCashShareOfDeposits);
  expect(may(waterfall.map(({ step }) => ({ step, use: last.includes(step) })), true)).toBe(own);
});

it('stands behind undrawn lines with what is over the floor and what it could borrow inside the wholesale cap', () => {
  const s = invested(), limits = need(s.decisions).liquidityLimits, mix = fundingMix(c, s.bank, s.rates, collateralPosition(c, s.bank, s.rates));
  const under = (wholesale: number) => moneyToLend(c, s, chosen(s, { liquidityLimits: { ...limits, wholesale } }), Infinity).cover;
  // With no wholesale funding allowed, only what is over the floor: not the cash the floor holds. With all of it, its lines too.
  expect(under(0)).toBe(Math.floor(mix.liquidAssets - limits.liquidity * mix.totalAssets));
  expect(under(1)).toBeGreaterThan(under(0) + 1e8);
});

it('reckons collateral at cost while the emergency facility is open, as the month’s funding does', () => {
  // A bank that turns to the discount window alone, owes it more than its cash over the minimum, and has no loans to pledge there: it borrows the rest
  // again on its securities, which the facility takes at what they cost.
  const s = invested(), { grid } = s.bank.loans, window = need(s.decisions).waterfall.map(({ step }) => ({ step, use: step === 'discountWindow' }));
  const d = chosen(s, { waterfall: window, liquidityLimits: { ...need(s.decisions).liquidityLimits, liquidity: 0.1, wholesale: 1 } });
  grid.balance.fill(0);
  s.bank.borrowings.discountWindow = cashBalance(c, s.bank) - operatingMinimum(c, s.bank, d.minimumCashShareOfDeposits) + 8e8;
  s.runs.facilityMonths = 1;
  expect(fundingStandingOf(c, s).facility).toBe(true);
  const { capacity, held } = moneyToLend(c, s, d, Infinity);
  expect(held).toBe('liquidity');
  expect(Math.abs(over(s, d, capacity))).toBeLessThan(1e-4 * need(s.summaries.at(-1)).totalAssets);
});

it('holds new loans to what covers the lines already promised, and says that it is they', () => {
  // Finance companies in the desk's tenth month: $7.2M promised and not drawn, $5.2M over the floor. Its credit lines cover the rest; with no wholesale
  // funding allowed nothing does, and nothing more is lent.
  const start = ndfi.opening();
  ndfi.play(start, 9);
  const saved = ndfi.engine.save(start);
  const month = (wholesale: number) => {
    const s = ndfi.engine.load(saved);
    ndfi.sign(s, { liquidityLimits: { wholesale } });
    ndfi.play(s);
    return { s, alert: s.alerts.find((one) => one.kind === 'loansTurnedAway'), lent: s.bank.loans.flows.originated.reduce((n, v) => n + v, 0) };
  };
  const open = month(0.25), shut = month(0);
  expect(need(open.s.bank.loans.grid.ndfi).unused).toBeGreaterThan(7e8);
  expect(open.alert).toBeUndefined();
  expect(shut.alert).toMatchObject({ policy: 'undrawnLines' });
  expect(shut.alert?.limit).toBeUndefined();
  expect(shut.lent).toBeLessThan(open.lent);
});

it('holds a bank with municipal bonds and no lines promised to the walk alone, and names the floor', () => {
  // Half of what the bonds are worth is liquid: selling one takes half its worth off what is over the floor. Nothing is promised, so nothing needs cover.
  const s = engine.newGame(setup);
  abl.sign(s, { modes: { securities: 'manual' }, orders: [{ kind: 'buy', classIndex: c.securities.findIndex((x) => x.id === 'muni_go'), designation: 'afs', maturityMonths: 120, amount: 20e8 }] });
  let told = 0, tighter = 0;
  for (let month = 0; month < 9; month++) {
    if (s.decisions) {
      const { capacity, cover } = moneyToLend(c, s, s.decisions, Infinity);
      if (cover < capacity) tighter += 1;
    }
    abl.play(s);
    const alert = s.alerts.find((one) => one.kind === 'loansTurnedAway');
    if (!alert) continue;
    told += 1;
    expect(alert).toMatchObject({ limit: 'liquidity' });
    expect(alert.policy).toBeUndefined();
  }
  expect(told).toBeGreaterThan(0);
  expect(tighter).toBeGreaterThan(0);
});

it('names the hold on growth where it is what binds, and not a limit of the board’s', () => {
  const s = invested(), d = chosen(s), free = moneyToLend(c, s, d, Infinity);
  expect(free.held).toBe('liquidity');
  const own = cashBalance(c, s.bank) - roundHalfAway(totalDeposits(c, s.bank.ledger.balances) * d.minimumCashShareOfDeposits);
  expect(own).toBeLessThan(free.capacity);
  expect(moneyToLend(c, s, d, 0)).toMatchObject({ capacity: Math.max(0, own), held: 'growth' });
  // Room beyond what the limits leave holds nothing, and the limit is named.
  expect(moneyToLend(c, s, d, 1e13)).toMatchObject({ capacity: free.capacity, held: 'liquidity' });
});

it('tells the player so in the month: a new bank held to its business plan', () => {
  // The bank of the storm examples in a calm game: in month 20 its plan leaves it less to lend than the wholesale cap would.
  const bench = shockBench(), s = bench.play(bench.open(), 20);
  bench.play(s);
  const alert = s.alerts.find((one) => one.kind === 'loansTurnedAway');
  expect(alert).toMatchObject({ month: 20, policy: 'growthHeld' });
  expect(alert?.limit).toBeUndefined();
});
