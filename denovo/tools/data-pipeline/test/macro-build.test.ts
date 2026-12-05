import { describe, expect, it } from 'vitest';
import { decodeColumns } from '@denovo/data-schema';
import { buildMacro, type MacroInputs } from '../src/macro/build';
import { loadMacroConfig, macroConfigSchema, type MacroConfig } from '../src/macro/config';
import { renderMacroReport } from '../src/macro/report';
import { monthLabel, monthNumber, quarterLabel, type Observation, type StressRow } from '../src/macro/series';

/**
 * A flat little economy on the real config: every rate is 4%, price indexes rise 0.2% a month
 * and everything else 0.3%, with one recession in March and April 2020. Files run from 2010 to
 * August 2026, two months past the data date.
 */
const real = await loadMacroConfig();
const config: MacroConfig = { ...real, historyStart: '2012-01' };
const FIRST = monthNumber('2010-01');
const LAST = monthNumber('2026-08');
const END = monthNumber('2026-06');
const ROWS = END - monthNumber('2012-01') + 1;
const INDEX_PACE = 1.002;
const OTHER_PACE = 1.003;
const annual = (pace: number) => (pace ** 12 - 1) * 100;

const date = (month: number, day = 1) => `${monthLabel(month)}-${String(day).padStart(2, '0')}`;
function fredFile(series: MacroConfig['series'][number], recession: (month: number) => boolean): Observation[] {
  const out: Observation[] = [];
  const step = series.frequency === 'quarterly' ? 3 : 1;
  for (let month = FIRST; month <= LAST; month += step) {
    const k = month - FIRST;
    const value =
      series.unit === 'rate' ? 4 : series.unit === 'share' ? 5 : series.unit === 'flag' ? Number(recession(month)) : 100 * (series.unit === 'index' ? INDEX_PACE : OTHER_PACE) ** k;
    out.push({ date: date(month), value });
  }
  return out;
}
const in2020 = (month: number) => month === monthNumber('2020-03') || month === monthNumber('2020-04');
const fred = (recession = in2020) => new Map(config.series.map((series) => [series.fred, fredFile(series, recession)]));

const Q = (year: number, quarter: number) => year * 4 + quarter - 1;
const LEVELS: Record<string, (quarter: number) => number> = {
  'Dow Jones Total Stock Market Index (Level)': (quarter) => 1000 + 10 * (quarter - Q(2010, 1)),
  'House Price Index (Level)': () => 200,
  'Commercial Real Estate Price Index (Level)': (quarter) => 300 + (quarter - Q(2010, 1)),
  'Market Volatility Index (Level)': () => 20,
  'BBB corporate yield': () => 6,
  'Real GDP growth': () => annual(OTHER_PACE),
  'Nominal GDP growth': () => annual(OTHER_PACE),
  'Real disposable income growth': () => annual(OTHER_PACE),
  'Nominal disposable income growth': () => annual(OTHER_PACE),
  'CPI inflation rate': () => annual(INDEX_PACE),
};
const stressRows = (scenario: string, from: number, to: number, override: Record<string, (quarter: number) => number | null> = {}): StressRow[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    scenario,
    quarter: from + i,
    values: Object.fromEntries(config.stress.variables.map((variable) => [variable.column, (override[variable.column] ?? LEVELS[variable.column] ?? (() => 4))(from + i)])),
  }));
const SEVERE = {
  'Unemployment rate': (quarter: number) => (quarter === Q(2027, 1) ? 10 : 6),
  'Real GDP growth': (quarter: number) => (quarter <= Q(2026, 2) ? -4 : 2),
  'House Price Index (Level)': (quarter: number) => (quarter === Q(2027, 4) ? 140 : 180),
  'Commercial Real Estate Price Index (Level)': () => 181.5,
  'Dow Jones Total Stock Market Index (Level)': () => 815,
};
const inputs = (change: Partial<MacroInputs> = {}): MacroInputs => ({
  asOf: '2026-06-30',
  startDate: '2026-07-01',
  fred: fred(),
  stress: {
    history: stressRows('Actual', Q(2010, 1), Q(2025, 4)),
    baseline: stressRows('Supervisory Baseline', Q(2026, 1), Q(2029, 1)),
    severelyAdverse: stressRows('Supervisory Severely Adverse', Q(2026, 1), Q(2029, 1), SEVERE),
  },
  ...change,
});
const without = (...ids: string[]) => new Map([...fred()].filter(([id]) => !ids.includes(id)));
const row = (month: string) => monthNumber(month) - monthNumber('2012-01');

