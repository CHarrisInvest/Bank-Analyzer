import { feesConfig } from '@denovo/config';
import { fundingCalls, fundingReason, type ChangeEntry, type ChangeReason, type FundingSignals } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { changeLine, rateRuleReason } from '../src/labels';

/** Why a rule made a change, and what it changed, are told by figures that say what the sentence says of them (piece 3, review of round 1). */
type Code = ChangeReason['code'];
const why = (code: Code, more: Omit<ChangeReason, 'code'> = {}) => changeLine({ month: 3, area: 'fees', mode: 'policy', kind: 'setting', control: 'fee.x', from: 1, to: 2, unit: 'level', reason: { code, ...more } }, (id) => id, () => '').why;
const told = (entry: Partial<ChangeEntry>) => { const { from, to } = changeLine({ month: 3, area: 'rateRisk', mode: 'manual', kind: 'setting', control: 'x', to: 0, unit: 'text', ...entry }, (id) => id, () => ''); return [from, to]; };

describe('the reason for a change', () => {
  it('is told as before where its two figures differ as they are written, and with the decimals that tell them apart where they do not', () => {
    expect(why('satisfactionUnderFloor', { value: 52.3, limit: 55 })).toBe('Satisfaction stands at 52, under the floor of 55: fees are taken a preset lower.');
    expect(why('satisfactionUnderFloor', { value: 54.93, limit: 55 })).toBe('Satisfaction stands at 54.9, under the floor of 55: fees are taken a preset lower.');
    expect(why('satisfactionUnderFloor', { value: 54.97, limit: 55 })).toBe('Satisfaction stands at 54.97, under the floor of 55: fees are taken a preset lower.');
    expect(why('fundingAmple', { ratio: 0.5962, low: 0.6, high: 0.85 })).toBe('Loans are 59.6% of deposits and capital, below the band of 60% to 85%.');
    expect(why('fundingShort', { ratio: 0.8504, low: 0.6, high: 0.85 })).toBe('Loans are 85.04% of deposits and capital, above the band of 60% to 85%.');
    expect(why('fundingInBand', { ratio: 0.71, low: 0.6, high: 0.85 })).toBe('Loans are 71% of deposits and capital, inside the band of 60% to 85%: pricing is easing back.');
    expect(why('returnBelowFloor', { value: 0.0598, limit: 0.06 })).toBe('A new loan returned 5.98% a year on its capital, under the floor of 6%.');
    expect(why('outsideLiquidityLimit', { item: 'survivalDays', value: 89.8, limit: 90 })).toBe('The bank would last 89.8 days of its stress scenario, short of the 90 the board asks for.');
    // A program is under the standard at 99.7% of what is called for, and not at 100%.
    expect(why('programWeak', { value: 0.997, limit: 1 })).toMatch(/^The program stands at 99\.7% of .*, under the standard/);
    // A floor of its own decimals is written with them, and the figure is not rounded over it.
    expect(why('returnBelowFloor', { value: 0.0607, limit: 0.0609 })).toBe('A new loan returned 6.07% a year on its capital, under the floor of 6.09%.');
  });

  /** By code: which side of its limit the sentence says the figure is on, what it reads of it, and how many of the figure's units make one as it is written. */
  const SIDES: readonly (readonly [Code, -1 | 1, number, number, string?])[] = [
    ['returnBelowFloor', -1, 0.06, 100], ['mortgagesOverCap', 1, 0.1, 100], ['mortgagesUnderCap', -1, 0.1, 100], ['outsideLiquidityLimit', -1, 0.15, 100, 'liquidity'], ['outsideLiquidityLimit', 1, 0.25, 100, 'concentration'],
    ['outsideLiquidityLimit', -1, 90, 1, 'survivalDays'], ['hedgesOverBand', 1, 0.8, 100, 'fixedAssets'], ['hedgesUnderBand', -1, 0.2, 100, 'fixedAssets'], ['satisfactionUnderFloor', -1, 55, 1], ['satisfactionRestored', 1, 55, 1],
    ['paybackOverCeiling', 1, 24, 1], ['paybackUnderCeiling', -1, 24, 1], ['officeWorn', -1, 0.6, 100], ['loansFallingBehind', 1, 0.015, 100], ['loansFallingBehind', 1, 0.0125, 100], ['creditEased', 1, 0.03, 100], ['partnersOutgrowOversight', 1, 1, 100],
    ['marginalWorth', 1, 1.4837, 1], ['marginalWorth', -1, 1.4837, 1], ['inHouseBetter', 1, 0.95, 1],
  ];
  it('never shows two figures on another side of each other than they are, however near', () => {
    for (const [code, side, limit, scale, item] of SIDES)
      for (const part of [0.3, 0.05, 0.009, 0.004, 0.0009, 0.00004]) {
        const value = limit * (1 + side * part), says = why(code, { value, limit, ...(item ? { item } : {}) }) ?? '';
        const [figure = NaN, against = NaN] = [...says.replace('30 days', '').matchAll(/\d+(?:\.\d+)?/g)].map(([text]) => Number(text));
        expect.soft(Math.sign(figure - against), says).toBe(side);
        // To the last digit shown, each is the figure the rule turned on.
        expect.soft(Math.abs(figure - value * scale), says).toBeLessThanOrEqual(0.51 * 10 ** -(/^\d+\.(\d+)$/.exec(String(figure))?.[1]?.length ?? 0));
        expect.soft(Math.abs(against - limit * scale), says).toBeLessThan(0.051);
      }
    // A loss is told as what it takes off, in the change list and on the page of the hedges alike.
    const call = { item: 'netInterestIncome.200.down', value: -0.1004, limit: 0.1 };
    expect(why('rateRiskOutside', call)).toMatch(/ would take 10\.04% off .*, more than the 10% the board allows\.$/);
    expect(rateRuleReason({ why: 'hedgeWorksAgainst', ...call })).toMatch(/ would take 10\.04% off .*, more than the 10% the board allows, and this swap adds to it\.$/);
  });
  it('claims nothing its figures do not show', () => {
    // Presets under the player's own that are gone take fees back under the floor too; so does a level the player set, and a rule that buys everything from vendors.
    expect(why('satisfactionRestored', { value: 50, limit: 55 })).toBe('Fees are taken back toward your own.');
    expect(why('programRestored', { value: 0.8, limit: 1 })).toBe('The program is run as the rule starts it.');
    expect(why('vendorBetter', { value: 0.95, limit: 0.9 })).toBe('The rule has a vendor do it.');
    expect(why('vendorBetter', { value: 0.898, limit: 0.901 })).toBe('A vendor does it better than the bank would: 0.901 against 0.898.');
    expect(why('returnBelowFloor', { value: 0.07, limit: 0.06 })).toBeNull();
    // Customers who earn nothing never pay back: the engine gives no months, and none are told.
    expect(why('paybackOverCeiling', { limit: 24 })).toBe('Customers won at the margin do not pay back inside the ceiling of 24 months: less of the budget is spent.');
    expect([84, 90].map((value) => why('platformAged', { value, limit: 84 }))).toEqual(['The platform is 84 months old, the age the policy refreshes at (84).', 'The platform is 90 months old, past the 84 the policy refreshes at.']);
    expect(why('bankGrown', { value: 50_010_000_000, limit: 50_000_000_000 })).toBe('The bank’s assets, in dollars of its opening, have reached the $500M the house names for it.');
    expect(why('bankGrown', { value: 52_000_000_000, limit: 50_000_000_000 })).toBe('The bank’s assets, $520M in dollars of its opening, are past the $500M the house names for it.');
  });
  it('says of liquid assets over the limit what the certificates that come due would take from them, and of those under it where they stand', () => {
    const rule = { joinHomeLoanBank: true, useNetwork: true, bidForPublicFunds: false }, plan = { order: [{ step: 'brokered' as const, use: true }], brokeredMonths: 12, lot: 100_000 };
    const quiet: FundingSignals = { liquidityRatio: 0.6, liquidityFloor: 0.46, liquidShort: 0, liquidShortOnceDue: 0, survivalDays: 360, survivalLimit: 90, survivalShort: 0, concentration: 0.1, concentrationLimit: 0.25, borrowedOvernight: 0, member: true, lenderOpen: true, networkOpen: true, inNetwork: false, advanceRoom: 0, certificateRoom: 1e12, wholesaleRoom: 1e12 };
    /** What the change list says of the rule's own call, for a bank of $100M with these liquid assets and certificates due next month, in cents. */
    const line = (liquid: number, due: number, floor = 0.46) => {
      const assets = 10_000_000_000, short = (of: number, has: number) => Math.max(0, Math.ceil(floor * of - has));
      const signals = { ...quiet, liquidityFloor: floor, liquidityRatio: liquid / assets, liquidShort: short(assets, liquid), liquidShortOnceDue: short(assets - due, liquid - due) }, reason = fundingReason(fundingCalls(rule, signals, plan).why, signals);
      return reason && why(reason.code, reason);
    };
    const once = 'Liquid assets would fall under the 46% the board asks for once the brokered certificates that come due are paid.';
    // $46.3M of $100M; with $2M of certificates paid, $44.3M of $98M: 45.2%.
    expect(line(4_630_000_000, 200_000_000)).toBe(once);
    // A cent over the limit is over it, and stands at 46% as it is rounded; the limit itself is not under it.
    expect(line(4_600_000_001, 200_000_000)).toBe(once);
    expect(line(4_600_000_000, 200_000_000)).toBe(once);
    expect(line(5_300_000_000, 200_000_000, 0.5275)).toBe('Liquid assets would fall under the 52.75% the board asks for once the brokered certificates that come due are paid.');
    // Under it already, it is told as it stands, whatever comes due; and with room left once they are paid, the rule does nothing.
    expect(line(4_570_000_000, 200_000_000)).toBe('Liquid assets are 45.7% of assets, under the 46% the board asks for.');
    expect(line(4_599_000_000, 0)).toBe('Liquid assets are 45.99% of assets, under the 46% the board asks for.');
    expect(line(4_900_000_000, 200_000_000)).toBeNull();
    // The days and the depositors are acted on only where they stand outside.
    for (const signals of [{ ...quiet, survivalDays: 89, survivalShort: 1 }, { ...quiet, concentration: 0.2501 }]) {
      const reason = fundingReason(fundingCalls(rule, signals, plan).why, signals);
      expect(reason && why(reason.code, reason)).toMatch(/^The bank would last 89 days .*, short of the 90 |^25\.01% of deposits .*, over the 25% /);
    }
  });
  it('tells what was owed overnight in dollars: the engine reports it in cents', () => {
    expect(why('borrowedOvernight', { value: 200_000_000 })).toBe('The bank owed $2.00M overnight: a member of the Home Loan Bank has another lender to turn to.');
  });
});

describe('the figures of a line', () => {
  it('are written as their fields write them, with no tail of the arithmetic', () => {
    expect(told({ control: 'depositAssumption.lifeYears.consumerSavings', from: 20 / 3, to: 5 })).toEqual(['6.67 years', '5 years']);
    expect(told({ control: 'depositAssumption.lifeYears.consumerSavings', from: 6.125, to: 1 })).toEqual(['6.125 years', '1 year']);
    expect(told({ control: 'autoInvest.durationYears', from: '2.5', to: '1' })).toEqual(['2.5 years', '1 year']);
    expect(told({ control: 'liquidityLimit.survivalDays', from: 90, to: 91.25, unit: 'days' })).toEqual(['90 days', '91.25 days']);
  });
  it('name a preset of fees as its field does', () => {
    for (const { id, name } of feesConfig.presets) expect(told({ control: 'feeLevel.household', from: 'custom', to: id })).toEqual(['Set control by control', name]);
  });
});
