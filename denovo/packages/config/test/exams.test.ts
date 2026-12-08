import { describe, expect, it } from 'vitest';
import { CAMELS_COMPONENTS, EXAM_METRICS, examsConfig, industryConfig, opexConfig } from '../src/index';

describe('examinations', () => {
  it('names books of the other banks and an expense line that exist', () => {
    const books = Object.keys(industryConfig.books);
    for (const id of [...examsConfig.otherBanks.commercialRealEstateBooks, ...examsConfig.otherBanks.constructionBooks]) expect(books).toContain(id);
    expect(opexConfig.lines.map((line) => line.id)).toContain(examsConfig.cost.line);
  });

  it('measures every component, and weighs every one in the composite', () => {
    for (const id of CAMELS_COMPONENTS) {
      if (id !== 'management') expect(EXAM_METRICS.some((m) => examsConfig.metrics[m].component === id), id).toBe(true);
      expect(examsConfig.composite.weights[id], id).toBeGreaterThan(0);
    }
    // The weights are the FDIC scorecard's: they add to one.
    expect(CAMELS_COMPONENTS.reduce((total, id) => total + (examsConfig.composite.weights[id] ?? 0), 0)).toBeCloseTo(1, 12);
  });

  it('examines a new bank within a year, and reports after the exam', () => {
    expect(examsConfig.cycle.firstExamMonth).toBeLessThan(12);
    expect(examsConfig.cycle.firstExamMonth).toBeGreaterThanOrEqual(examsConfig.cycle.letterMonthsBefore);
    expect(examsConfig.cycle.reportMonthsAfter).toBeGreaterThan(0);
  });
});
