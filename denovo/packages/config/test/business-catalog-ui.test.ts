import { describe, expect, it } from 'vitest';
import raw from '../data/ui/business-catalog.json' with { type: 'json' };
import { authority, bankConfig, businessCatalogUi, businessCatalogUiFrom, businessCatalogUiSchema, companyKey, companyName, figureAt, launchTerms, launchTermsSchema } from '../src/index';

const { advice, notOffered } = businessCatalogUi;
const texts = (value: unknown, key = ''): string[] =>
  typeof value === 'string' ? (['to', 'assets'].includes(key) ? [] : [value]) : Array.isArray(value) ? (['lines', 'modes'].includes(key) ? [] : value.flatMap((entry) => texts(entry))) : value && typeof value === 'object' ? Object.entries(value).flatMap(([name, entry]) => texts(entry, name)) : [];

describe('the words of the catalog', () => {
  it('advises a size for every line, and says why each way it lacks does not exist', () => {
    for (const { id, modes } of authority.profiles) {
      expect(advice[id]?.says, id).toBeTruthy();
      for (const mode of ['partner', 'build', 'liftout', 'buy'] as const) expect(notOffered.filter((one) => one.lines.includes(id) && one.modes.includes(mode)), `${id} ${mode}`).toHaveLength(modes.includes(mode) ? 0 : 1);
    }
    expect(businessCatalogUiSchema.safeParse(raw).success).toBe(true);
    // One reason too few, or one for a way the line has.
    expect(businessCatalogUiSchema.safeParse({ ...raw, notOffered: raw.notOffered.slice(1) }).success).toBe(false);
    expect(businessCatalogUiSchema.safeParse({ ...raw, notOffered: [...raw.notOffered, { lines: ['treasury'], modes: ['buy'], says: 'No.' }] }).success).toBe(false);
    expect(businessCatalogUiSchema.safeParse({ ...raw, advice: Object.fromEntries(Object.entries(raw.advice).slice(1)) }).success).toBe(false);
  });

  it('reads the advised sizes from the config', () => {
    expect(advice['warehouse_lending']).toEqual({ says: '$1 billion of assets.', assets: 100_000_000_000 });
    expect(advice['trust']).toMatchObject({ assets: 30_000_000_000 });
    const other = businessCatalogUiFrom({ ...bankConfig, warehouse: { ...bankConfig.warehouse, scale: 250_000_000_000 } });
    expect(other.advice['warehouse_lending']).toEqual({ says: '$2.5 billion of assets.', assets: 250_000_000_000 });
    expect(() => businessCatalogUiFrom(bankConfig, { ...raw, advice: { ...raw.advice, abl: { says: '{cents:abl.size} of assets.' } } })).toThrow(/abl/);
  });

  it('is plain text', () => {
    const said = texts(businessCatalogUi);
    expect(said.length).toBeGreaterThan(120);
    expect(said.filter((text) => /[·→—–_'{}]|\b(?:cents|TODO)\b|[a-z][A-Z]/.test(text))).toEqual([]);
  });
});

describe('the reference terms', () => {
  it('cover each way of each line once, and name figures the config holds', () => {
    for (const { id } of authority.profiles) expect(launchTerms.groups.filter((group) => group.lines.includes(id)), id).toHaveLength(1);
    const places = launchTerms.groups.flatMap((group) => [...Object.values(group.partner ?? {}), ...Object.values(group.own ?? {})]).filter((figure): figure is string => typeof figure === 'string' && figure.includes('.'));
    expect(places.length).toBeGreaterThan(40);
    expect(places.filter((place) => figureAt(bankConfig, place) === undefined)).toEqual([]);
    expect(launchTermsSchema.safeParse({ ...launchTerms, groups: launchTerms.groups.slice(1) }).success).toBe(false);
    expect(launchTermsSchema.safeParse({ ...launchTerms, groups: launchTerms.groups.map((group, k) => (k ? group : { ...group, partner: undefined })) }).success).toBe(false);
  });

  it('name an outside company by its kind and a number, as a key and back', () => {
    expect([companyKey('Card issuer 2'), companyName('cardIssuer2')]).toEqual(['cardIssuer2', 'Card issuer 2']);
    for (const kind of [...Object.values(launchTerms.companies), ...launchTerms.groups.flatMap((group) => group.partner?.name ?? [])]) expect(companyName(companyKey(`${kind} 12`))).toBe(`${kind} 12`);
  });
});
