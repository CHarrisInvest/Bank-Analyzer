import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, prepaymentConfig, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  absorption,
  accrueLoanInterest,
  actOnLoans,
  assessLoans,
  beginLoanMonth,
  buildCatalog,
  capitalize,
  cellOf,
  chargeOffLoans,
  checkBank,
  closePeriod,
  completionRate,
  createActionResults,
  createEngine,
  createLossRates,
  createPlayerBank,
  credit,
  debit,
  defaultMaterialSettings,
  defaultWorkoutSettings,
  failAgainRate,
  foreclosurePace,
  holdProperty,
  inForeclosure,
  LATE,
  LATE_SLOTS,
  ledgerBalance,
  loanParams,
  marketRatesFromMacro,
  modifiedLoans,
  money,
  openPeriod,
  originateLoans,
  packSave,
  parseSeed,
  post,
  propertyCarried,
  propertyWrittenDown,
  provideForLoans,
  readSaveHeader,
  requiredAllowance,
  runOffLoans,
  workoutProblem,
  type BankConfig,
  type ForeclosurePace,
  type GameState,
  type LossRates,
  type MaterialLoan,
  type NewGameSetup,
  type PlayerBank,
  type WorkoutPlan,
  type WorkoutSettings,
} from '../src/index';
import { derivedRng } from '../src/core/rng';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const $ = money.fromDollars;
const P = catalog.loans.length;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
const programAt = (id: string) => workoutsConfig.programs.findIndex((program) => program.id === id);
const wayAt = (id: string) => workoutsConfig.dispositions.findIndex((way) => way.id === id);
const programOf = (id: string) => workoutsConfig.programs[programAt(id)] as (typeof workoutsConfig.programs)[number];
const june2026 = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const params = loanParams(catalog, june2026);
const HOME = at('res_1st_fixed30');
const OFFICE = at('cre_nonowner_office');
const TIER = 2;
const TREND = (p: number) => catalog.credit.trend[p] as number;

/** Foreclosures at one pace for every product and county. */
const paceOf = (rate: number): ForeclosurePace => ({ completes: new Float64Array(P).fill(rate), completesIn: () => rate });
const settingsWith = (over: { program?: Record<number, string>; disposition?: Record<number, string> } = {}): WorkoutSettings => {
  const settings = defaultWorkoutSettings(catalog);
  for (const [p, id] of Object.entries(over.program ?? {})) settings.program[Number(p)] = programAt(id);
  for (const [p, id] of Object.entries(over.disposition ?? {})) settings.disposition[Number(p)] = wayAt(id);
  return settings;
};
const planOf = (rate: number, settings = settingsWith()): WorkoutPlan => ({ settings, pace: paceOf(rate) });

/** A bank that lent `amount` of one product in month 0 and closed the month; `cell` is where the loans are. */
function lent(product: number, amount: number, coupon = 0.07): { bank: PlayerBank; cell: number } {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
  const volume = new Float64Array(P * catalog.tiers);
  volume[product * catalog.tiers + TIER] = amount;
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
  originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(coupon), new Float64Array(volume.length));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  return { bank, cell: (product * catalog.tiers + TIER) * bank.loans.grid.buckets };
}

const lateAt = (bank: PlayerBank, cell: number, slot: number) => (bank.loans.grid.late as Float64Array)[cell * LATE_SLOTS + slot] as number;
const setLate = (bank: PlayerBank, cell: number, slot: number, amount: number) => ((bank.loans.grid.late as Float64Array)[cell * LATE_SLOTS + slot] = amount);
const account = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => ledgerBalance(catalog, bank.ledger, coaConfig.roles[role]);
/** What the last month closed took to an income or expense account: above zero for income. */
const earned = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => -(bank.ledger.periods.at(-1)?.activity[catalog.chart.leafByCode.get(coaConfig.roles[role]) as number] as number);
const spent = (bank: PlayerBank, role: keyof typeof coaConfig.roles) => -earned(bank, role);

/** The month's loss rates with nobody new falling behind, and a loss of `loss` on a default. */
function quietRates(bank: PlayerBank, loss: number): LossRates {
  const rates = createLossRates(bank.loans.grid);
  assessLoans(catalog, bank.loans, null, rates);
  rates.hazard.fill(0);
  rates.loss.fill(loss);
  return rates;
}

/** A month of the credit phase alone: property held, loans charged off and foreclosed on, the allowance, and the close. */
function creditMonth(bank: PlayerBank, month: number, rates: LossRates, plan: WorkoutPlan, growth: ArrayLike<number> | null = null, draws: ReturnType<typeof derivedRng> | null = null): void {
  beginLoanMonth(catalog, bank.loans, bank.ledger, month, false, params);
  holdProperty(catalog, bank.loans.grid, bank.loans.workouts, bank.ledger, month, growth, plan.settings, [], draws);
  chargeOffLoans(catalog, bank.loans, bank.ledger, month, rates, draws, plan);
  provideForLoans(catalog, bank.loans, bank.ledger, month, rates);
}
const closeMonth = (bank: PlayerBank) => {
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
};

/** Puts property in a product's pool as if it had been taken at `amount`, paid for out of cash so the books tie. */
function holdPool(bank: PlayerBank, product: number, amount: number): void {
  const book = bank.loans.workouts;
  book.cost[product] = (book.cost[product] as number) + amount;
  book.carrying[product] = (book.carrying[product] as number) + amount;
  book.value[product] = (book.value[product] as number) + amount;
  post(catalog.chart, bank.ledger, { period: openPeriod(bank.ledger), phase: 'credit', source: 'test.propertyTaken', lines: [debit(coaConfig.roles.otherRealEstateOwned, money.cents(amount)), credit(catalog.roles.cash, money.cents(amount))] });
}
function holdOne(bank: PlayerBank, product: number, amount: number, name = 'Alder Supply'): number {
  const book = bank.loans.workouts;
  const id = book.nextId;
  book.properties.push({ id, name, product, county: -1, taken: 0, cost: amount, carrying: amount, value: amount, disposition: -1 });
  book.nextId += 1;
  post(catalog.chart, bank.ledger, { period: openPeriod(bank.ledger), phase: 'credit', source: 'test.propertyTaken', lines: [debit(coaConfig.roles.otherRealEstateOwned, money.cents(amount)), credit(catalog.roles.cash, money.cents(amount))] });
  return id;
}
/** A month of the property held alone, at the growth given for every product (each product's trend when null). */
function holdMonth(bank: PlayerBank, month: number, settings: WorkoutSettings, growth: number | null = null, draws: ReturnType<typeof derivedRng> | null = null, actions: { property: number; disposition: number }[] = []): void {
  beginLoanMonth(catalog, bank.loans, bank.ledger, month, false, params);
  holdProperty(catalog, bank.loans.grid, bank.loans.workouts, bank.ledger, month, growth === null ? null : new Float64Array(P).fill(growth), settings, actions, draws);
}

