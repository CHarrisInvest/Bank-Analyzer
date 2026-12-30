/**
 * Capital in full (10_capital_and_regulation.md §2-§4), worked by hand: risk weights for loans
 * past due, for unused commitments and for what hedges might come to be worth; the conservation
 * buffer and what it lets a bank pay out; the community bank leverage ratio's tests and its grace;
 * the bank's own targets; and the other banks' capital, measured from their balance sheets and
 * what they filed, with their dividends held to the buffer.
 */
import { placements } from '../src/industry/placement';
import { bankConfig, cohortsConfig, creditConfig, industryConfig, loanProducts, macroModelConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueIncomeTax,
  applyDepositFlows,
  beginDepositMonth,
  beginLoanMonth,
  buildCatalog,
  buildIndustryModel,
  capitalize,
  capitalRoom,
  checkBank,
  closePeriod,
  conservationBuffer,
  createEngine,
  createIndustryCapital,
  createIndustryMonth,
  forecastView,
  createIndustryState,
  createPlayerBank,
  derivativeAddOn,
  industryCreditParts,
  LATE,
  LATE_SLOTS,
  loanParams,
  marketRatesFromMacro,
  maxPayoutShare,
  measureCapital,
  money,
  NO_CYCLE,
  originateLoans,
  post,
  credit,
  debit,
  provideForLoans,
  RESULT_AT,
  RESULT_LINES,
  RESULT_MONTHS,
  targetsMissed,
  type IndustryModel,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';
import { FIXTURE_BANKS, industryFixture, type FixtureBank } from './industry-fixture';

const catalog = buildCatalog(bankConfig);
const { chart, roles } = catalog;
const capital = bankConfig.capital;
const $ = money.fromDollars;
const M = 1e6;
const rates: MarketRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const product = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const check = (bank: PlayerBank) => expect(checkBank(catalog, bank)).toEqual([]);

/** A bank of $30M of capital ($1.5M spent before opening) that took in `depositsDollars` and lent the loans named, each to the middle tier, in its first month. */
function lent(depositsDollars: number, loans: Readonly<Record<string, number>>, lossDollars = 0): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  const inflow = new Float64Array(catalog.deposits.length);
  inflow[0] = $(depositsDollars);
  const none = new Float64Array(catalog.deposits.length);
  beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, none);
  applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, none);
  const volume = new Float64Array(catalog.loans.length * catalog.tiers);
  for (const [id, dollars] of Object.entries(loans)) volume[product(id) * catalog.tiers + 2] = $(dollars);
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
  originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(0.07), new Float64Array(volume.length));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  if (lossDollars > 0) post(chart, bank.ledger, { period: 0, phase: 'opex', source: 'test.loss', lines: [debit('8390', $(lossDollars)), credit(roles.cash, $(lossDollars))] });
  accrueIncomeTax(catalog, bank, 0, { quarterEnd: false, yearEnd: false });
  closePeriod(chart, bank.ledger);
  return bank;
}

/** The first cell of a product's loans to the middle tier, where `lent` puts them. */
const cellOf = (bank: PlayerBank, id: string) => (product(id) * bank.loans.grid.tiers + 2) * bank.loans.grid.buckets;

