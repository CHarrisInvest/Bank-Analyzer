import { bankConfig, funnelConfig, prepaymentConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  accrueLoanInterest,
  advancePipeline,
  beginLoanMonth,
  benchmarkRate,
  buildCatalog,
  capitalize,
  checkBank,
  closePeriod,
  cohortCpr,
  cprOf,
  createClosings,
  createEngine,
  createLoanPlan,
  createPlayerBank,
  defaultLoanTerms,
  joinAsProduct,
  lastingSpeeds,
  loanParams,
  marketRatesFromMacro,
  money,
  originateLoans,
  penaltyRate,
  planLoans,
  prepaySpeeds,
  provideForLoans,
  refinancingHeld,
  runOffLoans,
  termEffects,
  type MarketRates,
  type NewGameSetup,
  type PlayerBank,
} from '../src/index';

const catalog = buildCatalog(bankConfig);
const $ = money.fromDollars;
const T = catalog.tiers;
const TIER = 2;
const ratesAt = (over: Partial<Record<'fedFundsEffective' | 'sofr' | 'primeRate' | 'treasury5y' | 'treasury3y', number>> = {}): MarketRates =>
  marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495, ...over });
const rates = ratesAt();
const at = (id: string) => {
  const i = catalog.loans.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no product ${id}`);
  return i;
};
const term = (id: string) => catalog.terms.findIndex((entry) => entry.id === id);
const option = (termId: string, optionId: string) => funnelConfig.terms[term(termId)]?.options.findIndex((entry) => entry.id === optionId) ?? -1;
const applies = (termId: string, product: string) => catalog.terms[term(termId)]?.applies[at(product)] === true;
/** The term sheet with the options named: product id, term id, option id. */
function chosen(...picks: readonly (readonly [string, string, string])[]): number[] {
  const terms = defaultLoanTerms(catalog, catalog.loans.length);
  for (const [product, termId, optionId] of picks) terms[at(product) * catalog.terms.length + term(termId)] = option(termId, optionId);
  return terms;
}
/** A month's plan in which each product is asked for $1 million, on the terms given. */
function planned(terms: number[], marketRates: MarketRates = rates) {
  const plan = createLoanPlan(catalog);
  planLoans(catalog, marketRates, { countyDeposits: 0, monthsOpen: 0 }, { pricingLevel: catalog.loans.map(() => 3), standardsLevel: catalog.loans.map(() => 3), terms }, plan, catalog.loans.map(() => $(1_000_000)));
  return plan;
}
const newBank = (): PlayerBank => {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  return bank;
};
/** A bank that made the month's plan into loans in month 0, every loan closing at once, and closed the month. */
function lent(terms: number[]): PlayerBank {
  const bank = newBank();
  const plan = planned(terms);
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
  originateLoans(catalog, bank.loans, bank.ledger, 0, plan.volume, plan.coupon, plan.spread, plan);
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  return bank;
}
const cell = (bank: PlayerBank, product: string, tier = TIER, bucket = 0) => (at(product) * T + tier) * bank.loans.grid.buckets + bucket;
const row = (product: string, tier = TIER) => at(product) * T + tier;

describe('the terms of the term sheet that change the loan itself (07 §3.3)', () => {
  it('gives each to the loans it can be written into', () => {
    // A repayment period: loans repaid by level payments that the bank itself makes; not a home loan, whose terms are products of their own, a line, or a partner's loan.
    for (const id of ['auto_direct', 'personal_installment', 'ci_term', 'cre_owner_occ', 'multifamily', 'farmland', 'municipal_loans', 'sba_7a']) expect(applies('repayment', id), id).toBe(true);
    for (const id of ['res_1st_fixed30', 'home_equity_closed', 'ci_line', 'heloc', 'construction_1to4', 'auto_indirect', 'participation_purchased_cre']) expect(applies('repayment', id), id).toBe(false);
    // A rate type: business loans that come at a fixed rate.
    for (const id of ['ci_term', 'cre_owner_occ', 'cre_nonowner_office', 'multifamily', 'farmland', 'municipal_loans']) expect(applies('rateType', id), id).toBe(true);
    for (const id of ['auto_direct', 'res_1st_fixed30', 'ci_line', 'sba_7a', 'res_1st_arm', 'participation_purchased_cre']) expect(applies('rateType', id), id).toBe(false);
    // A floor: rates that float.
    for (const id of ['ci_line', 'heloc', 'sba_7a', 'construction_1to4', 'ag_production']) expect(applies('rateFloor', id), id).toBe(true);
    for (const id of ['ci_term', 'cre_owner_occ', 'auto_direct', 'res_1st_arm', 'participation_purchased_ci']) expect(applies('rateFloor', id), id).toBe(false);
    // A penalty: business loans whose prepayment answers to rates.
    for (const id of ['ci_term', 'cre_owner_occ', 'multifamily', 'farmland']) expect(applies('prepaymentPenalty', id), id).toBe(true);
    for (const id of ['auto_direct', 'res_1st_fixed30', 'ci_line', 'sba_7a']) expect(applies('prepaymentPenalty', id), id).toBe(false);
  });

  it('refuses a term that would have a balloon loan repaid before it comes due, or float a rate that already does', () => {
    const withOption = (termId: string, change: object, appliesTo?: object) =>
      buildCatalog({ ...bankConfig, funnel: { ...funnelConfig, terms: funnelConfig.terms.map((entry) => (entry.id === termId ? { ...entry, ...(appliesTo ? { appliesTo } : {}), options: entry.options.map((o, i) => (i === 0 ? { ...o, ...change } : o)) } : entry)) } });
    expect(() => withOption('repayment', { termScale: 0.4 })).toThrow(/repaid before its balloon/);
    expect(() => withOption('rateFloor', { floatingShare: 0.5 })).toThrow(/already adjusts/);
    expect(() => withOption('rateType', { floorUnderStart: 0.01, floatingShare: undefined })).toThrow(/does not float/);
    expect(() => withOption('prepaymentPenalty', { penalty: 1 }, { tiers: 'commercial' })).toThrow(/does not answer to rates/);
  });

  it('says what the options chosen do to a loan, and leaves a loan on the standard terms as its product has it', () => {
    const standard = planned(chosen());
    catalog.loans.forEach((p, i) => {
      for (let t = 0; t < T; t++) {
        expect(standard.amort[i * T + t], p.id).toBe(p.term.amortMonths);
        expect(standard.floor[i * T + t], p.id).toBe(0);
        expect(standard.floating[i * T + t], p.id).toBe(0);
        expect(standard.penalty[i * T + t], p.id).toBe(0);
      }
    });
    const terms = chosen(['ci_term', 'repayment', 'longer'], ['ci_term', 'rateType', 'mixed'], ['ci_term', 'prepaymentPenalty', 'stepDown'], ['ci_line', 'rateFloor', 'low'], ['auto_direct', 'repayment', 'shorter']);
    expect(termEffects(catalog, at('ci_term'), terms)).toMatchObject({ termScale: 1.2, floatingShare: 0.5, penalty: 1, floorUnderStart: null });
    expect(termEffects(catalog, at('ci_line'), terms)).toMatchObject({ termScale: 1, floatingShare: 0, floorUnderStart: 0.01 });
    const plan = planned(terms);
    // Payments worked out over a fifth more months, and a fifth fewer, in whole months.
    expect(plan.amort[row('ci_term')]).toBe(72);
    expect(plan.amort[row('auto_direct')]).toBe(Math.round(66 * 0.8));
    // Half of it at a floating rate: it starts as far under the fixed rate as the overnight rate is under the five-year Treasury, for that half.
    const fixed = standard.coupon[row('ci_term')] as number;
    expect(plan.coupon[row('ci_term')]).toBeCloseTo(fixed - 0.5 * (benchmarkRate(rates, 'ust5y') - benchmarkRate(rates, 'sofr')), 12);
    expect(plan.floating[row('ci_term')]).toBe(0.5);
    expect(plan.penalty[row('ci_term')]).toBe(1);
    // A floor a point under the rate the line is approved at.
    expect(plan.floor[row('ci_line')]).toBeCloseTo((standard.coupon[row('ci_line')] as number) - 0.01, 12);
    // And each choice has its price in borrowers.
    const applied = (which: ReturnType<typeof planned>, id: string) => Array.from({ length: T }, (_, t) => which.applications[at(id) * T + t] as number).reduce((a, b) => a + b, 0);
    expect(applied(plan, 'ci_line')).toBeLessThan(applied(standard, 'ci_line'));
    expect(applied(plan, 'auto_direct')).toBeLessThan(applied(standard, 'auto_direct'));
    expect(applied(plan, 'res_1st_fixed30')).toBe(applied(standard, 'res_1st_fixed30'));
  });

  it('carries how a loan is written from its approval to its closing', () => {
    const bank = newBank();
    const params = loanParams(catalog, rates);
    const closing = createClosings(catalog);
    const plenty = catalog.families.map(() => Number.MAX_SAFE_INTEGER);
    // A business loan closes the month after it is approved: on the terms of the month it was approved in, whatever is chosen since.
    advancePipeline(catalog, bank.loans, { ...planned(chosen(['ci_term', 'repayment', 'longer'], ['ci_term', 'rateType', 'floating'])), applications: new Float64Array(catalog.loans.length * T), approved: new Float64Array(catalog.loans.length * T) }, plenty, params, closing);
    expect(closing.volume[row('ci_term')]).toBe(0);
    expect(bank.loans.pipeline.amort[row('ci_term') * catalog.pipelineSlots + 1]).toBe(72);
    advancePipeline(catalog, bank.loans, { ...planned(chosen()), applications: new Float64Array(catalog.loans.length * T), approved: new Float64Array(catalog.loans.length * T) }, plenty, params, closing);
    expect(closing.volume[row('ci_term')]).toBeGreaterThan(0);
    expect(closing.amort[row('ci_term')]).toBe(72);
    expect(closing.floating[row('ci_term')]).toBe(1);
    // A partner's loans, or a part bought, joining the same row come as the product has them.
    const own = closing.volume[row('ci_term')] as number;
    joinAsProduct(catalog, closing, row('ci_term'), own);
    expect(closing.amort[row('ci_term')]).toBe(66);
    expect(closing.floating[row('ci_term')]).toBe(0.5);
  });
});

describe('a repayment period of the bank’s choosing', () => {
  it('sets the months a cohort’s payments are worked out over, and so how fast it is repaid', () => {
    const repaid = (which: 'shorter' | 'standard' | 'longer') => {
      const bank = lent(chosen(['ci_term', 'repayment', which]));
      const c = cell(bank, 'ci_term');
      const months = Math.round(60 * (funnelConfig.terms[term('repayment')]?.options.find((o) => o.id === which)?.termScale ?? 1));
      expect(bank.loans.grid.amort?.[c]).toBe(months);
      // A loan made this month has made no payment yet.
      expect(bank.loans.grid.remTerm[c]).toBe(months + 1);
      beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, loanParams(catalog, rates));
      runOffLoans(catalog, bank.loans, bank.ledger, 1, loanParams(catalog, rates));
      return bank.loans.flows.scheduled[at('ci_term')] as number;
    };
    // The same lending by tier would be repaid faster over fewer months; fewer borrowers take the shorter loan, so compare shares of what was lent.
    const lentOn = (which: 'shorter' | 'standard' | 'longer') => {
      const plan = planned(chosen(['ci_term', 'repayment', which]));
      return Array.from({ length: T }, (_, t) => plan.volume[at('ci_term') * T + t] as number).reduce((a, b) => a + b, 0);
    };
    const share = (which: 'shorter' | 'standard' | 'longer') => repaid(which) / lentOn(which);
    expect(share('shorter')).toBeGreaterThan(share('standard') * 1.2);
    expect(share('longer')).toBeLessThan(share('standard') / 1.15);
  });

  it('leaves a balloon where its product has it, with more or less still owed when it comes due', () => {
    const bank = lent(chosen(['cre_owner_occ', 'repayment', 'longer']));
    const c = cell(bank, 'cre_owner_occ');
    expect(bank.loans.grid.amort?.[c]).toBe(288);
    expect(catalog.loanRules.balloonQuarter[at('cre_owner_occ')]).toBe(40);
  });
});

describe('a floor on a floating rate', () => {
  it('holds the loan’s rate when its index falls, and lets it rise with it', () => {
    const floored = lent(chosen(['ci_line', 'rateFloor', 'low']));
    const plain = lent(chosen());
    const c = cell(floored, 'ci_line');
    const start = plain.loans.grid.coupon[c] as number;
    expect(floored.loans.grid.floor?.[c]).toBeCloseTo(start - 0.01, 6);
    expect(plain.loans.grid.floor?.[c]).toBe(0);
    const reset = (bank: PlayerBank, month: number, primeRate: number) => {
      beginLoanMonth(catalog, bank.loans, bank.ledger, month, false, loanParams(catalog, ratesAt({ primeRate })));
      accrueLoanInterest(catalog, bank.loans, bank.ledger, month);
      closePeriod(catalog.chart, bank.ledger);
      return bank.loans.grid.coupon[c] as number;
    };
    // Prime falls three points: the line without a floor follows it all the way, the floored one a point.
    expect(reset(plain, 1, 0.0375)).toBeCloseTo(start - 0.03, 6);
    expect(reset(floored, 1, 0.0375)).toBeCloseTo(start - 0.01, 6);
    // And rises: both follow.
    expect(reset(plain, 2, 0.0875)).toBeCloseTo(start + 0.02, 6);
    expect(reset(floored, 2, 0.0875)).toBeCloseTo(start + 0.02, 6);
    expect(checkBank(catalog, floored)).toEqual([]);
  });

  it('is set against the rate the loan was approved at: nothing under the rate itself, for the tightest', () => {
    const bank = lent(chosen(['heloc', 'rateFloor', 'atStart']));
    const c = cell(bank, 'heloc');
    expect(bank.loans.grid.floor?.[c]).toBeCloseTo(bank.loans.grid.coupon[c] as number, 6);
  });
});

describe('a loan that comes at a fixed rate, lent at a floating one', () => {
  it('follows the overnight rate month by month, for the share that floats', () => {
    const rate = (share: 'fixed' | 'mixed' | 'floating', sofr: number) => {
      const bank = lent(chosen(['ci_term', 'rateType', share]));
      const c = cell(bank, 'ci_term');
      const before = bank.loans.grid.coupon[c] as number;
      beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, loanParams(catalog, ratesAt({ sofr })));
      return { before, after: bank.loans.grid.coupon[c] as number, share: bank.loans.grid.floating?.[c] as number };
    };
    const up = 0.0463;
    expect(rate('fixed', up)).toMatchObject({ share: 0 });
    expect(rate('fixed', up).after).toBe(rate('fixed', up).before);
    const mixed = rate('mixed', up);
    expect(mixed.share).toBe(0.5);
    expect(mixed.after - mixed.before).toBeCloseTo(0.005, 6);
    const floating = rate('floating', up);
    expect(floating.after - floating.before).toBeCloseTo(0.01, 6);
    // It starts under the fixed rate while the overnight rate is under the five-year Treasury.
    expect(floating.before).toBeLessThan(rate('fixed', up).before);
    const down = rate('floating', 0.0163);
    expect(down.after - down.before).toBeCloseTo(-0.02, 6);
  });

  it('keeps its distance from the fixed rate when a rate fixed five years at a time is set again', () => {
    // A property loan lent wholly at a floating rate: at its fifth year the rate is set again, and the floating share still stands under the fixed rate by what the overnight rate is under the five-year Treasury.
    const bank = lent(chosen(['cre_owner_occ', 'rateType', 'floating']));
    const fixed = lent(chosen());
    const params = loanParams(catalog, rates);
    for (const b of [bank, fixed]) {
      for (let month = 1; month <= 60; month++) {
        beginLoanMonth(catalog, b.loans, b.ledger, month, month % 3 === 0, params);
        accrueLoanInterest(catalog, b.loans, b.ledger, month);
        closePeriod(catalog.chart, b.ledger);
      }
    }
    const c = cell(bank, 'cre_owner_occ', TIER, 20);
    expect(bank.loans.grid.balance[c]).toBeGreaterThan(0);
    expect((fixed.loans.grid.coupon[c] as number) - (bank.loans.grid.coupon[c] as number)).toBeCloseTo(benchmarkRate(rates, 'ust5y') - benchmarkRate(rates, 'sofr'), 6);
  });
});

describe('a prepayment penalty', () => {
  const { penalty } = prepaymentConfig;

  it('steps down a point a year and is gone after its years', () => {
    expect(penaltyRate(catalog, 0)).toBe(penalty.firstYear);
    expect(penaltyRate(catalog, 3)).toBe(penalty.firstYear);
    expect(penaltyRate(catalog, 4)).toBeCloseTo(penalty.firstYear * 0.8, 12);
    expect(penaltyRate(catalog, 19)).toBeCloseTo(penalty.firstYear * 0.2, 12);
    expect(penaltyRate(catalog, 20)).toBe(0);
    expect(refinancingHeld(penalty, 0, 1)).toBe(1);
    expect(refinancingHeld(penalty, 1, 0)).toBeCloseTo(penalty.refinancingKept, 12);
    expect(refinancingHeld(penalty, 1, penalty.years * 12)).toBe(1);
    expect(refinancingHeld(penalty, 0.5, 0)).toBeCloseTo(1 - 0.5 * (1 - penalty.refinancingKept), 12);
  });

  it('slows refinancing when rates fall, leaves the ordinary pace alone, and earns a fee on what is repaid early', () => {
    const held = lent(chosen(['ci_term', 'prepaymentPenalty', 'stepDown']));
    const plain = lent(chosen());
    const c = cell(plain, 'ci_term');
    expect(held.loans.grid.penalty?.[c]).toBe(1);
    const fallen = ratesAt({ treasury5y: 0.0121 });
    const speed = (bank: PlayerBank, marketRates: MarketRates) => prepaySpeeds(catalog, bank.loans.grid, marketRates, null, 4, new Float64Array(bank.loans.grid.cells))[c] as number;
    expect(speed(held, rates)).toBeCloseTo(speed(plain, rates), 8);
    expect(speed(held, fallen)).toBeLessThan(speed(plain, fallen));
    expect(speed(held, fallen)).toBeGreaterThan(speed(held, rates));
    const response = prepaymentConfig.responses.business;
    if (!response) throw new Error('no business response');
    const base = cprOf(catalog.loanSmm[at('ci_term')] as number);
    const gap = (plain.loans.grid.coupon[c] as number) - (benchmarkRate(fallen, 'ust5y') + (catalog.loans[at('ci_term')]?.rate.spread ?? 0) + (tiersConfig.commercial.rateAdd[TIER] ?? 0));
    expect(cprOf(speed(held, fallen))).toBeCloseTo(cohortCpr(response, prepaymentConfig.highestCpr, base, gap, 1, 1, 1, refinancingHeld(penalty, 1, 1)), 6);
    // What rates would have it keep to for the rest of its life leaves the season out.
    expect(lastingSpeeds(catalog, held.loans.grid, fallen, new Float64Array(held.loans.grid.cells))[c]).toBeCloseTo(speed(held, fallen), 12);

    // A month of repayments: the borrowers who repay early pay five points of it, into the product's interest income.
    const income = catalog.chart.leafByCode.get(catalog.loans[at('ci_term')]?.ledger.interestIncome ?? '') as number;
    const run = (bank: PlayerBank) => {
      const params = loanParams(catalog, fallen);
      beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
      const before = bank.ledger.balances[income] as number;
      runOffLoans(catalog, bank.loans, bank.ledger, 1, params, prepaySpeeds(catalog, bank.loans.grid, fallen, null, 5, new Float64Array(bank.loans.grid.cells)));
      accrueLoanInterest(catalog, bank.loans, bank.ledger, 1);
      closePeriod(catalog.chart, bank.ledger);
      expect(checkBank(catalog, bank)).toEqual([]);
      return { fee: bank.loans.penaltyFees[at('ci_term')] as number, prepaid: bank.loans.flows.prepaid[at('ci_term')] as number, earned: before - (bank.ledger.balances[income] as number) };
    };
    const paid = run(held);
    expect(paid.prepaid).toBeGreaterThan(0);
    expect(Math.abs(paid.fee - paid.prepaid * penalty.firstYear)).toBeLessThanOrEqual(1);
    expect(run(plain).fee).toBe(0);
  });
});

describe('the term sheet in a game', () => {
  const engine = createEngine(bankConfig, { checkInvariants: true });
  const setup: NewGameSetup = { seed: 'TERMS-1', bankName: 'Ledger Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };

  it('writes the loans of the months that follow as chosen, lists the change, and plays the same game to the cent while nothing is chosen', () => {
    const game = engine.newGame(setup);
    const same = engine.newGame(setup);
    engine.advanceMonth(game);
    engine.advanceMonth(same);
    expect(engine.submitDecisions(game, { loanTerms: { ci_term: { rateType: 'floating', repayment: 'longer', prepaymentPenalty: 'stepDown' } } })).toEqual({ ok: true, issues: [] });
    // A term a product does not have is refused, and nothing of the patch is kept.
    expect(engine.submitDecisions(game, { loanTerms: { ci_term: { rateFloor: 'low' } } }).ok).toBe(false);
    expect(engine.submitDecisions(game, { loanTerms: { auto_direct: { rateType: 'floating' } } }).ok).toBe(false);
    engine.advanceMonth(game);
    expect(game.changes.filter((change) => change.control.startsWith('loanTerm.ci_term.')).map((change) => [change.control, change.to, change.mode])).toEqual([
      ['loanTerm.ci_term.repayment', 'A fifth longer', 'manual'],
      ['loanTerm.ci_term.rateType', 'Floating', 'manual'],
      ['loanTerm.ci_term.prepaymentPenalty', 'Stepping down over five years', 'manual'],
    ]);
    engine.advance(game, { target: { months: 10 }, stopOn: [] });
    engine.advance(same, { target: { months: 11 }, stopOn: [] });
    const grid = game.bank.loans.grid;
    // The business loans of the last three quarters are all on the new terms: a business loan is one loan at a time, so some tiers and quarters have none.
    let written = 0;
    for (let t = 0; t < T; t++) {
      for (let k = 0; k < 3; k++) {
        const c = (at('ci_term') * T + t) * grid.buckets + k;
        if ((grid.balance[c] as number) === 0) continue;
        written += 1;
        expect(grid.floating?.[c]).toBe(1);
        expect(grid.amort?.[c]).toBe(72);
        expect(grid.penalty?.[c]).toBe(1);
      }
    }
    expect(written).toBeGreaterThan(0);
    // The view says what each option does to the loan.
    const view = engine.lending(game).products.find((p) => p.id === 'ci_term');
    expect(view?.terms.map((entry) => entry.id)).toEqual(['debtService', 'guarantee', 'covenants', 'repayment', 'rateType', 'prepaymentPenalty', 'depositRelationship']);
    expect(view?.terms.find((entry) => entry.id === 'rateType')).toMatchObject({ chosen: 'floating', standard: 'fixed' });
    expect(view?.terms.find((entry) => entry.id === 'rateType')?.options.map((o) => o.floatingShare ?? 0)).toEqual([0, 0.5, 1]);
    // A saved game opens with its loans as written.
    const reopened = engine.load(engine.save(game));
    expect(engine.hash(reopened)).toBe(engine.hash(game));
    expect(Array.from(reopened.bank.loans.grid.floating ?? [])).toEqual(Array.from(grid.floating ?? []));
    // The game with nothing chosen has every loan as its product has it.
    const plain = same.bank.loans.grid;
    for (let i = 0; i < plain.cells; i++) {
      if ((plain.balance[i] as number) === 0) continue;
      expect(plain.floating?.[i]).toBe(0);
      expect(plain.floor?.[i]).toBe(0);
      expect(plain.penalty?.[i]).toBe(0);
      expect(plain.amort?.[i]).toBe(catalog.loans[Math.floor(i / (T * plain.buckets))]?.term.amortMonths);
    }
  });
});