/** These tests set workouts, the loans kept one by one and the allowance by hand: the game's style would hand them to department heads. */
const ownWith =
  (engine: ReturnType<typeof createEngine>) =>
  <T extends GameState>(game: T): T => {
    engine.submitDecisions(game, { modes: { creditAdministration: 'manual', materialLoans: 'manual', allowance: 'manual' } });
    return game;
  };

describe('what the config says', () => {
  it('takes real property on first liens, and nothing on a junior lien, a car or a business', () => {
    const taken = catalog.loans.filter((_, p) => catalog.loanProperty[p]).map((p) => p.id);
    expect(taken).toEqual(expect.arrayContaining(['res_1st_fixed30', 'res_jumbo', 'construction_1to4', 'land_development', 'multifamily', 'cre_owner_occ', 'cre_nonowner_hotel', 'farmland']));
    for (const id of ['heloc', 'home_equity_closed', 'auto_direct', 'ci_term', 'credit_card_consumer', 'abl']) expect(catalog.loanProperty[at(id)]).toBeNull();
    // A house or a half-built one is not let; income property and farmland can be.
    const lease = wayAt('lease');
    expect(catalog.dispositionApplies[lease]?.[HOME]).toBeFalsy();
    expect(catalog.dispositionApplies[lease]?.[at('construction_1to4')]).toBeFalsy();
    expect(catalog.dispositionApplies[lease]?.[OFFICE]).toBeTruthy();
    expect(catalog.dispositionApplies[lease]?.[at('farmland')]).toBeTruthy();
    // An A/B note is for commercial real estate; every other program is for every loan.
    expect(catalog.programApplies[programAt('abNote')]?.[OFFICE]).toBeTruthy();
    expect(catalog.programApplies[programAt('abNote')]?.[HOME]).toBeFalsy();
    expect(catalog.programApplies[programAt('rateReduction')]?.every((applies) => Boolean(applies))).toBe(true);
    // The bank opens with no program, and lists what it takes with a broker.
    expect(defaultWorkoutSettings(catalog)).toEqual({ program: new Array(P).fill(programAt('none')), disposition: new Array(P).fill(wayAt('list')) });
  });

  it('refuses a config that cannot be run', () => {
    const withWorkouts = (workouts: typeof workoutsConfig) => () => buildCatalog({ ...config, workouts });
    expect(withWorkouts({ ...workoutsConfig, property: { ...workoutsConfig.property, yachts: { holdingCostPerYear: 0.1, rentPerYear: 0 } } })).toThrow(/yachts/);
    expect(withWorkouts({ ...workoutsConfig, property: { ...workoutsConfig.property, office: { holdingCostPerYear: 0.08, rentPerYear: 0.05 } } })).toThrow(/office/);
    const { NY: _ny, ...fewer } = statesConfig.foreclosure;
    void _ny;
    expect(() => buildCatalog({ ...config, states: { ...statesConfig, foreclosure: fewer } })).toThrow(/NY/);
  });

  it('forecloses three times slower through the courts', () => {
    const { months } = workoutsConfig.foreclosure;
    expect(completionRate(months.nonJudicial)).toBeCloseTo(1 / 6, 12);
    expect(foreclosurePace(catalog, 0)).toBeCloseTo(1 / months.nonJudicial, 12);
    expect(foreclosurePace(catalog, 1)).toBeCloseTo(1 / months.judicial, 12);
    // A bank with half its loans in each kind of state waits the average of the two.
    expect(foreclosurePace(catalog, 0.5)).toBeCloseTo(1 / ((months.judicial + months.nonJudicial) / 2), 12);
    expect(foreclosurePace(catalog, 7)).toBe(foreclosurePace(catalog, 1));
    expect(completionRate(0)).toBe(1);
    expect(statesConfig.foreclosure.NY).toBe('judicial');
    expect(statesConfig.foreclosure.CA).toBe('nonJudicial');
  });

  it('has a modified loan fail again at the share its program says, over its two years on modified terms', () => {
    const months = workoutsConfig.seasoningMonths;
    for (const program of workoutsConfig.programs) {
      const each = failAgainRate(program.redefault, months);
      // Of the loans that leave modified terms, by failing or by paying long enough, this share fails.
      expect(each / (each + 1 / months)).toBeCloseTo(program.redefault, 12);
    }
    expect(failAgainRate(0, months)).toBe(0);
    expect(Number.isFinite(failAgainRate(1, months))).toBe(true);
  });
});