describe('risk weights in full', () => {
  it('weighs loans 90 days past due at 150%, and home loans at 100%', () => {
    const bank = lent(200_000_000, { ci_term: 80_000_000, res_1st_fixed30: 80_000_000 });
    const { late } = bank.loans.grid;
    if (!late) throw new Error('the bank keeps no stages of lateness');
    // $10M of the business loans 90 days late; $4M of the mortgages written down and not accruing.
    late[cellOf(bank, 'ci_term') * LATE_SLOTS + LATE.days90] = $(10_000_000);
    late[cellOf(bank, 'res_1st_fixed30') * LATE_SLOTS + LATE.liquidation] = $(4_000_000);
    const position = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    const item = (id: string) => position.items.find((entry) => entry.id === id);
    // Carried net of the fees not yet earned (0.5% on the business loans, 0.75% on the mortgages), less what is past due.
    expect(item('loan:ci_term')).toEqual({ id: 'loan:ci_term', exposure: $(79_600_000 - 10_000_000), weight: 1 });
    expect(item('pastDue:ci_term')).toEqual({ id: 'pastDue:ci_term', exposure: $(10_000_000), weight: 1.5 });
    expect(item('loan:res_1st_fixed30')).toEqual({ id: 'loan:res_1st_fixed30', exposure: $(79_400_000 - 4_000_000), weight: 0.5 });
    expect(item('pastDue:res_1st_fixed30')).toEqual({ id: 'pastDue:res_1st_fixed30', exposure: $(4_000_000), weight: 1 });
    // 69.6 + 15 + 37.7 + 4: the $119.3M of the loans paying, and $7M more for what is behind.
    expect(position.riskWeightedAssets).toBe($(126_300_000));
    check(bank);
  });

  it('keeps a guaranteed part at the guarantor’s weight when the loan is past due', () => {
    const sba = product('sba_7a');
    const guarantee = loanProducts[sba]?.guarantee;
    if (!guarantee) throw new Error('the SBA 7(a) loan carries no guarantee');
    expect(catalog.loanPastDueWeight[sba]).toBeCloseTo(guarantee.share * guarantee.riskWeight + (1 - guarantee.share) * 1.5, 12);
    // Land and development lending weighs 150% already, and no more past due.
    expect(catalog.loanPastDueWeight[product('land_development')]).toBe(1.5);
    expect(catalog.loanPastDueWeight[product('heloc')]).toBe(1);
  });

  it('counts unused commitments at their conversion factors off the balance sheet', () => {
    const bank = lent(200_000_000, { ci_line: 20_000_000, credit_card_consumer: 5_000_000 });
    const { used, balance } = bank.loans.grid;
    if (!used) throw new Error('the bank keeps no record of what is drawn');
    // Half of each line drawn: as much again could be drawn.
    for (const id of ['ci_line', 'credit_card_consumer']) used[cellOf(bank, id)] = 0.5;
    expect(balance[cellOf(bank, 'ci_line')]).toBe($(20_000_000));
    const position = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    // A line to a business is written for a year: 20% of what may be drawn. A card can be cancelled at any time: nothing.
    expect(position.items.find((entry) => entry.id === 'commitment:ci_line')).toEqual({ id: 'commitment:ci_line', exposure: $(4_000_000), weight: 1, offBalance: true });
    expect(position.items.find((entry) => entry.id === 'commitment:credit_card_consumer')).toBeUndefined();
    // The framework's test reads every unused commitment, the card's too.
    expect(position.offBalanceSheet).toBe($(25_000_000));
    check(bank);
  });

  it('adds what a hedge might come to be worth, by the months it has left', () => {
    expect(derivativeAddOn(capital, 6)).toBe(0);
    expect(derivativeAddOn(capital, 12)).toBe(0);
    expect(derivativeAddOn(capital, 13)).toBe(0.005);
    expect(derivativeAddOn(capital, 60)).toBe(0.005);
    expect(derivativeAddOn(capital, 120)).toBe(0.015);
    const bank = lent(200_000_000, { ci_term: 80_000_000 });
    const swap = { instrument: 'payFixedSwap' as const, notional: $(10_000_000), rate: 0.04, termMonths: 36, left: 36, opened: 0, premium: 0, premiumLeft: 0, value: 0, settled: 0, designated: 1, outside: 0 };
    bank.hedges.held.push({ id: 1, ...swap }, { id: 2, ...swap, notional: $(20_000_000), termMonths: 120, left: 120 });
    const position = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    // $50K on the first and $300K on the second, at the 20% of a claim on a dealer bank.
    expect(position.items.find((entry) => entry.id === 'hedgeAddOn')).toEqual({ id: 'hedgeAddOn', exposure: $(350_000), weight: 0.2, offBalance: true });
  });
});

