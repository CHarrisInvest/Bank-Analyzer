import { describe, expect, it } from 'vitest';
import { BACK_OFFICE_FUNCTIONS, complianceConfig, COMPLIANCE_PROGRAMS, opexConfig, operationsConfig, operationsConfigSchema, PLATFORM_TIERS, PLATFORMS, thresholdsConfig } from '../src/index';

describe('premises, vendors and the back office', () => {
  it('books every part to a line of costs/opex.json, and prices every tier of every platform from basic up', () => {
    const lines = new Set(opexConfig.lines.map((line) => line.id));
    for (const line of Object.values(operationsConfig.lines)) expect(lines.has(line), line).toBe(true);
    for (const platform of PLATFORMS) {
      const prices = operationsConfig.platforms[platform];
      PLATFORM_TIERS.forEach((tier, i) => {
        const lower = PLATFORM_TIERS[i - 1];
        if (lower) expect(prices[tier].monthly, `${platform} ${tier}`).toBeGreaterThan(prices[lower].monthly);
      });
    }
    for (const fn of BACK_OFFICE_FUNCTIONS) expect(operationsConfig.backOffice[fn].outsourced.quality, fn).toBeGreaterThan(0);
  });

  it('books what the compliance programs and the thresholds buy to a line of costs/opex.json, and staffs a share of each', () => {
    const lines = new Set(opexConfig.lines.map((line) => line.id));
    for (const id of COMPLIANCE_PROGRAMS) {
      expect(lines.has(complianceConfig.programs[id].line), id).toBe(true);
      expect(complianceConfig.programs[id].staffShare, id).toBeGreaterThan(0);
      expect(complianceConfig.programs[id].line, id).not.toBe('salaries');
    }
    for (const threshold of thresholdsConfig.thresholds) {
      expect(threshold.line, threshold.id).not.toBe('salaries');
      expect(threshold.staff?.share ?? 0, threshold.id).toBeGreaterThan(0);
    }
  });

  it('refuses a head office that leases more only past the room a new lease leaves, a board that shrinks and a quality that falls with size', () => {
    const ok = (change: (config: typeof operationsConfig) => unknown) => operationsConfigSchema.safeParse(change(structuredClone(operationsConfig))).success;
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, headquarters: { ...config.headquarters, room: 0.1, expandAt: 1.2 } }))).toBe(false);
    expect(ok((config) => ({ ...config, board: { ...config.board, most: config.board.directors - 1 } }))).toBe(false);
    expect(ok((config) => ({ ...config, backOffice: { ...config.backOffice, payroll: { ...config.backOffice.payroll, inHouse: { ...config.backOffice.payroll.inHouse, quality: { lowest: 0.9, highest: 0.5, from: 1e8, to: 1e9 } } } } }))).toBe(false);
    expect(ok((config) => ({ ...config, backOffice: { ...config.backOffice, payroll: { ...config.backOffice.payroll, inHouse: { ...config.backOffice.payroll.inHouse, function: 'lending' } } } }))).toBe(false);
  });

  it('judges the bank’s efficiency from $100 million and its fifth year, and a branch’s break-even against 13 §7.2’s $40 to $70 million', () => {
    const ok = (change: (config: typeof operationsConfig) => unknown) => operationsConfigSchema.safeParse(change(structuredClone(operationsConfig))).success;
    expect(operationsConfig.check).toEqual({ fromAssets: 100_000_000, fromMonth: 48, breakEven: [40_000_000, 70_000_000] });
    expect(ok((config) => ({ ...config, check: { ...config.check, breakEven: [70_000_000, 40_000_000] } }))).toBe(false);
    expect(ok((config) => ({ ...config, check: { ...config.check, fromMonth: 4.5 } }))).toBe(false);
  });
});
