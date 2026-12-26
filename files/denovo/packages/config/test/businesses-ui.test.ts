import { describe, expect, it } from 'vitest';
import { authority, bankConfig, businessesUi, businessesUiSchema } from '../src/index';

const { families, lines, products } = businessesUi;

describe('the words of the Businesses screens', () => {
  it('names every line of the catalog once and gives it one family', () => {
    const known = authority.profiles.map((profile) => profile.id);
    expect(Object.keys(lines).sort()).toEqual([...known].sort());
    expect(families.flatMap((family) => family.lines).sort()).toEqual([...known].sort());
    expect(new Set(Object.values(lines).map((line) => line.name)).size).toBe(known.length);
    expect(new Set(families.map((family) => family.name)).size).toBe(families.length);
  });

  it('keeps an add-on in the family of the line it is part of, after it', () => {
    for (const { id, addonOf } of authority.profiles)
      if (addonOf) {
        const family = families.find((one) => one.lines.includes(id))?.lines ?? [];
        expect(family.indexOf(addonOf), id).toBeGreaterThanOrEqual(0);
        expect(family.indexOf(addonOf), id).toBeLessThan(family.indexOf(id));
      }
  });

  it('leads each product that opens with a business to a line of the catalog', () => {
    const waiting = [...bankConfig.loanProducts, ...bankConfig.depositProducts].filter((product) => product.offered.through === 'business').map((product) => product.id);
    expect(Object.keys(products).sort()).toEqual(waiting.sort());
  });

  it('has a word for every owner, route, stage, review and order, and refuses a file that leaves one out', () => {
    const without = (key: 'owners' | 'routes' | 'stages' | 'reviews' | 'pending' | 'next') => {
      const [first, ...rest] = Object.entries(businessesUi[key]);
      expect(first).toBeDefined();
      return businessesUiSchema.safeParse({ ...businessesUi, [key]: Object.fromEntries(rest) }).success;
    };
    expect(businessesUiSchema.safeParse(businessesUi).success).toBe(true);
    expect((['owners', 'routes', 'stages', 'reviews', 'pending', 'next'] as const).map(without)).toEqual([false, false, false, false, false, false]);
    const renamed = { ...lines, treasury: { ...lines['treasury'], name: lines['trust']?.name } };
    expect(businessesUiSchema.safeParse({ ...businessesUi, lines: renamed }).success).toBe(false);
  });

  it('is plain text: no joined phrases, no arrows, no dashes for commas and no key of the engine', () => {
    const texts: string[] = [];
    const walk = (value: unknown, key = ''): void => {
      if (typeof value === 'string') {
        if (!['id', 'code', 'about'].includes(key)) texts.push(value);
      } else if (Array.isArray(value)) value.forEach((entry) => walk(entry));
      else if (value && typeof value === 'object') for (const [name, entry] of Object.entries(value)) if (name !== 'products' && name !== 'families') walk(entry, name);
    };
    walk({ ...businessesUi, names: families.map((family) => family.name) });
    expect(texts.length).toBeGreaterThan(200);
    expect(texts.filter((text) => /[·→—–_']|\b(?:pca|cents|TODO)\b|[a-z][A-Z]/.test(text))).toEqual([]);
  });
});
