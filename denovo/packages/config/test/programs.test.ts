import { describe, expect, it } from 'vitest';
import { coaConfig, guidanceConfig, loanProducts, materialConfig, opexConfig, programsConfig, programsConfigSchema, salesConfig, salesConfigSchema } from '../src/index';

const product = (id: string) => loanProducts.find((p) => p.id === id);

describe('sales config', () => {
  it('names mortgages of the catalog, each sold in some of its tiers for a margin', () => {
    for (const [id, terms] of Object.entries(salesConfig.mortgage.products)) {
      expect(product(id), id).toMatchObject({ family: 'residential', rate: { type: 'fixed' } });
      expect(terms.margin, id).toBeGreaterThan(0);
      // A loan lent one at a time is not made for sale.
      expect(materialConfig.sizes[id], id).toBeUndefined();
    }
    const { margin } = salesConfig.mortgage;
    expect(margin.lowest).toBeLessThan(margin.ordinary);
    expect(margin.ordinary).toBeLessThan(margin.highest);
    expect(salesConfigSchema.safeParse({ ...salesConfig, mortgage: { ...salesConfig.mortgage, margin: { ...margin, ordinary: 0.03 } } }).success).toBe(false);
    expect(salesConfigSchema.safeParse({ ...salesConfig, participations: { ...salesConfig.participations, shares: [1] } }).success).toBe(false);
  });

  it('has accounts for loans held for sale, partners’ fees, servicing and guarantee fees, and the guidance its screens show', () => {
    const codes = new Set(coaConfig.accounts.map((account) => account.code));
    for (const role of ['loansHeldForSale', 'deferredLoanCosts', 'loanServicingFees', 'loanGuaranteeFees', 'loanSaleCommissions', 'loanSaleGains'] as const) expect(codes.has(coaConfig.roles[role]), role).toBe(true);
    for (const topic of ['loanSales', 'mortgageSales', 'poolSales', 'noteSales', 'programs', 'approvals', 'partnerDevelopment', 'partnerPrograms', 'participations', 'participationSales', 'participationPurchases']) expect(guidanceConfig.controls[topic], topic).toBeDefined();
  });
});

describe('programs config', () => {
  it('has an approval for every guaranteed product that needs one, with a guarantee’s terms for each', () => {
    const ids = new Set(programsConfig.approvals.map((approval) => approval.id));
    const gated = loanProducts.filter((p) => (p.gates ?? []).some((gate) => gate.kind === 'approval'));
    expect(gated.map((p) => p.id).sort()).toEqual(Object.keys(programsConfig.guarantees).sort());
    for (const p of gated) {
      expect(p.guarantee, p.id).toBeDefined();
      for (const gate of p.gates ?? []) expect(ids.has(gate.value), `${p.id}: ${gate.value}`).toBe(true);
    }
    for (const approval of programsConfig.approvals) expect(approval.what.endsWith('.'), approval.id).toBe(true);
    const lines = new Set(opexConfig.lines.map((line) => line.id));
    expect(lines.has(programsConfig.approval.line)).toBe(true);
    expect(lines.has(programsConfig.partners.line)).toBe(true);
    // Bands by size run upward and end without a limit.
    const sba = programsConfig.guarantees.sba_7a;
    expect(programsConfigSchema.safeParse({ ...programsConfig, guarantees: { ...programsConfig.guarantees, sba_7a: { ...sba, upfrontFee: [{ upTo: 700000, share: 0.03 }, { upTo: 150000, share: 0.02 }, { upTo: null, share: 0.035 }] } } }).success).toBe(false);
    expect(programsConfigSchema.safeParse({ ...programsConfig, guarantees: { ...programsConfig.guarantees, sba_7a: { ...sba, upfrontFee: [{ upTo: 150000, share: 0.02 }] } } }).success).toBe(false);
  });

  it('names partners whose loans are products of the catalog, and parts of loans that are products bought', () => {
    for (const type of programsConfig.partners.types) {
      expect(product(type.product), type.id).toBeDefined();
      expect(type.what.endsWith('.'), type.id).toBe(true);
      // A partner is paid less than its loans earn in a year.
      expect(type.fee.high, type.id).toBeLessThan(0.05);
    }
    for (const kind of programsConfig.participations.kinds) expect(product(kind.product), kind.id).toMatchObject({ offered: { through: 'purchase' } });
    // The products that wait for a partner each have a kind of partner that sends them.
    for (const p of loanProducts.filter((entry) => entry.offered.through === 'program')) expect(programsConfig.partners.types.some((type) => type.product === p.id), p.id).toBe(true);
    for (const p of loanProducts.filter((entry) => entry.offered.through === 'purchase')) expect(programsConfig.participations.kinds.some((kind) => kind.product === p.id), p.id).toBe(true);
    // Looking harder costs more and finds more.
    const levels = programsConfig.participations.diligence;
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]?.cost, levels[i]?.id).toBeGreaterThan(levels[i - 1]?.cost as number);
      expect(levels[i]?.catches, levels[i]?.id).toBeGreaterThan(levels[i - 1]?.catches as number);
    }
    expect(programsConfigSchema.safeParse({ ...programsConfig, partners: { ...programsConfig.partners, defaultDevelopment: 'frantic' } }).success).toBe(false);
    expect(programsConfigSchema.safeParse({ ...programsConfig, participations: { ...programsConfig.participations, defaultDiligence: 'psychic' } }).success).toBe(false);
  });

  it('gives a product added since the market data was built the market it lends in', () => {
    for (const id of ['res_fha_va', 'usda_bi', 'fsa_farm']) expect(product(id)?.market, id).toMatch(/^[a-z][A-Za-z]+$/);
    expect(loanProducts.filter((p) => p.market !== undefined).every((p) => p.marketShare !== undefined)).toBe(true);
  });
});
