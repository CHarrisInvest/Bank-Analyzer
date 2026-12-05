import { macroModelConfig, outlookConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  buildMacroModel,
  createMacroState,
  derivedRng,
  imbalances,
  measureRecession,
  parseSeed,
  past,
  recessionHazard,
  regimeOf,
  stepNational,
  treasuryName,
  type MacroState,
  type RecessionOrder,
} from '../src/index';
import { macroFixture } from './macro-fixture';

const model = buildMacroModel(macroModelConfig, outlookConfig);
const { layout, config } = model;
const { at } = layout;
const initial = macroFixture();
const value = (state: MacroState, name: string) => state.values[layout.index[name] as number] as number;

/** Plays months from the starting data. July 2026 is month 0. */
function play(months: number, options: { seed?: string | null; order?: (month: number) => RecessionOrder | null; state?: MacroState; from?: number; each?: (state: MacroState, month: number) => void } = {}): MacroState {
  const state = options.state ?? createMacroState(model, initial, 'historical');
  const master = options.seed === null || options.seed === undefined ? null : parseSeed(options.seed);
  const from = options.from ?? 0;
  for (let month = from; month < from + months; month++) {
    stepNational(model, state, { month, monthOfYear: ((6 + month) % 12) + 1, rng: master === null ? null : derivedRng(master, 'macro', 0, month), order: options.order?.(month) ?? null });
    options.each?.(state, month);
  }
  return state;
}

describe('the layout of the economy', () => {
  it('gives every series one place, and names Treasury yields as the starting data does', () => {
    expect(new Set(layout.names).size).toBe(layout.count);
    expect(layout.tenors.map(treasuryName)).toEqual(['treasury1m', 'treasury3m', 'treasury6m', 'treasury1y', 'treasury2y', 'treasury3y', 'treasury5y', 'treasury7y', 'treasury10y', 'treasury20y', 'treasury30y']);
    expect(layout.names).toEqual(expect.arrayContaining(['unemploymentRate', 'crePriceOffice', 'creVacancyHotel', 'oilPrice', 'consumerSentiment']));
    // The slope loading falls from 1 toward 0 with maturity: short yields follow the policy rate, long ones the level.
    layout.slopeLoading.forEach((loading, t) => {
      expect(loading).toBeGreaterThan(0);
      expect(loading).toBeLessThan(1);
      if (t > 0) expect(loading).toBeLessThan(layout.slopeLoading[t - 1] as number);
    });
  });
});