describe('macro history', () => {
  const assets = buildMacro(inputs(), config);
  const table = decodeColumns(assets.history);
  const column = (name: string) => table.columns[name] ?? new Float64Array();
  const meta = (name: string) => assets.historyMeta.columns.find((entry) => entry.name === name);

  it('has one row a month to the data date and a column for every series', () => {
    expect(table.count).toBe(ROWS);
    expect(assets.historyMeta).toMatchObject({ file: 'macro/history.bin', count: ROWS, start: '2012-01', end: '2026-06', monthIndexOfLastRow: -1 });
    expect(assets.historyMeta.columns).toHaveLength(config.series.length + 3 + config.derived.length);
    expect(Object.keys(table.columns)).toEqual(assets.historyMeta.columns.map((entry) => entry.name));
    expect(assets.summary.skipped).toEqual([]);
  });

  it('converts to engine units and ignores observations after the data date', () => {
    expect(column('treasury10y')[ROWS - 1]).toBe(0.04);
    expect(column('savingRate')[0]).toBe(0.05);
    expect(column('consumerPriceIndex')[ROWS - 1]).toBeCloseTo(100 * INDEX_PACE ** (END - FIRST), 9);
    expect(column('realGdp')[ROWS - 1]).toBeCloseTo(100e9 * OTHER_PACE ** (monthNumber('2026-04') - FIRST), 0);
    expect(column('realGdp')[ROWS - 2]).toBe(column('realGdp')[ROWS - 1]);
    expect(meta('realGdp')).toMatchObject({ frequency: 'quarterly', unit: 'dollars', firstRow: 0, lastRow: ROWS - 1, estimatedFromRow: null });
    expect(column('recession')[row('2020-04')]).toBe(1);
  });

  it('computes growth and spreads', () => {
    expect(column('cpiInflation12m')[ROWS - 1]).toBeCloseTo(INDEX_PACE ** 12 - 1, 9);
    expect(column('cpiInflation1m')[ROWS - 1]).toBeCloseTo(INDEX_PACE ** 12 - 1, 9);
    expect(column('realGdpGrowth')[ROWS - 1]).toBeCloseTo(OTHER_PACE ** 12 - 1, 9);
    expect(meta('realGdpGrowth')).toMatchObject({ frequency: 'quarterly', unit: 'rate', firstRow: 3 });
    expect(column('mortgageSpread')[ROWS - 1]).toBe(0);
    expect(meta('equityReturn12m')?.estimatedFromRow).toBe(row('2026-01'));
  });

  it('carries the stress test series on to the data date and marks the estimates', () => {
    const from = row('2026-01');
    expect(meta('equityIndex')).toMatchObject({ frequency: 'quarterly', lastRow: ROWS - 1, estimatedFromRow: from });
    // Equity: the baseline scenario, as no SP500 file is supplied.
    expect(column('equityIndex')[ROWS - 1]).toBe(1000 + 10 * (Q(2026, 2) - Q(2010, 1)));
    expect(assets.summary.splices.equity).toMatchObject({ method: 'baseline', lastReported: '2025Q4', chainFile: 'data/raw/macro/fred/SP500.csv' });
    expect(assets.summary.splices.equity.quarters.map((entry) => entry.quarter)).toEqual(['2026Q1', '2026Q2']);
    // Commercial real estate: the level a year earlier times the 4% change.
    expect(column('crePriceIndex')[ROWS - 1]).toBeCloseTo((300 + Q(2025, 2) - Q(2010, 1)) * 1.04, 9);
    expect(column('crePriceIndex')[from - 1]).toBe(300 + Q(2025, 4) - Q(2010, 1));
    // BBB: the index yield of 4% plus the 2-point gap of the shared quarters.
    expect(column('bbbYield')[ROWS - 1]).toBeCloseTo(0.06, 12);
    expect(assets.summary.splices.bbb.gap).toBeCloseTo(0.02, 12);
    expect(assets.summary.splices.bbb.overlapQuarters).toBe(Q(2025, 4) - Q(2012, 1) + 1);
  });

  it('chains the equity index by the supplied index when there is one', () => {
    const sp500 = Array.from({ length: END - monthNumber('2025-10') + 1 }, (_, i) => ({ date: date(monthNumber('2025-10') + i, 28), value: 100 + 10 * i }));
    const chained = buildMacro(inputs({ fred: new Map([...fred(), ['SP500', sp500]]) }), config);
    // December 2025 closes at 120, June 2026 at 180.
    expect(decodeColumns(chained.history).columns['equityIndex']?.[ROWS - 1]).toBeCloseTo((1000 + 10 * (Q(2025, 4) - Q(2010, 1))) * 1.5, 9);
    expect(chained.summary.splices.equity.method).toBe('chained');
    expect(chained.historyMeta.columns.find((entry) => entry.name === 'equityIndex')?.source).toMatch(/growth of FRED SP500/);
    expect(renderMacroReport(chained)).not.toContain('not market data');
    expect(() => buildMacro(inputs({ fred: new Map([...fred(), ['SP500', sp500.slice(3)]]) }), config)).toThrow(/SP500\.csv has no value for the end of 2025Q4/);
  });

  it('passes the cross-checks against the stress test history', () => {
    expect(assets.summary.gates.every((gate) => gate.pass)).toBe(true);
    expect(assets.summary.crossChecks).toHaveLength(config.crossChecks.length);
    for (const check of assets.summary.crossChecks) expect(check.medianGap).toBeLessThan(1e-9);
    expect(assets.summary.crossChecks[0]?.quarters).toBe(Q(2025, 4) - Q(2012, 1) + 1);
  });

  it('fails a cross-check when a series is not what the stress test history reports', () => {
    const history = stressRows('Actual', Q(2010, 1), Q(2025, 4), { '10-year Treasury yield': () => 4.5 });
    const off = buildMacro(inputs({ stress: { ...inputs().stress, history } }), config);
    const failed = off.summary.gates.filter((gate) => !gate.pass);
    expect(failed.map((gate) => gate.label)).toEqual(['10-year Treasury yield: typical gap to the stress test history']);
    expect(failed[0]?.value).toMatch(/^0\.500 points/);
  });

  it('fills a month the source left blank and says so', () => {
    const gappy = fred();
    gappy.set('UNRATE', (gappy.get('UNRATE') ?? []).filter((entry) => entry.date !== '2025-10-01'));
    const filled = buildMacro(inputs({ fred: gappy }), config);
    expect(filled.historyMeta.columns.find((entry) => entry.name === 'unemploymentRate')?.filledRows).toEqual([row('2025-10')]);
    expect(decodeColumns(filled.history).columns['unemploymentRate']?.[row('2025-10')]).toBeCloseTo(0.04, 12);
    expect(renderMacroReport(filled)).toContain('blank in the file, filled in: 2025-10');
  });

  it('stops with the file names when required files are missing, and goes on without optional ones', () => {
    expect(() => buildMacro(inputs({ fred: without('UNRATE', 'GS10') }), config)).toThrow(/Missing raw files:\n {2}data\/raw\/macro\/fred\/GS10\.csv\n {2}data\/raw\/macro\/fred\/UNRATE\.csv/);
    const partial = buildMacro(inputs({ fred: without('GS3M', 'DRTSCILM') }), config);
    expect(partial.summary.skipped.map((entry) => entry.id)).toEqual(['treasury3m', 'sloosCiLarge']);
    expect(partial.historyMeta.columns.some((entry) => entry.name === 'treasury3m')).toBe(false);
  });

  it('stops when a required series ends before the data date, but keeps an optional one that does', () => {
    const stale = fred();
    stale.set('GS10', (stale.get('GS10') ?? []).filter((entry) => entry.date < '2026-05-01'));
    expect(() => buildMacro(inputs({ fred: stale }), config)).toThrow(/GS10\.csv ends at 2026-04; the data date is 2026-06-30/);
    const ended = fred();
    ended.set('DRTSCREL', (ended.get('DRTSCREL') ?? []).filter((entry) => entry.date < '2013-10-01'));
    const kept = buildMacro(inputs({ fred: ended }), config);
    expect(kept.historyMeta.columns.find((entry) => entry.name === 'sloosCreAllTo2013')?.lastRow).toBe(row('2013-09'));
    expect(kept.initialState.values['sloosCreAllTo2013']).toBeUndefined();
    expect(kept.initialState.recent.series['sloosCreAllTo2013']).toBeUndefined();
  });

  it('rejects a value its unit cannot hold', () => {
    const wrongScale = macroConfigSchema.parse({ ...config, series: config.series.map((series) => (series.id === 'treasury10y' ? { ...series, scale: 1 } : series)) });
    expect(() => buildMacro(inputs(), wrongScale)).toThrow(/treasury10y: 4 is not a valid rate/);
  });

  it('holds short histories to the gate unless the series is marked', () => {
    const short = fred();
    short.set('GS2', (short.get('GS2') ?? []).filter((entry) => entry.date >= '2025-01-01'));
    const gate = buildMacro(inputs({ fred: short }), config).summary.gates.at(-1);
    expect(gate).toMatchObject({ label: 'Shortest history among the required series (treasury2y)', value: '18 months', pass: false });
    const marked = fred();
    marked.set('EXHOSLUSM495S', (marked.get('EXHOSLUSM495S') ?? []).filter((entry) => entry.date >= '2025-10-01'));
    expect(buildMacro(inputs({ fred: marked }), config).summary.gates.every((entry) => entry.pass)).toBe(true);
  });
});

