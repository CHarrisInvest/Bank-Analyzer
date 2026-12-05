/**
 * Calibration report (22_calibration_and_validation.md): runs the model many times and prints what
 * it does against the bands in config.
 *
 *   pnpm sim:calibrate --layer macro
 *   pnpm sim:calibrate --layer macro --seeds 30 --years 40 --setting turbulent
 *
 * Reads the starting data from the shipped data assets; nothing is fetched.
 */
import { ECONOMIC_VOLATILITIES, macroModelConfig, outlookConfig, type EconomicVolatility } from '@denovo/config';
import { currentDataSchema, macroInitialStateSchema, type MacroInitialState } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildMacroModel, measureMacro, measureRecession } from '../src/index';

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    layer: { type: 'string', default: 'macro' },
    seeds: { type: 'string', default: '30' },
    years: { type: 'string', default: '40' },
    setting: { type: 'string', default: 'historical' },
    data: { type: 'string' },
  },
});

function fail(message: string): never {
  console.error(`sim:calibrate: ${message}`);
  process.exit(1);
}
if (args.layer !== 'macro') fail(`only the macro layer exists so far, got "${args.layer}"`);
if (!(ECONOMIC_VOLATILITIES as readonly string[]).includes(args.setting)) fail(`--setting must be one of ${ECONOMIC_VOLATILITIES.join(', ')}`);

function startingData(): MacroInitialState {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(args.data ?? resolve(here, '../../../apps/web/public/data'));
  const read = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(resolve(root, file), 'utf8'));
    } catch {
      return fail(`cannot read ${resolve(root, file)}. Build the data assets first, or point --data at them.`);
    }
  };
  const current = currentDataSchema.parse(read('current.json'));
  return macroInitialStateSchema.parse(read(`${current.dataVersion}/macro/initial-state.json`));
}

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const model = buildMacroModel(macroModelConfig, outlookConfig);
const initial = startingData();
const started = performance.now();
const m = measureMacro(model, initial, { seeds: Number(args.seeds), years: Number(args.years), setting: args.setting as EconomicVolatility });
console.log(`${args.seeds} seeds x ${args.years} years, ${args.setting} (${((performance.now() - started) / 1000).toFixed(1)} s)\n`);
console.log(`Recession share of months      ${pct(m.recessionShare)}`);
console.log(`Expansion length, years        mean ${m.expansionYears.mean.toFixed(1)}, p10 ${m.expansionYears.p10.toFixed(1)}, p90 ${m.expansionYears.p90.toFixed(1)}  (${m.expansionYears.count} expansions)`);
console.log(`Recession length, months       mean ${m.recessionMonths.mean.toFixed(1)}, ${m.recessionMonths.shortest} to ${m.recessionMonths.longest}`);
console.log(`Severity mix                   ${Object.entries(m.severityShares).map(([k, v]) => `${k} ${pct(v, 0)}`).join(', ')}`);
console.log(`Recessions after an inversion  ${pct(m.shareOfRecessionsAfterInversion, 0)}`);
console.log(`Unemployment                   mean ${pct(m.unemployment.mean)}, sd ${pct(m.unemployment.sd)}, ${pct(m.unemployment.lowest)} to ${pct(m.unemployment.highest)}`);
console.log(`Inflation, 12 months           mean ${pct(m.inflation.mean)}, sd ${pct(m.inflation.sd)}, over 4% in ${pct(m.inflation.shareOver4, 0)} of months, year-on-year correlation ${m.inflation.yearOnYearCorrelation.toFixed(2)}`);
console.log(`Policy rate (lower bound)      mean ${pct(m.policyRate.mean, 2)}, sd ${pct(m.policyRate.sd, 2)}, at the floor ${pct(m.policyRate.shareAtFloor, 0)}`);
console.log(`10-year yield                  mean ${pct(m.tenYear.mean, 2)}, sd ${pct(m.tenYear.sd, 2)}`);
console.log(`10-year less 3-month           mean ${pct(m.slope.mean, 2)}, sd ${pct(m.slope.sd, 2)}, inverted ${pct(m.slope.shareInverted, 0)}`);
console.log(`Real growth                    mean ${pct(m.realGrowth.mean)}, quarterly sd ${pct(m.realGrowth.quarterlySd)}`);
console.log(`Equities                       ${pct(m.equity.yearlyReturn)} a year, sd ${pct(m.equity.yearlySd)}, worst drawdown ${pct(m.equity.worstDrawdown, 0)}`);
console.log(`House prices                   ${pct(m.housePrices.yearlyGrowth)} a year, falling in ${pct(m.housePrices.shareOfYearsFalling, 0)} of years`);
console.log(`Commercial property            ${pct(m.crePrices.yearlyGrowth)} a year`);
console.log(`BBB spread                     mean ${pct(m.spread.mean, 2)}, p95 ${pct(m.spread.p95, 2)}`);
console.log(`Volatility index               mean ${m.volatilityIndex.mean.toFixed(1)}, p95 ${m.volatilityIndex.p95.toFixed(1)}`);
console.log(`Mortgage spread                mean ${pct(m.mortgageSpread.mean, 2)}\n`);

console.log('By severity (stochastic runs):  n   months  unemployment  equities  houses  property   GDP   spread  volatility');
for (const severity of macroModelConfig.regime.severities) {
  const group = m.recessions.filter((r) => r.severity === severity.id);
  if (group.length === 0) continue;
  const avg = (pick: (r: (typeof group)[number]) => number) => group.reduce((sum, r) => sum + pick(r), 0) / group.length;
  console.log(`  ${severity.id.padEnd(10)} ${String(group.length).padStart(20)} ${avg((r) => r.months).toFixed(0).padStart(7)} ${('+' + pct(avg((r) => r.unemploymentRise))).padStart(12)} ${pct(avg((r) => r.equity), 0).padStart(9)} ${pct(avg((r) => r.housePrices), 0).padStart(7)} ${pct(avg((r) => r.crePrices), 0).padStart(9)} ${pct(avg((r) => r.realGdp)).padStart(6)} ${pct(avg((r) => r.spread), 2).padStart(8)} ${avg((r) => r.volatility).toFixed(0).padStart(8)}`);
}
console.log('\nA recession of each severity started in a quiet economy (no random parts), demand-led:');
for (const severity of macroModelConfig.regime.severities) {
  const r = measureRecession(model, initial, { severity: severity.id, type: 'demand' });
  console.log(`  ${severity.id.padEnd(10)} ${String(r.months).padStart(3)} months, unemployment +${pct(r.unemploymentRise)} to ${pct(r.peakUnemployment)}, equities ${pct(r.equity, 0)}, houses ${pct(r.housePrices, 0)}, property ${pct(r.crePrices, 0)}, GDP ${pct(r.realGdp)}, spread ${pct(r.spread, 2)}, volatility ${r.volatility.toFixed(0)}`);
}
