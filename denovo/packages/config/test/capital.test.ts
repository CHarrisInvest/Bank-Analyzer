import { describe, expect, it } from 'vitest';
import { capitalConfig, industryConfig, loanProducts, opexConfig } from '../src/index';

describe('capital rules', () => {
  it('converts the commitments of loan products that exist, and saves on an expense line that exists', () => {
    const products = loanProducts.map((p) => p.id);
    for (const id of Object.keys(capitalConfig.commitments.conversionByProduct)) expect(products).toContain(id);
    expect(opexConfig.lines.map((line) => line.id)).toContain(capitalConfig.cblr.reportingSaving.line);
  });

  it('weighs every loan book of the other banks, and names their home loan books among them', () => {
    const books = Object.keys(industryConfig.books);
    for (const id of capitalConfig.otherBanks.residentialBooks) expect(books).toContain(id);
    // A book's line is "loan" and its id: each has a weight.
    for (const id of books) expect(capitalConfig.otherBanks.weights, `no weight for ${id}`).toHaveProperty(`loan${id.charAt(0).toUpperCase()}${id.slice(1)}`);
  });

  it('runs the buffer’s payout table from no limit down, and the add-on from the shortest term', () => {
    expect(capitalConfig.buffer.payout[0]?.above).toBe(capitalConfig.buffer.conservation);
    expect(capitalConfig.buffer.payout[0]?.share).toBe(1);
    const shares = capitalConfig.buffer.payout.map((row) => row.share);
    expect(shares).toEqual([...shares].sort((a, b) => b - a));
    expect(capitalConfig.derivatives.addOn.at(-1)?.upToMonths).toBeNull();
  });
});
