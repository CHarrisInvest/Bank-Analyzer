import { bankConfig } from '@denovo/config';
import { createEngine, money } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { asPercent, asReckoned, readPercent } from '../src/components/NumberField';
import { asBps, readBps } from '../src/figures';
import { changeLine } from '../src/labels';
import { draftPolicy } from '../src/screens/businesses/DeskPolicy';
import * as markets from '../src/screens/businesses/family/capital-markets-words';
import * as community from '../src/screens/businesses/family/community-words';
import * as insurer from '../src/screens/businesses/family/insurer-words';
import * as lending from '../src/screens/businesses/family/lending-words';
import * as pools from '../src/screens/businesses/family/pools-words';
import * as swaps from '../src/screens/businesses/family/swaps-words';
import * as syndications from '../src/screens/businesses/family/syndications-words';
import * as title from '../src/screens/businesses/family/title-words';
import * as treasury from '../src/screens/businesses/family/treasury-words';
import { readable, readTerm, typed } from '../src/screens/businesses/launch-words';
import { marketAssets } from './business-games';

/** What a field of percent reads, shows and is compared by is one value (piece 3, row 26). The screens themselves are walked in e2e/percent-fields.spec.ts. */
describe('a field of percent', () => {
  it('shows what was typed, to any hundredth of a percent from 0 to 200', () => {
    for (let hundredths = 0; hundredths <= 20_000; hundredths++) {
      const text = String(hundredths / 100);
      expect(asPercent(readPercent(text) ?? NaN)).toBe(text);
    }
    expect(['9.45', '9.4567', '0.0035', '-1.25'].map((text) => asPercent(readPercent(text) ?? NaN))).toEqual(['9.45', '9.4567', '0.0035', '-1.25']);
  });
  it('writes a figure of one decimal as it always did, to the letter', () => {
    for (let tenths = -1000; tenths <= 2000; tenths++) {
      const value = tenths / 1000;
      expect(asPercent(value)).toBe(String(Math.round(value * 1000) / 10));
      expect(asPercent(value, 1)).toBe((value * 100).toFixed(1).replace('-0.0', '0.0'));
    }
  });
  it('makes no draft of a figure with more decimals than anyone types', () => {
    // The screens call a figure changed from a billionth on.
    for (const held of [1 / 3, 2 / 7, 0.0945 * 1.1, 0.0015 * 0.95, Math.PI / 10]) {
      expect(Math.abs((readPercent(asPercent(held)) ?? NaN) - held)).toBeLessThan(1e-11);
      expect(Math.abs((readBps(asBps(held)) ?? NaN) - held)).toBeLessThan(1e-11);
    }
  });
  it('takes the ends of its range as they are written', () => {
    // 0.07 times a hundred is a little over 7, and 0.29 times a hundred a little under 29.
    for (let end = 1; end <= 200; end++) expect(readPercent(String(end), { min: (end / 100) * 100, max: (end / 100) * 100 })).toBe(end / 100);
    expect(readPercent('6.99', { min: 0.07 * 100, max: 100 })).toBeNull();
    expect(readPercent('100.01', { min: 0, max: 100 })).toBeNull();
  });
  it('shows a figure of the game’s own reckoning to the hundredth, and one somebody typed as it was typed', () => {
    // The first is what lending through partners called for of third-party risk, in play.
    expect([asReckoned(1.366330350785 * 100), asReckoned(400 / 3), asReckoned(4.166666666667), asReckoned(0.3 + 1e-12, 2)]).toEqual(['136.63', '133.33', '4.17', '0.30']);
    expect([asReckoned(100), asReckoned(136.6), asReckoned(0.354, 2), asReckoned(0.35, 2), asReckoned(12.3457), asReckoned(0.4, 2)]).toEqual(['100', '136.6', '0.354', '0.35', '12.3457', '0.40']);
  });
  it('keeps half a basis point too', () => {
    expect(['25', '12.5', '-7'].map((text) => asBps(readBps(text) ?? NaN))).toEqual(['25', '12.5', '-7']);
  });
});

