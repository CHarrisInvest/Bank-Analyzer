import { describe, expect, it } from 'vitest';
import { coaConfig, depositProducts, feesConfig, feesConfigSchema, segmentsConfig, segmentsConfigSchema, wholesaleDepositsConfig, wholesaleDepositsSchema } from '../src/index';

describe('fees on deposit accounts and debit cards', () => {
  const segments = segmentsConfig.deposits.map((segment) => segment.id);

  it('has a figure for every level of every family, never charging less at a higher level, for kinds of depositor that exist', () => {
    expect(feesConfig.levels.map((level) => level.id)).toEqual(['none', 'low', 'medium', 'high']);
    for (const family of feesConfig.families) {
      expect(family.levels, family.id).toHaveLength(feesConfig.levels.length);
      for (const id of family.segments) expect(segments, `${family.id} is for ${id}`).toContain(id);
      const yearly = family.levels.map((level) => level.monthlyFee * 12 + level.overdraftFee * level.overdraftsPerYear);
      yearly.forEach((charge, at) => expect(charge, `${family.id} level ${at}`).toBeGreaterThanOrEqual(yearly[at - 1] ?? 0));
      // What costs customers more keeps fewer of them and draws fewer.
      family.levels.forEach((level, at) => {
        expect(level.attrition, `${family.id} level ${at}`).toBeGreaterThanOrEqual(family.levels[at - 1]?.attrition ?? 0);
        expect(level.appeal, `${family.id} level ${at}`).toBeLessThanOrEqual(family.levels[at - 1]?.appeal ?? Infinity);
      });
      expect(yearly[0]).toBe(0);
      expect(family.description.endsWith('.')).toBe(true);
    }
    // Appendix B: $0, $15, $25 and $35 an overdraft, two of them a year at the highest level.
    expect(feesConfig.families[0]?.levels.map((level) => level.overdraftFee)).toEqual([0, 15, 25, 35]);
    expect(feesConfig.families[0]?.levels.at(-1)?.overdraftsPerYear).toBe(2);
    for (const id of Object.keys(feesConfig.interchange.activeCardsPerAccount)) expect(segments).toContain(id);
  });

  it('carries Regulation II’s cap as in force on July 1, 2026, and appendix B’s card figures', () => {
    const { covered } = feesConfig.interchange;
    expect(covered).toEqual({ base: 0.21, shareOfTicket: 0.0005, fraudAdjustment: 0.01, fromAssets: 10_000_000_000, fromMonthOfYear: 7 });
    expect(feesConfig.interchange).toMatchObject({ purchasesPerCardPerMonth: 24, averageTicket: 47, exemptFee: 0.52, costPerPurchase: 0.17, fraudLossShare: 0.0007 });
    expect(feesConfig.interchange.activeCardsPerAccount.consumerTransaction).toBe(0.75);
  });

  it('refuses a family short of a level, a kind of depositor in two families, and a house level that is none of them', () => {
    const [household, business] = feesConfig.families;
    expect(feesConfigSchema.safeParse(feesConfig).success).toBe(true);
    expect(feesConfigSchema.safeParse({ ...feesConfig, houseLevel: 'steep' }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [{ ...household, levels: household?.levels.slice(1) }, business] }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [household, { ...business, segments: household?.segments }] }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, interchange: { ...feesConfig.interchange, purchasesPerCardPerMonth: 40 } }).success).toBe(false);
  });
});

describe('deposits raised in Treasury', () => {
  const product = (id: string) => depositProducts.find((p) => p.id === id);

  it('names products that are raised there, each certificate with a term within its product’s', () => {
    for (const entry of wholesaleDepositsConfig.certificates) {
      const p = product(entry.product);
      expect(p?.offered.through, entry.product).toBe('funding');
      expect(p?.type, entry.product).toBe('time');
      expect(entry.standardMonths, entry.product).toBeLessThanOrEqual(p?.termMonths ?? 0);
      expect(entry.shortestMonths, entry.product).toBeLessThanOrEqual(entry.standardMonths);
    }
    expect(product(wholesaleDepositsConfig.publicFunds.product)).toMatchObject({ source: 'publicFunds', collateralRequired: 1.05, segments: ['publicFunds'] });
    expect(product(wholesaleDepositsConfig.reciprocal.product)).toMatchObject({ source: 'reciprocal', type: 'mmda' });
    // Local governments' money is secured: no other product takes it.
    for (const p of depositProducts) if (p.source !== 'publicFunds') expect(p.segments, p.id).not.toContain('publicFunds');
    expect(segmentsConfig.deposits.find((segment) => segment.id === 'publicFunds')?.lines).toEqual({ mmda: 1 });
    const { houseSpread, spreadRange } = wholesaleDepositsConfig.publicFunds;
    expect(houseSpread).toBeGreaterThanOrEqual(spreadRange.lowest);
    expect(houseSpread).toBeLessThanOrEqual(spreadRange.highest);
  });

  it('carries the rules as they stand: brokered deposits for a well-capitalized bank, the reciprocal exception, the national rate cap', () => {
    expect(wholesaleDepositsConfig.brokered.leastCategory).toBe('wellCapitalized');
    expect(wholesaleDepositsConfig.reciprocal.notBrokeredUpTo).toEqual({ amount: 5_000_000_000, shareOfLiabilities: 0.2, mostComposite: 2 });
    expect(wholesaleDepositsConfig.rateCap).toEqual({ over: 0.0075, treasuryMultiple: 1.2 });
    expect(wholesaleDepositsConfig.reciprocal.networkFee).toBeGreaterThanOrEqual(0.0008);
    expect(wholesaleDepositsConfig.reciprocal.networkFee).toBeLessThanOrEqual(0.0015);
  });

  it('refuses a certificate that starts from a term shorter than its shortest, a product named twice, and lines that do not add to 1', () => {
    const [first, second] = wholesaleDepositsConfig.certificates;
    expect(wholesaleDepositsSchema.safeParse(wholesaleDepositsConfig).success).toBe(true);
    expect(wholesaleDepositsSchema.safeParse({ ...wholesaleDepositsConfig, certificates: [{ ...first, standardMonths: 1 }, second] }).success).toBe(false);
    expect(wholesaleDepositsSchema.safeParse({ ...wholesaleDepositsConfig, certificates: [first, first] }).success).toBe(false);
    const [head, ...rest] = segmentsConfig.deposits;
    expect(segmentsConfigSchema.safeParse({ ...segmentsConfig, deposits: [{ ...head, lines: { mmda: 0.5 } }, ...rest] }).success).toBe(false);
  });

  it('has accounts for what fees earn and what cards and the network cost', () => {
    const codes = new Map(coaConfig.accounts.map((account) => [account.code, account]));
    expect(codes.get(coaConfig.roles.serviceCharges)?.callReport?.line).toBe('RI 5.b');
    expect(codes.get(coaConfig.roles.interchangeIncome)?.callReport?.line).toBe('RI 5.l');
    for (const role of ['cardCosts', 'depositNetworkFees'] as const) expect(codes.get(coaConfig.roles[role])?.callReport?.line, role).toBe('RI 7.d');
  });
});
