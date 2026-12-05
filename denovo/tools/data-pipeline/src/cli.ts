import { loadGeographyConfig } from './geo/config';
import { runGeographyStage } from './geo/build';
import { processedDir, rawDir } from './paths';
import { checkInventory, formatReport } from './raw/check';
import { RAW_INVENTORY } from './raw/inventory';

/** Roadmap phase the build currently targets; raise it as later phases start consuming R+ files. */
const CURRENT_PHASE = 0;

/** Phase 0 stages still to be written. `data:build` is a partial build until this list is empty. */
const PENDING_STAGES = [
  'SOD ingest, identity and fake names',
  'county features',
  'deposit TAM and credit unions',
  'loan and fee TAM seeds',
  'bank seeds',
  'macro history and initial state',
  'asset manifest and shipping',
];

function phaseArg(args: readonly string[]): number {
  const index = args.indexOf('--phase');
  if (index === -1) return CURRENT_PHASE;
  const value = Number(args[index + 1]);
  if (!Number.isInteger(value) || value < 0) throw new Error('--phase expects a non-negative integer');
  return value;
}

async function main(): Promise<number> {
  const [command, ...args] = process.argv.slice(2);
  if (command !== 'check' && command !== 'build') {
    console.error('Usage: data-pipeline <check|build> [--phase N]');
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

  console.log(`\nPARTIAL BUILD: stages not yet implemented: ${PENDING_STAGES.join('; ')}.`);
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
