import { describe, expect, it } from 'vitest';
import { quarterEnds } from '../src/raw/quarters';

describe('quarterEnds', () => {
  it('lists the 19 quarters from 2021Q4 to 2026Q2 with correct end dates', () => {
    const quarters = quarterEnds('2021Q4', '2026Q2');
    expect(quarters).toHaveLength(19);
    expect(quarters[0]).toEqual({ label: '2021Q4', yyyy: '2021', mm: '12', dd: '31' });
    expect(quarters[1]).toEqual({ label: '2022Q1', yyyy: '2022', mm: '03', dd: '31' });
    expect(quarters.at(-1)).toEqual({ label: '2026Q2', yyyy: '2026', mm: '06', dd: '30' });
  });

  it('handles a single quarter and rejects bad labels', () => {
    expect(quarterEnds('2025Q3', '2025Q3').map((q) => q.label)).toEqual(['2025Q3']);
    expect(() => quarterEnds('2025-Q3', '2026Q1')).toThrow(/Bad quarter/);
  });
});