describe('the economy at the start', () => {
  const state = createMacroState(model, initial, 'historical');

  it('stands exactly where the data leaves it', () => {
    for (const name of ['fedFundsTargetLower', 'fedFundsEffective', 'interestOnReserves', 'primeRate', 'treasury3m', 'treasury6m', 'treasury1y', 'treasury2y', 'treasury5y', 'treasury10y', 'treasury30y', 'mortgage30y', 'unemploymentRate', 'consumerPriceIndex', 'equityIndex', 'housePriceIndex', 'crePriceIndex', 'oilPrice', 'existingHomeSales']) {
      expect(value(state, name), name).toBeCloseTo(initial.values[name]?.value as number, 10);
    }
    expect(value(state, 'newVehicleSales')).toBe(initial.values.vehicleSales?.value);
    expect(value(state, 'bbbSpread')).toBeCloseTo(0.05427 - 0.0447, 12);
    expect(regimeOf(model, state)).toBe('expansion_late');
    expect(state.expansionAge).toBe(74);
  });

  it('places the maturities the data lacks between their neighbours', () => {
    const y = (months: number) => value(state, treasuryName(months));
    expect(y(36)).toBeGreaterThan(y(24));
    expect(y(36)).toBeLessThan(y(60));
    expect(y(84)).toBeGreaterThan(y(60));
    expect(y(84)).toBeLessThan(y(120));
    expect(y(240)).toBeGreaterThan(y(120));
    expect(y(240)).toBeLessThan(y(360));
    expect(Math.abs(y(1) - y(3))).toBeLessThan(0.003);
  });

  it('infers the workings that make the model give today\'s figures', () => {
    // The rule gives today's policy rate, the term premium explains today's 10-year yield, and the spreads their rates.
    expect(value(state, 'policyRuleRate')).toBeCloseTo(0.035 + config.fed.rangeWidth / 2, 10);
    expect(Math.abs(value(state, 'fedStance'))).toBeLessThan(config.fed.stance.limit);
    expect(value(state, 'expectedPolicy10y') + value(state, 'termPremium')).toBeCloseTo(0.0447, 12);
    expect(value(state, 'nairu') - config.real.okun * value(state, 'outputGap') + value(state, 'laborWedge')).toBeCloseTo(0.042, 12);
    expect(value(state, 'mortgageSpread')).toBeCloseTo(0.0649 - 0.0447, 12);
  });

  it('keeps the data\'s recent months as history, and knows which series it has no history for', () => {
    expect(state.historyRows).toBe(60);
    expect(state.historyFirstMonth).toBe(-60);
    expect(past(layout, state, at.consumerPriceIndex, 12)).toBeCloseTo(332.568 / 1.0346, 6);
    expect(past(layout, state, at.cpiInflation12m, 0)).toBeCloseTo(0.0346, 10);
    expect(state.observedFrom[at.unemploymentRate]).toBe(-60);
    expect(state.observedFrom[at.cpiInflation12m]).toBe(-48);
    expect(state.observedFrom[layout.index.consumerSentiment as number]).toBe(0);
  });

  it('says which series is missing rather than start without it', () => {
    expect(() => createMacroState(model, macroFixture({ without: ['unemploymentRate'] }), 'historical')).toThrow(/no value for unemploymentRate/);
    expect(() => createMacroState(model, macroFixture({ without: ['treasury10y'] }), 'historical')).toThrow(/treasury10y/);
    // A series the model can do without starts from its configured level.
    expect(value(createMacroState(model, macroFixture({ without: ['oilPrice'] }), 'historical'), 'oilPrice')).toBe(75);
  });
});

