import { describe, expect, it } from 'vitest';
import { loanProducts, loanProductSchema } from '../src/index';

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
