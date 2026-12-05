import { gameConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { FULL_CATALOG_SPEC, MONTH_BUDGET_MS, PHASE1_SPEC } from '../bench/specs';
import { createSyntheticIndustry, hashIndustry, TIE_TOLERANCE } from '../bench/synthetic';
import { createCalendar } from '../src/index';

const calendar = createCalendar(gameConfig.startDate);

describe('scale benchmark (23_roadmap.md, Phase 1)', () => {
  it('resolves a month for 4,300 synthetic banks inside the budget', () => {
    const industry = createSyntheticIndustry(PHASE1_SPEC, { calendar, seed: 'budget', checkInvariants: false });
    const months: number[] = [];
    for (let m = 0; m < 12; m++) {
      const started = performance.now();
      industry.runner.advanceMonth(industry.state);
      if (m >= 3) months.push(performance.now() - started);
    }
    months.sort((a, b) => a - b);
    expect(months[Math.floor(months.length / 2)]).toBeLessThan(MONTH_BUDGET_MS);
    const gaps = industry.gaps();
    expect(gaps.balanceSheet).toBeLessThan(TIE_TOLERANCE);
    expect(gaps.cohorts).toBeLessThan(TIE_TOLERANCE);
  });

  it('keeps every bank tied out for 120 months at full-catalog size, giants included', () => {
    const industry = createSyntheticIndustry({ ...FULL_CATALOG_SPEC, banks: 60 }, { calendar, seed: 'ten-years', checkInvariants: true });
    for (let m = 0; m < 120; m++) industry.runner.advanceMonth(industry.state);
    expect(industry.state.meta.monthIndex).toBe(120);
    // Bank 0 is a $3.5 trillion bank: the hardest case for a $1 tolerance in floating point.
    expect(industry.gaps().balanceSheet).toBeLessThan(TIE_TOLERANCE);
    expect(industry.state.equity.every((e) => Number.isFinite(e))).toBe(true);
  });

  it('is deterministic: the same seed gives the same state, bit for bit', () => {
    const run = (seed: string) => {
      const industry = createSyntheticIndustry({ ...PHASE1_SPEC, banks: 40 }, { calendar, seed, checkInvariants: true });
      for (let m = 0; m < 24; m++) industry.runner.advanceMonth(industry.state);
      return hashIndustry(industry.state);
    };
    expect(run('golden')).toBe(run('golden'));
    expect(run('golden')).not.toBe(run('other'));
  });
});