describe('the terms of a business', () => {
  type View<F extends (view: never, ...rest: never[]) => unknown> = Parameters<F>[0];
  /** What the draft would sign, as the field shows it once it is signed. */
  const signed = (problems: object, ...values: (number | undefined)[]) => ({ problems, shows: values.map((value) => asPercent(value ?? NaN)) });
  it('hold and show a percent of two decimals as typed, whichever the family', () => {
    const two = '52.55', as = (...shows: string[]) => ({ problems: {}, shows });
    const service = draftPolicy({ policy: { mode: 'manual', producers: null, maximum: 5, growth: 0, pricing: 'standard', posture: 'standard', utilization: 1 }, handed: {}, outside: false, team: { producers: 1 } } as unknown as View<typeof draftPolicy>, { utilization: two });
    expect(signed(service.problems, service.policy.utilization)).toEqual(as(two));
    const house = { mode: 'manual', margin: 2, review: true } as unknown as View<typeof insurer.draftTerms>, own = insurer.draftTerms(house, {} as never, { utilization: two, share: '40.25', own: '10.05', other: '0.15' });
    expect(signed(own.problems, own.policy.writing?.utilization, own.policy.invest?.share, own.policy.invest?.own, own.policy.invest?.other)).toEqual(as(two, '40.25', '10.05', '0.15'));
    const closing = title.draftClosing({ policy: { mode: 'manual', share: 1, closers: 1, review: true, price: 'filed' }, handed: {}, most: 3, partner: false } as unknown as View<typeof title.draftClosing>, { share: two });
    expect(signed(closing.problems, closing.policy.share)).toEqual(as(two));
    const mortgage = lending.draftMortgage({ policy: { hedge: 1 } } as unknown as View<typeof lending.draftMortgage>, { hedge: two }), servicing = lending.draftServicing({ policy: { utilization: 1 } } as unknown as View<typeof lending.draftServicing>, { utilization: two });
    expect(signed(mortgage.problems, mortgage.policy.hedge)).toEqual(as(two));
    expect(signed(servicing.problems, servicing.policy.utilization)).toEqual(as(two));
    const sba = lending.draftGuaranteed({ policy: { share: 1, fee: 0.01, utilization: 1 }, leastFee: 0.01, mostFee: 0.015 } as unknown as View<typeof lending.draftGuaranteed>, { share: two, fee: '1.25', utilization: '80.05' });
    expect(signed(sba.problems, sba.policy.share, sba.policy.fee, sba.policy.utilization)).toEqual(as(two, '1.25', '80.05'));
    const swap = swaps.planTerms({ mode: 'manual', fee: swaps.FEES.most, utilization: 1, review: true, override: false }, { fee: asPercent(swaps.FEES.least), utilization: two });
    expect(signed(swap.problems, swap.policy.fee, swap.policy.utilization)).toEqual(as(asPercent(swaps.FEES.least), two));
    const pool = pools.planPoolTerms({ mode: 'manual', utilization: 1, review: true, override: false }, { utilization: two }), lease = pools.planLeaseTerms({ utilization: 1, review: true, modify: false }, { utilization: two });
    expect([pool.problem, lease.problem, asPercent(pool.policy.utilization), asPercent(lease.policy.utilization)]).toEqual([null, null, two, two]);
    const led = syndications.planTerms({ mode: 'manual', lead: true, hold: 1, fee: syndications.FEES.most }, { hold: '97.55' }), rule = syndications.planRule({ amount: 1, grade: 1, diligence: 'none', concentration: 1 }, { amount: two, concentration: '10.05' });
    expect(signed(led.problems, led.policy.hold)).toEqual(as('97.55'));
    expect(signed(rule.problems, rule.rule.amount, rule.rule.concentration)).toEqual(as(two, '10.05'));
    // And its own sentence says the same.
    expect(syndications.ruleText(rule.rule)).toMatch(/^Up to 52\.55% .* 10\.05% of capital in all\.$/);
    const desk = markets.draftTerms({ policy: { mode: 'manual', commitment: 0, inventory: 0, spread: 0.01, utilization: 1, review: true }, handed: {}, banking: false } as unknown as View<typeof markets.draftTerms>, { spread: '1.25', utilization: two });
    expect(signed(desk.problems, desk.policy.spread, desk.policy.utilization)).toEqual(as('1.25', two));
    const local = community.draftTerms({ policy: { mode: 'manual', total: 0, each: 0, spread: 0, loans: true, deposits: true, review: true }, handed: {} } as unknown as View<typeof community.draftTerms>, { spread: '-1.25' });
    expect(signed(local.problems, local.policy.spread)).toEqual(as('-1.25'));
    const cash = treasury.draftTerms({ middle: 0, adoption: 0, concession: 0, fraction: 0, spread: 0, sweep: 'repo' } as unknown as View<typeof treasury.draftTerms>, { middle: two, fraction: '80.05', spread: '1.25' });
    expect([cash.problems, treasury.typed(cash.terms.middle), treasury.typed(cash.terms.fraction), treasury.typed(cash.terms.spread)]).toEqual([{}, two, '80.05', '1.25']);
  });
  it('are read back at the launch with the decimals they were typed with', () => {
    const field = { kind: 'percent', min: 0, max: 1, path: 'x' } as unknown as Parameters<typeof readTerm>[0], now = { period: 0, year: 2026, monthOfYear: 7 }, read = (text: string) => { const term = readTerm(field, text, 0); return 'value' in term ? [typed(field, term.value, 0), readable(field, term.value, now)] : null; };
    expect(['9.45', '60', '12.5'].map(read)).toEqual([['9.45', '9.45%'], ['60', '60%'], ['12.5', '12.5%']]);
  });
});

it('the change list tells a share of two decimals as it was given', () => {
  const line = (from: number, to: number) => { const { from: was, to: is } = changeLine({ control: 'capitalTarget.leverage', kind: 'setting', mode: 'manual', unit: 'share', from, to } as unknown as Parameters<typeof changeLine>[0], (id) => id, () => ''); return [was, is]; };
  expect(line(bankConfig.capital.targets.default.leverage, 0.0945)).toEqual(['9.0%', '9.45%']);
  expect(line(0.12, 0.125)).toEqual(['12.0%', '12.5%']);
});

it('the change list has a line for shares of a securities rule that move by less than a percent', async () => {
  const engine = createEngine(bankConfig, { checkInvariants: true, assets: await marketAssets(false) }), game = engine.newGame({ seed: 'MIX', bankName: 'Orchard Valley Community Bank', homeState: 'CA', countyDeposits: 2e9, commonStock: money.fromDollars(10e6), surplus: money.fromDollars(30e6), preOpeningCosts: money.fromDollars(1.5e6) }), [first, second] = ['ust_note', 'agency_mbs_30'];
  const lines = (share: number) => {
    expect(engine.submitDecisions(game, { modes: { securities: 'policy' }, securitiesPolicy: { mix: { [first]: share, [second]: 1 - share } } }).ok).toBe(true);
    engine.advanceMonth(game);
    return game.changes.filter(({ control }) => control === 'autoInvest.class').map((one) => { const { from, to } = changeLine(one, (id) => id, () => ''); return [from, to]; });
  };
  lines(0.4525);
  expect(lines(0.454)).toEqual([[`${first} 45.25%; ${second} 54.75%`, `${first} 45.4%; ${second} 54.6%`]]);
  expect(lines(0.454)).toEqual([]);
});
