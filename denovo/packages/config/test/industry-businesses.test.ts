import { describe, expect, it } from 'vitest';
import { bankConfig, INDUSTRY_FAMILIES, industryBusinessesConfig as config, industryBusinessesConfigSchema, industryConfig } from '../src/index';

const refused = (change: (config: ReturnType<typeof copy>) => unknown) => {
  const next = copy();
  change(next);
  return !industryBusinessesConfigSchema.safeParse(next).success;
};
const copy = () => structuredClone(config) as { -readonly [K in keyof typeof config]: (typeof config)[K] } & { catalog: { id: number; family: string | null; reason: string }[] };

describe('the other banks’ businesses', () => {
  it('stand in the engine’s config, switched on', () => {
    expect(bankConfig.industryBusinesses).toBe(config);
    expect(config.on).toBe(true);
  });
  it('are five of the six filed fee lines, each once, and leave the sixth as filed', () => {
    const lines = INDUSTRY_FAMILIES.map((id) => config.families[id].column);
    expect(new Set(lines).size).toBe(5);
    expect(industryConfig.income.noninterestIncome.filter((line) => !lines.includes(line))).toEqual(['incOtherNoninterest']);
  });
  it('say of each of the catalog’s 42 lines which business it is in, or why it is in none', () => {
    expect(config.catalog.map((entry) => entry.id)).toEqual(Array.from({ length: 42 }, (_, i) => i + 1));
    for (const entry of config.catalog) expect(entry.reason.length, String(entry.id)).toBeGreaterThan(20);
    const of = (family: string | null) => config.catalog.filter((entry) => entry.family === family).map((entry) => entry.id);
    expect(of('accounts')).toEqual([1, 2, 3]);
    expect(of('trust')).toEqual([24, 25]);
    expect(of('brokerageInsurance')).toEqual([26, 27, 28, 29, 30]);
    expect(of('mortgageBanking')).toEqual([10, 11, 12]);
    // Trading is a filed line and no line of the catalog.
    expect(of('trading')).toEqual([]);
    expect(of(null)).toHaveLength(42 - 13);
  });
  it('refuse a line left out, named twice or out of order, a filed line in two businesses, and one that costs all it earns', () => {
    expect(refused((c) => c.catalog.pop())).toBe(true);
    expect(refused((c) => (c.catalog[4] = { ...(c.catalog[3] as (typeof c.catalog)[number]) }))).toBe(true);
    expect(refused((c) => (c.families = { ...c.families, trust: { ...c.families.trust, column: 'incServiceCharges' } }))).toBe(true);
    expect(refused((c) => (c.families = { ...c.families, trust: { ...c.families.trust, payout: 0.7 } }))).toBe(true);
    expect(refused((c) => (c.entry = { ...c.entry, families: ['trust', 'trust'] }))).toBe(true);
    expect(refused(() => undefined)).toBe(false);
  });
});
