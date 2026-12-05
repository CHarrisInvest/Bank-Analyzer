import { describe, expect, it } from 'vitest';
import { formatValue } from '../src/macro/report';
import {
  byMonth,
  columnQuarters,
  completeQuarters,
  differenceColumn,
  finishColumn,
  growthColumn,
  median,
  monthLabel,
  monthNumber,
  monthlyColumn,
  parseFredCsv,
  parseStressCsv,
  quarterLabel,
  quarterOfMonth,
  quarterlyColumn,
  stressColumn,
} from '../src/macro/series';

const JAN_2024 = 2024 * 12;

describe('months and quarters', () => {
  it('numbers months and labels them back', () => {
    expect(monthNumber('2024-01')).toBe(JAN_2024);
    expect(monthNumber('2026-06-30')).toBe(2026 * 12 + 5);
    expect(monthLabel(2026 * 12 + 5)).toBe('2026-06');
    expect(quarterLabel(quarterOfMonth(monthNumber('2025-12')))).toBe('2025Q4');
    expect(() => monthNumber('2024-13')).toThrow(/Bad date/);
    expect(() => monthNumber('06/30/2026')).toThrow(/Bad date/);
  });
});

describe('FRED files', () => {
  it('skips blank and "." values and keeps the rest', () => {
    const rows = parseFredCsv('date,X\n2024-01-01,1.5\n2024-02-01,\n2024-03-01,.\n2024-04-01,2\n', 'X.csv', 'X');
    expect(rows).toEqual([
      { date: '2024-01-01', value: 1.5 },
      { date: '2024-04-01', value: 2 },
    ]);
  });

  it('rejects a wrong column, a bad number and dates out of order', () => {
    expect(() => parseFredCsv('date,Y\n2024-01-01,1\n', 'X.csv', 'X')).toThrow(/column X not found/);
    expect(() => parseFredCsv('date,X\n2024-01-01,n/a\n', 'X.csv', 'X')).toThrow(/not a number on 2024-01-01/);
    expect(() => parseFredCsv('date,X\n2024-02-01,1\n2024-01-01,1\n', 'X.csv', 'X')).toThrow(/not in order/);
  });

  it('combines the observations of a month by mean or by last value', () => {
    const daily = [
      { date: '2024-01-02', value: 1 },
      { date: '2024-01-31', value: 3 },
      { date: '2024-02-15', value: 5 },
    ];
    expect([...byMonth(daily, 'average')]).toEqual([[JAN_2024, 2], [JAN_2024 + 1, 5]]);
    expect([...byMonth(daily, 'last')]).toEqual([[JAN_2024, 3], [JAN_2024 + 1, 5]]);
  });

  it('averages only quarters with all three months', () => {
    const monthly = new Map([[JAN_2024, 1], [JAN_2024 + 1, 2], [JAN_2024 + 2, 3], [JAN_2024 + 3, 9], [JAN_2024 + 4, 9]]);
    expect([...completeQuarters(monthly)]).toEqual([[2024 * 4, 2]]);
  });
});

describe('stress test files', () => {
  const text = 'Scenario Name,Date,Unemployment rate,BBB corporate yield\nActual,1976 Q1,7.7,\nActual,2025 Q4,4.5,5.1\n';

  it('reads quarters and leaves blanks as null', () => {
    const rows = parseStressCsv(text, 'history.csv');
    expect(rows).toEqual([
      { scenario: 'Actual', quarter: 1976 * 4, values: { 'Unemployment rate': 7.7, 'BBB corporate yield': null } },
      { scenario: 'Actual', quarter: 2025 * 4 + 3, values: { 'Unemployment rate': 4.5, 'BBB corporate yield': 5.1 } },
    ]);
    expect([...stressColumn(rows, 'BBB corporate yield', 'history.csv')]).toEqual([[2025 * 4 + 3, 5.1]]);
    expect(() => stressColumn(rows, 'Prime rate', 'history.csv')).toThrow(/column Prime rate not found/);
  });

  it('rejects a bad quarter, a bad number and a file of another shape', () => {
    expect(() => parseStressCsv('Scenario Name,Date,X\nActual,2025-Q4,1\n', 'h.csv')).toThrow(/bad quarter/);
    expect(() => parseStressCsv('Scenario Name,Date,X\nActual,2025 Q4,x\n', 'h.csv')).toThrow(/X is not a number in 2025 Q4/);
    expect(() => parseStressCsv('Item,PQ1\nLoans,1\n', 'h.csv')).toThrow(/Scenario Name and Date expected/);
  });
});