describe('macro initial state', () => {
  const short = fred();
  short.set('EXHOSLUSM495S', (short.get('EXHOSLUSM495S') ?? []).filter((entry) => entry.date >= '2025-10-01'));
  const assets = buildMacro(inputs({ fred: short }), config);
  const state = assets.initialState;

  it('gives every current series its value at the data date', () => {
    expect(state).toMatchObject({ asOf: '2026-06-30', month: '2026-06' });
    expect(Object.keys(state.values)).toEqual(assets.historyMeta.columns.map((entry) => entry.name));
    expect(state.values['fedFundsTargetUpper']).toEqual({ value: 0.04, estimated: false });
    expect(state.values['equityIndex']?.estimated).toBe(true);
    expect(state.values['crePriceIndex']?.estimated).toBe(true);
  });

  it('repeats the latest months, with null before a series begins', () => {
    expect(state.recent).toMatchObject({ months: config.recentMonths, start: monthLabel(END - config.recentMonths + 1) });
    const homes = state.recent.series['existingHomeSales'] ?? [];
    expect(homes).toHaveLength(config.recentMonths);
    expect(homes.filter((value) => value !== null)).toHaveLength(9);
    expect(homes.at(-1)).toBe(state.values['existingHomeSales']?.value);
    expect(state.recent.series['treasury10y']).toEqual(Array(config.recentMonths).fill(0.04));
  });

  it('dates the expansion from the last recession month', () => {
    expect(state.regime).toMatchObject({ state: 'expansion_late', inRecession: false, lastPeak: '2020-02', lastTrough: '2020-04', ageMonths: 74 });
    const i = state.regime.indicators;
    expect(i.unemploymentRise).toBeCloseTo(0, 12);
    expect(i.termSpread).toBe(0);
    expect(i.curveInversionMonths).toBe(0);
    expect(i.realPolicyRate).toBeCloseTo(0.04 - (INDEX_PACE ** 12 - 1), 9);
    expect(i.oilPriceChange12m).toBeCloseTo(OTHER_PACE ** 12 - 1, 9);
    expect(i.equityDrawdown).toBe(0);
    // Bank credit and GDP grow at the same pace; GDP is a quarterly step, so the ratio wobbles within the quarter.
    expect(Math.abs(i.creditToGdpGap)).toBeLessThan(0.02);
  });

  it('names the stage of the cycle by its age', () => {
    const stateWhen = (first: string, last: string) =>
      buildMacro(inputs({ fred: fred((month) => month >= monthNumber(first) && month <= monthNumber(last)) }), config).initialState.regime;
    expect(stateWhen('2025-03', '2025-08')).toMatchObject({ state: 'recovery', ageMonths: 10, lastPeak: '2025-02', lastTrough: '2025-08' });
    expect(stateWhen('2023-01', '2023-09')).toMatchObject({ state: 'expansion_early', ageMonths: 33 });
    expect(stateWhen('2021-01', '2021-06')).toMatchObject({ state: 'expansion_mid', ageMonths: 60 });
    expect(stateWhen('2026-02', '2026-08')).toMatchObject({ state: 'recession', inRecession: true, lastPeak: '2026-01', lastTrough: null, ageMonths: 5 });
    expect(() => stateWhen('2031-01', '2031-02')).toThrow(/holds no recession/);
    expect(() => stateWhen('2011-06', '2012-03')).toThrow(/began before the history does/);
  });

  it('counts months with the curve inverted and the rise in unemployment', () => {
    const moved = fred();
    moved.set('GS10', (moved.get('GS10') ?? []).map((entry) => (entry.date >= '2024-01-01' && entry.date < '2024-06-01' ? { ...entry, value: 3 } : entry)));
    moved.set('UNRATE', (moved.get('UNRATE') ?? []).map((entry) => (entry.date >= '2026-04-01' ? { ...entry, value: 4.6 } : entry)));
    const i = buildMacro(inputs({ fred: moved }), config).initialState.regime.indicators;
    expect(i.curveInversionMonths).toBe(5);
    expect(i.unemploymentRise).toBeCloseTo(0.006, 12);
  });
});