describe('the conservation buffer', () => {
  it('is the least of the three ratios over their minimums', () => {
    // 8% − 4.5%, 9% − 6%, 10% − 8%.
    expect(conservationBuffer(capital, { cet1: 0.08, tier1: 0.09, total: 0.1 })).toBeCloseTo(0.02, 12);
    expect(conservationBuffer(capital, { cet1: 0.06, tier1: 0.06, total: 0.12 })).toBeCloseTo(0, 12);
  });

  it('limits what may be paid out, band by band', () => {
    expect(maxPayoutShare(capital, null)).toBe(1);
    expect(maxPayoutShare(capital, 0.03)).toBe(1);
    // Exactly 2.5% is not over it.
    expect(maxPayoutShare(capital, 0.025)).toBe(0.6);
    expect(maxPayoutShare(capital, 0.02)).toBe(0.6);
    expect(maxPayoutShare(capital, 0.015)).toBe(0.4);
    expect(maxPayoutShare(capital, 0.01)).toBe(0.2);
    expect(maxPayoutShare(capital, 0.00625)).toBe(0);
    expect(maxPayoutShare(capital, -0.01)).toBe(0);
  });

  it('is measured on the bank and tightens as its capital falls', () => {
    let last = 1;
    for (const loss of [0, 4_000_000, 8_000_000, 12_000_000]) {
      const position = measureCapital(catalog, lent(400_000_000, { ci_term: 150_000_000, res_1st_fixed30: 150_000_000 }, loss), 0, { monthsIntoQuarter: 1, monthsOpen: 40 });
      expect(position.buffer).toBeCloseTo(Math.min(position.cet1Ratio - 0.045, position.tier1Ratio - 0.06, position.totalRatio - 0.08), 12);
      expect(position.maxPayoutShare).toBe(maxPayoutShare(capital, position.buffer));
      expect(position.maxPayoutShare).toBeLessThanOrEqual(last);
      last = position.maxPayoutShare;
    }
    expect(last).toBeLessThan(1);
  });
});

describe('the community bank leverage ratio', () => {
  /** Two more month ends, so the next measure closes a quarter. */
  const atQuarterEnd = (bank: PlayerBank) => {
    closePeriod(chart, bank.ledger);
    closePeriod(chart, bank.ledger);
    return bank;
  };
  const quarterEnd = (bank: PlayerBank) => measureCapital(catalog, bank, 2, { monthsIntoQuarter: 3, monthsOpen: 40 });

  it('deems a qualifying bank well capitalized, whatever its risk-based ratios, and holds it to no buffer', () => {
    // Mostly land and development loans at 150%: leverage over 8%, a total ratio under the 10% of well capitalized.
    const bank = atQuarterEnd(lent(220_000_000, { land_development: 215_000_000 }));
    const plain = quarterEnd(bank);
    expect(plain.leverageRatio).toBeGreaterThan(0.08);
    expect(plain.totalRatio).toBeLessThan(0.1);
    expect(plain.category).not.toBe('wellCapitalized');
    expect(plain.buffer).not.toBeNull();
    bank.cblrElected = true;
    const elected = quarterEnd(bank);
    expect(elected.cblr).toBe('qualifying');
    expect(elected.category).toBe('wellCapitalized');
    expect(elected.wellCapitalized).toBe(true);
    expect(elected.buffer).toBeNull();
    expect(elected.maxPayoutShare).toBe(1);
  });

  it('gives grace to a bank with more than a quarter of its assets in unused commitments', () => {
    const bank = atQuarterEnd(lent(200_000_000, { ci_line: 40_000_000 }));
    const { used } = bank.loans.grid;
    if (!used) throw new Error('the bank keeps no record of what is drawn');
    // 2026-12-29, the owner's decision 9.R.1: grace is for a bank that met the tests and slipped. All of it drawn, it meets them.
    used[cellOf(bank, 'ci_line')] = 1;
    bank.cblrElected = true;
    expect(quarterEnd(bank).cblr).toBe('qualifying');
    // A fifth drawn: four times as much again may be drawn, $160M against about $230M of assets.
    used[cellOf(bank, 'ci_line')] = 0.2;
    const position = quarterEnd(bank);
    expect(position.leverageRatio).toBeGreaterThan(0.08);
    expect(position.offBalanceSheet).toBe($(160_000_000));
    expect(position.cblr).toBe('grace');
    // The quarter counts: one in a row, and one in the window.
    expect(bank.cblrGraceQuartersUsed).toBe(1);
    expect(bank.cblrGraceHistory).toBe(1);
  });

  it('allows no more than eight quarters of grace in any twenty', () => {
    // About 7.6%: inside the grace range.
    const bank = atQuarterEnd(lent(320_000_000, { ci_term: 125_000_000, res_1st_fixed30: 125_000_000 }));
    // The framework held it at the close before (2026-12-29, the owner's decision 9.R.1).
    bank.capital = { ...quarterEnd(bank), cblr: 'qualifying' };
    bank.cblrElected = true;
    // Seven quarters of grace in the window, none of them the last: grace again.
    bank.cblrGraceHistory = 0b1111111_0000;
    expect(quarterEnd(bank).cblr).toBe('grace');
    expect(bank.cblrGraceHistory).toBe(0b1111111_00001);
    expect(bank.cblrGraceQuartersUsed).toBe(1);
    // Now eight in the window: out, though only one was in a row.
    expect(quarterEnd(bank).cblr).toBe('notQualifying');
    // Seven, the oldest of them at the window's far end: grace again.
    bank.cblrGraceHistory = 0b1111111_0000_0000_0000_0;
    bank.cblrGraceQuartersUsed = 0;
    bank.capital = { ...quarterEnd(bank), cblr: 'qualifying' };
    bank.cblrGraceHistory = 0b1111111_0000_0000_0000_0;
    expect(quarterEnd(bank).cblr).toBe('grace');
    check(bank);
  });
});

