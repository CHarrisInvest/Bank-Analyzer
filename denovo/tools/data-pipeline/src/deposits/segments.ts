/**
 * County deposit segments (02_data_pipeline.md §4.7): national proportions from the call report
 * deposit schedule (RC-E), tilted by what each county has.
 */
import path from 'node:path';
import { DEPOSIT_SEGMENTS, type DepositSegment } from '@denovo/data-schema';
import { findRawFiles } from '../io/lines';
import { readZipEntry } from '../io/zip';
import type { DepositsConfig } from './config';

/** Schedule RC-E items used, by MDRM code. */
export const RCE_ITEMS = {
  transaction: 'RCON2215',
  nontransaction: 'RCON2385',
  publicTransaction: 'RCON2203',
  publicNontransaction: 'RCON2530',
  moneyMarket: 'RCON6810',
  otherSavings: 'RCON0352',
  timeUnder100: 'RCON6648',
  time100to250: 'RCONJ473',
  timeOver250: 'RCONJ474',
  consumerNoninterestTransaction: 'RCONP753',
  consumerInterestTransaction: 'RCONP754',
  consumerMoneyMarket: 'RCONP756',
  otherMoneyMarket: 'RCONP757',
  consumerSavings: 'RCONP758',
  otherSavingsNonConsumer: 'RCONP759',
} as const;
type RceItem = keyof typeof RCE_ITEMS;

export interface RceTotals {
  filers: number;
  /** Filers reporting the consumer-product memoranda (banks of $1 billion or more with consumer products). */
  consumerReporters: number;
  /** Sums over all filers, $ thousands. */
  all: Record<RceItem, number>;
  /** Sums over the consumer reporters only. */
  reporters: Record<RceItem, number>;
}

