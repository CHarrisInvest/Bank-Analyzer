import { describe, expect, it } from 'vitest';
import { depositProducts, depositProductSchema, loanProducts, loanProductSchema, segmentsConfig, segmentsConfigSchema } from '../src/index';

const base = loanProducts.find((p) => p.id === 'ci_term') as (typeof loanProducts)[number];
const problems = (product: unknown): string[] => {
  const result = loanProductSchema.safeParse(product);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('loan product files', () => {
  it('accepts every way a rate and a term can run over a loan’s life', () => {
    expect(problems(base)).toEqual([]);
    expect(problems({ ...base, rate: { type: 'floating', benchmark: 'prime', spread: 0.005, floor: 0.04 } })).toEqual([]);
    expect(problems({ ...base, rate: { type: 'reset', benchmark: 'ust5y', spread: 0.025, fixedMonths: 60 }, term: { months: 120, amortMonths: 300, balloon: true, refinancedShare: 0.6 } })).toEqual([]);
    expect(problems({ ...base, rate: { type: 'hybrid', benchmark: 'ust5y', spread: 0.021, fixedMonths: 60, adjusts: { benchmark: 'ust1y', margin: 0.0275, everyMonths: 12, caps: { periodic: 0.02, lifetime: 0.05 } } }, term: { months: 360, amortMonths: 360, balloon: false } })).toEqual([]);
    expect(problems({ ...base, term: { months: 360, amortMonths: 240, ioMonths: 120, balloon: false } })).toEqual([]);
  });

  it('refuses a rate or a term that does not say what it needs to, or says what it has no use for', () => {
    // How long a rate is fixed for: reset and hybrid rates only.
    expect(problems({ ...base, rate: { type: 'reset', benchmark: 'ust5y', spread: 0.025 } })).toEqual(['rate.fixedMonths']);
    expect(problems({ ...base, rate: { ...base.rate, fixedMonths: 60 } })).toEqual(['rate.fixedMonths']);
    // What it adjusts to: hybrids only.
    expect(problems({ ...base, rate: { type: 'hybrid', benchmark: 'ust5y', spread: 0.02, fixedMonths: 60 } })).toEqual(['rate.adjusts']);
    expect(problems({ ...base, rate: { type: 'reset', benchmark: 'ust5y', spread: 0.02, fixedMonths: 60, adjusts: { benchmark: 'ust1y', margin: 0.02, everyMonths: 12 } } })).toEqual(['rate.adjusts']);
    // The bank keeps its loans by the quarter they were made in.
    expect(problems({ ...base, rate: { type: 'reset', benchmark: 'ust5y', spread: 0.02, fixedMonths: 50 } })).toEqual(['rate.fixedMonths']);
    // A balloon matures before it has amortized, a whole number of quarters on, and says how much is refinanced with the bank.
    expect(problems({ ...base, term: { months: 60, amortMonths: 60, balloon: true, refinancedShare: 0.5 } })).toEqual(['term.months']);
    expect(problems({ ...base, term: { months: 61, amortMonths: 240, balloon: true, refinancedShare: 0.5 } })).toEqual(['term.months']);
    expect(problems({ ...base, term: { months: 60, amortMonths: 240, balloon: true } })).toEqual(['term.refinancedShare']);
    expect(problems({ ...base, term: { ...base.term, refinancedShare: 0.5 } })).toEqual(['term.refinancedShare']);
    // A loan that is neither amortizes over its term.
    expect(problems({ ...base, term: { months: 60, amortMonths: 240, balloon: false } })).toEqual(['term.amortMonths']);
    expect(problems({ ...base, term: { months: 60, amortMonths: 60, ioMonths: 72, balloon: false } })).toEqual(['term.ioMonths']);
  });
});

describe('deposit products and the kinds of depositor', () => {
  const ids = segmentsConfig.deposits.map((segment) => segment.id);

  it('defines every product of 08 §1, each for kinds of depositor that exist', () => {
    expect(depositProducts.map((p) => p.id)).toEqual(expect.arrayContaining(['dda_consumer', 'checking_interest', 'savings', 'mmda', 'cd_3m', 'cd_60m', 'ira_cd', 'ira_savings', 'hsa', 'dda_business', 'business_interest_checking', 'commercial_sweep', 'public_funds', 'escrow', 'brokered_cd', 'reciprocal', 'listing_service_cd', 'sweep_brokerage', 'baas_program', 'correspondent_due_to']));
    for (const p of depositProducts) for (const id of p.segments) expect(ids, `${p.id} is for ${id}`).toContain(id);
    // What is raised through brokers and rate boards is no county's money; what customers hold is.
    for (const p of depositProducts) {
      const wholesale = p.segments.includes('wholesale');
      if (p.source === 'customers') expect(wholesale, p.id).toBe(false);
      if (p.source === 'brokered' || p.source === 'listing') expect(p.segments, p.id).toEqual(['wholesale']);
      if (p.offered.through === 'deposits') expect(p.source, p.id).toBe('customers');
    }
  });

  it('refuses a product that names a segment twice, or a term on an account without one', () => {
    const savings = depositProducts.find((p) => p.id === 'savings');
    expect(depositProductSchema.safeParse({ ...savings, segments: ['consumerSavings', 'consumerSavings'] }).success).toBe(false);
    expect(depositProductSchema.safeParse({ ...savings, termMonths: 12 }).success).toBe(false);
    expect(depositProductSchema.safeParse({ ...savings, type: 'brokered' }).success).toBe(false);
    expect(depositProductSchema.safeParse({ ...savings, offered: { through: 'business' } }).success).toBe(false);
    expect(depositProductSchema.safeParse(savings).success).toBe(true);
  });

  it('lists the segments of the county markets first, each with an average balance', () => {
    expect(ids.slice(0, 7)).toEqual(['consumerTransaction', 'consumerSavings', 'consumerTime', 'smallBusiness', 'commercial', 'publicFunds', 'highBalanceWealth']);
    expect(segmentsConfig.deposits.filter((segment) => !segment.market).map((segment) => segment.id)).toEqual(['wholesale']);
    const [first, second, ...rest] = segmentsConfig.deposits;
    expect(segmentsConfigSchema.safeParse({ ...segmentsConfig, deposits: [{ ...first, market: false }, second, ...rest] }).success).toBe(false);
    expect(segmentsConfigSchema.safeParse({ ...segmentsConfig, deposits: [first, first, ...rest] }).success).toBe(false);
  });
});
