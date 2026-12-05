/**
 * The game calendar. One turn is one calendar month; MonthIndex 0 is the month of the configured
 * start date (July 2026). Fiscal year = calendar year (03_time_and_turn_loop.md §1).
 */
import { monthIndex, type MonthIndex } from './ids';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export const MONTHS_PER_YEAR = 12;
export const MONTHS_PER_QUARTER = 3;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export interface Calendar {
  /** Calendar year, e.g. 2026. */
  year(m: MonthIndex): number;
  /** 1 = January … 12 = December. */
  monthOfYear(m: MonthIndex): number;
  /** 1–4. */
  quarter(m: MonthIndex): number;
  isQuarterEnd(m: MonthIndex): boolean;
  isYearEnd(m: MonthIndex): boolean;
  daysInMonth(m: MonthIndex): number;
  daysInYear(m: MonthIndex): number;
  /** Month for a calendar year and month of year; throws before the start of the game. */
  indexOf(year: number, monthOfYear: number): MonthIndex;
  /** First month that is `monthOfYear`, at or after `from`. */
  nextOccurrence(from: MonthIndex, monthOfYear: number): MonthIndex;
  /** "July 2026" */
  monthLabel(m: MonthIndex): string;
  /** "Q3 2026" */
  quarterLabel(m: MonthIndex): string;
  /** "FY2026" */
  fiscalYearLabel(m: MonthIndex): string;
}

/** `startDate` is YYYY-MM-DD and must be the first of a month. */
export function createCalendar(startDate: string): Calendar {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!match) throw new RangeError(`startDate must be YYYY-MM-DD, got "${startDate}"`);
  const startYear = Number(match[1]);
  const startMonth = Number(match[2]);
  if (startMonth < 1 || startMonth > MONTHS_PER_YEAR || Number(match[3]) !== 1) {
    throw new RangeError(`startDate must be the first day of a month, got "${startDate}"`);
  }
  // Months since January of year 0, so year and month fall out of one division.
  const origin = startYear * MONTHS_PER_YEAR + (startMonth - 1);

  const year = (m: MonthIndex) => Math.floor((origin + m) / MONTHS_PER_YEAR);
  const monthOfYear = (m: MonthIndex) => ((origin + m) % MONTHS_PER_YEAR) + 1;
  const quarter = (m: MonthIndex) => Math.ceil(monthOfYear(m) / MONTHS_PER_QUARTER);

  return {
    year,
    monthOfYear,
    quarter,
    isQuarterEnd: (m) => monthOfYear(m) % MONTHS_PER_QUARTER === 0,
    isYearEnd: (m) => monthOfYear(m) === MONTHS_PER_YEAR,
    daysInMonth: (m) => {
      const month = monthOfYear(m);
      return month === 2 && isLeapYear(year(m)) ? 29 : (DAYS[month - 1] as number);
    },
    daysInYear: (m) => (isLeapYear(year(m)) ? 366 : 365),
    indexOf: (y, month) => {
      if (!Number.isInteger(month) || month < 1 || month > MONTHS_PER_YEAR) throw new RangeError(`month of year must be 1-12, got ${month}`);
      return monthIndex(y * MONTHS_PER_YEAR + (month - 1) - origin);
    },
    nextOccurrence: (from, month) => {
      if (!Number.isInteger(month) || month < 1 || month > MONTHS_PER_YEAR) throw new RangeError(`month of year must be 1-12, got ${month}`);
      const ahead = (month - monthOfYear(from) + MONTHS_PER_YEAR) % MONTHS_PER_YEAR;
      return monthIndex(from + ahead);
    },
    monthLabel: (m) => `${MONTH_NAMES[monthOfYear(m) - 1] as string} ${year(m)}`,
    quarterLabel: (m) => `Q${quarter(m)} ${year(m)}`,
    fiscalYearLabel: (m) => `FY${year(m)}`,
  };
}
