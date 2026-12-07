import { capitalConfig, coaConfig, cohortsConfig, creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, depositProducts, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type BankConfig, type GameState, type NewGameSetup } from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';
import { regionalFixture } from './regional-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const $ = money.fromDollars;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'CREDIT-1', bankName: 'Alder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** These tests set workouts, the loans kept one by one and the allowance by hand: the game's style would hand them to department heads. */
const ownWith =
  (engine: ReturnType<typeof createEngine>) =>
  <T extends GameState>(game: T): T => {
    engine.submitDecisions(game, { modes: { creditAdministration: 'manual', materialLoans: 'manual', allowance: 'manual' } });
    return game;
  };

describe('credit in a game with an economy', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const own = ownWith(engine);
  const played = (months: number): GameState => {
    const state = own(engine.newGame(setup()));
    engine.advance(state, { target: { months }, stopOn: [] });
    return state;
  };

  it('says what the loans are losing, what is expected of them and why', () => {
    const state = played(30);
    const view = engine.creditQuality(state);
    expect(view.products.length).toBeGreaterThan(0);
    expect(sum(view.products.map((p) => p.balance)) * 100).toBeCloseTo(state.summaries.at(-1)?.loans ?? 0, -1);
    expect(sum(view.products.map((p) => p.chargedOff))).toBeCloseTo(view.chargedOff, 6);
    expect(view.expectedRate).toBeGreaterThan(0);
    // This seed has a deep recession under way by now.
    expect(view.expectedRate).toBeLessThan(0.25);
    // The allowance rolls forward: what it was, the month's provision and recoveries, less what was charged off.
    const { allowance } = view;
    expect(allowance.end).toBeGreaterThan(0);
    expect(allowance.begin + allowance.provision - allowance.chargedOff + allowance.recovered).toBeCloseTo(allowance.end, 2);
    expect(allowance.chargedOff).toBe(view.chargedOff);
    // Loans are behind at every stage by now, and each product's add up to the bank's.
    expect(view.days30).toBeGreaterThan(0);
    expect(view.days60).toBeGreaterThan(0);
    expect(view.nonaccrual).toBeGreaterThan(0);
    for (const stage of ['days30', 'days60', 'days90', 'nonaccrual'] as const) expect(sum(view.products.map((p) => p[stage]))).toBeCloseTo(view[stage], 6);
    // Auto loans are carried as accruing until they are charged off; mortgages and business loans stop at 90 days.
    expect(view.products.find((p) => p.id === 'auto_direct')?.nonaccrual).toBeGreaterThanOrEqual(0);
    expect(view.products.find((p) => p.id === 'res_1st_fixed30')?.days90).toBe(0);
    expect(view.settings).toEqual({ overlay: 0, adverseWeight: 0, severelyAdverseWeight: 0 });
    // The player is alerted while loans 90 days late or not accruing are more than the share the config sets, and only then.
    const alerted = (game: GameState) => {
      const now = engine.creditQuality(game);
      const bad = (now.days90 + now.nonaccrual) / now.loans;
      const alert = game.alerts.find((entry) => entry.kind === 'nonperformingLoans');
      expect(alert !== undefined).toBe(bad > playerDefaults.allowance.nonperformingAlertShare);
      if (alert) expect(alert.ratio).toBeCloseTo(bad, 9);
      return alert !== undefined;
    };
    expect(alerted(played(6))).toBe(false);
    alerted(state);
    // A year into this seed's recession they are.
    expect(alerted(played(40))).toBe(true);
    // No counties in this game: the drivers are the nation's.
    expect(view.local).toBe(false);
    expect(view.drivers?.map((driver) => driver.id)).toEqual(['unemploymentChange', 'unemploymentGap', 'housePrices', 'commercialRealEstate', 'rateRise', 'vehiclePrices', 'farmPrices']);
    expect(view.drivers?.every((driver) => driver.bank === null && Number.isFinite(driver.nation))).toBe(true);
    for (const p of view.products) {
      expect(p.probability, p.id).toBeGreaterThan(0);
      expect(p.lossGivenDefault, p.id).toBeGreaterThan(0);
      expect(p.lossGivenDefault, p.id).toBeLessThanOrEqual(1);
      // The bank lends on the standard terms; its policy has since priced some loans dearer and tightened standards on others, each of which moves the odds a little.
      expect(p.terms, p.id).toBeGreaterThan(0.9);
      expect(p.terms, p.id).toBeLessThan(1.1);
      expect(p.economy, p.id).toBeGreaterThan(0);
    }
    expect(view.concentration.multiple).toBe(1);
    // Reading it changes nothing.
    const before = engine.hash(state);
    engine.creditQuality(state);
    expect(engine.hash(state)).toBe(before);
  });

  it('provides far more in the severely adverse scenario than on the consensus', () => {
    // Nine months in, before this seed's own recession.
    const state = played(9);
    const before = structuredClone(state.credit);
    const calm = engine.forecast(state, { months: 36 });
    const severe = engine.forecast(state, { months: 36, scenario: 'severelyAdverse' });
    const provided = (months: readonly { provision: number }[]) => sum(months.map((month) => month.provision));
    expect(provided(severe.months)).toBeGreaterThan(1.5 * provided(calm.months));
    // A forecast draws nothing and leaves the game's own factors alone.
    expect(state.credit).toEqual(before);
    expect(engine.forecast(state, { months: 36, scenario: 'severelyAdverse' }).months).toEqual(severe.months);
  });

  it('reckons the allowance on the forecast the bank chooses, with its overlay', () => {
    const allowanceAfter = (patch: Parameters<typeof engine.submitDecisions>[1] | null) => {
      const state = played(9);
      if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
      const { changes } = engine.advanceMonth(state);
      return { allowance: engine.creditQuality(state).allowance.end, changes };
    };
    const plain = allowanceAfter(null);
    const padded = allowanceAfter({ allowance: { overlay: 0.2 } });
    const severe = allowanceAfter({ allowance: { severelyAdverseWeight: 1 } });
    const mixed = allowanceAfter({ allowance: { adverseWeight: 0.3, severelyAdverseWeight: 0.2 } });
    // The overlay is on top of the model, to the cent.
    expect(padded.allowance).toBeCloseTo(plain.allowance * 1.2, 0);
    expect(padded.changes).toContainEqual(expect.objectContaining({ control: 'allowance.overlay', from: 0, to: 0.2, area: 'allowance', mode: 'manual' }));
    // A forecast of a severe recession calls for far more than the consensus does, and a blend for something between.
    expect(severe.allowance).toBeGreaterThan(plain.allowance * 1.5);
    expect(mixed.allowance).toBeGreaterThan(plain.allowance);
    expect(mixed.allowance).toBeLessThan(severe.allowance);
    expect(severe.changes.map((change) => change.control)).toContain('allowance.severelyAdverseWeight');

    // The overlay has its limits, and the scenarios cannot be given more than the whole forecast.
    const state = played(1);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(state, patch).issues.map((issue) => issue.control);
    expect(refused({ allowance: { overlay: 0.6 } })).toEqual(['allowance.overlay']);
    expect(refused({ allowance: { overlay: -0.3 } })).toEqual(['allowance.overlay']);
    expect(refused({ allowance: { adverseWeight: 0.7, severelyAdverseWeight: 0.5 } })).toEqual(['allowance.severelyAdverseWeight']);
    expect(refused({ allowance: { adverseWeight: -0.1 } })).toEqual(['allowance.adverseWeight']);
    expect(state.settings.allowance).toEqual({ overlay: 0, adverseWeight: 0, severelyAdverseWeight: 0 });
  });

  it('follows each vintage through its life', () => {
    const state = played(30);
    const view = engine.vintages(state);
    expect(view.products.map((p) => p.id)).toEqual(engine.creditQuality(state).products.map((p) => p.id));
    for (const product of view.products) {
      expect(sum(product.tiers.map((tier) => tier.balance)), product.id).toBeCloseTo(product.balance, 2);
      expect(sum(product.tiers.map((tier) => tier.share)), product.id).toBeCloseTo(1, 9);
      // Ten quarters played: ten vintages, the newest first, each with a figure for every quarter of its life. A product lent one loan at a time has
      // a vintage only for the quarters in which it made one.
      const ages = product.vintages.map((vintage) => vintage.age);
      if (engine.catalog.materialSizes[engine.catalog.loans.findIndex((p) => p.id === product.id)]) {
        expect(ages.length, product.id).toBeGreaterThan(0);
        expect(ages, product.id).toEqual([...ages].sort((a, b) => a - b));
        expect(ages.every((age) => age >= 0 && age <= 9), product.id).toBe(true);
      } else expect(ages, product.id).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(sum(product.vintages.map((vintage) => vintage.balance)), product.id).toBeCloseTo(product.balance, 2);
      expect(product.older).toBeNull();
      for (const vintage of product.vintages) {
        expect(vintage.path).toHaveLength(vintage.age + 1);
        expect(vintage.path.at(-1)).toBe(vintage.lost);
        for (let q = 1; q < vintage.path.length; q++) expect(vintage.path[q]).toBeGreaterThanOrEqual(vintage.path[q - 1] as number);
        expect(vintage.made).toBeGreaterThanOrEqual(vintage.balance);
      }
      // What is expected of a vintage rises and flattens.
      expect(product.expected).toHaveLength(40);
      for (let q = 1; q < 40; q++) expect(product.expected[q]).toBeGreaterThanOrEqual(product.expected[q - 1] as number);
      expect((product.expected[39] as number) - (product.expected[35] as number)).toBeLessThan((product.expected[7] as number) - (product.expected[3] as number));
    }
    const oldest = view.products.find((p) => p.id === 'auto_direct')?.vintages.at(-1);
    expect(oldest).toMatchObject({ year: 2026, quarter: 3, age: 9 });
    expect(oldest?.lost).toBeGreaterThan(0);
  });

  it('makes loans on looser standards at a higher rate lose more', () => {
    const run = (standards: number, pricing: number) => {
      const state = own(engine.newGame(setup({ style: 'handsOn' })));
      const levels = (level: number) => Object.fromEntries(engine.catalog.loans.filter((_, i) => state.settings.loanOffered[i]).map((p) => [p.id, level]));
      expect(engine.submitDecisions(state, { loanStandardsLevel: levels(standards), loanPricingLevel: levels(pricing) }).ok).toBe(true);
      engine.advance(state, { target: { months: 36 }, stopOn: [] });
      return engine.creditQuality(state);
    };
    const loose = run(1, 5);
    const usual = run(3, 3);
    const tight = run(5, 3);
    const terms = (view: ReturnType<typeof run>) => view.products.find((p) => p.id === 'auto_direct')?.terms ?? 0;
    const appendix = tiersConfig.standards;
    expect(terms(usual)).toBeCloseTo(1, 6);
    expect(terms(tight)).toBeCloseTo(appendix[4]?.pdMultiplier ?? 0, 2);
    // Very loose standards, and a rate well above the market's: the adverse selection of appendix B on top.
    expect(terms(loose)).toBeGreaterThan(appendix[0]?.pdMultiplier ?? 9);
    expect(terms(loose)).toBeLessThanOrEqual((appendix[0]?.pdMultiplier ?? 0) * (1 + creditConfig.adverseSelection.cap) + 1e-6);
  });
});

