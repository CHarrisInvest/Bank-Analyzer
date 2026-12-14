/**
 * Calibration report (22_calibration_and_validation.md): runs the model many times, sets what it
 * does against the bands in config, and writes the result to the console and to an HTML report.
 *
 *   pnpm sim:calibrate
 *   pnpm sim:calibrate --layer macro --setting turbulent
 *   pnpm sim:calibrate --detail            (also the recessions by severity)
 *   pnpm sim:calibrate --layer industry    (the seeded banks against the published start figures)
 *   pnpm sim:calibrate --layer agents      (the backtest: the banks of two years ago played through
 *                                           the economy as it went; needs pnpm data:backtest first.
 *                                           --markets clears them in the county markets as shipped,
 *                                           --backtest names the folder of inputs, --detail lists
 *                                           the largest banks out of band)
 *
 *   pnpm sim:calibrate --layer stress      (every bank through the forecast's severely adverse
 *                                           scenario: each kind of loan's worst quarter against
 *                                           appendix B; --markets clears the county markets)
 *   pnpm sim:calibrate --layer deposits --markets   (the beta backtest: the banks played through the
 *                                           rates of January 2022 to December 2025, against the
 *                                           betas of their filings)
 *   pnpm sim:calibrate --layer runs --markets   (the stress test of deposit runs: where the banks'
 *                                           run scores stand, on which banks runs fall when they are
 *                                           forced on every bank after a year of rising rates, and
 *                                           a bank of the player's built to the pattern of 2023
 *                                           beside an ordinary one; --detail lists more banks)
 *   pnpm sim:calibrate --layer failures --markets   (the failure check: the game's economy on three
 *                                           seeds of ten years, every bank in the county markets;
 *                                           years without a recession, and the worst year of each
 *                                           recession that is not severe, against the bands of
 *                                           regulation/resolution.json, and what the banks earned
 *                                           each year beside 22 §4's ranges; --seeds and --years
 *                                           play more (acceptance's: 30 and 20), --detail lists
 *                                           every failure)
 *   pnpm sim:calibrate --layer operations --markets   (Phase 7's acceptance check: the default bank's
 *                                           cost to win each kind of customer against appendix B §8's
 *                                           anchors, and its efficiency and costs over assets against
 *                                           its size's quartiles as filed; a bank scripted to grow and
 *                                           a commercial bank beside it)
 *   pnpm sim:calibrate --layer credit      (the credit model through the economy as it went since
 *                                           1985 and through the severe scenario, against the
 *                                           Federal Reserve's charge-off rates and appendix B;
 *                                           --out writes each product's fitted level and sharpness,
 *                                           --targets names the charge-off history)
 *
 * Reads the starting data from the shipped data assets; nothing is fetched. Exits with an error
 * when a band is missed under the Historical setting, which the bands are for.
 */
import { assessmentsConfig, ASSESSMENT_PRICINGS, calibrationConfig, capitalConfig, opexConfig, thresholdsConfig, cohortsConfig, craConfig, CRA_RATINGS, creditConfig, examsConfig, marketDynamicsConfig, marketStructureConfig, loanProducts, PCA_CATEGORIES, ECONOMIC_VOLATILITIES, industryConfig, macroModelConfig, outlookConfig, tiersConfig, type EconomicVolatility } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, creditUnionsFileSchema, currentDataSchema, decodeColumns, depositModelsFileSchema, depositTamMetaSchema, geoIndexSchema, geoStatesSchema, loanFeeTamMetaSchema, loanFootprintMetaSchema, macroHistoryMetaSchema, macroInitialStateSchema, type MacroInitialState } from '@denovo/data-schema';
import { runBacktest } from './backtest';
import { runDepositBacktest } from './deposit-backtest';
import { runCreditCalibration } from './credit-calibration';
import { runIndustryStress } from './industry-stress';
import { runRunStress } from './run-stress';
import { runFailures } from './failures';
import { runOperations } from './operations';
import { incomeAssets } from './income-assets';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { againstBands, buildIncomeAreas, createIndustryAssessments, FUND_AT, thresholdLines, buildIndustryModel, buildMarketModel, createIndustryCra, createMarketState, capitalCounts, createIndustryCapital, createIndustrySupervision, industryCreditParts, buildMacroModel, createIndustryMonth, createIndustryState, createMacroState, industryFailures, industryResults, industryStartChecks, industryTotals, macroMeasures, marketRatesOf, measureMacro, pastRatesOf, measureRecession, NO_CYCLE, type CalibrationRow, type EngineAssets } from '../src/index';

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    layer: { type: 'string', default: 'macro' },
    setting: { type: 'string', default: 'historical' },
    data: { type: 'string' },
    out: { type: 'string' },
    earnings: { type: 'boolean', default: false },
    strategies: { type: 'boolean', default: false },
    detail: { type: 'boolean', default: false },
    backtest: { type: 'string' },
    markets: { type: 'boolean', default: false },
    targets: { type: 'string' },
    seeds: { type: 'string' },
    years: { type: 'string' },
  },
});

