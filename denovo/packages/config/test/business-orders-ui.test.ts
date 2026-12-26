import { describe, expect, it } from 'vitest';
import { bankConfig, businessesUi, businessOrdersUi, businessOrdersUiFrom, deskPools } from '../src/index';
import raw from '../data/ui/business-orders.json' with { type: 'json' };

const texts = (value: unknown): string[] => (typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(texts) : []);

describe('the words of the orders of a business', () => {
  it('say what a closing leaves to serve for every family of lines, and what every kind of desk counts', () => {
    expect(Object.keys(businessOrdersUi.closing.families).sort()).toEqual(businessesUi.families.map((family) => family.id).sort());
    expect(Object.keys(businessOrdersUi.counted).sort()).toEqual([...deskPools].sort());
    const families = Object.fromEntries(Object.entries(raw.closing.families).filter(([id]) => id !== 'insurer'));
    expect(() => businessOrdersUiFrom(bankConfig, { ...raw, closing: { ...raw.closing, families } })).toThrow(/insurer does not say what a closing leaves to serve/);
  });

  it('read their figures from the config, and leave to the screen what a business fills in', () => {
    const { staffing, service } = bankConfig;
    const { hiring } = staffing;
    const changed = businessOrdersUiFrom({ ...bankConfig, staffing: { ...staffing, hiring: { ...hiring, severanceMonths: hiring.severanceMonths + 4 } }, service: { ...service, pools: { ...service.pools, merchant: { ...service.pools.merchant, unit: 450_000 } } } });
    expect(changed.closing.people.stay).not.toBe(businessOrdersUi.closing.people.stay);
    expect(changed.closing.people.leave).toContain('paid for seven months more');
    expect(businessOrdersUi.counted.merchant).toContain('$300,000');
    expect(changed.counted.merchant).toContain('$450,000');
    expect(businessOrdersUi.closing.money.company).toContain('{owner}');
  });

  it('are plain sentences: no key, no mark 19 §10 bans', () => {
    for (const text of texts({ ...businessOrdersUi, acts: Object.values(businessOrdersUi.acts).map(({ name, sign }) => [name, sign]) })) expect(text.replace(/\{(owner|likely|weak|owes|holds|burns|works|amount|payments|signed|clears)\}/g, ''), text).not.toMatch(/[·→_#{}]|\bcents\b|\b[a-z]+[A-Z]\w*/);
  });
});
