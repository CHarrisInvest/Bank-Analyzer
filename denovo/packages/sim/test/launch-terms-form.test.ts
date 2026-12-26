import { authority, bankConfig, companiesLike, factsOf, fieldsOf, launchFieldsFrom, launchForm, termAt, termsHold, withTerm, type LaunchField, type TermValue } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { proposedTerms } from '../src/businesses/proposed-terms';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/** The form a launch is drawn up on (Stage 35, B2), over the terms the game proposes for every line and way. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening(), month = strong.meta.monthIndex;
const proposals = authority.profiles.flatMap((p) => p.modes.map((mode) => [`${p.id} ${mode}`, need(proposedTerms(b.c, strong, p, mode)).terms] as const));

const leaves = (value: unknown, path = ''): string[] =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).flatMap(([key, x]) => leaves(x, path ? `${path}.${key}` : key)) : [path];
/** The values at the ends of a field, or each of those it offers. */
const ends = (field: LaunchField, now: unknown): TermValue[] => {
  if (field.kind === 'company') return companiesLike(String(now)).map((one) => one.value);
  if (field.kind === 'yesNo') return [true, false];
  if (field.choices) return Object.keys(field.choices).map((key) => (typeof now === 'number' ? Number(key) : key));
  const from = field.kind === 'until' ? month : 0;
  return [from + Number(field.min), from + Number(field.max)];
};
/** What the schema refuses though each part is open by itself: the screen says so and signs nothing. */
const APART = ['mortgage.product=res_fha_va', 'mortgage.agency=ginnie', 'mortgage.rural=true', 'mortgage.agency=gse'];

describe('the form of a launch', () => {
  it.each(proposals)('shows every part of the terms once, as a field, a fact or the same thing said twice: %s', (_, terms) => {
    const { line, ...rest } = terms;
    expect(line).toBeTruthy();
    const fields = fieldsOf(terms).map((field) => field.path);
    expect(new Set(fields).size).toBe(fields.length);
    const told = new Set(launchForm.facts.filter((fact) => (!fact.lines || fact.lines.includes(line)) && (!fact.ways || fact.ways.includes(terms.route.mode))).flatMap((fact) => fact.paths));
    for (const path of leaves(rest)) {
      if (path === 'route.mode') continue;
      const partner = terms.route.mode === 'partner';
      const ways = [fields.includes(path), told.has(path), launchForm.hidden.includes(path), partner && launchForm.linked.includes(path)].filter(Boolean).length;
      // What the bank is paid for card spending is its share, written another way.
      expect([path, ways]).toEqual([path, path === 'route.bankShare' && line === 'agentCards' ? 0 : 1]);
    }
    for (const { says, value } of factsOf(terms)) expect([says, value === undefined || value === false]).toEqual([says, false]);
  });

  it.each(proposals)('keeps to what the game takes at the ends of each field: %s', (_, terms) => {
    expect(termsHold(terms)).toBe(true);
    for (const field of fieldsOf(terms)) {
      for (const value of ends(field, termAt(terms, field.path))) {
        const changed = withTerm(terms, field.path, value);
        const apart = APART.includes(`${field.path}=${String(value)}`);
        // A team hired from a processor brings no more banks than people, and is paid for each.
        const bound = terms.line === 'processing' && terms.route.mode === 'liftout' && field.path.startsWith('route.');
        if (!apart && !bound) expect([field.path, value, termsHold(changed)]).toEqual([field.path, value, true]);
      }
    }
  });

  it('changes a partner’s name wherever the agreement says it, and the share with what is paid for card spending', () => {
    const of = (id: string) => need(proposals.find(([name]) => name === id))[1];
    for (const [id, path] of [['merchant partner', 'merchant.processor'], ['ownCards partner', 'issuing.processor'], ['agentCards partner', 'cards.issuer'], ['equipment partner', 'lease.vendor.name']] as const) {
      const now = String(termAt(of(id), 'route.counterparty')), other = need(companiesLike(now)[3]);
      expect(other.label).toMatch(/^[A-Z][a-z ]+ 4$/);
      const changed = withTerm(of(id), 'route.counterparty', other.value);
      expect([termAt(changed, 'route.counterparty'), termAt(changed, path), termsHold(changed)]).toEqual([other.value, other.value, true]);
    }
    const cards = withTerm(of('agentCards partner'), 'cards.bps', 18);
    expect(cards.route).toMatchObject({ bankShare: 0.0018 });
    expect(termsHold(cards)).toBe(true);
    // Rewards that are not cash back have no rate, and cash back gets one again.
    const none = withTerm(of('ownCards build'), 'issuing.policy.reward.kind', 'none');
    expect(none.issuing?.policy.reward).toEqual({ kind: 'none' });
    expect(fieldsOf(none).some((field) => field.path === 'issuing.policy.reward.rate')).toBe(false);
    expect(withTerm(none, 'issuing.policy.reward.kind', 'cash').issuing?.policy.reward).toEqual({ kind: 'cash', rate: 0.01 });
    // The proposal itself is never changed.
    expect(of('ownCards build').issuing?.policy.reward).toEqual({ kind: 'cash', rate: 0.01 });
  });

  it('refuses parts that do not go together, and reads a bound from the config that holds it', () => {
    const office = need(proposals.find(([name]) => name === 'mortgage build'))[1];
    expect(termsHold(withTerm(office, 'mortgage.rural', true))).toBe(false);
    expect(termsHold(withTerm(withTerm(office, 'mortgage.product', 'res_fha_va'), 'mortgage.rural', true))).toBe(true);
    const platform = (config = bankConfig) => launchFieldsFrom(config).fields.find((field) => field.path === 'route.platformCents' && field.lines?.includes('processing'))?.min;
    expect(platform()).toBe(bankConfig.dataServices.platform.launch);
    const { dataServices } = bankConfig;
    expect(platform({ ...bankConfig, dataServices: { ...dataServices, platform: { ...dataServices.platform, launch: 7 } } })).toBe(7);
    const missing = { ...launchForm, schemaVersion: 1, fields: [{ paths: ['route.setupCents'], kind: 'money', label: 'A', what: 'B.', affects: ['C'], min: 'nowhere.at', max: 1 }] };
    expect(() => launchFieldsFrom(bankConfig, missing)).toThrow(/no figure of the config/);
  });
});
