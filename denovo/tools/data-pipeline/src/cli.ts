import { loadBacktestConfig, runBacktestStage } from './backtest/build';
import { runDepositsStage } from './deposits/build';
import { loadDepositsConfig } from './deposits/config';
import { dollars } from './deposits/report';
import { runCountyFeaturesStage } from './features/build';
import { loadCountyFeaturesConfig } from './features/config';
import { loadGeographyConfig } from './geo/config';
import { runGeographyStage } from './geo/build';
import { loadInstitutionsConfig, runInstitutionsStage } from './institutions/build';
import { gameConfig } from '@denovo/config';
import { runMacroStage } from './macro/build';
import { runCreditHistoryStage } from './macro/credit-history';
import { loadMacroConfig } from './macro/config';
import { runRegionalStage } from './regional/build';
import { loadRegionalConfig } from './regional/config';
import { formatValue } from './macro/report';
import { runBankSeedsStage } from './seeds/build';
import { loadBankSeedsConfig } from './seeds/config';
import { runShippingStage } from './ship/build';
import { loadShippingConfig } from './ship/config';
import { runLoanFeeTamStage } from './tam/build';
import { loadLoanFeeTamConfig } from './tam/config';
import { appDataDir, processedDir, rawDir } from './paths';
import { checkInventory, formatReport } from './raw/check';
import { RAW_INVENTORY } from './raw/inventory';

/** Roadmap phase the build currently targets; raise it as later phases start consuming R+ files. */
const CURRENT_PHASE = 0;

function phaseArg(args: readonly string[]): number {
  const index = args.indexOf('--phase');
  if (index === -1) return CURRENT_PHASE;
  const value = Number(args[index + 1]);
  if (!Number.isInteger(value) || value < 0) throw new Error('--phase expects a non-negative integer');
  return value;
}

