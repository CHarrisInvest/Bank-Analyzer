import { describe, expect, it } from 'vitest';
import { absorbingBanks, backtestConfigSchema, loadBacktestConfig } from '../src/backtest/build';

const row = (predecessor: number, successor: number, date: number, code: number) => ({ ID_RSSD_PREDECESSOR: String(predecessor), ID_RSSD_SUCCESSOR: String(successor), DT_TRANS: String(date), TRNSFM_CD: String(code) });

describe('the backtest’s inputs', () => {
  it('reads its settings: a quarter end two years back, and the month after it', async () => {
    const config = await loadBacktestConfig();
    expect(config.asOf).toMatch(/^\d{4}-(03-31|06-30|09-30|12-31)$/);
    expect(config.startDate.endsWith('-01')).toBe(true);
    expect(new Date(config.startDate).getTime()).toBeGreaterThan(new Date(config.asOf).getTime());
    expect(() => backtestConfigSchema.parse({ ...config, mergerCodes: [] })).toThrow();
    expect(() => backtestConfigSchema.parse({ ...config, asOf: 'June 2024' })).toThrow();
  });

  it('finds the banks that took another institution in between the two dates', () => {
    // Banks of the game by position: 0 has RSSD 100, 1 has 200, 2 has none on file, 3 has 400.
    const banks = [100, 200, 0, 400];
    const rows = [
      row(901, 100, 20250315, 1), // a merger into bank 0, inside the window
      row(902, 200, 20240630, 1), // on the first date itself: already in the earlier report
      row(903, 200, 20260701, 1), // after the window
      row(904, 400, 20251001, 5), // a split-off, which is no merger
      row(400, 400, 20250101, 9), // a bank that is its own successor
      row(905, 999, 20250101, 1), // into an institution that is not a bank of the game
      row(906, 400, 20260630, 50), // a failed bank taken over on the last day
      row(907, 100, 20250901, 7), // a second purchase by bank 0
    ];
    expect(absorbingBanks(rows, banks, 20240630, 20260630, [1, 7, 9, 50])).toEqual([0, 3]);
    // Only the codes asked for count.
    expect(absorbingBanks(rows, banks, 20240630, 20260630, [1])).toEqual([0]);
    expect(absorbingBanks([], banks, 20240630, 20260630, [1])).toEqual([]);
    // A bank with no RSSD on file is never matched, even to a row with none.
    expect(absorbingBanks([row(908, 0, 20250101, 1)], banks, 20240630, 20260630, [1])).toEqual([]);
  });
});
