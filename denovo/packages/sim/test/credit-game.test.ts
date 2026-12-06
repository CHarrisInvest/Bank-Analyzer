import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type BankConfig, type GameState, type NewGameSetup } from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';
import { regionalFixture } from './regional-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const $ = money.fromDollars;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'CREDIT-1', bankName: 'Alder Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

describe('credit in a game with an economy', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const played = (months: number): GameState => {
    const state = engine.newGame(setup());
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
    expect(view.allowance).toBeGreaterThan(0);
    // No counties in this game: the drivers are the nation's.
    expect(view.local).toBe(false);
    expect(view.drivers?.map((driver) => driver.id)).toEqual(['unemploymentChange', 'unemploymentGap', 'housePrices', 'commercialRealEstate', 'rateRise', 'vehiclePrices', 'farmPrices']);
    expect(view.drivers?.every((driver) => driver.bank === null && Number.isFinite(driver.nation))).toBe(true);
    for (const p of view.products) {
      expect(p.probability, p.id).toBeGreaterThan(0);
      expect(p.lossGivenDefault, p.id).toBeGreaterThan(0);
      expect(p.lossGivenDefault, p.id).toBeLessThanOrEqual(1);
      // A book thirty months old is young: its loans have not all reached the age at which they default most.
      expect(p.terms, p.id).toBeCloseTo(1, 6);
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

  it('makes loans on looser standards at a higher rate lose more', () => {
    const run = (standards: number, pricing: number) => {
      const state = engine.newGame(setup({ style: 'handsOn' }));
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

  it('loses as in ordinary times, with no factor moving', () => {
    const state = engine.newGame(setup({ rates }));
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
  const game = () => {
    const state = engine.newGame(setup({ seed: 'CREDIT-2', homeCounty: HOME, countyName: 'Larch', countyDeposits: 316_000_000 }));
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
