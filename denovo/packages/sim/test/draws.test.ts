import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { blendUse, buildCatalog, createEngine, createLoanBook, drawCommitments, exposureAt, exposureMultiple, money, packSave, readSaveHeader, undrawnByProduct, undrawnShare, undrawnShareAt, type BankConfig, type NewGameSetup } from '../src/index';
import { createLoanFlows, LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { beginMonth, originate, rollVintages } from '../src/kernels/loan-kernels';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const model = catalog.credit;
const $ = money.fromDollars;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const { adjustmentPerMonth, stressAdd } = creditConfig.exposure.utilization;

/** A book in which $1 million of each product named has just closed, in the middle tier. */
function closed(ids: readonly string[]) {
  const book = createLoanBook(catalog);
  const { grid } = book;
  const volume = new Float64Array(catalog.loans.length * T);
  const coupon = new Float64Array(volume.length).fill(0.07);
  for (const id of ids) volume[at(id) * T + 2] = Math.round($(1_000_000) * (model.drawMonths[at(id)] ? (model.useAtClosing[at(id)] as number) : 1));
  const flows = createLoanFlows(grid);
  originate(grid, volume, coupon, new Float64Array(volume.length), catalog.loanTermMonths, flows, undefined, model.useAtClosing);
  // The month after: nothing is new any more.
  beginMonth(grid, flows);
  const cell = (id: string) => (at(id) * T + 2) * grid.buckets;
  const used = grid.used as Float64Array;
  const draw = (stress: number) => {
    const out = new Float64Array(catalog.loans.length);
    drawCommitments(model, grid, 0, stress, out);
    return out;
  };
  return { grid, cell, used, draw };
}

describe('commitments', () => {
  it('takes two cohorts’ commitments together', () => {
    // $45 drawn of $100 and $55 drawn of $100: $100 of $200.
    expect(blendUse(0.45, 45, 0.55, 55)).toBeCloseTo(0.5, 12);
    // A loan lent whole has nothing left to draw: $50 of $100 with $50 more is $100 of $150.
    expect(blendUse(0.5, 50, 0, 50)).toBeCloseTo(2 / 3, 12);
    expect(blendUse(0, 50, 0, 50)).toBe(0);
    expect(blendUse(0, 0, 0.45, 100)).toBe(0.45);
    expect(blendUse(0.45, 100, 0.3, 0)).toBe(0.45);
  });

  it('books a line at what its borrowers draw of it, and a loan lent whole with nothing to come', () => {
    const { grid, cell, used } = closed(['heloc', 'ci_line', 'auto_direct', 'construction_1to4']);
    expect(used[cell('heloc')]).toBeCloseTo(0.45, 12);
    expect(used[cell('ci_line')]).toBeCloseTo(0.42, 12);
    expect(used[cell('auto_direct')]).toBe(0);
    // A construction loan of $1 million lends a twelfth the day it closes.
    expect(grid.balance[cell('construction_1to4')]).toBe(Math.round($(1_000_000) / 12));
    expect(used[cell('construction_1to4')]).toBeCloseTo(1 / 12, 12);
    const undrawn = undrawnByProduct(grid, 0, new Float64Array(catalog.loans.length));
    expect(undrawn[at('heloc')]).toBeCloseTo(($(1_000_000) * 0.55) / 0.45, -1);
    expect(undrawn[at('construction_1to4')]).toBeCloseTo(($(1_000_000) * 11) / 12, -2);
    expect(undrawn[at('auto_direct')]).toBe(0);
  });

  it('draws harder on lines in a downturn, a part of the way each month, and eases back after', () => {
    const { grid, cell, used, draw } = closed(['heloc', 'auto_direct']);
    const heloc = cell('heloc');
    const committed = (grid.balance[heloc] as number) / (used[heloc] as number);
    // In ordinary times a line stays where its borrowers keep it.
    expect(draw(0)[at('heloc')]).toBe(0);
    expect(grid.balance[heloc]).toBe($(1_000_000));
    // In a severe recession they want ten points more of it, and take a quarter of the way there a month.
    const first = draw(1);
    const goal = 0.45 + (stressAdd.homeEquity ?? 0);
    expect(used[heloc]).toBeCloseTo(0.45 + adjustmentPerMonth * (goal - 0.45), 7);
    expect(first[at('heloc')]).toBeCloseTo(committed * adjustmentPerMonth * (goal - 0.45), -1);
    expect(grid.balance[heloc]).toBe($(1_000_000) + (first[at('heloc')] as number));
    expect((grid.balance[heloc] as number) / (used[heloc] as number)).toBeCloseTo(committed, -1);
    expect(first[at('auto_direct')]).toBe(0);
    for (let month = 0; month < 24; month++) draw(1);
    expect(used[heloc]).toBeCloseTo(goal, 3);
    // Halfway to a severe recession, halfway there; and back down when it passes, paid in cash.
    for (let month = 0; month < 24; month++) draw(0.5);
    expect(used[heloc]).toBeCloseTo(0.45 + (stressAdd.homeEquity ?? 0) / 2, 3);
    expect(draw(0)[at('heloc')]).toBeLessThan(0);
    for (let month = 0; month < 24; month++) draw(0);
    expect(grid.balance[heloc]).toBeCloseTo($(1_000_000), -5);
    expect(grid.made?.[heloc]).toBeGreaterThan($(1_000_000));
  });

  it('lends a construction loan in equal parts until it is all out', () => {
    const { grid, cell, used, draw } = closed(['construction_1to4']);
    const loan = cell('construction_1to4');
    const part = $(1_000_000) / 12;
    for (let month = 2; month <= 11; month++) {
      expect(draw(month % 2)[at('construction_1to4')]).toBeCloseTo(part, -1);
      expect(grid.balance[loan]).toBeCloseTo(part * month, -1);
      expect(used[loan]).toBeCloseTo(month / 12, 6);
    }
    draw(0);
    expect(grid.balance[loan]).toBeCloseTo($(1_000_000), -1);
    expect(used[loan]).toBe(0);
    expect(draw(0)[at('construction_1to4')]).toBe(0);
    expect(grid.made?.[loan]).toBe(grid.balance[loan]);
  });

  it('draws nothing on a loan that is behind, nor on one made this month, and carries a cohort’s commitment as it ages', () => {
    const { grid, cell, used, draw } = closed(['heloc']);
    const heloc = cell('heloc');
    (grid.late as Float64Array)[heloc * LATE_SLOTS + LATE.days60] = $(400_000);
    const drawn = draw(1)[at('heloc')] as number;
    const all = closed(['heloc']);
    expect(drawn).toBeCloseTo(0.6 * (all.draw(1)[at('heloc')] as number), -1);
    const fresh = closed(['heloc']);
    fresh.grid.fresh[at('heloc') * T + 2] = $(1_000_000);
    expect(fresh.draw(1)[at('heloc')]).toBe(0);
    // A quarter on, the cohort is a quarter older and as far drawn as it was.
    const share = used[heloc] as number;
    rollVintages(grid);
    expect(used[heloc]).toBe(0);
    expect(used[heloc + 1]).toBe(share);
  });

  it('loses more on a line the less of it is drawn, and the same as before where it is drawn as lines ordinarily are', () => {
    const p = at('ci_line');
    for (const stress of [0, 0.5, 1]) {
      expect(exposureAt(model, p, stress, 0.42)).toBeCloseTo(exposureMultiple(model, p, stress), 12);
      expect(undrawnShareAt(model, p, stress, 0.42)).toBeCloseTo(undrawnShare(model, p, stress), 12);
      expect(exposureAt(model, p, stress, 0.3)).toBeGreaterThan(exposureAt(model, p, stress, 0.42));
      expect(exposureAt(model, p, stress, 0.9)).toBeLessThan(exposureAt(model, p, stress, 0.42));
    }
    expect(undrawnShareAt(model, p, 0, 0.999)).toBeLessThan(0.001);
  });
});

describe('commitments in a game', () => {
  // A home county whose borrowers ask for home equity lines too.
  const asked = { ...standinConfig, loans: { ...standinConfig.loans, annualDemandShareOfDeposits: { ...standinConfig.loans.annualDemandShareOfDeposits, heloc: 0.02 } } };
  const engine = createEngine({ ...config, standin: asked }, { checkInvariants: true, assets: fixtureAssets() });
  const setup: NewGameSetup = { seed: 'DRAWS-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), style: 'handsOn' };

  it('carries what its borrowers have yet to draw, holds a reserve against it, and posts what they draw', () => {
    const game = engine.newGame(setup);
    engine.advance(game, { target: { months: 18 }, stopOn: [] });
    const view = engine.creditQuality(game);
    const heloc = view.products.find((p) => p.id === 'heloc');
    if (!heloc) throw new Error('no home equity lines');
    // About 45% drawn, as the economy stands: what is left to draw is a little more than what is owed.
    expect(heloc.undrawn / heloc.balance).toBeGreaterThan(0.6);
    expect(heloc.undrawn / heloc.balance).toBeLessThan(1.4);
    expect(view.unfunded.commitments).toBeCloseTo(view.products.reduce((sum, p) => sum + p.undrawn, 0), 6);
    expect(view.unfunded.reserve).toBeGreaterThan(0);
    expect(view.products.find((p) => p.id === 'auto_direct')?.undrawn).toBe(0);
    // What was drawn over the game is in the ledger, and the books tied every month.
    const used = game.bank.loans.grid.used as Float64Array;
    expect(Array.from(used).filter((share) => share > 0).every((share) => share > 0.3 && share < 0.7)).toBe(true);
  });

  it('opens a version 19 save, whose lines were not kept apart from what was drawn of them', () => {
    const state = engine.newGame(setup);
    engine.advance(state, { target: { months: 7 }, stopOn: [] });
    const { stateHash: _hash, ...rest } = readSaveHeader(engine.save(state));
    const { drawn: _a, ...loans } = state.bank.loans;
    const { used: _b, ...grid } = loans.grid;
    void [_hash, _a, _b];
    const loaded = engine.load(packSave({ ...rest, saveVersion: 19 }, { ...state, bank: { ...state.bank, loans: { ...loans, grid } } }));
    const used = loaded.bank.loans.grid.used as Float64Array;
    const perProduct = T * loaded.bank.loans.grid.buckets;
    // Every cohort of a line is taken as drawn to its product's ordinary share; nothing else has anything to come.
    loaded.bank.loans.grid.balance.forEach((balance, cell) => {
      const p = Math.floor(cell / perProduct);
      expect(used[cell]).toBe(balance !== 0 ? (model.use[p] as number) : 0);
    });
    expect(Object.keys(loaded.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(loaded.bank.loans.grid)).toEqual(Object.keys(state.bank.loans.grid));
    engine.advance(loaded, { target: { months: 6 }, stopOn: [] });
    expect(loaded.status).toBe('active');
  });
});

describe('commitments in the config', () => {
  it('says how much more of every kind of line is drawn under stress, and draws no line over months', () => {
    for (const p of loanProducts) {
      if (p.credit.line) expect(creditConfig.exposure.utilization.stressAdd[p.credit.line.kind], p.id).toBeGreaterThanOrEqual(0);
      expect(p.credit.line && p.credit.draw, p.id).toBeFalsy();
    }
    const line = loanProducts.find((p) => p.id === 'heloc');
    if (!line) throw new Error('no heloc');
    expect(() => buildCatalog({ ...config, loanProducts: loanProducts.map((p) => (p.id === 'heloc' ? { ...p, credit: { ...p.credit, draw: { months: 12 } } } : p)) })).toThrow(/not drawn over a set number of months/);
  });
});
