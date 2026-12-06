import { describe, expect, it } from 'vitest';
import { buildCreditHistory, renderCreditHistoryReport } from '../src/macro/credit-history';

const LOANS = ['TOTAL', 'REALL', 'RERES', 'RECI', 'REFARM', 'CI', 'CONALL', 'CONCC', 'CONOTH', 'AG', 'LEASE'];
const list = [
  'series_name,description,measure,loan_type,bank_size,seasonal_adj,unit',
  ...LOANS.flatMap((loan) => [
    `CHG_${loan}_SA,"Charge-off rate, ${loan}, all banks, seasonally adjusted",CHG,${loan},ALL,SA,Percentage`,
    `DEL_${loan}_SA,"Delinquency rate, ${loan}, all banks, seasonally adjusted",DEL,${loan},ALL,SA,Percentage`,
    `CHG_${loan}_NSA,"Charge-off rate, ${loan}, all banks, not seasonally adjusted",CHG,${loan},ALL,NSA,Percentage`,
  ]),
  'CHG_CI_TOP,"Charge-off rate, C&I, top 100 banks, seasonally adjusted",CHG,CI,TOP100,SA,Percentage',
].join('\n');
const quarterEnds = ['1990-12-31', '1991-03-31', '1991-06-30', '2026-06-30', '2026-09-30'];
const rows = (id: string, values: (number | '')[]) => values.map((value, i) => `${id},${quarterEnds[i]},${value},A`);
const long = [
  'series_name,period_end,value,obs_status',
  ...LOANS.flatMap((loan, n) => [...rows(`CHG_${loan}_SA`, [0.5 + n, 0.6 + n, 0.7 + n, 0.4 + n, 20]), ...rows(`DEL_${loan}_SA`, [2, 2.1, '', 1.9, 20]), ...rows(`CHG_${loan}_NSA`, [50, 50, 50, 50, 50])]),
  ...rows('CHG_CI_TOP', [-2.34, 1, 1, 1, 20]),
].join('\n');

describe('charge-off and delinquency history', () => {
  const { history, gates } = buildCreditHistory(list, long, '2026-06-30');

  it('keeps the seasonally adjusted series, as decimals, quarter by quarter', () => {
    expect(history.start).toBe('1990Q4');
    expect(history.end).toBe('2026Q2');
    expect(history.quarters).toBe(143);
    expect(history.series).toHaveLength(23);
    const cards = history.series.find((s) => s.measure === 'chargeOff' && s.loans === 'creditCards' && s.banks === 'all');
    expect(cards?.values.slice(0, 3)).toEqual([0.075, 0.076, 0.077].map((v) => expect.closeTo(v, 12)));
    expect(cards?.values[3]).toBeNull();
    expect(cards?.values.at(-1)).toBeCloseTo(0.074, 12);
    // A quarter the release leaves empty stays empty.
    expect(history.series.find((s) => s.measure === 'delinquency' && s.loans === 'business')?.values[2]).toBeNull();
    expect(history.series.find((s) => s.banks === 'top100')?.values[0]).toBeCloseTo(-0.0234, 12);
  });

  it('leaves out what the release reports after the game’s data date', () => {
    expect(history.series.every((s) => s.values.every((value) => value === null || value < 0.2))).toBe(true);
    expect(gates.every((gate) => gate.pass)).toBe(true);
    expect(gates.find((gate) => gate.label === 'Quarters covered')?.value).toContain('later observations left out');
  });

  it('fails its checks when a kind of loan is missing or the history starts late', () => {
    const without = list.split('\n').filter((line) => !line.startsWith('CHG_LEASE_SA')).join('\n');
    expect(buildCreditHistory(without, long, '2026-06-30').gates.find((gate) => gate.label.includes('charge-off rate'))?.pass).toBe(false);
    const late = long.split('\n').filter((line) => !/,199\d-/.test(line)).join('\n');
    expect(buildCreditHistory(list, late, '2026-06-30').gates.find((gate) => gate.label === 'Quarters covered')?.pass).toBe(false);
  });

  it('refuses a series that is not in percent, a date that ends no quarter, and a value that is no number', () => {
    expect(() => buildCreditHistory(list.replace('CHG,CI,ALL,SA,Percentage', 'CHG,CI,ALL,SA,Dollars'), long, '2026-06-30')).toThrow(/not percent/);
    expect(() => buildCreditHistory(list, long.replace('CHG_CI_SA,1991-03-31', 'CHG_CI_SA,1991-02-28'), '2026-06-30')).toThrow(/not the end of a quarter/);
    expect(() => buildCreditHistory(list, long.replace('CHG_CI_SA,1991-03-31,5.6', 'CHG_CI_SA,1991-03-31,n/a'), '2026-06-30')).toThrow(/has "n\/a"/);
  });

  it('writes a report of every series', () => {
    const html = renderCreditHistoryReport({ history, gates });
    expect(html).toContain('creditCards');
    expect(html).toContain('1990Q4');
    expect(html).not.toContain('FAILED');
  });
});