function fail(message: string): never {
  console.error(`sim:calibrate: ${message}`);
  process.exit(1);
}
if (args.layer !== 'macro' && args.layer !== 'industry' && args.layer !== 'agents' && args.layer !== 'credit' && args.layer !== 'stress' && args.layer !== 'deposits' && args.layer !== 'runs' && args.layer !== 'failures' && args.layer !== 'operations') fail(`--layer must be macro, industry, agents, credit, stress, deposits, runs, failures or operations, got "${args.layer}"`);
if (args.strategies && args.layer !== 'operations') fail('--strategies requires --layer operations');
if (args.earnings && args.layer !== 'operations' && args.layer !== 'failures') fail('--earnings requires --layer operations or failures');
if (!(ECONOMIC_VOLATILITIES as readonly string[]).includes(args.setting)) fail(`--setting must be one of ${ECONOMIC_VOLATILITIES.join(', ')}`);
const setting = args.setting as EconomicVolatility;

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(args.data ?? resolve(here, '../../../apps/web/public/data'));
const readBytes = (file: string): Buffer => {
  try {
    return readFileSync(resolve(root, file));
  } catch {
    return fail(`cannot read ${resolve(root, file)}. Build the data assets first, or point --data at them.`);
  }
};
const read = (file: string): unknown => JSON.parse(readBytes(file).toString('utf8'));
const current = currentDataSchema.parse(read('current.json'));
function startingData(): MacroInitialState {
  return macroInitialStateSchema.parse(read(`${current.dataVersion}/macro/initial-state.json`));
}

/**
 * The seeded industry against the figures published for the starting quarter
 * (22_calibration_and_validation.md §2): first as the filings give them, a year of income, and
 * then as the banks' first simulated quarter comes out with rates held where they start, which
 * is the like-for-like figure, since the published ones are for one quarter.
 */