describe('foreclosure', () => {
  it('writes a defaulted loan down to what its property will bring, and waits for the foreclosure', () => {
    const { bank, cell } = lent(HOME, $(10_000_000));
    const book = bank.loans.workouts;
    setLate(bank, cell, LATE.days90, $(1_000_000));
    const rates = quietRates(bank, 0.3);
    // Last month's interest is collected as the month begins.
    const cash = account(bank, 'cash') + (bank.loans.accrued[HOME] as number);
    creditMonth(bank, 1, rates, planOf(foreclosurePace(catalog, 0)));
    const off = Math.round($(1_000_000) * (catalog.credit.roll90[HOME] as number));
    const loss = Math.round(off * 0.3);
    expect(off).toBeGreaterThan($(100_000));
    expect(bank.loans.chargedOff[HOME]).toBe(loss);
    // What is left stays in the loans, in foreclosure, and none of the collateral is sold as a car would be.
    expect(lateAt(bank, cell, LATE.liquidation)).toBe(off - loss);
    expect(bank.loans.liquidated[HOME]).toBe(0);
    expect(book.done.entered[HOME]).toBe(off - loss);
    expect(book.foreclosing[HOME]).toBe(off - loss);
    expect(Array.from(inForeclosure(catalog, bank.loans.grid, new Float64Array(P)))[HOME]).toBe(off - loss);
    expect(bank.loans.grid.balance[cell]).toBe($(10_000_000) - loss);
    // The only cash is the interest of the loans that caught up.
    expect(account(bank, 'cash')).toBe(cash + (bank.loans.curedInterest[HOME] as number));
    expect(account(bank, 'otherRealEstateOwned')).toBe(0);
    closeMonth(bank);

    // Next month a sixth of the foreclosures are done: the houses leave the loans and are held at what the loans were carried at.
    setLate(bank, cell, LATE.days90, 0);
    const waiting = off - loss;
    creditMonth(bank, 2, rates, planOf(foreclosurePace(catalog, 0)));
    const done = Math.round(waiting / 6);
    expect(book.done.completed[HOME]).toBe(done);
    expect(book.done.taken[HOME]).toBe(done);
    expect(lateAt(bank, cell, LATE.liquidation)).toBe(waiting - done);
    expect(bank.loans.chargedOff[HOME]).toBe(0);
    expect([book.cost[HOME], book.carrying[HOME]]).toEqual([done, done]);
    // Prices rose a month while it waited, so the houses are worth a little more than they are carried at.
    expect(book.value[HOME]).toBeGreaterThanOrEqual(done);
    expect(book.value[HOME]).toBeLessThan(done * 1.01);
    expect(account(bank, 'otherRealEstateOwned')).toBe(done);
    expect(propertyCarried(book)).toBe(done);
    // Foreclosing is paid for while it lasts: 4% a year of what waits.
    expect(book.held.costs[HOME]).toBe(Math.round((waiting * workoutsConfig.foreclosure.costPerYear) / 12));
    closeMonth(bank);
    expect(spent(bank, 'otherRealEstateExpense')).toBe(book.held.costs[HOME]);
  });

  it('takes three times as long where foreclosures go through the courts', () => {
    const left = (rate: number, months: number) => {
      const { bank, cell } = lent(HOME, $(10_000_000));
      setLate(bank, cell, LATE.days90, $(1_000_000));
      const rates = quietRates(bank, 0.3);
      creditMonth(bank, 1, rates, planOf(rate));
      closeMonth(bank);
      setLate(bank, cell, LATE.days90, 0);
      const waiting = lateAt(bank, cell, LATE.liquidation);
      for (let month = 2; month < 2 + months; month++) {
        creditMonth(bank, month, rates, planOf(rate));
        closeMonth(bank);
      }
      return lateAt(bank, cell, LATE.liquidation) / waiting;
    };
    // After six months, about a third of the foreclosures by power of sale are still under way, and seven in ten of those in court.
    const bySale = left(foreclosurePace(catalog, 0), 6);
    const inCourt = left(foreclosurePace(catalog, 1), 6);
    expect(bySale).toBeCloseTo(Math.pow(5 / 6, 6), 3);
    expect(inCourt).toBeCloseTo(Math.pow(17 / 18, 6), 3);
    expect(left(1, 1)).toBe(0);
  });

  it('reserves for collateral that has lost value, and charges the shortfall off when the property is taken', () => {
    const { bank, cell } = lent(HOME, $(10_000_000));
    const book = bank.loans.workouts;
    setLate(bank, cell, LATE.days90, $(1_000_000));
    const rates = quietRates(bank, 0.3);
    const none = planOf(0);
    creditMonth(bank, 1, rates, none);
    closeMonth(bank);
    setLate(bank, cell, LATE.days90, 0);
    const waiting = lateAt(bank, cell, LATE.liquidation);
    // House prices fall 5% a month for three months, and no foreclosure is finished.
    for (let month = 2; month <= 4; month++) {
      creditMonth(bank, month, rates, none, new Float64Array(P).fill(-0.05));
      closeMonth(bank);
    }
    const reckoned = book.foreclosing[HOME] as number;
    expect(reckoned / waiting).toBeCloseTo(Math.pow(0.95, 3), 6);
    expect(lateAt(bank, cell, LATE.liquidation)).toBe(waiting);
    // The allowance now holds the whole shortfall, on top of what it held for the rest of the loans.
    const required = new Float64Array(P);
    requiredAllowance(catalog, bank.loans, required, new Float64Array(P), rates);
    const whole = required[HOME] as number;
    book.foreclosing[HOME] = waiting;
    requiredAllowance(catalog, bank.loans, required, new Float64Array(P), rates);
    book.foreclosing[HOME] = reckoned;
    expect(whole - (required[HOME] as number)).toBe(waiting - reckoned);
    expect(bank.loans.allowance[HOME]).toBe(whole);

    // Every foreclosure is finished: the houses are booked at what they will bring, and the rest is charged off against that allowance.
    creditMonth(bank, 5, rates, planOf(1), new Float64Array(P));
    const booked = Math.round(waiting * (reckoned / waiting));
    expect(book.done.completed[HOME]).toBe(waiting);
    expect(book.done.taken[HOME]).toBe(booked);
    expect(bank.loans.chargedOff[HOME]).toBe(waiting - booked);
    expect([book.cost[HOME], book.carrying[HOME], book.value[HOME]]).toEqual([booked, booked, reckoned]);
    expect(book.foreclosing[HOME]).toBe(0);
    expect(lateAt(bank, cell, LATE.liquidation)).toBe(0);
    expect(account(bank, 'otherRealEstateOwned')).toBe(booked);
    closeMonth(bank);
  });

  it('says when the book cannot be', () => {
    const { bank, cell } = lent(HOME, $(10_000_000));
    const { grid, workouts } = bank.loans;
    expect(workoutProblem(catalog, grid, workouts)).toBeNull();
    workouts.foreclosing[HOME] = 500;
    expect(workoutProblem(catalog, grid, workouts)).toMatch(/no res_1st_fixed30 loan is in foreclosure, and their collateral is reckoned at 500 cents/);
    workouts.foreclosing[HOME] = 0;
    workouts.cost[HOME] = 100;
    workouts.carrying[HOME] = 150;
    expect(workoutProblem(catalog, grid, workouts)).toMatch(/carried at 150 cents, above the 100 it was booked at/);
    expect(checkBank(catalog, bank).join('\n')).toMatch(/other real estate|carried at 150/i);
    workouts.cost[HOME] = 0;
    workouts.carrying[HOME] = 0;
    workouts.cost[at('auto_direct')] = 100;
    expect(workoutProblem(catalog, grid, workouts)).toMatch(/auto_direct loans are not on real property/);
    workouts.cost[at('auto_direct')] = 0;
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    (grid.modified as Float64Array)[cell] = $(10_000_001);
    expect(workoutProblem(catalog, grid, workouts)).toMatch(/cohort has 1000000100 cents on modified terms of 1000000000 paying/);
  });
});

