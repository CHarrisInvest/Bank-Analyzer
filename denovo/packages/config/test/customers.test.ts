import { describe, expect, it } from 'vitest';
import { CUSTOMER_KINDS, customersConfig, customersConfigSchema, DEPOSIT_HOLDINGS, funnelConfig, HOLDINGS, segmentsConfig } from '../src/index';

describe('customers config', () => {
  it('keeps every kind’s money in a segment of the county markets, and every kind of borrower with one kind of customer', () => {
    const markets = segmentsConfig.deposits.filter((segment) => segment.market).map((segment) => segment.id);
    for (const kind of CUSTOMER_KINDS) for (const holding of DEPOSIT_HOLDINGS) expect(markets, `${kind} ${holding}`).toContain(customersConfig.kinds[kind].segments[holding]);
    for (const kind of CUSTOMER_KINDS) for (const holding of HOLDINGS) expect(customersConfig.kinds[kind].crossSell[holding], `${kind} ${holding}`).toBeLessThan(0.02);
  });

  it('refuses a kind of borrower two kinds of customer share, and bounds that do not hold 1', () => {
    const ok = (change: (config: typeof customersConfig) => unknown) => customersConfigSchema.safeParse(change(structuredClone(customersConfig))).success;
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, kinds: { ...config.kinds, wealth: { ...config.kinds.wealth, loanSegments: ['consumer'] } } }))).toBe(false);
    expect(ok((config) => ({ ...config, relationship: { ...config.relationship, lowest: 1.1 } }))).toBe(false);
    expect(ok((config) => ({ ...config, capacity: { ...config.capacity, highest: 0.9 } }))).toBe(false);
  });

  it('offers a deposit relationship on business loans, which brings checking money', () => {
    const term = funnelConfig.terms.find((entry) => entry.id === 'depositRelationship');
    expect(term?.appliesTo).toMatchObject({ tiers: 'commercial', own: true });
    expect(term?.options.find((option) => option.id === term.default)?.depositShare ?? 0).toBe(0);
    expect(term?.options.every((option) => option.id === term.default || (option.depositShare ?? 0) > 0)).toBe(true);
  });
});
