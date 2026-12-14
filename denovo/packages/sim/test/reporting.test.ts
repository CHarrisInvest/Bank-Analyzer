import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createEngine, yearIncome, lastYearIncome, forecastView, impactBetween, leafOf, money } from '../src/index';
import { financialPeriod, reportingMonth, type ReportingMonth } from '../src/game/reporting';
import { trailingYear } from '../src/accounting/period';
import { macroFixture } from './macro-fixture';

const engine = createEngine(bankConfig, { checkInvariants: true, assets: { macro: macroFixture() } });
const { calendar, catalog } = engine;
const game = engine.newGame({
  seed: 'REPORT-3', bankName: 'Reporting Bank', homeState: 'AR', countyDeposits: 3_000_000_000,
  commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000),
  preOpeningCosts: money.fromDollars(1_500_000), style: 'handsOn',
});
const path = engine.forecast(game, { months: 1 });
const sample = path.reports[0] as ReportingMonth;
const month = (loans: number, netChargeOffs: number) => ({ ...sample, loans, netChargeOffs });

describe('financial periods', () => {
  it('retains a single loss through eleven quiet closes and drops it at the thirteenth', () => {
    const year = [month(100, 10), ...Array.from({ length: 11 }, () => month(1000, 0))];
    expect(financialPeriod(year).chargeOffRate).toBeCloseTo(10 / 925, 12);
    const next = financialPeriod(trailingYear([...year, month(1000, -5)]));
    expect(next.chargeOffRate).toBe(-0.005);
    expect(next.annualLoss).toBe(-5);
  });

  it('reports missing bases separately from zero flows and permits negative net interest', () => {
    for (const months of [[], [{ ...month(0, -5), earningAssets: 0, totalAssets: 0, netInterestIncome: 0, adjustment: 0, noninterestIncome: money.cents(0) }]]) {
      expect(financialPeriod(months)).toMatchObject({ chargeOffRate: null, costRatio: null, returnOnAssets: null, netInterestMargin: null, efficiencyRatio: null });
    }
    const loss = { ...month(100, 0), earningAssets: 1200, netInterestIncome: -10, adjustment: 0, noninterestIncome: money.cents(0) };
    expect(financialPeriod([loss])).toMatchObject({ chargeOffRate: 0, efficiencyRatio: null, netInterestMargin: -0.1 });
    expect(impactBetween(path, { ...path, reports: [{ ...sample, earningAssets: 0 }] }).netInterestMargin).toBeNull();
  });

  it('weights balances through growth and includes flows even on months with a zero close', () => {
    fc.assert(fc.property(fc.array(fc.record({ balance: fc.integer({ min: 0, max: 1e9 }), flow: fc.integer({ min: -1e6, max: 1e6 }) }), { minLength: 1, maxLength: 12 }), rows => {
      const months = rows.map(({ balance, flow }) => ({ ...month(balance, flow), netInterestIncome: flow, earningAssets: balance, adjustment: 0 }));
      const period = financialPeriod(months);
      const total = rows.reduce((sum, r) => sum + r.balance, 0);
      if (total > 0) {
        const rate = (12 * rows.reduce((sum, r) => sum + r.flow, 0)) / total;
        expect(Math.abs((period.netInterestMargin ?? NaN) - rate)).toBeLessThan(1e-12 * Math.max(1, Math.abs(rate)));
      }
      expect(period.chargeOffRate).toBe(period.netInterestMargin);
    }));
  });

  it('uses a partial quarter and sums the next quarter before dividing, including both municipal classes', () => {
    const state = engine.load(engine.save(game));
    engine.advanceMonth(state);
    const orders = ['muni_go_bq', 'muni_go'].map(id => ({ kind: 'buy' as const, classIndex: catalog.securities.findIndex(c => c.id === id), designation: 'afs' as const, maturityMonths: 120, amount: money.fromDollars(500_000) }));
    expect(engine.submitDecisions(state, { orders }).ok).toBe(true);
    const hash = engine.hash(state);
    const ahead = engine.forecast(state, { months: 6 });
    const view = forecastView(catalog, calendar, state, ahead);
    expect(view.periods.map(p => p.label)).toEqual(['Q3 2026, 2 mo', 'Q4 2026', 'Q1 2027, 1 mo']);
    expect(ahead.reports[0]?.exemptInterest).toBeGreaterThan(0);
    const sums = ahead.reports.slice(2, 5);
    const rate = bankConfig.tax.federalRate;
    const te = sums.reduce((sum, s) => sum + s.netInterestIncome + s.exemptInterest * rate / (1 - rate), 0);
    expect(view.periods[1]?.margin).toBeCloseTo(12 * te / sums.reduce((sum, s) => sum + s.earningAssets, 0), 12);
    for (const p of view.periods) expect(p.interest - p.provision + p.other + p.gains - p.expense - p.tax).toBeCloseTo(p.net, 7);
    expect(engine.hash(state)).toBe(hash);
    const restored = engine.load(engine.save(state));
    expect(engine.forecast(restored, { months: 6 }).reports).toEqual(ahead.reports);
    engine.advanceMonth(state);
    engine.advanceMonth(restored);
    expect(engine.hash(restored)).toBe(engine.hash(state));
  });

  it('grosses up municipal loan and bond interest once, never Treasury, agency or other loan interest', () => {
    const state = engine.load(engine.save(game));
    const { summary } = engine.advanceMonth(state);
    const ledger = state.bank.ledger;
    const record = ledger.periods[1];
    if (!record) throw new Error('missing first close');
    for (const code of ['4141', '4224', '4221', '4220', '4140']) record.activity[leafOf(catalog.chart, code)] = -395_000;
    const report = reportingMonth(catalog, ledger, summary);
    expect(report.exemptInterest).toBe(790_000);
    expect(report.adjustment).toBeCloseTo(210_000, 8);
  });

  it('counts remunerated balances outside cash, loans and securities and excludes unused cash accounts', () => {
    const state = engine.load(engine.save(game));
    engine.advanceMonth(state);
    const summary = state.summaries[0];
    const record = state.bank.ledger.periods[1];
    if (!summary || !record) throw new Error('missing first close');
    const original = reportingMonth(catalog, state.bank.ledger, summary);
    const codes = ['1210', '1630', '1632', '1640', '1810', '1110', '1610', '1642'];
    for (const code of codes) record.closing[leafOf(catalog.chart, code)] = (record.closing[leafOf(catalog.chart, code)] ?? 0) + 1000;
    expect(reportingMonth(catalog, state.bank.ledger, summary).earningAssets).toBe(original.earningAssets + 5000);
  });

  it('keeps offsetting income and expense and signed tax releases in the preview inputs', () => {
    const offset = { ...sample, noninterestExpense: sample.noninterestExpense + 1000, noninterestIncome: money.cents(sample.noninterestIncome + 1000) };
    expect(impactBetween(path, { ...path, reports: [offset] })).toMatchObject({ netIncome: 0, driver: 'none', noninterestExpense: 10, noninterestIncome: 10 });
    const release = { ...offset, incomeTax: money.cents(offset.incomeTax - 5000), netIncome: offset.netIncome + 5000 };
    expect(impactBetween(path, { ...path, reports: [release] })).toMatchObject({ netIncome: 50, driver: 'incomeTax', incomeTax: -50 });
  });
});