describe('property the bank holds', () => {
  it('pays to hold it, and sells a twelfth a month when it is listed with a broker', () => {
    const { bank } = lent(HOME, $(10_000_000));
    const book = bank.loans.workouts;
    holdPool(bank, HOME, $(1_200_000));
    const cash = account(bank, 'cash') + (bank.loans.accrued[HOME] as number);
    holdMonth(bank, 1, settingsWith());
    const worth = Math.round($(1_200_000) * (1 + TREND(HOME)));
    const costs = Math.round((worth * (workoutsConfig.property.home?.holdingCostPerYear as number)) / 12);
    expect(book.pace[HOME]).toBe(1);
    expect(book.held.costs[HOME]).toBe(costs);
    expect(book.held.sold[HOME]).toBe($(100_000));
    expect(book.held.proceeds[HOME]).toBe(Math.round(worth / 12));
    expect([book.cost[HOME], book.carrying[HOME]]).toEqual([$(1_100_000), $(1_100_000)]);
    expect(book.value[HOME]).toBe(worth - Math.round(worth / 12));
    expect(book.held.writtenDown[HOME]).toBe(0);
    // Cash: the sale less the month's costs. The gain is what the houses brought over what they were carried at.
    expect(account(bank, 'cash')).toBe(cash + Math.round(worth / 12) - costs);
    expect(account(bank, 'otherRealEstateOwned')).toBe($(1_100_000));
    closeMonth(bank);
    expect(earned(bank, 'otherRealEstateGains')).toBe(Math.round(worth / 12) - $(100_000));
    expect(spent(bank, 'otherRealEstateExpense')).toBe(costs);
  });

  it('sells faster for less: priced to sell in four months at 10% off, or all at once to an investor at 25% off', () => {
    const quick = lent(HOME, $(10_000_000)).bank;
    holdPool(quick, HOME, $(1_200_000));
    holdMonth(quick, 1, settingsWith({ disposition: { [HOME]: 'priceToSell' } }), TREND(HOME));
    const worth = Math.round($(1_200_000) * (1 + TREND(HOME)));
    expect(quick.loans.workouts.held.sold[HOME]).toBe($(300_000));
    expect(quick.loans.workouts.held.proceeds[HOME]).toBe(Math.round(Math.round(worth / 4) * 0.9));
    closeMonth(quick);
    expect(earned(quick, 'otherRealEstateGains')).toBeLessThan(-$(25_000));

    const bulk = lent(HOME, $(10_000_000)).bank;
    holdPool(bulk, HOME, $(1_200_000));
    holdMonth(bulk, 1, settingsWith({ disposition: { [HOME]: 'bulk' } }), TREND(HOME));
    const book = bulk.loans.workouts;
    expect(book.held.sold[HOME]).toBe($(1_200_000));
    expect(book.held.proceeds[HOME]).toBe(Math.round(worth * 0.75));
    expect([book.cost[HOME], book.carrying[HOME], book.value[HOME]]).toEqual([0, 0, 0]);
    expect(account(bulk, 'otherRealEstateOwned')).toBe(0);
    closeMonth(bulk);
    expect(earned(bulk, 'otherRealEstateGains')).toBe(Math.round(worth * 0.75) - $(1_200_000));
  });

  it('lets income property and collects its rent, and does not let a house', () => {
    const { bank } = lent(OFFICE, $(10_000_000));
    const book = bank.loans.workouts;
    const lease = settingsWith({ disposition: { [OFFICE]: 'lease', [HOME]: 'lease' } });
    holdPool(bank, OFFICE, $(2_400_000));
    holdPool(bank, HOME, $(1_200_000));
    holdMonth(bank, 1, lease, 0);
    const kind = workoutsConfig.property.office as (typeof workoutsConfig.property)[string];
    expect(book.held.rent[OFFICE]).toBe(Math.round(($(2_400_000) * kind.rentPerYear) / 12));
    expect(book.held.costs[OFFICE]).toBe(Math.round(($(2_400_000) * kind.holdingCostPerYear) / 12));
    expect(book.held.rent[OFFICE]).toBeGreaterThan(book.held.costs[OFFICE] as number);
    expect(book.held.sold[OFFICE]).toBe(0);
    expect(book.carrying[OFFICE]).toBe($(2_400_000));
    // The houses are listed all the same: nobody rents a foreclosed house from a bank in this game.
    expect(book.held.rent[HOME]).toBe(0);
    expect(book.held.sold[HOME]).toBeGreaterThan(0);
    closeMonth(bank);
    expect(earned(bank, 'otherRealEstateRent')).toBe(book.held.rent[OFFICE]);
  });

  it('writes it down when it is worth less than it is carried at, and back up no further than it was booked at', () => {
    const { bank } = lent(OFFICE, $(10_000_000));
    const book = bank.loans.workouts;
    const lease = settingsWith({ disposition: { [OFFICE]: 'lease' } });
    holdPool(bank, OFFICE, $(2_000_000));
    holdMonth(bank, 1, lease, -0.1);
    expect(book.value[OFFICE]).toBe($(1_800_000));
    expect(book.carrying[OFFICE]).toBe($(1_800_000));
    expect(book.cost[OFFICE]).toBe($(2_000_000));
    expect(book.held.writtenDown[OFFICE]).toBe($(200_000));
    expect(propertyWrittenDown(book)).toBe($(200_000));
    expect(account(bank, 'otherRealEstateOwned')).toBe($(1_800_000));
    closeMonth(bank);
    expect(earned(bank, 'otherRealEstateGains')).toBe(-$(200_000));
    // Prices come back by a fifth: it is worth $2.16 million and carried at the $2 million it was booked at.
    holdMonth(bank, 2, lease, 0.2);
    expect(book.value[OFFICE]).toBe($(2_160_000));
    expect(book.carrying[OFFICE]).toBe($(2_000_000));
    expect(book.held.writtenDown[OFFICE]).toBe(-$(200_000));
    expect(propertyWrittenDown(book)).toBe(0);
    closeMonth(bank);
    expect(earned(bank, 'otherRealEstateGains')).toBe($(200_000));
  });

  it('sells slower in a falling market and faster in a rising one', () => {
    const { sensitivity, lowest, highest } = workoutsConfig.absorption;
    expect(absorption(catalog, HOME, TREND(HOME))).toBe(1);
    expect(absorption(catalog, HOME, TREND(HOME) - 0.05 / 12)).toBeCloseTo(1 - sensitivity * 0.05, 9);
    expect(absorption(catalog, HOME, -0.05)).toBe(lowest);
    expect(absorption(catalog, HOME, 0.05)).toBe(highest);
    const sold = (growth: number) => {
      const { bank } = lent(HOME, $(10_000_000));
      holdPool(bank, HOME, $(1_200_000));
      holdMonth(bank, 1, settingsWith(), growth);
      return (bank.loans.workouts.held.sold[HOME] as number) / $(1_200_000);
    };
    // In the falling market what is sold had first been written down by the month's 5%.
    expect(sold(-0.05)).toBeCloseTo((lowest / 12) * 0.95, 6);
    expect(sold(0.05)).toBeCloseTo(highest / 12, 6);
  });

  it('sells the last of a pool in one piece', () => {
    const { bank } = lent(HOME, $(10_000_000));
    holdPool(bank, HOME, $(workoutsConfig.smallestLot) - 500);
    holdMonth(bank, 1, settingsWith(), 0);
    expect(Array.from(bank.loans.workouts.carrying)[HOME]).toBe(0);
    expect(account(bank, 'otherRealEstateOwned')).toBe(0);
    closeMonth(bank);
  });

  it('sells a property held on its own whole, by a draw, in the way chosen for it', () => {
    const rng = (seed: number) => derivedRng(parseSeed('PROPERTY'), 'credit', 5, seed);
    let sales = 0;
    for (let seed = 0; seed < 300; seed++) {
      const { bank } = lent(OFFICE, $(10_000_000));
      const book = bank.loans.workouts;
      holdOne(bank, OFFICE, $(900_000));
      holdMonth(bank, 1, settingsWith(), TREND(OFFICE), rng(seed));
      if (book.properties.length === 0) {
        sales += 1;
        expect(book.held.sold[OFFICE]).toBe($(900_000));
        expect(book.news.sold).toBe(Math.round($(900_000) * (1 + TREND(OFFICE))));
        expect(book.news.lost).toBe(0);
        expect(account(bank, 'otherRealEstateOwned')).toBe(0);
      } else {
        expect(book.properties[0]).toMatchObject({ cost: $(900_000), carrying: $(900_000) });
        expect(book.news.sold).toBe(0);
      }
    }
    // Listed with a broker, one in twelve sells in a month.
    expect(sales / 300).toBeGreaterThan(0.04);
    expect(sales / 300).toBeLessThan(0.14);

    // The player's choice for the one property: to an investor now, whatever the pool does. A way that is not for it is not taken.
    const { bank } = lent(OFFICE, $(10_000_000));
    const book = bank.loans.workouts;
    const id = holdOne(bank, OFFICE, $(900_000));
    const house = holdOne(bank, HOME, $(400_000), 'Birch Family');
    holdPool(bank, OFFICE, $(1_200_000));
    const lease = settingsWith({ disposition: { [OFFICE]: 'lease' } });
    holdMonth(bank, 1, lease, TREND(OFFICE), rng(1), [{ property: id, disposition: wayAt('bulk') }, { property: house, disposition: wayAt('lease') }, { property: 99, disposition: wayAt('bulk') }]);
    expect(book.properties.map((property) => property.id)).not.toContain(id);
    expect(book.news.sold).toBeGreaterThanOrEqual(Math.round(Math.round($(900_000) * (1 + TREND(OFFICE))) * 0.75));
    expect(book.news.lost).toBeGreaterThan($(200_000));
    expect(book.properties.find((property) => property.id === house)?.disposition ?? -1).toBe(-1);
    // The pool is let, as its product is.
    expect(book.carrying[OFFICE]).toBe($(1_200_000));
    expect(book.held.rent[OFFICE]).toBeGreaterThan(0);
    expect(workoutProblem(catalog, bank.loans.grid, book)).toBeNull();
    closeMonth(bank);
  });

  it('sells a single property by shares where nothing is drawn, as a forecast does', () => {
    const { bank } = lent(OFFICE, $(10_000_000));
    const book = bank.loans.workouts;
    holdOne(bank, OFFICE, $(1_200_000));
    holdMonth(bank, 1, settingsWith(), TREND(OFFICE), null);
    expect(book.properties).toHaveLength(1);
    expect(book.properties[0]).toMatchObject({ cost: $(1_100_000), carrying: $(1_100_000) });
    expect(book.news).toEqual({ taken: 0, sold: 0, lost: 0 });
    closeMonth(bank);
  });
});