describe('a month of the economy', () => {
  it('is the same for the same seed, and different for another', () => {
    const [a, b, c] = [play(120, { seed: 'OAK-7' }), play(120, { seed: 'OAK-7' }), play(120, { seed: 'ELM-3' })];
    expect(a).toEqual(b);
    expect(Array.from(a.values)).not.toEqual(Array.from(c.values));
  });

  it('has no random part, shock or new recession without a generator', () => {
    const quiet = play(120);
    expect(quiet).toEqual(play(120));
    expect(quiet.news.filter((n) => n.kind === 'shock' || n.kind === 'fedLeadership')).toEqual([]);
    expect(quiet.turningPoints).toEqual([]);
    expect(quiet.inRecession).toBe(false);
    // Left alone, inflation settles at the target and the yield curve slopes upward.
    expect(value(quiet, 'trendInflation')).toBeGreaterThan(0.017);
    expect(value(quiet, 'trendInflation')).toBeLessThan(0.03);
    expect(value(quiet, 'treasury10y')).toBeGreaterThan(value(quiet, 'treasury3m') - 0.01);
  });

  it('keeps every rate tied to the policy rate and the curve as the rules say', () => {
    play(360, {
      seed: 'TIES-1',
      each: (state) => {
        const lower = value(state, 'fedFundsTargetLower');
        expect(Math.abs(lower / config.fed.step - Math.round(lower / config.fed.step))).toBeLessThan(1e-9);
        expect(lower).toBeGreaterThanOrEqual(config.fed.lowestLower);
        expect(value(state, 'fedFundsTargetUpper')).toBeCloseTo(lower + config.fed.rangeWidth, 12);
        expect(value(state, 'fedFundsEffective')).toBeCloseTo(lower + config.fed.effectiveOverLower, 12);
        expect(value(state, 'interestOnReserves')).toBeCloseTo(lower + config.fed.rangeWidth - config.fed.reservesUnderUpper, 12);
        expect(value(state, 'primeRate')).toBeCloseTo(lower + config.fed.rangeWidth + config.fed.primeOverUpper, 12);
        expect(value(state, 'bbbYield')).toBeCloseTo(value(state, 'treasury10y') + value(state, 'bbbSpread'), 12);
        expect(value(state, 'mortgage30y')).toBeCloseTo(value(state, 'treasury10y') + value(state, 'mortgageSpread'), 12);
        expect(value(state, 'mortgageSpread')).toBeGreaterThanOrEqual(config.spreads.mortgage.lowest);
        expect(value(state, 'mortgageSpread')).toBeLessThanOrEqual(config.spreads.mortgage.highest);
        for (const i of layout.yieldAt) expect(state.values[i]).toBeGreaterThanOrEqual(config.curve.lowestYield);
        for (const i of layout.creVacancyAt) expect(state.values[i]).toBeGreaterThan(0);
        expect(value(state, 'unemploymentRate')).toBeGreaterThan(0.015);
        expect(state.values.every((x) => Number.isFinite(x))).toBe(true);
      },
    });
  });

  it('changes the policy rate at scheduled meetings only, unless in a crisis', () => {
    let moves = 0;
    for (const seed of ['FED-1', 'FED-2', 'FED-3']) {
      let before = 0.035;
      play(480, {
        seed,
        each: (state, month) => {
          const now = value(state, 'fedFundsTargetLower');
          if (now === before) return;
          moves += 1;
          const decision = state.news.filter((n) => n.kind === 'rateDecision').at(-1);
          expect(decision).toMatchObject({ month, from: before, to: now });
          const meeting = config.fed.meetingMonths.includes(((6 + month) % 12) + 1);
          if (decision?.kind === 'rateDecision') expect(decision.emergency || meeting).toBe(true);
          before = now;
        },
      });
    }
    expect(moves).toBeGreaterThan(60);
  });

  it('adds a row of history each month, up to the months it keeps', () => {
    const state = play(1);
    expect(state.historyRows).toBe(61);
    expect(past(layout, state, at.unemploymentRate, 0)).toBe(value(state, 'unemploymentRate'));
    expect(past(layout, state, at.unemploymentRate, 1)).toBe(0.042);
    const long = play(300);
    expect(long.historyRows).toBe(config.historyMonths);
    expect(long.historyFirstMonth).toBe(300 - config.historyMonths);
  });
});