it.each([0, 1, 6, 12, 13])('distinguishes annualized run losses from complete-year policy income at %i closes', count => {
  const summaries = Array.from({ length: count }, (_, i) => ({ ...sample, netIncome: money.cents(i === 0 ? -409 : 17) }));
  const total = summaries.slice(-12).reduce((sum, m) => sum + m.netIncome, 0);
  expect(yearIncome(summaries)).toBe(count ? total * 12 / Math.min(count, 12) : 0);
  expect(lastYearIncome({ ...game, summaries })).toBe(count < 12 ? null : total);
});

describe('forecast explanations', () => {
  it.each([
    ['deposit fee', 125, 0, 0, 0, 'noninterestIncome'],
    ['sale at a loss', 0, -125, 0, 0, 'securitiesGains'],
    ['deferred benefit after remeasurement', 0, 0, 0, 255, 'incomeTax'],
    ['exact offset', 125, 0, 125, 0, 'none'],
    ['unchanged', 0, 0, 0, 0, 'none'],
    ['largest line opposes smaller gains', 100, 100, 150, 0, 'noninterestExpense'],
  ] as const)('ties the %s to the last common cent', (_, fees, sale, cost, benefit, driver) => {
    const delta = fees + sale - cost + benefit;
    const report = { ...sample, depositFees: sample.depositFees + fees, releaseBenefit: benefit,
      noninterestIncome: money.cents(sample.noninterestIncome + fees), securitiesGains: money.cents(sample.securitiesGains + sale),
      noninterestExpense: sample.noninterestExpense + cost, incomeTax: money.cents(sample.incomeTax - benefit), netIncome: sample.netIncome + delta };
    const impact = impactBetween(engine.forecast(game, { months: 3 }), { ...path, reports: [report], requestedMonths: 3, failure: { month: 0, reason: 'capital' } });
    expect(impact).toMatchObject({ driver, months: 1, depositFees: fees / 100, releaseBenefit: benefit / 100,
      noninterestIncome: fees / 100, securitiesGains: sale / 100, noninterestExpense: cost / 100, incomeTax: benefit ? -benefit / 100 : 0, netIncome: delta / 100 });
    expect(Math.round(100 * (impact.netInterestIncome - impact.provision + impact.noninterestIncome + impact.securitiesGains - impact.noninterestExpense - impact.incomeTax))).toBe(delta);
  });
});

it('reads deposit charges and realized sales from private forecast closes', () => {
  const state = engine.load(engine.save(game));
  const buy = { kind: 'buy', classIndex: 1, designation: 'afs', maturityMonths: 36, amount: money.fromDollars(1_000_000) } as const;
  expect(engine.submitDecisions(state, { orders: [buy] }).ok).toBe(true);
  engine.advanceMonth(state);
  const base = engine.forecast(state, { months: 12 });
  const copy = engine.load(engine.save(state));
  expect(engine.submitDecisions(copy, { feeLevels: { household: 'high' } }).ok).toBe(true);
  const fees = engine.forecast(copy, { months: 12 });
  expect(impactBetween(base, fees).depositFees).toBeGreaterThan(0);
  expect(engine.submitDecisions(copy, { orders: [{ kind: 'sell', classIndex: 1, share: 0.5, designation: 'afs' }] }).ok).toBe(true);
  const sale = engine.forecast(copy, { months: 12 });
  expect(impactBetween(fees, sale).securitiesGains).not.toBe(0);
  expect(forecastView(catalog, calendar, copy, sale).periods.reduce((sum, period) => sum + period.depositFees, 0))
    .toBeCloseTo(financialPeriod(sale.reports).depositFees / 100, 2);
  expect(engine.forecast(state, { months: 12 })).toEqual(base);
});

it('carries the net deferred benefit into the calendar statement once', () => {
  const projected = engine.forecast(game, { months: 60 });
  const credits = projected.reports.filter(row => row.releaseBenefit > 0);
  expect(credits).toHaveLength(1);
  const periods = forecastView(catalog, calendar, game, projected).periods;
  expect(periods.reduce((sum, period) => sum + period.releaseBenefit, 0)).toBe((credits[0]?.releaseBenefit ?? 0) / 100);
});