function industryLayer(): never {
  const macro = buildMacroModel(macroModelConfig, outlookConfig);
  const seeds = bankSeedsMetaSchema.parse(read(`${current.dataVersion}/institutions/seeds.json`));
  const model = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, {
    banks: banksFileSchema.parse(read(`${current.dataVersion}/institutions/banks.json`)),
    seeds: { meta: seeds, table: decodeColumns(readBytes(`${current.dataVersion}/institutions/${seeds.file}`)) },
  }, industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }));
  const economy = createMacroState(macro, startingData(), 'historical');
  const rates = marketRatesOf(macro, economy);
  // As a new game has them: each cohort's rate set by when its loans were made.
  const state = createIndustryState(model, rates, pastRatesOf(macro, economy));
  const totals = industryTotals(model, state);
  const trillions = (amount: number) => `$${(amount / 1e12).toFixed(3)} trillion`;
  console.log(`The industry as seeded for ${model.asOf}: ${totals.banks} banks, assets ${trillions(totals.assets)}, loans ${trillions(totals.loans)}, deposits ${trillions(totals.deposits)}, equity ${trillions(totals.equity)}.\n`);
  const labels: Record<string, string> = { institutions: 'Insured institutions', netInterestMargin: 'Net interest margin, all banks', communityBankNetInterestMargin: 'Net interest margin, community banks', returnOnAssets: 'Return on assets, without one-time items' };
  const checks = industryStartChecks(model, state);
  for (const check of checks) {
    const show = (value: number) => (check.id === 'institutions' ? String(value) : `${(value * 100).toFixed(2)}%`);
    console.log(`${check.pass ? 'ok  ' : 'MISS'}  ${(labels[check.id] ?? check.id).padEnd(42)} ${show(check.value).padStart(8)}   published ${show(check.target)}, within ${show(check.tolerance)}`);
  }
  const failures = industryFailures(model, state);
  console.log(`\n${failures.length === 0 ? 'Every bank ties: assets equal liabilities plus equity, cohorts add up to their books.' : `Banks that do not tie:\n  ${failures.join('\n  ')}`}`);
  const reported = checks.filter((check) => !check.pass).length;
  console.log(reported === 0 ? 'As reported: every figure is within its tolerance.' : `As reported: ${reported} of ${checks.length} figures are outside their tolerance.`);
  // Their capital as filed, measured as the game measures it (10 §2-§4).
  const regulatory = createIndustryCapital(model, capitalConfig);
  const counts = capitalCounts(model, regulatory, state);
  console.log(`Capital as filed: ${PCA_CATEGORIES.map((category, i) => `${counts.byCategory[i]} ${category}`).join(', ')}; ${counts.payoutLimited} held by the conservation buffer in what they may pay out.`);
  // Their ratings as the game opens, from their filings (10 §6.1; 22 §2: the problem banks).
  const supervision = createIndustrySupervision(model, regulatory, examsConfig, creditConfig.concentration, loanProducts);
  supervision.step(state, 0, null);
  const byComposite = [1, 2, 3, 4, 5].map((rating) => Array.from({ length: model.count }, (_, b) => supervision.ratings(state, b)?.composite).filter((composite) => composite === rating).length);
  const problems = supervision.problemBanks(state);
  const { target: problemTarget, tolerance: problemTolerance } = examsConfig.problemBanksAtStart;
  const problemsPass = Math.abs(problems.banks - problemTarget) <= problemTolerance;
  console.log(`Ratings as filed, by composite 1 to 5: ${byComposite.join(', ')}.`);
  console.log(`${problemsPass ? 'ok  ' : 'MISS'}  ${'Problem banks (composite 4 or 5)'.padEnd(42)} ${String(problems.banks).padStart(8)}   published ${problemTarget}, within ${problemTolerance}; $${(problems.assets / 1e9).toFixed(1)}B of assets`);
  // Their ratings under the Community Reinvestment Act as the game opens (10 §13), from their filings and the county markets they lend in.
  const placed = marketAssets();
  const markets = buildMarketModel(marketStructureConfig, marketDynamicsConfig, model, placed);
  const cra = createIndustryCra(model, markets, buildIncomeAreas(craConfig.areas, placed), craConfig, regulatory);
  cra.step(state, createMarketState(markets, model, state), 0);
  const byRating = cra.byRating(state);
  const rated = CRA_RATINGS.reduce((total, id) => total + byRating[id], 0);
  const outstandingShare = rated > 0 ? byRating.outstanding / rated : 0;
  const belowShare = rated > 0 ? (byRating.needsToImprove + byRating.substantialNoncompliance) / rated : 0;
  const { atStart } = craConfig.otherBanks;
  const within = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;
  const craPass = within(outstandingShare, atStart.outstanding) && within(belowShare, atStart.belowSatisfactory);
  console.log(`CRA ratings as filed: ${CRA_RATINGS.map((id) => `${byRating[id]} ${id}`).join(', ')}.`);
  console.log(`${craPass ? 'ok  ' : 'MISS'}  ${'CRA: outstanding, and below satisfactory'.padEnd(42)} ${`${(outstandingShare * 100).toFixed(1)}%, ${(belowShare * 100).toFixed(1)}%`.padStart(12)}   within ${(atStart.outstanding[0] * 100).toFixed(1)}% to ${(atStart.outstanding[1] * 100).toFixed(1)}%, and ${(atStart.belowSatisfactory[0] * 100).toFixed(1)}% to ${(atStart.belowSatisfactory[1] * 100).toFixed(1)}%`);

  // Deposit insurance as the game opens (10 §8): every bank priced from its filings and its ratings, and the fund opened on their insured deposits.
  const insurance = createIndustryAssessments(model, regulatory, assessmentsConfig, thresholdLines(thresholdsConfig, craConfig.sizes, opexConfig.lines.map((line) => line.id)), examsConfig, creditConfig.concentration, loanProducts);
  insurance.open(state, 0, 0);
  const byPricing = ASSESSMENT_PRICINGS.map((_, i) => Array.from(state.assessmentPricing).filter((pricing) => pricing === i).length);
  const least = (assessmentsConfig.schedules[0]?.established[0]?.[0] ?? 0) / 1e4;
  const atLeast = Array.from(state.assessmentRate).filter((rate, b) => state.assessmentPricing[b] === ASSESSMENT_PRICINGS.indexOf('establishedSmall') && rate <= least + 1e-12).length;
  console.log(`Deposit insurance as filed: ${ASSESSMENT_PRICINGS.map((id, i) => `${byPricing[i]} ${id}`).join(', ')}; ${atLeast} established small banks at the least rate; the fund $${((state.fund[FUND_AT.balance] as number) / 1e9).toFixed(1)}B, ${((state.fund[FUND_AT.reserveRatio] as number) * 100).toFixed(2)}% of $${((state.fund[FUND_AT.insured] as number) / 1e12).toFixed(2)} trillion insured.`);

  // The first quarter of play (July to September), nothing in the economy moving.
  const month = createIndustryMonth(model);
  for (const daysInMonth of [31, 31, 30]) {
    month.decide(state, rates);
    month.resolve(state, { rates, cycle: NO_CYCLE, daysInMonth, quarterEnd: daysInMonth === 30 });
  }
  const quarter = industryResults(model, state, 3);
  const untied = industryFailures(model, state);
  const targets = industryConfig.startChecks;
  const simulated = [
    ['Net interest margin, all banks', quarter.netInterestMargin, targets.netInterestMargin],
    ['Net interest margin, community banks', quarter.communityBankNetInterestMargin, targets.communityBankNetInterestMargin],
    ['Return on assets', quarter.returnOnAssets, targets.returnOnAssets],
  ] as const;
  console.log('\nThe first simulated quarter, rates held at the start:');
  let missed = 0;
  for (const [label, value, target] of simulated) {
    const pass = Math.abs(value - target.target) <= target.tolerance;
    if (!pass) missed += 1;
    console.log(`${pass ? 'ok  ' : 'MISS'}  ${label.padEnd(42)} ${(value * 100).toFixed(2).padStart(7)}%   published ${(target.target * 100).toFixed(2)}%, within ${(target.tolerance * 100).toFixed(2)}%`);
  }
  console.log(`      ${'Efficiency ratio'.padEnd(42)} ${(quarter.efficiencyRatio * 100).toFixed(1).padStart(7)}%`);
  console.log(`      ${'Net charge-offs over loans, a year'.padEnd(42)} ${(quarter.chargeOffRate * 100).toFixed(2).padStart(7)}%`);
  // A year of assessments at the rates the banks were priced at as the game opens, on their bases of the quarter's last month.
  const assessed = Array.from(state.assessed).reduce((total, value) => total + value, 0) * 12;
  const [lowest, highest] = assessmentsConfig.otherBanks.atStart;
  const assessedPass = assessed >= lowest && assessed <= highest;
  if (!assessedPass) missed += 1;
  console.log(`${assessedPass ? 'ok  ' : 'MISS'}  ${'Deposit insurance assessments, a year'.padEnd(42)} ${`$${(assessed / 1e9).toFixed(2)}B`.padStart(8)}   within $${(lowest / 1e9).toFixed(0)}B to $${(highest / 1e9).toFixed(0)}B`);
  if (untied.length > 0) console.log(`Banks that do not tie after the quarter:\n  ${untied.join('\n  ')}`);
  console.log(missed === 0 ? '\nPASS: the first simulated quarter is within tolerance of the published figures.' : `\n${missed} of ${simulated.length + 1} simulated figures are outside their tolerance.`);
  process.exit(failures.length > 0 || untied.length > 0 || missed > 0 || !problemsPass || !craPass ? 1 : 0);
}
if (args.layer === 'industry') industryLayer();

