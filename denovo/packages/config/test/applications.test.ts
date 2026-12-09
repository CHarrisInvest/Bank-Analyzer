import { describe, expect, it } from 'vitest';
import { applicationsConfig, borrowingConfig, chartersConfig, CHARTERS, coaConfig, ENFORCEMENT_ACTIONS, newGameConfig, opexConfig, PCA_CATEGORIES } from '../src/index';

const odds = (logit: number) => 1 / (1 + Math.exp(-logit));

describe('applications and charters', () => {
  it('approves a sound bank nearly always and a bank rated 4 seldom, a worse rating or category never weighing less', () => {
    const { kinds, odds: weights } = applicationsConfig;
    for (const [id, kind] of Object.entries(kinds)) {
      expect(odds(kind.logit + (weights.composite[1] ?? 0)), id).toBeGreaterThan(0.85);
      expect(odds(kind.logit + (weights.composite[3] ?? 0)), id).toBeLessThan(0.3);
    }
    weights.composite.forEach((value, i) => expect(value).toBeLessThanOrEqual(i === 0 ? Infinity : (weights.composite[i - 1] as number)));
    PCA_CATEGORIES.forEach((category, i) => expect(weights.category[category]).toBeLessThanOrEqual(i === 0 ? Infinity : weights.category[PCA_CATEGORIES[i - 1] as (typeof PCA_CATEGORIES)[number]]));
    expect(weights.cra.needsToImprove).toBeLessThan(weights.cra.satisfactory);
    expect(weights.informal.logit).toBeLessThan(0);
    for (const action of applicationsConfig.lost.actions) expect(ENFORCEMENT_ACTIONS.indexOf(action)).toBeGreaterThan(0);
  });

  it('books a charter’s fees to a line that exists, holds a member bank’s stock in an account of its own, and keeps the standard charter one a new bank can choose', () => {
    expect(opexConfig.lines.map((line) => line.id)).toContain(chartersConfig.line);
    expect(opexConfig.lines.map((line) => line.id)).toContain(applicationsConfig.line);
    expect(CHARTERS).toContain(chartersConfig.standard);
    expect(CHARTERS).toContain(newGameConfig.defaultCharter);
    expect(coaConfig.roles.reserveBankStock).not.toBe(coaConfig.roles.homeLoanBankStock);
    expect(chartersConfig.reserveBankStock.charters).not.toContain(chartersConfig.standard);
    // Secondary credit costs more than primary, and is open to banks primary credit is not.
    const window = borrowingConfig.discountWindow;
    expect(window.secondary.spread).toBeGreaterThan(0);
    expect(PCA_CATEGORIES.indexOf(window.secondary.leastCategory)).toBeGreaterThan(PCA_CATEGORIES.indexOf(window.leastCategory));
    expect(window.secondary.mostMonths).toBeLessThanOrEqual(window.secondary.inMonths);
  });
});