async function main(): Promise<number> {
  const [command, ...args] = process.argv.slice(2);
  if (command !== 'check' && command !== 'build' && command !== 'backtest') {
    console.error('Usage: data-pipeline <check|build|backtest> [--phase N]');
    return 2;
  }
  const report = await checkInventory(rawDir(), RAW_INVENTORY, phaseArg(args));
  console.log(formatReport(report));
  if (report.blocking.length > 0) return 1;
  if (command === 'check') return 0;

  console.log('\nGeography');
  const geography = await runGeographyStage(rawDir(), processedDir(), await loadGeographyConfig());
  const g = geography.summary;
  console.log(
    `  ${g.shapefileCounties} counties + ${g.pointMarkets} point markets, ${g.states} states, ` +
      `${g.cbsas} CBSAs (${g.metros} metro, ${g.micros} micro), ${g.csas} CSAs`,
  );
  console.log(`  ${g.borderPairs} bordering pairs, ${g.isolated.length} counties with no border, ${g.neighborPairs} pairs within range`);
  for (const lod of g.lods) {
    console.log(`  ${lod.file}: ${(lod.gzipBytes / 1024).toFixed(0)} KB gzipped (budget ${(lod.maxGzipBytes / 1024).toFixed(0)} KB)`);
  }
  console.log(`  geo-index.json: ${(g.geoIndexGzipBytes / 1024).toFixed(0)} KB gzipped; neighbors.bin: ${(g.neighborsGzipBytes / 1024).toFixed(0)} KB gzipped`);
  for (const file of geography.files) console.log(`  wrote ${file}`);

  console.log('\nInstitutions');
  const institutions = await runInstitutionsStage(rawDir(), processedDir(), geography.context, await loadInstitutionsConfig());
  const s = institutions.assets.summary;
  console.log(`  ${s.banks} banks, ${s.holdingCompanies} holding companies, ${s.branches} offices, ${(s.totalDeposits / 1e12).toFixed(3)} trillion deposits`);
  console.log(`  ${s.countyRemaps.length} county remaps, ${s.centroidPlacements.length} offices placed at county centroid, ${s.depositMismatches.length} banks off the file total by more than rounding`);
  console.log(`  listing: holding companies ${JSON.stringify(s.listing.holdingCompanies)}, banks ${JSON.stringify(s.listing.banks)}, ${s.listing.unmatched.length} unmatched rows`);
  for (const [label, count] of Object.entries(s.names.counts)) console.log(`  ${label}: ${count}`);
  for (const file of institutions.files) console.log(`  wrote ${file}`);

  console.log('\nCounty features');
  const countyFeatures = await runCountyFeaturesStage(rawDir(), processedDir(), geography.context, await loadCountyFeaturesConfig());
  const f = countyFeatures.assets.summary;
  for (const file of f.files) console.log(`  ${file.file}: ${file.columns} columns, ${(file.gzipBytes / 1024).toFixed(0)} KB gzipped`);
  for (const source of f.joins) console.log(`  ${source.title}: ${source.matched} of ${f.counties} markets covered`);
  for (const check of f.nationalChecks) console.log(`  ${check.label}: counties within ${(Math.abs(check.gap) * 100).toFixed(3)}% of the state totals`);
  console.log(`  ${f.assumptions.length} figures rest on config assumptions (see reports/county-features.html)`);
  for (const file of countyFeatures.files) console.log(`  wrote ${file}`);

  console.log('\nDeposit market and credit unions');
  const deposits = await runDepositsStage(
    rawDir(),
    processedDir(),
    geography.context,
    institutions.assets,
    countyFeatures.assets,
    await loadDepositsConfig(),
  );
  const d = deposits.assets.summary;
  console.log(
    `  bank deposits ${dollars(d.totals.sod)}: ${dollars(d.totals.branch)} through branches, ${dollars(d.totals.channels.corporate)} corporate, ` +
      `${dollars(d.totals.channels.digital)} digital, ${dollars(d.totals.channels.custodial)} custodial`,
  );
  console.log(`  ${d.classified.length} banks not classed as branch retail; deposit potential fitted on ${d.potential.fitCounties} counties`);
  console.log(
    `  ${d.creditUnions.kept} credit unions with ${dollars(d.totals.creditUnions)}; unbanked potential ${dollars(d.totals.unbanked)}; ` +
      `deposit market ${dollars(d.totals.tam)}`,
  );
  for (const gate of d.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of deposits.files) console.log(`  wrote ${file}`);

  console.log('\nLoan and fee markets');
  const tamConfig = await loadLoanFeeTamConfig();
  const tam = await runLoanFeeTamStage(rawDir(), processedDir(), geography.context, institutions.assets, countyFeatures.assets, deposits.assets, tamConfig);
  const t = tam.assets.summary;
  const owed = t.loans.reduce((total, loan) => total + loan.stock, 0);
  const bankLoans = t.loans.reduce((total, loan) => total + loan.banks, 0);
  console.log(
    `  ${t.loans.length} county loan markets: ${dollars(owed)} owed, ${dollars(bankLoans)} of it to banks; ` +
      `${dollars(t.callReport.assigned - bankLoans)} of bank loans in national pools`,
  );
  for (const group of t.hmda.groups) console.log(`  HMDA ${group.group}: ${dollars(group.national)} a year`);
  for (const entry of t.smallLoans) console.log(`  ${entry.label}: ${dollars(entry.bankStock)} owed to banks, ${dollars(entry.bankFlow)} lent in a year`);
  for (const fee of t.fees) console.log(`  ${fee.label}: ${fee.unit === 'dollars' ? dollars(fee.national) : Math.round(fee.national).toLocaleString('en-US')}`);
  for (const gate of t.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of tam.files) console.log(`  wrote ${file}`);

  // The backtest's inputs: the same banks as an earlier quarter showed them. Nothing of it is shipped.
  if (command === 'backtest') {
    console.log('\nBacktest inputs');
    const backtest = await runBacktestStage(rawDir(), processedDir(), institutions.assets, deposits.assets, tam.assets, tamConfig, await loadBankSeedsConfig(), await loadMacroConfig(), await loadBacktestConfig());
    const k = backtest.summary;
    console.log(`  ${k.filed} of ${k.banks} banks seeded from call reports of ${k.quarters[0]} to ${k.quarters.at(-1)}`);
    console.log(`  assets ${dollars(k.totals.assets)}, loans ${dollars(k.totals.loans)}, deposits ${dollars(k.totals.deposits)}, equity ${dollars(k.totals.equity)}`);
    console.log(`  ${k.months} months of the economy as it went, to ${k.through}; ${k.mergers} banks took over another institution on the way`);
    for (const gate of k.gates) console.log(`  ${gate.pass ? 'ok  ' : 'NOTE'} ${gate.label}: ${gate.value} (${gate.limit})`);
    for (const file of backtest.files) console.log(`  wrote ${file}`);
    console.log('\nBACKTEST INPUTS WRITTEN. Run pnpm sim:calibrate --layer agents.');
    return 0;
  }

  console.log('\nBank seeds');
  const seeds = await runBankSeedsStage(rawDir(), processedDir(), institutions.assets, deposits.assets, tam.assets, tamConfig, await loadBankSeedsConfig());
  const b = seeds.assets.summary;
  console.log(`  ${b.filed} of ${b.banks} banks seeded from call reports of ${b.quarters[0]} to ${b.quarters.at(-1)}`);
  console.log(`  assets ${dollars(b.totals.assets)}, loans ${dollars(b.totals.loans)}, deposits ${dollars(b.totals.deposits)}, equity ${dollars(b.totals.equity)}, net income ${dollars(b.totals.netIncome)} a year`);
  console.log(`  ${b.footprintPairs} bank and county loan positions; ${b.holdingCompanies.count} holding companies, ${b.holdingCompanies.sources.find((source) => source.source === 'none')?.count ?? 0} without a filing`);
  for (const gate of b.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of seeds.files) console.log(`  wrote ${file}`);

  console.log('\nMacro history and initial state');
  const macro = await runMacroStage(rawDir(), processedDir(), await loadMacroConfig());
  const m = macro.assets.summary;
  const now = (name: string): string => {
    const series = m.series.find((entry) => entry.name === name);
    return series ? formatValue(series.value, series.unit) : 'not built';
  };
  console.log(`  ${m.series.length} series, ${m.start} to ${m.end} (${m.rows} months); ${m.skipped.length} optional files not supplied`);
  console.log(
    `  at the start: federal funds target ${now('fedFundsTargetLower')} to ${now('fedFundsTargetUpper')}, 10-year Treasury ${now('treasury10y')}, ` +
      `mortgage ${now('mortgage30y')}, unemployment ${now('unemploymentRate')}, inflation over 12 months ${now('cpiInflation12m')}`,
  );
  console.log(`  regime: ${m.regime.state}, ${m.regime.ageMonths} months since ${m.regime.lastTrough ?? m.regime.lastPeak}`);
  if (m.splices.equity.method === 'baseline' && m.splices.equity.quarters.length > 0) {
    console.log(
      `  NOTE: no supplied file has an equity index after ${m.splices.equity.lastReported}; ${m.splices.equity.quarters.map((entry) => entry.quarter).join(' and ')} ` +
        `use the Federal Reserve's baseline scenario. Supply ${m.splices.equity.chainFile} to replace them.`,
    );
  }
  for (const gate of m.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of macro.files) console.log(`  wrote ${file}`);

  console.log('\nCharge-off and delinquency history');
  const creditHistory = await runCreditHistoryStage(rawDir(), processedDir(), gameConfig.dataAsOf);
  const h = creditHistory.assets.history;
  console.log(`  ${h.series.length} series of yearly rates by kind of loan, ${h.start} to ${h.end}: the credit model's calibration target`);
  for (const gate of creditHistory.assets.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of creditHistory.files) console.log(`  wrote ${file}`);

  console.log('\nRegional economy and hazards');
  const regional = await runRegionalStage(processedDir(), geography.context, countyFeatures.assets, macro.assets, await loadRegionalConfig());
  const r = regional.assets.summary;
  console.log(`  ${r.areas.cbsa} metro and micro areas and ${r.areas.restOfState} rest-of-state areas`);
  for (const v of r.variables) {
    console.log(
      `  ${v.label}: ${v.years[0]}-${v.years.at(-1)}, ${(v.levels[0] ?? 0) + (v.levels[1] ?? 0)} counties on their own history; response to the nation ` +
        `${v.beta.p10.toFixed(2)} to ${v.beta.p90.toFixed(2)} (10th to 90th percentile), ${(v.areaShare * 100).toFixed(0)}% of the rest shared within an area`,
    );
  }
  console.log(`  starting unemployment: counties average ${(r.start.unemploymentWeighted * 100).toFixed(2)}% against ${(r.start.unemploymentNational * 100).toFixed(2)}% nationally`);
  console.log(`  ${r.hazards.length} hazards with seasons; ${r.freelyAssociated.length} freely associated markets on config exposure; ${r.assumptions.length} figures rest on judgment (see reports/regional.html)`);
  for (const file of regional.files) console.log(`  wrote ${file}`);

  console.log('\nAsset manifest and shipping');
  const realNames = new Set([...institutions.assets.realNames, ...deposits.assets.creditUnionRealNames]);
  const shipping = await runShippingStage(processedDir(), appDataDir(), realNames, await loadShippingConfig());
  const a = shipping.assets.summary;
  console.log(`  data version ${a.dataVersion}: ${a.assets.length} files shipped, ${a.excluded.length} kept back`);
  console.log(`  ${a.scan.strings} pieces of text in ${a.scan.files} files compared with ${a.scan.realNames} real names`);
  for (const gate of a.gates) console.log(`  ${gate.label}: ${gate.value} (${gate.limit})`);
  for (const file of shipping.files) console.log(`  wrote ${file}`);
  for (const version of shipping.removed) console.log(`  removed earlier version ${version}`);

  console.log('\nBUILD COMPLETE: every stage ran and every check passed.');
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
