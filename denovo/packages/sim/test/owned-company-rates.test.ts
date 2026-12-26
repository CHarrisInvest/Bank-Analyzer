/** The rate gap, a year's net interest income and the economic value of equity look through every company the bank itself owns (09 §4; 12 §4). What
 * its loans, deposits and leases add is worked out here payment by payment, beside the engine. */
import { authority, bankConfig, RATE_RISK_MEASURES, type BusinessTerms } from '@denovo/config';
import { expect, it } from 'vitest';
import { ask, bench, child, company, last, need, sub, take, terms } from '../bin/community';
import { engine as leasing, lease, openLease, play as playLease, route } from '../bin/equipment';
import { treasuryYield } from '../src/bank/market-rates';
import { economicValue, gapReport, incomeWork, rateRiskStanding, shockedRates, staticIncome } from '../src/bank/rate-risk';
import { hedgedItems, type Position } from '../src/bank/rate-positions';
import { ownedPositions } from '../src/businesses/owned-rates';
import { rateRiskSignals } from '../src/game/policy';
import { playerExamFigures } from '../src/game/supervision';
import { bankPositions, gamePositions, rateRiskView } from '../src/game/rate-risk-views';
import type { Engine, GameState } from '../src/index';

const YEAR = 12, { buckets, scenarios } = bankConfig.rateRisk;
const up = need(scenarios.find((x) => x.kind === 'parallel' && Math.abs(x.shift - 0.02) < 1e-9)) as Extract<(typeof scenarios)[number], { kind: 'parallel' }>;

/** One balance by hand: level payments after `quiet` months of interest alone, or all of it at the end. */
interface Balance { amount: number; rate: number; quiet: number; payments: number; until: number; market: number }
/** What is still owed at the end of each month. */
function left(x: Balance) {
  const out = [x.amount], m = x.rate / YEAR;
  for (let k = 1; k <= x.until; k++) {
    const owed = need(out.at(-1)), n = x.payments - (k - 1 - x.quiet);
    out.push(k >= x.until && !x.payments ? 0 : !x.payments || k <= x.quiet ? owed : n <= 1 ? 0 : m ? owed - (owed * m) / ((1 + m) ** n - 1) : owed - owed / n);
  }
  return out;
}
/** What it is worth to a buyer who asks `market`, less what is owed: every payment discounted. */
function gain(x: Balance, market: number) {
  const owed = left(x);
  let worth = 0;
  for (let k = 1; k < owed.length; k++) worth += (need(owed[k - 1]) * (1 + x.rate / YEAR) - need(owed[k])) / (1 + market / YEAR) ** k;
  return (x.until ? worth : x.amount) - x.amount;
}
/** A year's interest, with what is repaid lent again at the market's rate from the next month. */
function income(x: Balance, market: number) {
  const owed = left(x);
  let n = 0;
  for (let k = 0; k < YEAR; k++) { const still = owed[k] ?? 0; n += (still * x.rate + (x.amount - still) * market) / YEAR; }
  return n;
}
/** By bucket of the gap report, what is repaid in it. */
function repaid(x: Balance) {
  const owed = left(x), at = (m: number) => owed[Math.min(m, owed.length - 1)] ?? 0;
  let from = x.amount;
  return buckets.map((b) => { const to = b.toMonths === null ? 0 : x.until ? at(b.toMonths) : 0, n = from - to; from = to; return n; });
}