describe('the business cycle', () => {
  it('makes an expansion more likely to end as it ages and as imbalances build', () => {
    const young = createMacroState(model, macroFixture({ regime: { ageMonths: 40 } }), 'historical');
    const old = createMacroState(model, macroFixture({ regime: { ageMonths: 140 } }), 'historical');
    expect(recessionHazard(model, old)).toBeGreaterThan(2 * recessionHazard(model, young));
    const levered = createMacroState(model, initial, 'historical');
    levered.values[at.creditGap] = 0.08;
    expect(imbalances(model, levered).multiple).toBeGreaterThan(imbalances(model, createMacroState(model, initial, 'historical')).multiple);
    expect(recessionHazard(model, createMacroState(model, initial, 'turbulent'))).toBeGreaterThan(recessionHazard(model, createMacroState(model, initial, 'calm')));
  });

  it('runs a recession to its length, then recovers, and announces both turns late', () => {
    const peak = { month: -1, unemployment: 0 };
    const state = play(120, {
      order: (month) => (month === 12 ? { severity: 'moderate', type: 'demand', months: 12 } : null),
      each: (s, month) => {
        if (month >= 12 && month < 24) expect(regimeOf(model, s)).toBe('recession');
        if (month === 24) expect(regimeOf(model, s)).toBe('recovery');
        if (value(s, 'unemploymentRate') > peak.unemployment) Object.assign(peak, { month, unemployment: value(s, 'unemploymentRate') });
        if (s.inRecession) expect(recessionHazard(model, s)).toBe(0);
        else expect(recessionHazard(model, s)).toBeGreaterThan(0);
      },
    });
    expect(state.turningPoints).toEqual([
      { kind: 'peak', at: 11 },
      { kind: 'trough', at: 23 },
    ]);
    // Unemployment peaks as the recession ends, about three points up.
    expect(peak.month).toBeGreaterThanOrEqual(22);
    expect(peak.month).toBeLessThanOrEqual(26);
    expect(peak.unemployment - 0.042).toBeGreaterThan(0.024);
    expect(peak.unemployment - 0.042).toBeLessThan(0.036);
    expect(value(state, 'unemploymentRate')).toBeLessThan(peak.unemployment - 0.015);
    const [peakLag, troughLag] = [config.regime.dating.peakLagMonths, config.regime.dating.troughLagMonths];
    expect(state.announced).toEqual([
      { kind: 'peak', at: 11, announcedIn: 11 + Math.round((peakLag[0] + peakLag[1]) / 2) },
      { kind: 'trough', at: 23, announcedIn: 23 + Math.round((troughLag[0] + troughLag[1]) / 2) },
    ]);
    expect(state.news.filter((n) => n.kind === 'turningPoint')).toHaveLength(2);
  });

  it('cuts rates, widens spreads and lifts volatility in a recession', () => {
    const before = play(12);
    const during = play(8, { state: structuredClone(before), from: 12, order: (month) => (month === 12 ? { severity: 'severe', type: 'financialCrisis' } : null) });
    expect(value(during, 'fedFundsTargetLower')).toBeLessThan(value(before, 'fedFundsTargetLower') - 0.015);
    expect(value(during, 'bbbSpread')).toBeGreaterThan(value(before, 'bbbSpread') + 0.02);
    expect(value(during, 'volatilityIndex')).toBeGreaterThan(45);
    expect(value(during, 'equityIndex')).toBeLessThan(value(before, 'equityIndex') * 0.75);
    expect(value(during, 'tighteningBusiness')).toBeGreaterThan(0.3);
    expect(value(during, 'applicantShift')).toBeGreaterThan(0.03);
  });

  it('gives a severe recession the shape of the 2026 severely adverse scenario', () => {
    // 04_macro_economy.md §3: unemployment up about 5.5 points to about 10%, real GDP down about 4.6%,
    // house prices about 30% and commercial property about 39%.
    const severe = measureRecession(model, initial, { severity: 'severe', type: 'demand' });
    expect(severe.unemploymentRise).toBeGreaterThan(0.045);
    expect(severe.unemploymentRise).toBeLessThan(0.06);
    expect(severe.realGdp).toBeGreaterThan(-0.06);
    expect(severe.realGdp).toBeLessThan(-0.03);
    expect(severe.housePrices).toBeGreaterThan(-0.36);
    expect(severe.housePrices).toBeLessThan(-0.2);
    expect(severe.crePrices).toBeGreaterThan(-0.46);
    expect(severe.crePrices).toBeLessThan(-0.3);
    const mild = measureRecession(model, initial, { severity: 'mild', type: 'demand' });
    expect(mild.unemploymentRise).toBeGreaterThan(0.01);
    expect(mild.unemploymentRise).toBeLessThan(0.02);
    expect(mild.equity).toBeGreaterThan(severe.equity);
    // A housing-led recession hits houses harder than a demand-led one of the same severity.
    expect(measureRecession(model, initial, { severity: 'severe', type: 'housing' }).housePrices).toBeLessThan(severe.housePrices);
  });

  it('keeps every recession inside the configured lengths, whatever its type', () => {
    const [shortest, longest] = config.regime.lengthMonths;
    for (const severity of config.regime.severities) {
      for (const type of config.regime.types) {
        for (const months of severity.months) {
          const length = measureRecession(model, initial, { severity: severity.id, type: type.id, months }).months;
          expect(length).toBeGreaterThanOrEqual(shortest);
          expect(length).toBeLessThanOrEqual(longest);
        }
      }
    }
  });
});