describe('the bank’s own targets', () => {
  it('measures how far the bank could grow before each binds', () => {
    const bank = lent(200_000_000, { ci_term: 80_000_000, res_1st_fixed30: 80_000_000 });
    const position = measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    const targets = { leverage: 0.09, cet1: 0.105, total: 0.12 };
    const room = capitalRoom(position, targets);
    expect(room.byTarget.leverage).toBe(Math.round(position.tier1 / 0.09 - position.leverageAssets));
    expect(room.byTarget.cet1).toBe(Math.round(position.cet1 / 0.105 - position.riskWeightedAssets));
    expect(room.byTarget.total).toBe(Math.round(position.totalCapital / 0.12 - position.riskWeightedAssets));
    // Here the leverage target binds first: risk-weighted room turns into more assets than the leverage room allows.
    expect(room.assets).toBe(room.byTarget.leverage);
    expect(targetsMissed(position, targets)).toEqual([]);
    expect(targetsMissed(position, { ...targets, leverage: 0.2 })).toEqual(['leverage']);
  });
});

describe('the other banks’ capital', () => {
  const WIDTHS = cohortsConfig.aiSeasoningBucketMonths;
  const build = (banks: readonly FixtureBank[]): IndustryModel => buildIndustryModel(industryConfig, tiersConfig, WIDTHS, industryFixture({ banks }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
  const alder = FIXTURE_BANKS[0] as FixtureBank;
  // Alder's balance sheet, with what it filed: $50M of common equity tier 1 and tier 1, $58M of total capital on $500M of risk-weighted assets.
  const filed = { ...alder, values: { ...alder.values, capCet1: 50 * M, capTier1: 50 * M, capTotal: 58 * M, capRiskWeightedAssets: 500 * M } };
  // The same balance sheet on the leverage framework, which files no risk-weighted assets.
  const framework = { ...alder, name: 'Framework Bank', values: { ...alder.values, capCet1: 60 * M, capTier1: 60 * M, capCommunityBankLeverage: 1 } };
  const branch = FIXTURE_BANKS[3] as FixtureBank;
  const model = build([filed, framework, branch]);
  const regulatory = createIndustryCapital(model, capital);
  it('markets a constrained balance-sheet raise for a quarter and never rescues insolvency',()=>{
    const state=createIndustryState(model,rates);
    const reduce=(line:number,x:number)=>{state.sheet[line]=Number(state.sheet[line])-x;};
    reduce(model.sheet.retainedEarnings,12*M);
    reduce(model.sheet.cash,12*M);
    const prior=regulatory.measure(state,0);
    placements(model,state,regulatory,12,0);
    const filed = structuredClone(state.placements);
    placements(model,state,regulatory,12,0);
    expect(state.placements).toEqual(filed);
    expect(state.placements?.[0]?.closed).toBeNull();
    expect(regulatory.measure(state,0)).toEqual(prior);
    const stress=structuredClone(state);
    placements(model,stress,regulatory,15,2);
    expect(stress.placements?.[0]?.gross).toBe(0);
    placements(model,state,regulatory,15,0);
    const issue=state.placements?.[0];
    expect(issue?.gross).toBeGreaterThan(0);
    expect(issue?.gross).toBeLessThan(Number(issue?.requested));
    const after=regulatory.measure(state,0);
    expect(after.cet1-prior.cet1).toBe(Number(issue?.gross)-Number(issue?.fee));
    expect(after.totalAssets-prior.totalAssets).toBe(after.cet1-prior.cet1);
    placements(model,state,regulatory,15,0);
    expect(regulatory.measure(state,0)).toEqual(after);
  });
  it('retains the large-bank AOCI vulnerability through marketing',()=>{
    const rules={...capital,otherBanks:{...capital.otherBanks,accumulatedOciFromAssets:1}};
    const reg=createIndustryCapital(model,rules);
    const s=createIndustryState(model,rates);
    const prior=reg.measure(s,0);
    s.securitiesGain[0]=Number(s.securitiesGain[0])-30*M;
    expect(reg.measure(s,0).cet1).toBeLessThan(prior.cet1);
    placements(model,s,reg,12,0);
    expect(s.placements?.[0]?.bank).toBe(0);
    s.securitiesGain[0]=Number(s.securitiesGain[0])-100*M;
    placements(model,s,reg,15,0);
    expect(s.placements?.[0]?.gross).toBe(0);
    expect(reg.measure(s,0).category).toBe('criticallyUndercapitalized');
  });
  const retained = model.sheet.retainedEarnings;
  const L = model.sheet.count;

  it('starts at what each bank filed', () => {
    const state = createIndustryState(model, rates);
    const bank = regulatory.measure(state, 0);
    expect(bank.riskWeightedAssets).toBeCloseTo(500 * M, 3);
    expect(bank.cet1).toBeCloseTo(50 * M, 3);
    // Tier 2 is the $8M filed: $6.25M of it the allowance up to 1.25% of risk-weighted assets, the rest held as it was.
    expect(bank.totalCapital).toBeCloseTo(58 * M, 3);
    expect(bank.cet1Ratio).toBeCloseTo(0.1, 9);
    expect(bank.totalRatio).toBeCloseTo(0.116, 9);
    expect(bank.leverageRatio).toBeCloseTo(50 / 800, 9);
    expect(bank.category).toBe('wellCapitalized');
    // min(10% − 4.5%, 10% − 6%, 11.6% − 8%).
    expect(bank.buffer).toBeCloseTo(0.036, 9);
    expect(bank.maxPayoutShare).toBe(1);
  });

  it('weighs a bank on the leverage framework as its peers, and deems it well capitalized', () => {
    const state = createIndustryState(model, rates);
    const bank = regulatory.measure(state, 1);
    // The same balance sheet, at the peer group's own ratio to the weights: Alder's.
    expect(bank.riskWeightedAssets).toBeCloseTo(500 * M, 3);
    expect(bank.framework).toBe(true);
    expect(bank.category).toBe('wellCapitalized');
    expect(bank.buffer).toBeNull();
    expect(regulatory.measure(state, 2)).toMatchObject({ reported: false, category: 'wellCapitalized', maxPayoutShare: 1 });
  });

  it('moves with retained earnings, down the categories', () => {
    const state = createIndustryState(model, rates);
    state.sheet[retained] = (state.sheet[retained] as number) - 25 * M;
    const bank = regulatory.measure(state, 0);
    expect(bank.cet1).toBeCloseTo(25 * M, 3);
    expect(bank.cet1Ratio).toBeCloseTo(0.05, 9);
    // Common equity tier 1 of 5% passes 4.5%, but tier 1 of 5% is under 6%.
    expect(bank.category).toBe('undercapitalized');
    expect(bank.maxPayoutShare).toBe(0);
    // A loss that takes the framework bank's leverage from 7.5% to 7% or under takes it off the framework.
    state.sheet[L + retained] = (state.sheet[L + retained] as number) - 5 * M;
    const slipped = regulatory.measure(state, 1);
    expect(slipped.leverageRatio).toBeLessThan(0.07);
    expect(slipped.framework).toBe(false);
  });

  it('holds a quarter’s dividends to what the buffer allows', () => {
    const state = createIndustryState(model, rates);
    // Tier 1 of $36.5M: 7.3% of risk-weighted assets, 8.9% in all; the buffer about 0.9%, so a fifth of earnings may be paid.
    state.sheet[retained] = (state.sheet[retained] as number) - 13.5 * M;
    expect(regulatory.measure(state, 0).maxPayoutShare).toBe(0.2);
    const month = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital, loans: bankConfig.loanProducts });
    // Decided as in a replay of the banks' past: in a game its capital plan holds it further (leverage of 4.6% against its 6.25%), below.
    month.decide(state, rates, undefined, null, false);
    month.resolve(state, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: true });
    const R = RESULT_LINES.length;
    const slot = (state.resultsAt + RESULT_MONTHS - 1) % RESULT_MONTHS;
    let quarter = 0;
    for (let back = 0; back < 3; back++) quarter += state.results[(((slot - back + RESULT_MONTHS) % RESULT_MONTHS) * model.count + 0) * R + RESULT_AT.netIncome] as number;
    const dividends = state.results[(slot * model.count + 0) * R + RESULT_AT.dividends] as number;
    expect(quarter).toBeGreaterThan(0);
    // Alder pays out 40% of its earnings when nothing holds it.
    expect(dividends / quarter).toBeCloseTo(0.2, 5);
  });

  describe('each bank’s capital plan', () => {
    const parts = { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital, loans: bankConfig.loanProducts };
    const R = RESULT_LINES.length;
    /** Plays a quarter's last month on a fresh state with `cut` of Alder's retained earnings taken away; returns what Alder paid out of the quarter's earnings and its paces after deciding. */
    const quarterOf = (on: IndustryModel, cut: number, replay = false) => {
      const state = createIndustryState(on, rates);
      state.sheet[retained] = (state.sheet[retained] as number) - cut;
      const month = createIndustryMonth(on, parts);
      month.decide(state, rates, undefined, null, !replay);
      const paces = { loans: state.loanGrowth[0] as number, deposits: state.depositGrowth[0] as number };
      month.resolve(state, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: true });
      const slot = (state.resultsAt + RESULT_MONTHS - 1) % RESULT_MONTHS;
      let quarter = 0;
      for (let back = 0; back < 3; back++) quarter += state.results[(((slot - back + RESULT_MONTHS) % RESULT_MONTHS) * on.count + 0) * R + RESULT_AT.netIncome] as number;
      expect(quarter).toBeGreaterThan(0);
      return { payout: (state.results[(slot * on.count + 0) * R + RESULT_AT.dividends] as number) / quarter, ...paces };
    };
    const withTarget = (lowest: number, highest: number): IndustryModel => {
      const config = { ...industryConfig, behavior: { ...industryConfig.behavior, capital: { ...industryConfig.behavior.capital, target: { lowest, highest } } } };
      return buildIndustryModel(config, tiersConfig, WIDTHS, industryFixture({ banks: [filed, framework, branch] }), industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), true);
    };

    it('takes the leverage each bank filed as its target', () => {
      // Alder: $50M of tier 1 on $800M of assets.
      expect(regulatory.filedLeverage[0]).toBeCloseTo(50 / 800, 12);
      expect(regulatory.filedLeverage[2]).toBe(0);
    });

    it('pays out as filed at its target, and less in proportion under it, nothing half a point under', () => {
      expect(industryConfig.behavior.capital.payoutHeldOver).toBe(0.005);
      expect(quarterOf(model, 0).payout).toBeCloseTo(0.4, 5);
      // $48M on $800M: 6.0%, a quarter of a point under its 6.25%, so half its 40%; the buffer (3.2% over its minimums) holds nothing.
      expect(regulatory.measure(createIndustryState(model, rates), 0).maxPayoutShare).toBe(1);
      expect(quarterOf(model, 2 * M).payout).toBeCloseTo(0.2, 5);
      expect(quarterOf(model, 4 * M).payout).toBeCloseTo(0, 9);
    });

    it('holds its growth further under, to none a point under', () => {
      const free = quarterOf(model, 6 * M, true);
      // $44M on $800M: 5.5%, three quarters of a point under: half of the way from its pace to none.
      const held = quarterOf(model, 6 * M);
      expect(held.payout).toBeCloseTo(0, 9);
      expect(free.loans).toBeGreaterThan(0);
      expect(held.loans).toBeCloseTo(free.loans * 0.5, 6);
      expect(held.deposits).toBeCloseTo(free.deposits * 0.5, 6);
      // A point under: no growth at all.
      const stopped = quarterOf(model, 8 * M);
      expect(stopped.loans).toBeCloseTo(0, 9);
      expect(stopped.deposits).toBeCloseTo(0, 9);
    });

    it('leaves a replay of the banks’ past paying and growing as filed', () => {
      const replay = quarterOf(model, 8 * M, true);
      expect(replay.payout).toBeCloseTo(0.4, 5);
      expect(replay.loans).toBeCloseTo(0.06 + (industryConfig.behavior.growth.longRun - 0.06) / 12, 6);
    });

    it('holds the target within its bounds: a bank filed over the highest lets its capital fall to it, one under the lowest is held to it', () => {
      // A highest of 6%: Alder at 6.125% is over its target.
      expect(quarterOf(withTarget(0.05, 0.06), 1 * M).payout).toBeCloseTo(0.4, 5);
      // A lowest of 6.5%: Alder as filed stands a quarter of a point under.
      expect(quarterOf(withTarget(0.065, 0.1), 0).payout).toBeCloseTo(0.2, 5);
    });
  });
});

