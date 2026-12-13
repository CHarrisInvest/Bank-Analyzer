import { describe, expect, it } from 'vitest';
import { craConfig, examsConfig, loanProducts, opexConfig, tiersConfig } from '../src/index';

describe('the Community Reinvestment Act', () => {
  it('counts loan products of the catalog, books the programs to operating cost lines that exist, and gives every tier its share of lower-income borrowers', () => {
    const ids = new Set(loanProducts.map((product) => product.id));
    for (const id of [...craConfig.lending.products, ...craConfig.lending.consumer.products]) expect(ids, id).toContain(id);
    expect(craConfig.lending.products.filter((id) => craConfig.lending.consumer.products.includes(id))).toEqual([]);
    const lines = opexConfig.lines.map((line) => line.id);
    expect(lines).toContain(craConfig.programs.outreach.line);
    expect(lines).toContain(craConfig.programs.development.line);
    expect(craConfig.lending.lowerIncome.consumer).toHaveLength(tiersConfig.consumer.applicantMix.length);
    expect(craConfig.lending.lowerIncome.commercial).toHaveLength(tiersConfig.commercial.applicantMix.length);
  });

  it('counts the other banks’ books the exams know, and rates a bank at the standard satisfactory', () => {
    // The books the guidance on commercial real estate reads are among the banks' books, as are the ones counted here (the engine refuses a book it does not have).
    expect(examsConfig.otherBanks.commercialRealEstateBooks.filter((id) => craConfig.lending.books.includes(id)).length).toBeGreaterThan(0);
    const standard = craConfig.programs.level.standard;
    const [outstanding, high] = craConfig.measures.development;
    expect(standard).toBeLessThan(outstanding);
    expect(standard).toBeGreaterThan(high);
    // Points: a large bank high satisfactory on every test is satisfactory, outstanding on every test outstanding.
    const { points } = craConfig;
    expect(points.lending[1] + points.investment[1] + points.service[1]).toBeGreaterThanOrEqual(points.satisfactoryFrom);
    expect(points.lending[0] + points.investment[0] + points.service[0]).toBeGreaterThanOrEqual(points.outstandingFrom);
  });
});
