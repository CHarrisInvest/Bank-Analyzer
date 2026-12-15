import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { bridge, amounts, earnings } from '../bin/earnings';
import { financialPeriod, reportingMonth } from '../src/game/reporting';
import { credit, debit, industryResults, money, peerGroup, post } from '../src/index';
import { experiment } from './earnings-experiment';

describe('matched earnings, 20 §§2–3 and 22 §§4–6', () => {
  it('attributes both sides, signed exits, new books and offsetting changes without inventing a rate', () => {
    const left = earnings([{ amounts: { ...amounts(), earning: 100, cash: 100, cashIncome: 2, interest: 2, net: 2 } }]);
    const right = earnings([{ amounts: { ...amounts(), earning: 200, loans: 200, loanIncome: 7, deposits: 100,
      depositCost: 3, interest: 4, provision: 2, net: 2 } }]);
    expect(bridge(left, right)).toMatchObject({ volume: 2, mix: -4, rate: 0, unbased: 4, interest: 2, provision: -2, net: 0 });
    expect(left.depositRate).toBeNull();
    expect(left.roe).toBeNull();
    expect(right.borrowing).toBe(0);
    expect(right.fundingRate).toBeCloseTo(0.36);
    expect(() => bridge(left, { ...right, months: 2 })).toThrow();
    expect(() => earnings([])).toThrow();
  });

  it('ties the dollar and margin walks even with zeros, negative flows and changing mix', () => {
    const input = fc.record({ loans: fc.nat(10000), borrowing: fc.nat(5000), time: fc.nat(4000),
      loanIncome: fc.integer({ min: -100, max: 500 }), timeCost: fc.nat(100), borrowingCost: fc.nat(100),
      gains: fc.integer({ min: -100, max: 100 }), hedge: fc.integer({ min: -100, max: 100 }) });
    const periods = input.map(data => {
      const interest = data.loanIncome - data.timeCost - data.borrowingCost + data.hedge;
      return earnings([{ amounts: { ...amounts(), ...data, deposits: data.time, depositCost: data.timeCost,
        cash: 100, earning: data.loans + 100, interest, net: interest + data.gains } }]);
    });
    fc.assert(fc.property(periods, periods, (first, next) => {
      const walk = bridge(first, next);
      expect(walk.net).toBeCloseTo(next.net - first.net, 7);
      expect(Object.values(walk.margin).reduce((sum, delta) => sum + delta, 0))
        .toBeCloseTo(Number(next.margin) - Number(first.margin), 9);
    }));
  });

  it.each(['flat', 'ratesUp', 'ratesDown', 'adverse', 'severelyAdverse', 'game'] as const)(
    'agrees with player and industry reports and matches competitors on %s', cycle => {
      const { start, play, engine } = experiment();
      const seed = cycle === 'adverse' || cycle === 'ratesDown' ? 'H5-B' : 'H5-A';
      const base = start(seed, 'consumer', cycle, 12);
      const alt = start(seed, 'above', cycle, 12);
      const a = play(base, 'consumer', 12);
      const b = play(alt, 'above', 12);
      expect(a.player.map(c => c.policy)).toEqual(b.player.map(c => c.policy));
      const rate = a.player[0]?.policy ?? 0;
      if (cycle === 'ratesUp') expect(rate).toBeGreaterThan(0.04);
      if (cycle === 'ratesDown') expect(rate).toBeLessThan(0.03);
      if (cycle === 'flat') expect(a.player.every(c => c.policy === rate)).toBe(true);
      if (cycle === 'adverse' || cycle === 'severelyAdverse') expect(a.player.some(c => c.recession)).toBe(true);
      const { game } = base;
      const { industry } = engine;
      if (!game.industry || !industry) throw Error('Expected rivals');
      const year = financialPeriod(game.summaries.map(s => reportingMonth(engine.catalog, game.bank.ledger, s)));
      const ai = industryResults(industry, game.industry);
      const history = earnings(a.rivals.map(r => ({ amounts: r.stored })));
      expect(history.net).toBe(ai.netIncome);
      expect(history.interest / history.earning).toBeCloseTo(ai.netInterestMargin, 12);
      expect(a.industry.margin).toBeCloseTo(ai.netInterestMargin, 7);
      expect(a.industry.roa).toBeCloseTo(ai.returnOnAssets, 7);
      expect(a.industry.efficiency).toBeCloseTo(ai.efficiencyRatio, 6);
      expect(a.industry.teMargin).toBeNull();
      expect(history.retained).toBe(ai.netIncome - ai.dividends);
      expect(a.bank.net).toBeCloseTo(year.netIncome / 100);
      expect(a.bank.teMargin).toBeCloseTo(Number(year.netInterestMargin), 10);
      expect(a.bank.margin).toBeCloseTo(Number(year.peerMargin), 10);
      expect(a.bank.efficiency).toBeCloseTo(Number(year.peerEfficiency), 10);
      expect(a.bank.teEfficiency).toBeCloseTo(Number(year.efficiencyRatio), 10);
      expect(a.bank.costRatio).toBeCloseTo(Number(year.costRatio), 10);
      expect(a.bank.roa).toBeCloseTo(Number(year.returnOnAssets), 10);
      expect(a.bank.roe).toBeCloseTo(year.netIncome * 12 / game.summaries.reduce((sum, s) => sum + s.equity, 0), 10);
      expect(a.bank.detail['8110']).toBeLessThan(0);
      expect(a.bank.detail['8310']).toBeLessThan(0);
      expect(a.bank.detail['8320']).toBeLessThan(0);
      expect(engine.marketing(game).targets.some(t => t.yearWon > 0 && t.yearSpent > 0)).toBe(true);
      expect(peerGroup(industry, game.industry, a.bank.assets).figures).toHaveProperty('returnOnAssets');
      for (const p of [a.bank, a.industry, b.bank, b.industry]) {
        expect(Number(p.assetYield) - Number(p.fundingDrag) + Number(p.hedgeContribution)).toBeCloseTo(Number(p.margin), 10);
        expect(p.loanYield).toBeGreaterThan(0);
        expect(p.securityYield).toBeGreaterThan(0);
        expect(p.paidRate).toBeGreaterThanOrEqual(Number(p.depositRate));
      }
      expect(b.bank.depositCost).toBeGreaterThan(a.bank.depositCost);
      expect(bridge(a.bank, b.bank).net).toBeCloseTo(b.bank.net - a.bank.net);
      expect(bridge(a.industry, b.industry).net).toBeCloseTo(b.industry.net - a.industry.net);
    });

  it('traces rapid growth and trapped liquidity across a forecast, save and restart', () => {
    const { start, play, engine } = experiment();
    const base = play(start('H5-A', 'consumer', 'game', 12), 'consumer', 12);
    const run = start('H5-A', 'manual', 'game', 12);
    const first = play(run, 'manual', 12);
    expect(first.bank.deposits).toBeGreaterThan(base.bank.deposits);
    expect(first.bank.securities).toBeGreaterThan(base.bank.securities);
    expect(first.bank.net).toBeLessThan(base.bank.net);
    expect(first.player.at(-1)?.leverage).toBeLessThan(Number(base.player.at(-1)?.leverage));
    const hash = engine.hash(run.game);
    const copy = engine.load(engine.save(run.game));
    engine.forecast(run.game, { months: 12, scenario: 'ratesDown' });
    expect(engine.hash(run.game)).toBe(hash);
    const a = play(run, 'manual', 3);
    expect(play({ game: copy, path: null }, 'manual', 3)).toEqual(a);
    expect(engine.hash(copy)).toBe(engine.hash(run.game));
  });

  it('tracks the release, a subsequent restoration and retained earnings at the ledger', () => {
    const { start, play, engine } = experiment();
    const run = start('H5-A', 'consumer', 'flat', 63);
    const { chart, roles } = engine.catalog;
    const retained = () => -(run.game.bank.ledger.balances[chart.retainedEarnings] as number);
    const initial = retained();
    const normal = play(run, 'consumer', 60);
    expect(normal.bank.release).toBeGreaterThan(0);
    expect(normal.player.filter(c => c.amounts.release)).toHaveLength(1);
    expect(normal.bank.restoration).toBe(0);
    expect(retained() - initial).toBe(Math.round(100 * normal.bank.retained));
    const loss = money.fromDollars(6e6);
    post(chart, run.game.bank.ledger, { period: 60, phase: 'opex', source: 'test.loss',
      lines: [debit('8390', loss), credit(roles.cash, loss)] });
    const stressed = play(run, 'consumer', 3);
    expect(stressed.bank.restoration).toBeGreaterThan(0);
    expect(stressed.bank.withoutSwitch).toBeGreaterThan(stressed.bank.net);
    expect(stressed.bank.pretax).toBeLessThan(0);
    expect(retained() - initial).toBe(Math.round(100 * (normal.bank.net + stressed.bank.net)));
  });

  it('keeps the same random streams and closes with or without observation', () => {
    const { start, play, engine } = experiment();
    const { game } = start('H5-B', 'buyer', 'game', 6);
    const plain = experiment(false).engine;
    const control = plain.load(engine.save(game));
    play({ game, path: null }, 'buyer', 6);
    for (let i = 0; i < 6; i++) plain.advanceMonth(control);
    expect(plain.hash(control)).toBe(engine.hash(game));
  });

  it('keeps the loss on the closing month and stops the comparison there', () => {
    const { start, play, engine } = experiment();
    const run = start('H5-B', 'commercial', 'flat', 12);
    play(run, 'commercial', 3);
    const loss = money.fromDollars(31e6);
    const { chart, roles } = engine.catalog;
    post(chart, run.game.bank.ledger, { period: 3, phase: 'opex', source: 'test.loss',
      lines: [debit('8390', loss), credit(roles.cash, loss)] });
    const end = play(run, 'commercial', 9);
    expect(end.failure?.month).toBe(3);
    expect(end.bank.months).toBe(1);
    expect(end.bank.net).toBeLessThan(-30e6);
    expect(end.bank.equity).toBeLessThan(0);
    expect(end.bank.roe).toBeNull();
  });

  it('separates recurring pretax, realized items and both directions of tax recognition', () => {
    const a = earnings([{ amounts: { ...amounts(), gains: 25, property: -3, incidents: 5, net: 150, tax: -60, release: 70 } }]);
    const b = earnings([{ amounts: { ...amounts(), net: -30, tax: 25, restoration: 40 } }]);
    expect(a.recurringPretax).toBe(73);
    expect(a.withoutSwitch).toBe(80);
    expect(b.recurringPretax).toBe(-5);
    expect(b.withoutSwitch).toBe(10);
  });
});