describe('modifications', () => {
  it('puts a share of the loans 60 days late on easier terms, which then pay or fail again', () => {
    const { bank, cell } = lent(HOME, $(10_000_000));
    const { grid, workouts: book } = bank.loans;
    const modified = grid.modified as Float64Array;
    const program = programOf('rateReduction');
    const plan = planOf(foreclosurePace(catalog, 0), settingsWith({ program: { [HOME]: 'rateReduction' } }));
    setLate(bank, cell, LATE.days60, $(1_000_000));
    const rates = quietRates(bank, 0.3);
    const coupon = grid.coupon[cell] as number;
    creditMonth(bank, 1, rates, plan);
    const eased = Math.round($(1_000_000) * program.takeUp);
    expect(modified[cell]).toBe(eased);
    expect(book.done.modified[HOME]).toBe(eased);
    expect(book.done.forgiven[HOME]).toBe(0);
    expect(Array.from(modifiedLoans(grid, new Float64Array(P)))[HOME]).toBe(eased);
    expect(book.redefault[HOME]).toBe(program.redefault);
    // They pay again, so they are no longer late; the rest of the 60-day loans went on as they would have.
    const rest = $(1_000_000) - eased;
    expect(lateAt(bank, cell, LATE.days90)).toBe(Math.round(rest * (catalog.credit.roll60[HOME] as number)));
    expect(bank.loans.chargedOff[HOME]).toBe(0);
    // The cohort's rate comes down by the cut, for the share of it that was modified.
    expect(grid.coupon[cell]).toBeCloseTo(coupon - (program.rateCut * eased) / $(10_000_000), 7);
    // The allowance holds more for them than for loans that never fell behind: the loss on a default, as often as they fail again.
    const required = new Float64Array(P);
    requiredAllowance(catalog, bank.loans, required, new Float64Array(P), rates);
    const withThem = required[HOME] as number;
    book.redefault[HOME] = 0;
    requiredAllowance(catalog, bank.loans, required, new Float64Array(P), rates);
    book.redefault[HOME] = program.redefault;
    expect(withThem - (required[HOME] as number)).toBeGreaterThan(eased * 0.3 * program.redefault * 0.99);
    closeMonth(bank);

    // The next month some fail again and are charged off as any default is; a twenty-fourth have paid long enough.
    setLate(bank, cell, LATE.days60, 0);
    setLate(bank, cell, LATE.days90, 0);
    creditMonth(bank, 2, rates, plan);
    const again = Math.round(eased * failAgainRate(program.redefault, workoutsConfig.seasoningMonths));
    const through = Math.round(eased / workoutsConfig.seasoningMonths);
    expect(book.done.failedAgain[HOME]).toBe(again);
    expect(modified[cell]).toBe(eased - again - through);
    expect(bank.loans.chargedOff[HOME]).toBe(Math.round(again * 0.3));
    expect(book.done.entered[HOME]).toBe(again - Math.round(again * 0.3));
    expect(book.redefault[HOME]).toBe(program.redefault);
    closeMonth(bank);
  });

  it('fails again as often as the program says, over the life of the modified loans', () => {
    for (const id of ['forbearance', 'rateReduction'] as const) {
      const { bank, cell } = lent(at('ci_term'), $(10_000_000));
      const book = bank.loans.workouts;
      const product = at('ci_term');
      const plan = planOf(1, settingsWith({ program: { [product]: id } }));
      setLate(bank, cell, LATE.days60, $(2_000_000));
      const rates = quietRates(bank, 0.5);
      creditMonth(bank, 1, rates, plan);
      closeMonth(bank);
      const eased = (bank.loans.grid.modified as Float64Array)[cell] as number;
      expect(eased).toBe(Math.round($(2_000_000) * programOf(id).takeUp));
      for (const slot of [LATE.days60, LATE.days90, LATE.missed, LATE.troubled]) setLate(bank, cell, slot, 0);
      let failed = 0;
      for (let month = 2; month < 122; month++) {
        creditMonth(bank, month, rates, planOf(1));
        failed += book.done.failedAgain[product] as number;
        for (const slot of [LATE.days60, LATE.days90, LATE.missed, LATE.troubled]) setLate(bank, cell, slot, 0);
        closePeriod(catalog.chart, bank.ledger);
      }
      expect(failed / eased).toBeGreaterThan(programOf(id).redefault - 0.02);
      expect(failed / eased).toBeLessThan(programOf(id).redefault + 0.02);
      expect((bank.loans.grid.modified as Float64Array)[cell]).toBeLessThan(eased * 0.01);
    }
  });

  it('writes principal off where the program forgives it, and expects some of an A/B note’s B note back', () => {
    // Principal forgiveness on houses: 15% of what is modified is written off for good.
    const home = lent(HOME, $(10_000_000));
    setLate(home.bank, home.cell, LATE.days60, $(1_000_000));
    const forgiveness = programOf('forgiveness');
    creditMonth(home.bank, 1, quietRates(home.bank, 0.3), planOf(1, settingsWith({ program: { [HOME]: 'forgiveness' } })));
    const eased = Math.round($(1_000_000) * forgiveness.takeUp);
    const written = Math.round(eased * forgiveness.forgiven);
    expect(home.bank.loans.workouts.done.forgiven[HOME]).toBe(written);
    expect(home.bank.loans.chargedOff[HOME]).toBe(written);
    expect((home.bank.loans.grid.modified as Float64Array)[home.cell]).toBe(eased - written);
    expect(home.bank.loans.grid.balance[home.cell]).toBe($(10_000_000) - written);
    expect(sum(home.bank.loans.recoveries)).toBe(0);
    closeMonth(home.bank);

    // An A/B note on an office loan: the B note is charged off, and three tenths of it is expected back.
    const office = lent(OFFICE, $(10_000_000));
    setLate(office.bank, office.cell, LATE.days60, $(1_000_000));
    const note = programOf('abNote');
    creditMonth(office.bank, 1, quietRates(office.bank, 0.3), planOf(1, settingsWith({ program: { [OFFICE]: 'abNote' } })));
    const split = Math.round($(1_000_000) * note.takeUp);
    const b = Math.round(split * note.forgiven);
    expect(office.bank.loans.chargedOff[OFFICE]).toBe(b);
    expect(sum(office.bank.loans.recoveries)).toBe(Math.round(b * note.recovered));
    closeMonth(office.bank);

    // It is not for a house: chosen for one, nothing is modified.
    const refused = lent(HOME, $(10_000_000));
    setLate(refused.bank, refused.cell, LATE.days60, $(1_000_000));
    creditMonth(refused.bank, 1, quietRates(refused.bank, 0.3), planOf(1, settingsWith({ program: { [HOME]: 'abNote' } })));
    expect(sum(refused.bank.loans.grid.modified as Float64Array)).toBe(0);
    expect(refused.bank.loans.chargedOff[HOME]).toBe(0);
  });

  it('extends the term of the loans it extends, and pays modified loans down with their cohort', () => {
    const { bank, cell } = lent(HOME, $(10_000_000));
    const { grid } = bank.loans;
    const modified = grid.modified as Float64Array;
    const program = programOf('extension');
    setLate(bank, cell, LATE.days60, $(1_000_000));
    const term = grid.remTerm[cell] as number;
    creditMonth(bank, 1, quietRates(bank, 0.3), planOf(1, settingsWith({ program: { [HOME]: 'extension' } })));
    const eased = Math.round($(1_000_000) * program.takeUp);
    expect(grid.remTerm[cell]).toBeCloseTo(term + (program.extendMonths * eased) / $(10_000_000), 3);
    closeMonth(bank);
    // A month of payments: the modified loans pay down as the rest of the cohort does.
    beginLoanMonth(catalog, bank.loans, bank.ledger, 2, false, params);
    const before = grid.balance[cell] as number;
    runOffLoans(catalog, bank.loans, bank.ledger, 2, params);
    const after = grid.balance[cell] as number;
    expect(after).toBeLessThan(before);
    expect(modified[cell]).toBeLessThan(eased);
    expect(modified[cell]).toBeGreaterThan(eased * 0.9);
    expect((modified[cell] as number) / eased).toBeCloseTo(after / before, 2);
    expect(workoutProblem(catalog, grid, bank.loans.workouts)).toBeNull();
  });
});