/** The county markets as the game loads them, for a backtest that clears the banks in them. */
function marketAssets(): NonNullable<EngineAssets['markets']> {
  const table = (path: string) => decodeColumns(readBytes(`${current.dataVersion}/${path}`));
  const depositTam = depositTamMetaSchema.parse(read(`${current.dataVersion}/markets/deposit-tam.json`));
  const loanTam = loanFeeTamMetaSchema.parse(read(`${current.dataVersion}/markets/loan-fee-tam.json`));
  const loanFootprint = loanFootprintMetaSchema.parse(read(`${current.dataVersion}/institutions/loan-footprint.json`));
  return {
    geo: geoIndexSchema.parse(read(`${current.dataVersion}/geo/geo-index.json`)),
    states: geoStatesSchema.parse(read(`${current.dataVersion}/geo/states.json`)),
    branches: table('institutions/branches.bin'),
    depositModels: depositModelsFileSchema.parse(read(`${current.dataVersion}/institutions/deposit-models.json`)),
    creditUnions: creditUnionsFileSchema.parse(read(`${current.dataVersion}/institutions/credit-unions.json`)),
    depositTam: { meta: depositTam, table: table(`markets/${depositTam.file}`) },
    loanTam: { meta: loanTam, table: table(`markets/${loanTam.file}`) },
    loanFootprint: { meta: loanFootprint, table: table(`institutions/${loanFootprint.file}`) },
    ...incomeAssets(read, readBytes, current.dataVersion),
  };
}
if (args.layer === 'credit') {
  const passed = runCreditCalibration({ dataRoot: root, dataVersion: current.dataVersion, targetsFile: resolve(args.targets ?? resolve(here, '../../../../data/processed/macro/credit-history.json')), ...(args.out ? { out: resolve(args.out) } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'stress') {
  const passed = runIndustryStress({ dataRoot: root, dataVersion: current.dataVersion, ...(args.markets ? { markets: marketAssets() } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'deposits') {
  const passed = runDepositBacktest({ dataRoot: root, dataVersion: current.dataVersion, ...(args.markets ? { markets: marketAssets() } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'runs') {
  const passed = runRunStress({ dataRoot: root, dataVersion: current.dataVersion, detail: args.detail, ...(args.markets ? { markets: marketAssets() } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'failures') {
  const count = (name: 'seeds' | 'years') => {
    const text = args[name];
    if (text === undefined) return undefined;
    const value = Number(text);
    if (!Number.isInteger(value) || value < 1) return fail(`--${name} must be a whole number of at least 1, got "${text}"`);
    return value;
  };
  const seeds = count('seeds');
  const years = count('years');
  const passed = runFailures({ earnings: args.earnings, dataRoot: root, dataVersion: current.dataVersion, detail: args.detail, ...(args.markets ? { markets: marketAssets() } : {}), ...(seeds !== undefined ? { seeds } : {}), ...(years !== undefined ? { years } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'operations') {
  const passed = runOperations({ earnings: args.earnings || args.strategies, strategies: args.strategies, dataRoot: root, dataVersion: current.dataVersion, ...(args.markets ? { markets: marketAssets() } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}
if (args.layer === 'agents') {
  const passed = runBacktest({ dataRoot: root, dataVersion: current.dataVersion, backtestDir: resolve(args.backtest ?? resolve(here, '../../../../data/processed/backtest')), detail: args.detail, ...(args.markets ? { markets: marketAssets() } : {}) }, fail);
  process.exit(passed ? 0 : 1);
}

/**
 * The same figures measured from the data's own history (monthly, 1985 on), where it has the
 * series: what the bands' "since 1985" ranges are set against.
 */
function historical(): Record<string, number> {
  const meta = macroHistoryMetaSchema.parse(read(`${current.dataVersion}/macro/history.json`));
  const table = decodeColumns(readBytes(`${current.dataVersion}/macro/${meta.file}`));
  const series = (name: string): number[] => {
    const column = meta.columns.find((c) => c.name === name);
    const values = table.columns[name];
    if (!column || !values) return [];
    return Array.from(values).slice(column.firstRow, column.lastRow + 1);
  };
  const mean = (v: readonly number[]) => (v.length > 0 ? v.reduce((a, b) => a + b, 0) / v.length : Number.NaN);
  const sd = (v: readonly number[]) => Math.sqrt(mean(v.map((x) => (x - mean(v)) ** 2)));
  const share = (v: readonly number[], test: (x: number) => boolean) => (v.length > 0 ? v.filter(test).length / v.length : Number.NaN);
  const every = (v: readonly number[], step: number) => v.filter((_, i) => i % step === step - 1);
  const yearly = (v: readonly number[]) => every(v, 12).map((x, i, all) => (i === 0 ? Number.NaN : x / (all[i - 1] as number) - 1)).slice(1);
  const inflation = series('cpiInflation12m');
  const lagged = inflation.slice(0, -12);
  const now = inflation.slice(12);
  const [mNow, mLag] = [mean(now), mean(lagged)];
  const tenYear = series('treasury10y');
  const threeMonth = series('treasury3m');
  const slope = tenYear.slice(-Math.min(tenYear.length, threeMonth.length)).map((y, i, all) => y - (threeMonth.slice(-all.length)[i] as number));
  const growth = every(series('realGdpGrowth'), 3);
  return {
    recessionShare: mean(series('recession')),
    unemploymentMean: mean(series('unemploymentRate')),
    inflationMean: mean(inflation),
    inflationSd: sd(inflation),
    inflationPersistence: mean(now.map((x, i) => (x - mNow) * ((lagged[i] as number) - mLag))) / (sd(now) * sd(lagged)),
    policyRateMean: mean(series('fedFundsEffective')),
    policyAtFloor: share(series('fedFundsEffective'), (x) => x <= 0.0025),
    slopeMean: mean(slope),
    slopeInverted: share(slope, (x) => x < 0),
    growthMean: mean(growth),
    growthQuarterlySd: sd(growth),
    equityReturn: mean(yearly(series('equityIndex'))),
    equitySd: sd(yearly(series('equityIndex'))),
    housePriceGrowth: mean(series('housePriceGrowth12m')),
    volatilityMean: mean(series('volatilityIndex')),
  };
}

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const shown = (row: Pick<CalibrationRow, 'unit'>, value: number) => (Number.isFinite(value) ? (row.unit === 'percent' ? pct(value, Math.abs(value) < 0.1 ? 2 : 1) : value.toFixed(2)) : 'not measured');

const model = buildMacroModel(macroModelConfig, outlookConfig);
const initial = startingData();
const { run, bands } = calibrationConfig;
const started = performance.now();
const rows = againstBands(macroMeasures(model, initial, run, setting), bands);
const history = historical();
const past = (row: CalibrationRow) => (history[row.id] === undefined ? '' : shown(row, history[row.id] as number));
const seconds = ((performance.now() - started) / 1000).toFixed(1);
const missed = rows.filter((row) => !row.pass);

console.log(`The economy over ${run.seeds} seeds of ${run.years} years, ${setting} setting (${seconds} s). The survey's figures use ${run.consensusSeeds} seeds.\n`);
const width = Math.max(...rows.map((row) => row.label.length));
console.log(`${''.padEnd(6)}${''.padEnd(width)}  ${'model'.padStart(8)}   ${'band'.padEnd(18)} ${'1985-2026'.padStart(9)}`);
for (const row of rows) console.log(`${row.pass ? 'ok  ' : 'MISS'}  ${row.label.padEnd(width)}  ${shown(row, row.value).padStart(8)}   ${`${shown(row, row.low)} to ${shown(row, row.high)}`.padEnd(18)} ${past(row).padStart(9)}`);
console.log(`\n${missed.length === 0 ? 'PASS: every figure is inside its band.' : `${missed.length} of ${rows.length} figures are outside their bands.`}`);

if (args.detail) {
  const m = measureMacro(model, initial, { seeds: run.seeds, years: run.years, setting });
  console.log('\nRecessions of the runs, by severity:    n  months  unemployment  equities  houses  property    GDP  spread  volatility');
  for (const severity of macroModelConfig.regime.severities) {
    const group = m.recessions.filter((r) => r.severity === severity.id);
    if (group.length === 0) continue;
    const avg = (pick: (r: (typeof group)[number]) => number) => group.reduce((sum, r) => sum + pick(r), 0) / group.length;
    console.log(`  ${severity.id.padEnd(34)} ${String(group.length).padStart(3)} ${avg((r) => r.months).toFixed(0).padStart(7)} ${('+' + pct(avg((r) => r.unemploymentRise))).padStart(13)} ${pct(avg((r) => r.equity), 0).padStart(9)} ${pct(avg((r) => r.housePrices), 0).padStart(7)} ${pct(avg((r) => r.crePrices), 0).padStart(9)} ${pct(avg((r) => r.realGdp)).padStart(6)} ${pct(avg((r) => r.spread), 2).padStart(7)} ${avg((r) => r.volatility).toFixed(0).padStart(11)}`);
  }
  console.log('\nA recession of each severity and type, started in a quiet economy with nothing random:');
  for (const severity of macroModelConfig.regime.severities) {
    for (const type of macroModelConfig.regime.types) {
      const r = measureRecession(model, initial, { severity: severity.id, type: type.id });
      console.log(`  ${`${severity.id}, ${type.id}`.padEnd(32)} ${String(r.months).padStart(2)} months, unemployment +${pct(r.unemploymentRise)} to ${pct(r.peakUnemployment)}, equities ${pct(r.equity, 0)}, houses ${pct(r.housePrices, 0)}, property ${pct(r.crePrices, 0)}, GDP ${pct(r.realGdp)}`);
    }
  }
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Calibration of the economy</title>
<style>
  body { font: 14px/1.45 system-ui, sans-serif; margin: 32px; color: #1d2a26; }
  h1 { font-size: 22px; } p { max-width: 75ch; }
  table { border-collapse: collapse; margin-top: 16px; }
  th, td { padding: 4px 12px; border-bottom: 1px solid #c8d3cb; text-align: left; }
  td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; }
  tr.miss td { background: #fbe9e7; } .miss .verdict { font-weight: 600; }
</style>
<h1>Calibration of the economy</h1>
<p>${run.seeds} seeds of ${run.years} years, ${escape(setting)} setting. The survey's figures use ${run.consensusSeeds} seeds. ${missed.length === 0 ? 'Every figure is inside its band.' : `${missed.length} of ${rows.length} figures are outside their bands.`}</p>
<table>
<thead><tr><th>Figure</th><th class="n">Model</th><th class="n">Low</th><th class="n">High</th><th>Result</th><th class="n">Data, 1985 to 2026</th><th>Where the band comes from</th></tr></thead>
<tbody>
${rows.map((row) => `<tr class="${row.pass ? 'ok' : 'miss'}"><td>${escape(row.label)}</td><td class="n">${shown(row, row.value)}</td><td class="n">${shown(row, row.low)}</td><td class="n">${shown(row, row.high)}</td><td class="verdict">${row.pass ? 'Inside' : 'Outside'}</td><td class="n">${past(row)}</td><td>${escape(row.source)}</td></tr>`).join('\n')}
</tbody>
</table>
</html>
`;
const out = resolve(args.out ?? resolve(here, '../../../../data/processed/reports/calibration-macro.html'));
try {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`Report written to ${out}`);
} catch {
  console.error(`sim:calibrate: could not write the report to ${out}`);
}
if (setting === 'historical' && missed.length > 0) process.exit(1);