describe('columns', () => {
  it('lays monthly values on rows, scaled, and fills blanks inside the range on a straight line', () => {
    const column = monthlyColumn(new Map([[JAN_2024 - 1, 9], [JAN_2024 + 1, 4.1], [JAN_2024 + 4, 4.4], [JAN_2024 + 9, 9]]), JAN_2024, 6, 0.01);
    expect(column).toMatchObject({ firstRow: 1, lastRow: 4, estimatedFromRow: null, filledRows: [2, 3] });
    expect([...(column?.values ?? [])]).toEqual([0, 0.041, expect.closeTo(0.042, 12), expect.closeTo(0.043, 12), 0.044, 0]);
  });

  it('holds a quarterly value on each month of the quarter', () => {
    const column = quarterlyColumn(new Map([[2024 * 4, 10], [2024 * 4 + 1, 20]]), JAN_2024 + 1, 4, 1);
    expect([...(column?.values ?? [])]).toEqual([10, 10, 20, 20]);
    expect(column).toMatchObject({ firstRow: 0, lastRow: 3 });
    expect(columnQuarters(column ?? never(), JAN_2024 + 1).size).toBe(0);
  });

  it('is null when nothing falls in range', () => {
    expect(monthlyColumn(new Map([[JAN_2024 - 5, 1]]), JAN_2024, 3, 1)).toBeNull();
    expect(finishColumn(new Float64Array(3).fill(Number.NaN))).toBeNull();
  });

  it('takes growth as an annual rate and carries the estimate mark', () => {
    const level = monthlyColumn(new Map([0, 1, 2, 3, 4].map((i) => [JAN_2024 + i, 100 * 1.01 ** i])), JAN_2024, 5, 1) ?? never();
    level.estimatedFromRow = 4;
    const growth = growthColumn(level, 3) ?? never();
    expect(growth).toMatchObject({ firstRow: 3, lastRow: 4, estimatedFromRow: 4 });
    expect(growth.values[3]).toBeCloseTo(1.01 ** 12 - 1, 12);
    expect(growthColumn(level, 5)).toBeNull();
    expect(growthColumn({ ...level, estimatedFromRow: 1 }, 3)?.estimatedFromRow).toBe(3);
    const zero = monthlyColumn(new Map([[JAN_2024, 1], [JAN_2024 + 1, 1]]), JAN_2024, 2, 1) ?? never();
    zero.values[0] = 0;
    expect(() => growthColumn(zero, 1)).toThrow(/positive levels/);
  });

  it('takes a difference over the rows both series cover', () => {
    const a = monthlyColumn(new Map([0, 1, 2, 3].map((i) => [JAN_2024 + i, 5])), JAN_2024, 4, 1) ?? never();
    const b = monthlyColumn(new Map([1, 2].map((i) => [JAN_2024 + i, 2])), JAN_2024, 4, 1) ?? never();
    b.estimatedFromRow = 2;
    const difference = differenceColumn(a, b) ?? never();
    expect([...difference.values]).toEqual([0, 3, 3, 0]);
    expect(difference).toMatchObject({ firstRow: 1, lastRow: 2, estimatedFromRow: 2 });
    const later = monthlyColumn(new Map([[JAN_2024 + 3, 1]]), JAN_2024, 4, 1) ?? never();
    expect(differenceColumn(b, later)).toBeNull();
  });

  it('finds the median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
});

describe('report values', () => {
  it('formats by unit', () => {
    expect(formatValue(0.0525, 'rate')).toBe('5.25%');
    expect(formatValue(-0.033, 'share')).toBe('-3.3%');
    expect(formatValue(24.4e12, 'dollars')).toBe('$24.400 trillion');
    expect(formatValue(1_439_000, 'count')).toBe('1,439,000');
    expect(formatValue(332.568, 'index')).toBe('332.57');
    expect(formatValue(1, 'flag')).toBe('yes');
    expect(formatValue(null, 'rate')).toBe('');
  });
});

function never(): never {
  throw new Error('expected a column');
}