describe('macro scenarios', () => {
  const assets = buildMacro(inputs(), config);

  it('holds both paths in engine units from the last quarter of history', () => {
    const { scenarios } = assets;
    expect(scenarios.jumpOff.quarter).toBe('2025Q4');
    expect(scenarios.jumpOff.values['unemploymentRate']).toBe(0.04);
    expect(scenarios.variables).toHaveLength(16);
    expect(scenarios.scenarios.map((scenario) => scenario.id)).toEqual(['baseline', 'severelyAdverse']);
    expect(scenarios.scenarios[0]?.quarters).toEqual(Array.from({ length: 13 }, (_, i) => quarterLabel(Q(2026, 1) + i)));
    expect(scenarios.scenarios[1]?.values['unemploymentRate']?.[4]).toBe(0.1);
    expect(scenarios.scenarios[1]?.values['equityIndex']?.[0]).toBe(815);
  });

  it('measures the severely adverse scenario from its starting point', () => {
    const severe = assets.summary.severelyAdverse;
    expect(severe).toMatchObject({ jumpOff: '2025Q4', quarters: 13, peakUnemployment: 0.1 });
    expect(severe.unemploymentRise).toBeCloseTo(0.06, 12);
    expect(severe.realGdpPeakToTrough).toBeCloseTo(0.96 ** 0.5 - 1, 12);
    expect(severe.housePrices).toBeCloseTo(-0.3, 12);
    expect(severe.crePrices).toBeCloseTo(181.5 / (300 + Q(2025, 4) - Q(2010, 1)) - 1, 12);
    expect(severe.equityPrices).toBeCloseTo(815 / (1000 + 10 * (Q(2025, 4) - Q(2010, 1))) - 1, 12);
  });

  it('rejects a scenario that does not follow on from the history', () => {
    const late = { ...inputs().stress, baseline: stressRows('Supervisory Baseline', Q(2026, 2), Q(2029, 1)) };
    expect(() => buildMacro(inputs({ stress: late, fred: new Map([...fred(), ['SP500', [{ date: '2025-12-31', value: 1 }, { date: '2026-03-31', value: 1 }, { date: '2026-06-30', value: 1 }]]]) }), config)).toThrow(
      /baseline file: expected 2026Q1, found 2026Q2/,
    );
    const blank = { ...inputs().stress, severelyAdverse: stressRows('Supervisory Severely Adverse', Q(2026, 1), Q(2029, 1), { 'Prime rate': () => null }) };
    expect(() => buildMacro(inputs({ stress: blank }), config)).toThrow(/severely adverse file: no Prime rate for 2026Q1/);
  });
});

describe('macro report', () => {
  const html = renderMacroReport(buildMacro(inputs(), config));

  it('warns that the latest equity quarters are not market data', () => {
    expect(html).toContain('not market data');
    expect(html).toContain('data/raw/macro/fred/SP500.csv');
  });

  it('lists the regime, the series and what is not supplied', () => {
    expect(html).toContain('<strong>Late expansion</strong>');
    expect(html).toContain('the expansion is 74 months old');
    expect(html).toContain('<td>treasury10y</td><td>4.00%</td>');
    expect(html).toContain('Consumer sentiment');
    expect(html).not.toContain('FAIL');
  });
});
