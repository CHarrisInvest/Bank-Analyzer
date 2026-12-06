import { calibrationConfig, macroModelConfig, outlookConfig, type CalibrationBand } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { againstBands, buildMacroModel, macroMeasures, measureMacro, type CalibrationRow } from '../src/index';
import { macroFixture } from './macro-fixture';

/**
 * The acceptance test of the economy (23_roadmap.md, Phase 2): its long-run behaviour over the
 * seeds and years in `macro/calibration.json` falls inside every band. The run is the one
 * `pnpm sim:calibrate` reports, from the test fixture instead of the shipped starting data, and
 * is made once for the whole file: it takes several seconds, most of it the survey's figures.
 */
const model = buildMacroModel(macroModelConfig, outlookConfig);
const initial = macroFixture();
const { run, bands } = calibrationConfig;
const RUN_TIMEOUT_MS = 120_000;

describe('the economy against its calibration bands', () => {
  let measures: Record<string, number> = {};
  let rows: CalibrationRow[] = [];
  beforeAll(() => {
    measures = macroMeasures(model, initial, run);
    rows = againstBands(measures, bands);
  }, RUN_TIMEOUT_MS);

  it('is run over 30 seeds of 40 years, as the roadmap asks', () => {
    expect(run.seeds).toBeGreaterThanOrEqual(30);
    expect(run.years).toBeGreaterThanOrEqual(40);
  });

  it('measures a figure for every band, and has a band for every figure it measures', () => {
    expect(Object.keys(measures).sort()).toEqual(bands.map((band) => band.id).sort());
    expect(new Set(bands.map((band) => band.id)).size).toBe(bands.length);
  });

  it.each(bands.map((band) => [band.label, band] as const))('%s', (_label, band) => {
    const row = rows.find((r) => r.id === band.id);
    expect(row?.pass, `${band.label}: ${row?.value} is outside ${band.low} to ${band.high} (${band.source})`).toBe(true);
  });

  it('gives the same figures when run again', () => {
    const few = { seeds: 3, years: 40, setting: 'historical' as const };
    expect(measureMacro(model, initial, few)).toEqual(measureMacro(model, initial, few));
  });
});

describe('the economic volatility setting', () => {
  it('makes recessions rarer and milder when calm, more frequent and harsher when turbulent', () => {
    const at = (setting: 'calm' | 'historical' | 'turbulent') => measureMacro(model, initial, { seeds: run.seeds, years: run.years, setting });
    const [calm, historical, turbulent] = [at('calm'), at('historical'), at('turbulent')];
    expect(calm.recessionShare).toBeLessThan(historical.recessionShare);
    expect(historical.recessionShare).toBeLessThan(turbulent.recessionShare);
    const harsh = (m: typeof calm) => (m.severityShares.severe ?? 0) + (m.severityShares.extreme ?? 0);
    expect(harsh(calm)).toBeLessThan(harsh(turbulent));
    expect(calm.equity.yearlySd).toBeLessThan(turbulent.equity.yearlySd);
  }, RUN_TIMEOUT_MS);
});

describe('setting figures against bands', () => {
  const band = (over: Partial<CalibrationBand> = {}): CalibrationBand => ({ id: 'share', label: 'A share', unit: 'percent', low: 0.1, high: 0.2, source: 'test', ...over });

  it('passes a figure on or inside the band and fails one outside', () => {
    const verdict = (value: number) => againstBands({ share: value }, [band()])[0]?.pass;
    expect([0.1, 0.15, 0.2].map(verdict)).toEqual([true, true, true]);
    expect([0.0999, 0.2001].map(verdict)).toEqual([false, false]);
  });

  it('fails a band nothing was measured for, or whose figure is not a number', () => {
    expect(againstBands({}, [band()])[0]).toMatchObject({ pass: false, value: Number.NaN });
    expect(againstBands({ share: Number.NaN }, [band()])[0]?.pass).toBe(false);
    expect(againstBands({ share: Number.POSITIVE_INFINITY }, [band({ high: Number.MAX_VALUE })])[0]?.pass).toBe(false);
  });
});