describe('credit in a game with a frozen economy', () => {
  const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
  const engine = createEngine(config, { checkInvariants: true });

  const own = ownWith(engine);
  it('loses as in ordinary times, with no factor moving', () => {
    const state = own(engine.newGame(setup({ rates })));
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    expect(state.credit).toEqual({ factor: engine.catalog.credit.pdModels.map(() => 0), area: null, local: engine.catalog.loans.map(() => 0) });
    const view = engine.creditQuality(state);
    expect(view.drivers).toBeNull();
    expect(view.products.every((p) => p.economy === 1)).toBe(true);
    expect(view.chargedOff).toBeGreaterThan(0);
  });
});

describe('credit in a game with counties', () => {
  const HOME = 1;
  const assets = { ...fixtureAssets(), regional: regionalFixture({ counties: 3 }), industry: industryFixture(), markets: marketsFixture() };
  const engine = createEngine(config, { checkInvariants: true, assets });
  const own = ownWith(engine);
  const game = () => {
    const state = own(engine.newGame(setup({ seed: 'CREDIT-2', homeCounty: HOME, countyName: 'Larch', countyDeposits: 316_000_000 })));
    engine.advance(state, { target: { months: 18 }, stopOn: [] });
    return state;
  };

  it('reads the economy of the counties where the bank’s loans are', () => {
    const state = game();
    expect(state.regional).not.toBeNull();
    expect(state.credit.area?.length).toBe(engine.regional?.areaCount);
    const view = engine.creditQuality(state);
    expect(view.local).toBe(true);
    const gap = view.drivers?.find((driver) => driver.id === 'unemploymentGap');
    expect(gap?.bank).not.toBeNull();
    expect(view.drivers?.find((driver) => driver.id === 'rateRise')?.bank).toBeNull();

    // A slump in the home county alone: its unemployment three points higher.
    const slump = structuredClone(state);
    if (!slump.regional) throw new Error('no counties');
    slump.regional.unemployment[HOME] = (slump.regional.unemployment[HOME] as number) + 0.03;
    const worse = engine.creditQuality(slump);
    expect(worse.drivers?.find((driver) => driver.id === 'unemploymentGap')?.nation).toBe(gap?.nation);
    expect(worse.drivers?.find((driver) => driver.id === 'unemploymentGap')?.bank).toBeGreaterThan(gap?.bank as number);
    expect(worse.expectedRate).toBeGreaterThan(view.expectedRate * 1.2);
  });

  it('answers more sharply past the guidance on commercial real estate, and says so', () => {
    // The fixture's markets lend on no property, so a cohort of office loans is put on the books by hand: twice the bank's capital.
    // That leaves the books untied, so this engine does not check them.
    const unchecked = createEngine(config, { checkInvariants: false, assets });
    const state = game();
    const office = unchecked.catalog.loans.findIndex((p) => p.id === 'cre_nonowner_office');
    const land = unchecked.catalog.loans.findIndex((p) => p.id === 'land_development');
    const { grid } = state.bank.loans;
    const capital = state.bank.capital?.totalCapital ?? 0;
    expect(capital).toBeGreaterThan(0);
    const put = (product: number, amount: number) => {
      const cell = (product * grid.tiers + 2) * grid.buckets + 4;
      grid.balance[cell] = amount;
      grid.coupon[cell] = 0.07;
      grid.remTerm[cell] = 288;
      if (grid.value && grid.severity) {
        grid.value[cell] = 1;
        grid.severity[cell] = 1;
      }
    };
    put(office, capital * 2);
    const within = unchecked.creditQuality(state);
    expect(within.concentration.commercialRealEstate).toBeCloseTo(2, 6);
    expect(within.concentration.multiple).toBe(1);
    expect(unchecked.advanceMonth(structuredClone(state)).alerts.some((alert) => alert.kind === 'propertyConcentration')).toBe(false);

    // Land loans of twice its capital more: twice the guidance on construction lending, and past the guidance on all property.
    put(land, capital * 2);
    const past = unchecked.creditQuality(state);
    expect(past.concentration.construction).toBeCloseTo(2, 6);
    expect(past.concentration.commercialRealEstate).toBeCloseTo(4, 6);
    expect(past.concentration.multiple).toBeCloseTo(1 + creditConfig.concentration.perMultiple, 6);
    // Whichever way the economy is moving property loans, it moves them further; other loans as before.
    const economy = (view: typeof past, id: string) => Math.log(view.products.find((p) => p.id === id)?.economy ?? Number.NaN);
    expect(economy(past, 'cre_nonowner_office')).toBeCloseTo(economy(within, 'cre_nonowner_office') * past.concentration.multiple, 6);
    expect(economy(past, 'auto_direct')).toBe(economy(within, 'auto_direct'));
    const alert = unchecked.advanceMonth(state).alerts.find((entry) => entry.kind === 'propertyConcentration');
    expect(alert).toMatchObject({ severity: 'amber' });
    expect(alert?.ratio).toBeCloseTo(2, 6);
  });

  it('keeps what the counties add for a forecast, which has none, and saves and loads with it', () => {
    const state = game();
    expect(state.credit.local.some((value) => value !== 0)).toBe(true);
    const loaded = engine.load(engine.save(state));
    expect(loaded.credit).toEqual(state.credit);
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    const ahead = engine.forecastState(state);
    expect(ahead.regional).toBeNull();
    expect(ahead.credit.local).toEqual(state.credit.local);
  });
});
