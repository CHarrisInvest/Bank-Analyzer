import { describe, expect, it } from 'vitest';
import { coaConfig, depositProducts, feesConfig, feesConfigSchema, segmentsConfig, segmentsConfigSchema, wholesaleDepositsConfig, wholesaleDepositsSchema } from '../src/index';

describe('fees on deposit accounts and debit cards', () => {
  const segments = segmentsConfig.deposits.map((segment) => segment.id);

  it('has a schedule for every preset of every family, charging no less at a higher preset, for kinds of depositor that exist', () => {
    expect(feesConfig.presets.map((preset) => preset.id)).toEqual(['none', 'low', 'medium', 'high']);
    for (const family of feesConfig.families) {
      expect(family.presets, family.id).toHaveLength(feesConfig.presets.length);
      for (const id of family.segments) expect(segments, `${family.id} is for ${id}`).toContain(id);
      // Each charge is no lower at a higher preset; nothing is charged at none.
      for (const control of ['maintenanceFee', 'overdraftFee', 'returnedItemFee', 'analysisFee'] as const) {
        family.presets.forEach((schedule, at) => expect(schedule[control], `${family.id} ${control} at ${at}`).toBeGreaterThanOrEqual(family.presets[at - 1]?.[control] ?? 0));
        expect(family.presets[0]?.[control], `${family.id} ${control} at none`).toBe(0);
      }
      expect(family.description.endsWith('.')).toBe(true);
    }
    // Appendix B: $0, $15, $25 and $35 an overdraft.
    expect(feesConfig.families[0]?.presets.map((schedule) => schedule.overdraftFee)).toEqual([0, 15, 25, 35]);
    // 11 §3: a de novo consumer bank opens at Low; the market's charges are Medium's.
    expect(feesConfig.opening.consumer).toBe('low');
    expect(feesConfig.market).toBe('medium');
    for (const id of Object.keys(feesConfig.interchange.activeCardsPerAccount)) expect(segments).toContain(id);
  });

  it('carries Regulation II’s cap as in force on July 1, 2026, and appendix B’s card figures', () => {
    const { covered } = feesConfig.interchange;
    expect(covered).toEqual({ base: 0.21, shareOfTicket: 0.0005, fraudAdjustment: 0.01, fromAssets: 10_000_000_000, fromMonthOfYear: 7 });
    expect(feesConfig.interchange).toMatchObject({ purchasesPerCardPerMonth: 24, averageTicket: 47, exemptFee: 0.52, costPerPurchase: 0.17, fraudLossShare: 0.0007 });
    expect(feesConfig.interchange.activeCardsPerAccount.consumerTransaction).toBe(0.75);
  });

  it('refuses a family short of a preset, a kind of depositor in two families, a control a family has not, and an opening preset that is none of them', () => {
    const [household, business] = feesConfig.families;
    if (!household || !business) throw new Error('two families');
    expect(feesConfigSchema.safeParse(feesConfig).success).toBe(true);
    expect(feesConfigSchema.safeParse({ ...feesConfig, opening: { ...feesConfig.opening, consumer: 'steep' } }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [{ ...household, presets: household.presets.slice(1) }, business] }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [household, { ...business, segments: household.segments }] }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [household, { ...business, presets: business.presets.map((schedule) => ({ ...schedule, overdraftFee: 10 })) }] }).success).toBe(false);
    expect(feesConfigSchema.safeParse({ ...feesConfig, families: [{ ...household, presets: household.presets.map((schedule) => ({ ...schedule, overdraftFee: 99 })) }, business] }).success).toBe(false);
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
