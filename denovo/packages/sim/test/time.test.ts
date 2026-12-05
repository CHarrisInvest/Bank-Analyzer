import { describe, expect, it } from 'vitest';
import { createCalendar, monthIndex } from '../src/index';

const cal = createCalendar('2026-07-01');
const m = monthIndex;

describe('calendar', () => {
  it('starts in July 2026', () => {
    expect(cal.monthLabel(m(0))).toBe('July 2026');
    expect(cal.quarterLabel(m(0))).toBe('Q3 2026');
    expect(cal.fiscalYearLabel(m(0))).toBe('FY2026');
    expect(cal.monthOfYear(m(0))).toBe(7);
  });

  it('has its first quarter end in September 2026 and first year end in December 2026', () => {
    const quarterEnds = [0, 1, 2, 3, 4, 5, 6].filter((i) => cal.isQuarterEnd(m(i)));
    expect(quarterEnds).toEqual([2, 5]);
    expect(cal.monthLabel(m(2))).toBe('September 2026');
    expect(cal.isYearEnd(m(5))).toBe(true);
    expect(cal.isYearEnd(m(4))).toBe(false);
  });

  it('rolls the year and quarter over', () => {
    expect(cal.monthLabel(m(6))).toBe('January 2027');
    expect(cal.quarterLabel(m(6))).toBe('Q1 2027');
    expect(cal.year(m(119))).toBe(2036);
    expect(cal.monthLabel(m(119))).toBe('June 2036');
  });

  it('counts days, including leap years', () => {
    expect(cal.daysInMonth(m(0))).toBe(31);
    expect(cal.daysInMonth(cal.indexOf(2027, 2))).toBe(28);
    expect(cal.daysInMonth(cal.indexOf(2028, 2))).toBe(29);
    expect(cal.daysInYear(cal.indexOf(2028, 7))).toBe(366);
    expect(cal.daysInYear(m(0))).toBe(365);
    let days = 0;
    for (let i = cal.indexOf(2027, 1); i <= cal.indexOf(2030, 12); i++) days += cal.daysInMonth(m(i));
    expect(days).toBe(365 * 3 + 366);
  });

  it('finds months by date and the next occurrence of a month', () => {
    expect(cal.indexOf(2026, 7)).toBe(0);
    expect(cal.indexOf(2027, 6)).toBe(11);
    expect(() => cal.indexOf(2026, 6)).toThrow(RangeError);
    expect(cal.nextOccurrence(m(0), 7)).toBe(0);
    expect(cal.nextOccurrence(m(0), 6)).toBe(11);
    expect(cal.nextOccurrence(m(1), 7)).toBe(12);
  });

  it('rejects a start date that is not the first of a month', () => {
    expect(() => createCalendar('2026-07-15')).toThrow(RangeError);
    expect(() => createCalendar('July 2026')).toThrow(RangeError);
  });
});
