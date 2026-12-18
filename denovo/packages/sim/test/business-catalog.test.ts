import { bankConfig } from '@denovo/config';
import { exampleMortgage } from '@denovo/config/business-example';
import { businessLineSchema } from '@denovo/config/businesses';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { businessExample, chart, mortgageTrial, references, terms } from '../bin/business-example';
import { businessCatalog } from '../src/businesses/catalog';
import { cents } from '../src/core/money';

const compile = (patch: Record<string, unknown>) => businessCatalog([{ ...exampleMortgage, ...patch }], bankConfig, chart, references);
const addon = exampleMortgage.addons[0];

describe('isolated BusinessLine catalog', () => {
  it('keeps declared order and takes a validated copy without enrolling the example in gameplay', () => {
    const other = { ...exampleMortgage, id: 'another' };
    const rows = businessCatalog([other, exampleMortgage], bankConfig, chart, references);
    other.id = 'changed';
    expect(rows.map(r => [r.id, r.line.id])).toEqual([[0, 'another'], [1, 'example_mortgage']]);
    expect(bankConfig).not.toHaveProperty('businesses');
    expect(() => businessCatalog([exampleMortgage, exampleMortgage], bankConfig, chart, references)).toThrow(/duplicate business/);
  });

  it('keeps the named step-cost trigger separate from the two dollar amounts', () => {
    const costs = (trigger: unknown) => ({ ...exampleMortgage.costs, steps: [{ trigger, oneTime: 1200, ongoing: 80 }] });
    expect(compile({ costs: costs('secondTeam') })[0]?.line.costs.steps[0]?.trigger).toBe('secondTeam');
    for (const invalid of [25, ' ']) expect(() => compile({ costs: costs(invalid) })).toThrow(/trigger/);
  });

  it.each([
    { schemaVersion: 2 }, { extra: 1 }, { volumeMetric: 'bushels' }, { launchModes: {} },
    { launchModes: { build: { ...exampleMortgage.launchModes.build, delayMonths: 0.5 } } },
    { launchModes: { build: { ...exampleMortgage.launchModes.build, oneTimeCost: 0.001 } } },
    { launchModes: { partner: { ...exampleMortgage.launchModes.build, revenueShare: 1.1 } } },
    { costs: { ...exampleMortgage.costs, fixed: { platform: -1 } } },
    { capital: { method: 'rwa' } }, { kpis: ['fee', 'fee'] },
  ])('rejects malformed config %j', patch => {
    expect(businessLineSchema.safeParse({ ...exampleMortgage, ...patch }).success).toBe(false);
  });

  it.each([
    [{ family: 'wrong' }, /engine/],
    [{ revenueModel: { engine: 'unknown', params: {} } }, /engine/],
    [{ entity: 'fhc_sub' }, /entity/],
    [{ launchModes: { partner: exampleMortgage.launchModes.build } }, /route/],
    [{ volumeMetric: 'clients' }, /unit/],
    [{ products: ['missing'] }, /product/],
    [{ products: ['auto_direct'] }, /product/],
    [{ accounts: { ...exampleMortgage.accounts, principal: '16' } }, /account/],
    [{ accounts: { ...exampleMortgage.accounts, principal: '8110' } }, /account/],
    [{ accounts: { ...exampleMortgage.accounts, right: '1120' } }, /account/],
    [{ staffing: { templateId: 'missing' } }, /template/],
    [{ approvals: ['missing'] }, /approval/],
    [{ legalGates: [{ kind: 'license', value: 'missing', message: 'Needs license' }] }, /license/],
    [{ kpis: ['missing'] }, /KPI/],
    [{ macroFactors: [{ variable: 'missing', type: 'linear' }] }, /driver/],
    [{ synergies: [{ business: 'missing', effect: { id: 'retainServicing', value: 1 } }] }, /synergy/],
    [{ addons: [addon, addon] }, /duplicate add-on/],
    [{ addons: [{ ...addon, prereqs: ['missing'] }] }, /prerequisite/],
    [{ addons: [{ ...addon, prereqs: ['other'] }, { ...addon, id: 'other', prereqs: ['retain'] }] }, /cycle/],
    [{ addons: [{ ...addon, effects: [{ id: 'missing', value: 1 }] }] }, /effect/],
  ] as const)('resolves references before any tick %j', (patch, reason) => {
    expect(() => compile(patch)).toThrow(reason);
  });

  it('rejects a template that names a nonexistent role', () => {
    expect(() => businessCatalog([exampleMortgage], bankConfig, chart, {
      ...references, templates: new Map([['exampleTeam', ['missing']]]),
    })).toThrow(/role/);
  });
});