describe('capital in a game', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const setup: NewGameSetup = { seed: 'CAPITAL-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };

  it('keeps the bank\u2019s own targets as a setting, in range and in the change list', () => {
    const state = engine.newGame(setup);
    expect(state.settings.capitalTargets).toEqual(capital.targets.default);
    expect(engine.submitDecisions(state, { capitalTargets: { leverage: 0.5 } }).issues).toEqual([{ control: 'capitalTargets.leverage', code: 'outOfRange', min: capital.targets.lowest, max: capital.targets.highest }]);
    expect(engine.submitDecisions(state, { capitalTargets: { cet1: 0.12 } }).ok).toBe(true);
    engine.advanceMonth(state);
    expect(engine.submitDecisions(state, { capitalTargets: { total: 0.14 } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(turn.changes).toContainEqual(expect.objectContaining({ area: 'corporate', control: 'capitalTarget.total', from: 0.12, to: 0.14, unit: 'share' }));
  });

  it('tells the player once when capital falls under a target, and the forecast says from when', () => {
    // A tenth of the usual capital, so that the bank's leverage comes under the highest target a few months in.
    const state = engine.newGame({ ...setup, commonStock: $(300_000), surplus: $(2_700_000), preOpeningCosts: $(150_000) });
    for (let month = 0; month < 24 && !((state.bank.capital?.leverageRatio ?? 1) < capital.targets.highest - 0.01); month++) engine.advanceMonth(state);
    const leverage = state.bank.capital?.leverageRatio ?? 1;
    expect(leverage).toBeLessThan(capital.targets.highest - 0.01);
    // A target a little over where the bank stands.
    expect(engine.submitDecisions(state, { capitalTargets: { leverage: leverage + 0.01 } }).ok).toBe(true);
    const first = engine.advanceMonth(state);
    expect(first.alerts.filter((alert) => alert.kind === 'capitalBelowTarget')).toHaveLength(1);
    expect(engine.advanceMonth(state).alerts.filter((alert) => alert.kind === 'capitalBelowTarget')).toHaveLength(0);
    const view = forecastView(engine.catalog, engine.calendar, state, engine.forecast(state, { months: 6 }));
    const gate = view.capitalTargets.find((entry) => entry.id === 'leverage');
    expect(gate?.missedFrom).not.toBeNull();
    expect(view.months[0]?.cet1Ratio).toBeGreaterThan(0);
    const capitalNow = engine.capital(state);
    expect(capitalNow.targets.missed).toContain('leverage');
    expect(capitalNow.ratios.map((entry) => entry.id)).toEqual(['cet1', 'tier1', 'total', 'leverage']);
    expect(capitalNow.riskWeighted.total).toBeCloseTo(capitalNow.riskWeighted.onBalance + capitalNow.riskWeighted.offBalance, 6);
  });
});
