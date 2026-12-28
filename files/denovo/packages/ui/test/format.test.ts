import { describe, expect, it } from 'vitest';
import { directionOf, formatBps, formatCount, formatFiscalYear, formatMoney, formatMoneyFull, formatMonth, formatMultiple, formatNumber, formatPercent, formatQuarter, formatShareSet } from '../src/index';
import { monthOnAxis } from '../src/format/format';

describe('money', () => {
  it('uses magnitude suffixes with three significant digits', () => {
    expect(formatMoney(812_000)).toBe('$812K');
    expect(formatMoney(24_100_000)).toBe('$24.1M');
    expect(formatMoney(3_420_000_000)).toBe('$3.42B');
    expect(formatMoney(1_250)).toBe('$1.25K');
    expect(formatMoney(999)).toBe('$999');
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(2.4e12)).toBe('$2.40T');
  });

  it('steps up a unit instead of printing 1000K', () => {
    expect(formatMoney(999_950)).toBe('$1.00M');
    expect(formatMoney(999_499)).toBe('$999K');
    expect(formatMoney(99_960)).toBe('$100K');
    expect(formatMoney(9_996)).toBe('$10.0K');
  });

  it('writes negatives with a minus sign, or in parentheses on statements', () => {
    expect(formatMoney(-210_000, { unit: 'M' })).toBe('−$0.21M');
    expect(formatMoney(-210_000, { unit: 'M', accounting: true })).toBe('($0.21M)');
    expect(formatMoney(37_600, { signed: true })).toBe('+$37.6K');
    // A loss too small to show is not a "negative zero".
    expect(formatMoney(-0.004, { unit: 'M' })).toBe('$0.00M');
  });

  it('honors a fixed unit, decimals and a bare number', () => {
    expect(formatMoney(24_123_456, { unit: 'M', decimals: 1 })).toBe('$24.1M');
    expect(formatMoney(24_123_456, { unit: 'none' })).toBe('$24,123,456');
    expect(formatMoney(24_123_456, { bare: true })).toBe('24.1M');
    expect(formatCount(401_000)).toBe('401K');
  });

  it('gives full precision for hover text', () => {
    expect(formatMoneyFull(24_123_456.78)).toBe('$24,123,456.78');
    expect(formatMoneyFull(-1_500, { accounting: true, cents: false })).toBe('($1,500)');
  });

  it('shows a dash where there is no value', () => {
    for (const missing of [null, undefined, NaN, Infinity]) {
      expect(formatMoney(missing)).toBe('—');
      expect(formatPercent(missing)).toBe('—');
      expect(formatBps(missing)).toBe('—');
      expect(formatNumber(missing)).toBe('—');
    }
  });
});

describe('rates, ratios and other numbers', () => {
  it('gives rates two decimals and ratios one', () => {
    expect(formatPercent(0.0525)).toBe('5.25%');
    expect(formatPercent(0.318, { kind: 'ratio' })).toBe('31.8%');
    expect(formatPercent(-0.0045)).toBe('−0.45%');
    expect(formatPercent(0.012, { signed: true, kind: 'ratio' })).toBe('+1.2%');
  });

  it('gives a share somebody set as many decimals as it was given, and two at the most', () => {
    expect([0.6, 0.095, 0.0945, 0.07, 0.29, 0, 1 / 3, -0.0125].map((value) => formatShareSet(value))).toEqual(['60%', '9.5%', '9.45%', '7%', '29%', '0%', '33.33%', '−1.25%']);
    expect([0.09, 0.0945].map((value) => formatShareSet(value, 1))).toEqual(['9.0%', '9.45%']);
  });

  it('labels basis points', () => {
    expect(formatBps(0.0025)).toBe('25 bps');
    expect(formatBps(-0.00125, { decimals: 1 })).toBe('−12.5 bps');
    expect(formatBps(0.0007, { signed: true })).toBe('+7 bps');
  });

  it('groups thousands and writes multiples', () => {
    expect(formatNumber(4249)).toBe('4,249');
    expect(formatNumber(-1640.5, { decimals: 1 })).toBe('−1,640.5');
    expect(formatMultiple(1.416)).toBe('1.42x');
  });

  it('reports direction for the arrow beside a change', () => {
    expect([directionOf(2), directionOf(-0.1), directionOf(0), directionOf(null)]).toEqual(['up', 'down', 'flat', 'flat']);
  });
});

describe('dates', () => {
  it('writes months, quarters and fiscal years as the spec does', () => {
    const july = { year: 2026, month: 7 };
    expect(formatMonth(july)).toBe('July 2026');
    // Under a chart's axis alone it is shorter; what is no month stays as it is.
    expect([formatMonth(july), 'May 2027', 'Q3 2026', '2028', 'May', 'Opening'].map(monthOnAxis)).toEqual(['Jul 2026', 'May 2027', 'Q3 2026', '2028', 'May', 'Opening']);
    expect(formatQuarter(july)).toBe('Q3 2026');
    expect(formatQuarter({ year: 2027, month: 12 })).toBe('Q4 2027');
    expect(formatFiscalYear(july)).toBe('FY2026');
    expect(() => formatMonth({ year: 2026, month: 13 })).toThrow(RangeError);
  });
});