function check(engine: Engine, s: GameState, held: Balance[]) {
  const c = engine.catalog, own = bankPositions(c, s), all = gamePositions(c, s), view = rateRiskView(c, s), sum = (f: (x: Balance) => number) => held.reduce((n, x) => n + f(x), 0);
  expect(held.length).toBeGreaterThan(0);
  expect(ownedPositions(c, s, s.meta.monthIndex).reduce((n, x) => n + x.amount, 0)).toBe(sum((x) => x.amount));
  const near = (name: string, got: number, want: number) => expect(Math.abs(got - want), `${name}: ${got} for ${want}`).toBeLessThan(1);
  // The gap report, bucket by bucket.
  const before = gapReport(c, own, true), want = held.map(repaid);
  buckets.forEach((b, i) => near('gap ' + b.id, 100 * need(view.gap.assets[i]) - need(before.assets[i]), want.reduce((n, x) => n + need(x[i]), 0)));
  // A year's net interest income, and economic value, with rates as they are and two points higher.
  const value = (positions: Position[], shift: typeof up | null) => economicValue(c, s.bank, positions, s.rates, shift, s.entityBooks?.servicing);
  const year = (positions: Position[], shift: typeof up | null) => staticIncome(c, positions, incomeWork(positions, YEAR), s.rates, YEAR, shift);
  const moved = shockedRates(c, s.rates, up), by = (x: Balance) => treasuryYield(moved, Math.max(1, x.until)) - treasuryYield(s.rates, Math.max(1, x.until));
  near('income', year(all, null) - year(own, null), sum((x) => income(x, x.market)));
  near('income, higher', year(all, up) - year(own, up), sum((x) => income(x, x.market + by(x))));
  near('value', value(all, null) - value(own, null), sum((x) => gain(x, x.market)));
  near('value, higher', value(all, up) - value(own, up), sum((x) => gain(x, x.market + by(x))));
  near('value on the screen', 100 * view.base.value, value(all, null));
  near('income on the screen', 100 * need(view.base.income[view.horizons.indexOf(YEAR)]), year(all, null));
  // The board's limits are judged on the same.
  expect(s.bank.rateRisk.breached).toEqual(Uint8Array.from(view.limits.map((x) => Number(x.outside))));
  // It is not the bank's to hedge.
  expect(hedgedItems(c, s.bank, bankPositions(c, s)).amounts).toEqual(engine.hedges(s).items.map((x) => Math.round(100 * x.amount)));
}

it('sees the loans and deposits of a community development corporation of the bank, and a late one no longer', () => {
  const b = bench(), s = b.working(sub, 200000000), q = bankConfig.community;
  // A loan repaid evenly, one drawn in four parts, three months apart, and then repaid, and a deposit to its date.
  // Its team signs two in a month.
  const signs = (...offers: Parameters<typeof ask>[1]) => { b.sign(s, b.order(s, { takes: ask(s, offers).map(take) })); b.play(s); };
  signs({ amount: 50000000, months: 84 }, { kind: 'deposit', amount: 25000000, months: 24 });
  const held = () => need(last(s).book).filter((h) => !h.late).map((h): Balance => {
    const loan = h.kind === 'loan', [low, high] = q[loan ? 'loan' : 'deposit'].spread, until = h.opened + h.months - s.meta.monthIndex + 1;
    // Nothing is repaid while it is being drawn.
    const quiet = loan ? Math.max(0, h.opened + (h.draws - 1) * q.loan.interval - s.meta.monthIndex + 1) : 0;
    return { amount: h.balance, rate: h.rate, quiet, payments: loan ? until - quiet : 0, until, market: treasuryYield(s.rates, until) + (low + high) / 2 };
  });
  for (let m = 0; m < 14; m++) { if (m) b.play(s); else signs({ amount: 50000000, draws: 4 }); check(b.engine, s, held()); expect(s.bank.community?.loans ?? 0).toBe(0); }
  need(last(s).book.find((h) => h.kind === 'loan')).late = 1;
  expect(ownedPositions(b.engine.catalog, s, s.meta.monthIndex).length).toBe(2);
  // The same loans at the bank's own desk are its own positions, and at a company of the holding company's no business of the bank's.
  const direct = bench(), d = direct.working(terms);
  direct.sign(d, direct.order(d, { takes: ask(d, [{ amount: 50000000 }]).map(take) })); direct.play(d);
  expect(ownedPositions(direct.engine.catalog, d, d.meta.monthIndex)).toEqual([]);
  const above = bench(), g = above.working(company, 200000000);
  above.sign(g, above.order(g, { takes: ask(g, [{ amount: 50000000 }]).map(take) })); above.play(g);
  expect(last(g).stock).toBeGreaterThan(0);
  expect(child(g).owner).toBe(2);
  expect(ownedPositions(above.engine.catalog, g, g.meta.monthIndex)).toEqual([]);
});