describe('invented mortgage on the monthly runner, cents', () => {
  it('pays once at origination and sells servicing released at the next 11a', () => {
    const rows = businessExample(false);
    expect(rows).toHaveLength(9);
    for (const row of rows.slice(0, 6)) expect(row).toMatchObject({ status: 'building', cash: 10_060_000, held: 0, pretax: 0 });
    expect(rows[6]).toMatchObject({ status: 'held', cash: 0, held: 10_000_000, commission: 60_000, pretax: -60_000 });
    expect(rows[7]).toMatchObject({ status: 'released', cash: 10_110_000, held: 0, right: 0, serviced: 0, gain: 110_000 });
    expect(rows[8]).toMatchObject({ cash: 10_110_000, netServicing: 0, pretax: 0 });
  });

  it('waits the add-on quarter and retains only the right. Final payment retires the duty', () => {
    const rows = businessExample(true);
    expect(rows.slice(6, 9).map(r => r.status)).toEqual(['adding', 'adding', 'adding']);
    expect(rows[9]).toMatchObject({ status: 'held', cash: 0, held: 10_000_000, right: 0 });
    expect(rows[10]).toMatchObject({ status: 'servicing', cash: 10_100_000, held: 0, serviced: 10_000_000, right: 10_000, gain: 110_000, netServicing: 0 });
    expect(rows[11]).toMatchObject({ status: 'expired', cash: 10_112_000, held: 0, serviced: 0, right: 0, gain: 0, netServicing: 2_000 });
    expect(rows.reduce((sum, r) => sum + r.pretax, 0)).toBe(52_000);
  });

  it.each([true, false])('makes no loan on a cancelled request or a one-cent shortfall, retain=%s', retain => {
    const trial = mortgageTrial(retain);
    trial.advance();
    trial.advance('cancel');
    while (trial.state.meta.monthIndex < trial.originates) trial.advance();
    expect(() => trial.advance('originate')).toThrow(/unavailable/);
    expect(trial.advance()).toMatchObject({ status: 'cancelled', cash: terms.cash, held: 0, commission: 0 });
    const short = businessExample(retain, { ...terms, cash: cents(terms.cash - 1) });
    expect(short.at(-1)).toMatchObject({ status: 'short', cash: terms.cash - 1, held: 0, commission: 0, pretax: 0 });
  });

  it.each([true, false])('rejects early or repeated instructions before posting, retain=%s', retain => {
    const { state, advance, originates } = mortgageTrial(retain);
    const rng = structuredClone(state.meta.rng);
    while (state.meta.monthIndex < originates - 1) advance();
    expect(() => advance('originate')).toThrow(/unavailable/);
    advance();
    advance('originate');
    const held = structuredClone(state.ledger);
    expect(() => advance('remit')).toThrow(/obligation/);
    expect(() => advance(retain ? 'release' : 'retain')).toThrow(/disposition/);
    expect(state.ledger).toEqual(held);
    advance(retain ? 'retain' : 'release');
    expect(state.ledger.journal.find(j => j.source === (retain ? 'example.retain' : 'example.release'))?.phase).toBe('corporate');
    const sold = structuredClone(state.ledger);
    for (const again of ['retain', 'release'] as const) expect(() => advance(again)).toThrow(/disposition/);
    expect(state.ledger).toEqual(sold);
    if (retain) advance('remit');
    expect(() => advance('remit')).toThrow(/obligation/);
    expect(state.meta.rng).toEqual(rng);
    expect(businessExample(retain, terms, 'expectation')).toEqual(businessExample(retain));
  });

  it('ties cumulative profit to external cash exactly, independent of the temporary carrying amount', () => {
    fc.assert(fc.property(fc.boolean(), fc.integer({ min: 1, max: 100_000 }), fc.nat(100_000), fc.nat(100_000),
      (retain, right, premium, fee) => {
        const rows = businessExample(retain, { ...terms, right: cents(right), premium: cents(premium), fee: cents(fee) });
        const profit = 100_000 - 60_000 + (retain ? fee : premium);
        expect(rows.reduce((sum, row) => sum + row.pretax, 0)).toBe(profit);
        expect(rows.at(-1)).toMatchObject({ cash: terms.cash + profit, held: 0, serviced: 0, right: 0 });
      }));
  });
});
