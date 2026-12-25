import { describe, expect, it } from 'vitest';
import { taxCreditsConfig, taxCreditsConfigSchema } from '../src/index';

describe('federal tax credits', () => {
  it('keeps the rules as the design froze them', () => {
    expect(taxCreditsConfig).toMatchObject({
      limit: 0.75, forward: 20, fresh: 6, lowIncome: 0.8,
      lihtc: { years: Array(10).fill(10), monthly: true, within: 2, compliance: 180, losses: true, takenBack: 'ahead' },
      nmtc: { years: [5, 5, 5, 6, 6, 6, 6], monthly: false, within: 5, compliance: 84, losses: false, takenBack: 'all' },
    });
  });
  it('refuses credits that outlast the months watched, and unknown fields', () => {
    const { nmtc } = taxCreditsConfig;
    expect(taxCreditsConfigSchema.safeParse({ ...taxCreditsConfig, nmtc: { ...nmtc, compliance: 83 } }).success).toBe(false);
    // Fifteen years watched against twenty carried: a credit that may lapse first is refused, since it could no longer be taken back.
    expect(taxCreditsConfigSchema.safeParse({ ...taxCreditsConfig, forward: 16 }).success).toBe(true);
    expect(taxCreditsConfigSchema.safeParse({ ...taxCreditsConfig, forward: 15 }).success).toBe(false);
    expect(taxCreditsConfigSchema.safeParse({ ...taxCreditsConfig, back: 1 }).success).toBe(false);
    expect(taxCreditsConfigSchema.safeParse({ ...taxCreditsConfig, limit: 1.01 }).success).toBe(false);
  });
});
