import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { findRawFiles, forEachLine } from '../io/lines';

export interface LausOptions {
  /** Last month to read, `YYYY-MM`: the snapshot month. */
  asOf: string;
  /** Number of months of monthly history ending at `asOf`. */
  monthlyMonths: number;
  /** First year of annual-average history; it runs to the last full year before `asOf`. */
  annualFromYear: number;
}

export interface LausCounty {
  /** Unemployment rate in percent for each of `months`; NaN where not published. */
  monthlyRate: Float64Array;
  /** Annual average unemployment rate in percent for each of `annualYears`. */
  annualRate: Float64Array;
  /** Levels in the snapshot month. */
  laborForce: number;
  employed: number;
}

export interface LausData {
  months: string[];
  annualYears: number[];
  rows: Map<string, LausCounty>;
}

const MEASURE = { rate: '03', employed: '05', laborForce: '06' };

/** Months ending at `asOf`, oldest first. */
export function monthsEnding(asOf: string, count: number): string[] {
  const [year, month] = asOf.split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const index = year * 12 + (month - 1) - (count - 1 - i);
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * Feed lines of `la.data.64.County` (series id, year, period, value, footnotes; tab separated).
 * County series ids are `LAUCN` + county code + eight zeros + two-digit measure.
 */
export function createLausReader(options: LausOptions): { line(text: string): void; result(): LausData } {
  const months = monthsEnding(options.asOf, options.monthlyMonths);
  const monthIndex = new Map(months.map((month, index) => [month, index]));
  const asOfYear = Number(options.asOf.slice(0, 4));
  const annualYears = Array.from({ length: Math.max(0, asOfYear - options.annualFromYear) }, (_, i) => options.annualFromYear + i);
  const rows = new Map<string, LausCounty>();
  return {
    line(text) {
      if (!text.startsWith('LAUCN')) return;
      const parts = text.split('\t');
      const id = (parts[0] ?? '').trim();
      const measure = id.slice(18, 20);
      const year = Number(parts[1]);
      if (year < options.annualFromYear || year > asOfYear) return;
      const period = (parts[2] ?? '').trim();
      const value = Number((parts[3] ?? '').trim()); // "-" (not available) becomes NaN
      const fips = id.slice(5, 10);
      let row = rows.get(fips);
      if (!row) {
        row = {
          monthlyRate: new Float64Array(months.length).fill(Number.NaN),
          annualRate: new Float64Array(annualYears.length).fill(Number.NaN),
          laborForce: Number.NaN,
          employed: Number.NaN,
        };
        rows.set(fips, row);
      }
      if (period === 'M13') {
        if (measure === MEASURE.rate && year < asOfYear) row.annualRate[year - options.annualFromYear] = value;
        return;
      }
      const month = `${year}-${period.slice(1)}`;
      if (measure === MEASURE.rate) {
        const index = monthIndex.get(month);
        if (index !== undefined) row.monthlyRate[index] = value;
      } else if (month === options.asOf) {
        if (measure === MEASURE.laborForce) row.laborForce = value;
        else if (measure === MEASURE.employed) row.employed = value;
      }
    },
    result: () => ({ months, annualYears, rows }),
  };
}

/** Fill gaps inside a series by straight-line interpolation between the nearest published values. */
export function interpolateGaps(values: Float64Array): void {
  let previous = -1;
  for (let i = 0; i < values.length; i += 1) {
    if (!Number.isFinite(values[i])) continue;
    if (previous !== -1 && i - previous > 1) {
      const a = values[previous] ?? 0;
      const b = values[i] ?? 0;
      for (let k = previous + 1; k < i; k += 1) values[k] = a + ((b - a) * (k - previous)) / (i - previous);
    }
    previous = i;
  }
}

export async function readLaus(rawDir: string, options: LausOptions): Promise<LausData> {
  const [file] = await findRawFiles(rawDir, 'bls', /^la\.data\.64\.County(\.gz)?$/i);
  const raw = createReadStream(file ?? '');
  const reader = createLausReader(options);
  await forEachLine(/\.gz$/i.test(file ?? '') ? raw.pipe(createGunzip()) : raw, (line) => reader.line(line));
  return reader.result();
}