describe('a large loan on real property', () => {
  /** A bank with office loans, one of them a $2 million loan kept as a record, 90 days late. */
  const withLoan = () => {
    const { bank, cell } = lent(OFFICE, $(10_000_000));
    const { material } = bank.loans;
    const loan: MaterialLoan = { id: 1, borrower: 'Alder Supply', industry: 0, county: -1, product: OFFICE, tier: TIER, made: 0, cohort: material.quarter, lent: $(2_000_000), participated: 0, balance: $(2_000_000), stage: LATE.days90, health: 0, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.7, debtService: 1.1, share: 1, lead: '' };
    material.loans.push(loan);
    material.nextId = 2;
    expect(cellOf(bank.loans.grid, material, loan)).toBe(cell);
    setLate(bank, cell, LATE.days90, $(2_000_000));
    return { bank, cell, loan };
  };
  const draws = (seed: string, month: number) => derivedRng(parseSeed(seed), 'credit', 3, month);

  it('is foreclosed on as one loan, and its property is held as one property', () => {
    let seen = 0;
    for (const seed of ['OFFICE-1', 'OFFICE-2', 'OFFICE-3', 'OFFICE-4', 'OFFICE-5', 'OFFICE-6']) {
      const { bank, cell, loan } = withLoan();
      const book = bank.loans.workouts;
      const rates = quietRates(bank, 0.35);
      const plan = planOf(foreclosurePace(catalog, 0));
      let inForeclosureFor = 0;
      for (let month = 1; month <= 60 && book.properties.length === 0 && bank.loans.material.loans.length > 0 && loan.stage !== -1; month++) {
        const before = loan.balance;
        creditMonth(bank, month, rates, plan, null, draws(seed, month));
        if (loan.stage === LATE.liquidation) {
          if (inForeclosureFor === 0) {
            // Charged off as a whole, down to what the building will bring; the rest waits for the foreclosure.
            expect(loan.balance).toBe(before - Math.round(before * 0.35));
            expect(bank.loans.chargedOff[OFFICE]).toBe(Math.round(before * 0.35));
            expect(lateAt(bank, cell, LATE.liquidation)).toBe(loan.balance);
            expect(book.done.entered[OFFICE]).toBe(loan.balance);
          }
          inForeclosureFor += 1;
        }
        closeMonth(bank);
      }
      if (book.properties.length === 0) continue;
      seen += 1;
      const [property] = book.properties;
      expect(property).toMatchObject({ id: 1, name: 'Alder Supply', product: OFFICE, county: -1, disposition: -1 });
      expect(property?.cost).toBe(property?.carrying);
      expect(property?.cost).toBe($(2_000_000) - Math.round($(2_000_000) * 0.35));
      expect(book.news.taken).toBe(property?.cost);
      expect(book.carrying[OFFICE]).toBe(0);
      expect(bank.loans.material.loans).toHaveLength(0);
      expect(lateAt(bank, cell, LATE.liquidation)).toBe(0);
      expect(account(bank, 'otherRealEstateOwned')).toBe(property?.cost);
      expect(inForeclosureFor).toBeGreaterThanOrEqual(1);
    }
    expect(seen).toBeGreaterThanOrEqual(3);
  });

  it('is restructured on the program asked for: a rate cut, or principal written off', () => {
    const settings = defaultMaterialSettings(catalog);
    const out = createActionResults(P);
    const cut = withLoan();
    const coupon = cut.bank.loans.grid.coupon[cut.cell] as number;
    actOnLoans(catalog, cut.bank.loans.grid, cut.bank.loans.material, settings, [{ loan: 1, action: 'restructure', program: 'rateReduction' }], 1, null, out);
    expect(cut.loan).toMatchObject({ stage: -1, modified: true, balance: $(2_000_000) });
    expect(cut.loan.health).toBeCloseTo(programOf('rateReduction').health, 12);
    expect(cut.bank.loans.grid.coupon[cut.cell]).toBeCloseTo(coupon - programOf('rateReduction').rateCut * 0.2, 7);
    expect(sum(out.forgiven)).toBe(0);

    const forgiven = withLoan();
    actOnLoans(catalog, forgiven.bank.loans.grid, forgiven.bank.loans.material, settings, [{ loan: 1, action: 'restructure', program: 'abNote' }], 1, null, out);
    const b = Math.round($(2_000_000) * programOf('abNote').forgiven);
    expect(out.forgiven[OFFICE]).toBe(b);
    expect(out.recoverable[OFFICE]).toBe(Math.round(b * programOf('abNote').recovered));
    expect(forgiven.loan).toMatchObject({ stage: -1, modified: true, balance: $(2_000_000) - b });
    expect(forgiven.bank.loans.grid.balance[forgiven.cell]).toBe($(10_000_000) - b);

    // Left out, it is the term extension; "none" and a program that does not exist do nothing.
    const plain = withLoan();
    actOnLoans(catalog, plain.bank.loans.grid, plain.bank.loans.material, settings, [{ loan: 1, action: 'restructure', program: 'none' }, { loan: 1, action: 'restructure', program: 'prayer' }], 1, null, out);
    expect(plain.loan).toMatchObject({ stage: LATE.days90, modified: false });
    actOnLoans(catalog, plain.bank.loans.grid, plain.bank.loans.material, settings, [{ loan: 1, action: 'restructure' }], 1, null, out);
    expect(plain.loan.modified).toBe(true);
    expect(plain.loan.health).toBeCloseTo(programOf(workoutsConfig.singleLoanProgram).health, 12);
  });
});