/** Sum the RC-E items over all filers of a tab-delimited bulk schedule (codes on line 1, descriptions on line 2). */
export function parseRce(text: string, source: string): RceTotals {
  const lines = text.split(/\r?\n/);
  const header = (lines[0] ?? '').split('\t').map((cell) => cell.replace(/"/g, '').trim());
  const items = Object.entries(RCE_ITEMS) as [RceItem, string][];
  const position = items.map(([, code]) => {
    const at = header.indexOf(code);
    if (at === -1) throw new Error(`${source}: column ${code} not found`);
    return at;
  });
  const zero = () => Object.fromEntries(items.map(([key]) => [key, 0])) as Record<RceItem, number>;
  const totals: RceTotals = { filers: 0, consumerReporters: 0, all: zero(), reporters: zero() };
  const memo: RceItem[] = ['consumerNoninterestTransaction', 'consumerInterestTransaction', 'consumerMoneyMarket', 'consumerSavings'];
  for (const line of lines.slice(2)) {
    if (line.trim() === '') continue;
    const cells = line.split('\t');
    const row = zero();
    items.forEach(([key], k) => {
      const value = Number(cells[position[k] ?? -1] ?? '');
      row[key] = Number.isFinite(value) ? value : 0;
    });
    totals.filers += 1;
    const reporter = memo.some((key) => row[key] > 0);
    if (reporter) totals.consumerReporters += 1;
    for (const [key] of items) {
      totals.all[key] += row[key];
      if (reporter) totals.reporters[key] += row[key];
    }
  }
  if (totals.filers === 0) throw new Error(`${source}: no rows`);
  return totals;
}

export async function readRce(rawDir: string, asOf: string): Promise<RceTotals> {
  const [year, month, day] = asOf.split('-');
  const stamp = `${month}${day}${year}`;
  const zip = (await findRawFiles(rawDir, 'call_reports', new RegExp(`^FFIEC CDR Call Bulk All Schedules ${stamp}\\.zip$`, 'i')))[0] ?? '';
  const text = (await readZipEntry(zip, new RegExp(`Schedule RCE ${stamp}\\.txt$`, 'i'))).toString('utf8');
  return parseRce(text, path.basename(zip));
}

/**
 * National split of domestic deposits into the seven segments. Public funds, time deposits and the
 * consumer share of transaction, savings and money market balances come from RC-E; the three
 * shares in `config` divide what the schedule does not: wealth out of consumer savings and large
 * time deposits, and small business out of business balances.
 */
export function nationalSegmentShares(rce: RceTotals, config: DepositsConfig['segments']): Record<DepositSegment, number> {
  const { all, reporters } = rce;
  const ratio = (top: number, bottom: number) => (bottom > 0 ? Math.min(1, top / bottom) : 0);
  const total = all.transaction + all.nontransaction;
  if (!(total > 0)) throw new Error('Call report deposit schedule: total deposits are zero');
  const consumerTransaction =
    all.transaction * ratio(reporters.consumerNoninterestTransaction + reporters.consumerInterestTransaction, reporters.transaction);
  const consumerSavingsAll =
    all.moneyMarket * ratio(reporters.consumerMoneyMarket, reporters.consumerMoneyMarket + reporters.otherMoneyMarket) +
    all.otherSavings * ratio(reporters.consumerSavings, reporters.consumerSavings + reporters.otherSavingsNonConsumer);
  const consumerTime = all.timeUnder100 + all.time100to250;
  const publicFunds = all.publicTransaction + all.publicNontransaction;
  const wealth = consumerSavingsAll * config.wealthShareOfConsumerSavings + all.timeOver250 * config.wealthShareOfLargeTime;
  const consumerSavings = consumerSavingsAll * (1 - config.wealthShareOfConsumerSavings);
  const business = total - consumerTransaction - consumerSavingsAll - consumerTime - publicFunds - all.timeOver250 * config.wealthShareOfLargeTime;
  if (!(business > 0)) throw new Error('Call report deposit schedule: nothing left for business deposits');
  const amounts: Record<DepositSegment, number> = {
    consumerTransaction,
    consumerSavings,
    consumerTime,
    smallBusiness: business * config.smallBusinessShareOfBusiness,
    commercial: business * (1 - config.smallBusinessShareOfBusiness),
    publicFunds,
    highBalanceWealth: wealth,
  };
  return Object.fromEntries(DEPOSIT_SEGMENTS.map((segment) => [segment, amounts[segment] / total])) as Record<DepositSegment, number>;
}

/**
 * Split each county's deposits into segments so that every county adds up to its total and the
 * national split matches `shares`: start from each segment spread by its driver, then rescale
 * rows and columns in turn (iterative proportional fitting). The last pass fixes the county
 * totals, so those are exact.
 */
export function splitSegments(
  countyTotals: ArrayLike<number>,
  shares: Record<DepositSegment, number>,
  drivers: Record<DepositSegment, ArrayLike<number>>,
  iterations: number,
): Record<DepositSegment, Float64Array> {
  const n = countyTotals.length;
  let grand = 0;
  for (let c = 0; c < n; c += 1) grand += countyTotals[c] ?? 0;
  const cells = DEPOSIT_SEGMENTS.map((segment) => {
    let sum = 0;
    for (let c = 0; c < n; c += 1) sum += drivers[segment][c] ?? 0;
    const out = new Float64Array(n);
    if (sum > 0) for (let c = 0; c < n; c += 1) out[c] = (shares[segment] * grand * (drivers[segment][c] ?? 0)) / sum;
    return out;
  });
  const fixRows = () => {
    for (let c = 0; c < n; c += 1) {
      const target = countyTotals[c] ?? 0;
      const sum = cells.reduce((total, column) => total + (column[c] ?? 0), 0);
      cells.forEach((column, s) => {
        // A county with deposits but no driver at all takes the national split.
        column[c] = sum > 0 ? ((column[c] ?? 0) * target) / sum : target * shares[DEPOSIT_SEGMENTS[s] ?? 'commercial'];
      });
    }
  };
  for (let pass = 0; pass < iterations; pass += 1) {
    fixRows();
    cells.forEach((column, s) => {
      const sum = column.reduce((total, value) => total + value, 0);
      const target = shares[DEPOSIT_SEGMENTS[s] ?? 'commercial'] * grand;
      if (sum > 0) for (let c = 0; c < n; c += 1) column[c] = ((column[c] ?? 0) * target) / sum;
    });
  }
  fixRows();
  return Object.fromEntries(DEPOSIT_SEGMENTS.map((segment, s) => [segment, cells[s] ?? new Float64Array(n)])) as Record<DepositSegment, Float64Array>;
}