it('sees the leases of a leasing company of the bank', () => {
  const s = openLease({ line: 'leasing', route, lease } as BusinessTerms), p = need(leasing.catalog.loans.find((x) => x.id === 'equipment_lease'));
  let seen = 0;
  for (let m = 0; m < 12; m++) {
    playLease(s);
    const book = need(s.entityBooks?.leases?.[0]);
    // What pays: the net investment less the late slices; the rents run down over the months left, and the residual comes at the end.
    const held = book.cohorts.flatMap((x): Balance[] => {
      const paying = x.investment - x.arrears.reduce((n, a) => n + a.basis, 0), residual = x.residual - x.arrears.reduce((n, a) => n + a.residual, 0), until = Math.max(1, x.remaining);
      const market = treasuryYield(s.rates, 36) + p.rate.spread;
      return paying ? [{ amount: paying - residual, rate: x.rate, quiet: 0, payments: until, until, market }, { amount: residual, rate: x.rate, quiet: 0, payments: 0, until, market }].filter((y) => y.amount) : [];
    });
    if (!held.length) continue;
    seen++;
    expect(s.bank.loans.equipment).toMatchObject({ investment: 0 });
    check(leasing, s, held);
  }
  expect(seen).toBeGreaterThan(5);
});

it('is what the board’s limits, the rule that answers to them and the examiners are judged on', () => {
  const s = openLease({ line: 'leasing', route, lease } as BusinessTerms), c = leasing.catalog;
  // The bank must have more deposits than equity before the limits are judged.
  playLease(s, 13);
  expect(leasing.submitDecisions(s, { modes: { rateRisk: 'manual' } }).ok).toBe(true);
  const standing = (x: GameState, positions: Position[]) => rateRiskStanding(c, x.bank, positions, x.rates, x.settings.rateRiskLimits, x.entityBooks?.servicing);
  const next = leasing.load(leasing.save(s)); playLease(next);
  const all = standing(next, gamePositions(c, next)), own = standing(next, bankPositions(c, next)), at = RATE_RISK_MEASURES.indexOf('economicValue') * bankConfig.rateRisk.limits.shocks.length;
  expect(all.judged).toBe(true);
  // With the leases a rise of a point costs more than the bank's own balances say: a limit between the two is passed only with them.
  const [worse, less] = [-need(all.change[at]), -need(own.change[at])];
  expect(worse).toBeGreaterThan(less + 1e-5);
  s.settings.rateRiskLimits.economicValue[0] = (worse + less) / 2;
  playLease(s);
  expect(s.bank.rateRisk.breached[at]).toBe(1);
  const now = standing(s, gamePositions(c, s));
  expect(rateRiskSignals(c, s, s.meta.monthIndex).figures.economicValue).toEqual({ base: now.value, up: now.up.slice(at), down: now.down.slice(at) });
  const shocks = bankConfig.rateRisk.limits.shocks.length, limit = (i: number) => need((i < shocks ? s.settings.rateRiskLimits.netInterestIncome : s.settings.rateRiskLimits.economicValue)[i % shocks]);
  expect(need(playerExamFigures(c, s, s.meta.monthIndex)).rateRiskUse).toBeCloseTo(Math.max(...now.change.map((x, i) => -x / limit(i))), 12);
});

it('asks every line a company of the bank may run what it earns interest on', () => {
  // A line added here must be looked through, or be seen to hold nothing that pays a rate.
  const none = { merchantSub: 'cash and settlement', securitizationOffice: 'its trusts stand on the bank’s own books', swapOffice: 'the bank signs as principal', advisory: 'advice alone' };
  const lines = authority.profiles.filter((x) => x.entity === 'bank_sub' || x.entity === 'financial_sub').map((x) => x.id);
  expect(lines.toSorted()).toEqual([...Object.keys(none), 'leasing', 'cdc'].toSorted());
});