describe('workouts in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const own = ownWith(engine);
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'WORKOUT-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
  const played = (months: number, over: Partial<NewGameSetup> = {}, patch?: Parameters<typeof engine.submitDecisions>[1]) => {
    const game = own(engine.newGame(setup(over)));
    if (patch) expect(engine.submitDecisions(game, patch).issues).toEqual([]);
    engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const home = (game: GameState) => {
    const product = engine.workouts(game).products.find((entry) => entry.id === 'res_1st_fixed30');
    if (!product?.property) throw new Error('no home loans');
    return { ...product, property: product.property };
  };

  it('forecloses on its home loans, holds the houses and sells them, with every invariant holding', () => {
    const game = played(96);
    const view = engine.workouts(game);
    const { property } = home(game);
    expect(view.foreclosure).toMatchObject({ homeState: 'CA', homeProcess: 'nonJudicial', seasoningMonths: workoutsConfig.seasoningMonths });
    expect(property.foreclosureMonths).toBeCloseTo(workoutsConfig.foreclosure.months.nonJudicial, 9);
    expect(property.inForeclosure).toBeGreaterThan(10_000);
    expect(property.collateral).toBeGreaterThan(property.inForeclosure * 0.8);
    expect(property.dispositions).toEqual(['list', 'priceToSell', 'bulk']);
    expect(property.disposition).toBe('list');
    // What the screen shows is what the books carry.
    expect(view.totals.carrying).toBeCloseTo(propertyCarried(game.bank.loans.workouts) / 100, 2);
    expect(view.totals.carrying).toBeCloseTo(ledgerBalance(catalog, game.bank.ledger, coaConfig.roles.otherRealEstateOwned) / 100, 2);
    expect(view.totals.inForeclosure).toBeCloseTo(sum(inForeclosure(catalog, game.bank.loans.grid, new Float64Array(P))) / 100, 2);
    expect(view.totals.nonperformingAssets).toBeCloseTo(view.totals.nonperformingLoans + view.totals.carrying, 2);
    expect(view.totals.nonperformingLoans).toBeGreaterThanOrEqual(view.totals.inForeclosure);
    expect(view.totals.nonperformingAssetsRatio).toBeGreaterThan(0);
    expect(view.totals.nonperformingAssetsRatio).toBeLessThan(0.05);
    // No program is chosen, so no loan is on modified terms; no auto loan is ever foreclosed on.
    expect(view.totals.modified).toBe(0);
    expect(view.products.find((entry) => entry.id === 'auto_direct')?.property).toBeNull();
    expect(view.programs.map((program) => program.id)).toEqual(workoutsConfig.programs.map((program) => program.id));
    expect(view.dispositions.map((way) => way.id)).toEqual(workoutsConfig.dispositions.map((way) => way.id));
    // Houses were taken and sold along the way, and holding them cost money.
    const ledger = game.bank.ledger;
    const leaf = (role: keyof typeof coaConfig.roles) => catalog.chart.leafByCode.get(coaConfig.roles[role]) as number;
    const everPosted = (role: keyof typeof coaConfig.roles) => ledger.periods.some((period) => (period.activity[leaf(role)] as number) !== 0);
    expect(ledger.periods.some((period) => (period.closing[leaf('otherRealEstateOwned')] as number) > 0)).toBe(true);
    expect(everPosted('otherRealEstateExpense')).toBe(true);
    expect(everPosted('otherRealEstateGains')).toBe(true);
    // The same seed plays the same game.
    expect(engine.hash(played(96))).toBe(engine.hash(game));
  });

  it('takes longer to foreclose in a state where foreclosures go through the courts', () => {
    const quick = home(played(96)).property;
    const slow = home(played(96, { homeState: 'NY' })).property;
    expect(engine.workouts(played(1, { homeState: 'NY' })).foreclosure.homeProcess).toBe('judicial');
    expect(slow.foreclosureMonths).toBeCloseTo(workoutsConfig.foreclosure.months.judicial, 9);
    // The same loans go bad; in New York they stay in the loans far longer, and cost more to foreclose on.
    expect(slow.inForeclosure).toBeGreaterThan(quick.inForeclosure * 1.5);
  });

  it('takes the program and the way of selling as decisions, lists them in the month’s changes, and modifies loans from then on', () => {
    const game = played(60);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(refused({ workouts: { program: { res_1st_fixed30: 'prayer' } } })).toEqual(['workouts.program.res_1st_fixed30:unknown']);
    expect(refused({ workouts: { program: { res_1st_fixed30: 'abNote' } } })).toEqual(['workouts.program.res_1st_fixed30:notAllowed']);
    expect(refused({ workouts: { program: { yachts: 'extension' } } })).toEqual(['workouts.program.yachts:unknown']);
    expect(refused({ workouts: { disposition: { res_1st_fixed30: 'lease' } } })).toEqual(['workouts.disposition.res_1st_fixed30:notAllowed']);
    expect(refused({ workouts: { disposition: { auto_direct: 'bulk' } } })).toEqual(['workouts.disposition.auto_direct:notAllowed']);
    expect(refused({ propertyActions: [{ property: 0, disposition: 'bulk' }, { property: 1, disposition: 'auction' }] })).toEqual(['propertyActions.0.property:unknown', 'propertyActions.1.disposition:unknown']);
    expect(refused({ loanActions: [{ loan: 1, action: 'watch', program: 'extension' }] }).length).toBe(1);

    expect(engine.submitDecisions(game, { workouts: { program: { res_1st_fixed30: 'rateReduction', auto_direct: 'forbearance' }, disposition: { res_1st_fixed30: 'priceToSell' } } }).ok).toBe(true);
    expect(home(game)).toMatchObject({ program: 'rateReduction', property: { disposition: 'priceToSell' } });
    const turn = engine.advanceMonth(game);
    const listed = turn.changes.filter((change) => change.control.startsWith('workouts.')).map((change) => [change.control, change.to]);
    expect(listed).toEqual(expect.arrayContaining([['workouts.program.res_1st_fixed30', 'Rate reduction'], ['workouts.program.auto_direct', 'Payment deferral'], ['workouts.disposition.res_1st_fixed30', 'Price to sell']]));
    engine.advance(game, { target: { months: 23 }, stopOn: [] });
    const view = engine.workouts(game);
    const product = home(game);
    expect(product.modified).toBeGreaterThan(1_000);
    expect(product.failAgain).toBeCloseTo(programOf('rateReduction').redefault, 9);
    expect(view.products.find((entry) => entry.id === 'auto_direct')?.modified).toBeGreaterThan(0);
    expect(view.totals.modified).toBeCloseTo(sum(modifiedLoans(game.bank.loans.grid, new Float64Array(P))) / 100, 2);
    expect(product.property.saleMonths).toBeLessThan(12);
    // Fewer loans reach a foreclosure than in the same game without a program.
    const without = played(84);
    expect(sum(game.bank.loans.workouts.done.failedAgain) + sum(game.bank.loans.workouts.done.modified)).toBeGreaterThan(0);
    expect(game.settings.workouts.program[HOME]).toBe(programAt('rateReduction'));
    expect(without.settings.workouts.program[HOME]).toBe(programAt('none'));
    expect(engine.hash(without)).not.toBe(engine.hash(game));
  });

  it('forecasts with the settings as they are, and leaves the game as it is', () => {
    const game = played(72, {}, { workouts: { program: { res_1st_fixed30: 'extension' } } });
    const hash = engine.hash(game);
    const forecast = engine.forecast(game, { months: 12 });
    expect(forecast.months).toHaveLength(12);
    expect(engine.hash(game)).toBe(hash);
    expect(engine.forecast(game, { months: 12 }).months).toEqual(forecast.months);
    // Selling everything to an investor now costs the bank against listing it: the forecast shows it.
    const copy = engine.load(engine.save(game));
    expect(engine.submitDecisions(copy, { workouts: { disposition: { res_1st_fixed30: 'bulk' } } }).ok).toBe(true);
    const bulk = engine.forecast(copy, { months: 12 });
    expect(sum(bulk.months.map((month) => month.netIncome))).toBeLessThan(sum(forecast.months.map((month) => month.netIncome)));
  });

  it('saves the workouts with the game', () => {
    const state = played(72, {}, { workouts: { program: { res_1st_fixed30: 'extension' } } });
    expect(sum(state.bank.loans.grid.modified as Float64Array)).toBeGreaterThan(0);
    const loaded = engine.load(engine.save(state));
    expect(loaded.bank.loans.workouts).toEqual(state.bank.loans.workouts);
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    engine.advanceMonth(loaded);
    engine.advanceMonth(state);
    expect(engine.hash(loaded)).toBe(engine.hash(state));
  });

  it('opens a version 22 save, where a written-down loan’s collateral was sold on a schedule', () => {
    // A game as version 22 kept it: no modified loans, no workouts, no settings for them, and one term fewer on the term sheet.
    const state = played(72);
    const { stateHash: _hash, ...rest } = readSaveHeader(engine.save(state));
    const { workouts: _a, ...loans } = state.bank.loans;
    const { modified: _b, ...grid } = state.bank.loans.grid;
    const { workouts: _c, propertyActions: _d, ...settings } = state.settings;
    const { workouts: _e, propertyActions: _f, ...decisions } = state.decisions as NonNullable<GameState['decisions']>;
    void [_hash, _a, _b, _c, _d, _e, _f];
    // The property the game holds is taken off its books, as a version 22 game held none.
    const held = propertyCarried(state.bank.loans.workouts);
    const ledger = structuredClone(state.bank.ledger);
    if (held > 0) post(catalog.chart, ledger, { period: openPeriod(ledger), phase: 'credit', source: 'test.noProperty', lines: [credit(coaConfig.roles.otherRealEstateOwned, money.cents(held)), debit(catalog.roles.cash, money.cents(held))] });
    const terms = catalog.terms.length;
    expect(catalog.terms[terms - 1]?.id).toBe('appraisal');
    const sheet = (list: readonly number[]) => list.filter((_, i) => i % terms !== terms - 1);
    const old = engine.load(packSave({ ...rest, saveVersion: 22 }, { ...state, bank: { ...state.bank, ledger, loans: { ...loans, grid } }, settings: { ...settings, loanTerms: sheet(settings.loanTerms) }, decisions: { ...decisions, loanTerms: sheet(decisions.loanTerms) } } as unknown as GameState));
    // Its loans are appraised where the regulators require it, as loans were before the term was there to choose.
    expect(old.settings.loanTerms).toEqual(state.settings.loanTerms);
    expect(old.decisions?.loanTerms).toEqual(state.decisions?.loanTerms);
    expect(Object.keys(old.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(old.bank.loans.grid)).toEqual(Object.keys(state.bank.loans.grid));
    expect(Object.keys(old.settings)).toEqual(Object.keys(state.settings));
    expect(old.settings.workouts).toEqual(defaultWorkoutSettings(catalog));
    expect(old.settings.propertyActions).toEqual([]);
    expect(sum(old.bank.loans.grid.modified as Float64Array)).toBe(0);
    // What stood written down and waiting for its collateral to be sold is now in foreclosure, reckoned at what it is carried at.
    const waiting = inForeclosure(catalog, old.bank.loans.grid, new Float64Array(P));
    expect(sum(waiting)).toBeGreaterThan(0);
    expect(Array.from(old.bank.loans.workouts.foreclosing)).toEqual(Array.from(waiting));
    expect(propertyCarried(old.bank.loans.workouts)).toBe(0);
    engine.advance(old, { target: { months: 12 }, stopOn: [] });
    expect(old.status).toBe('active');
    expect(propertyCarried(old.bank.loans.workouts)).toBeGreaterThan(0);
  });
});
