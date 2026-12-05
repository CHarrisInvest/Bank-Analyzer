import { rawDir } from './paths';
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
  if (command !== 'check' && command !== 'build') {
    console.error('Usage: data-pipeline <check|build> [--phase N]');
    return 2;
  }
  const report = await checkInventory(rawDir(), RAW_INVENTORY, phaseArg(args));
  console.log(formatReport(report));
  if (report.blocking.length > 0) return 1;
  if (command === 'build') {
    // Builders are registered here as each pipeline stage lands (geography is next).
    console.error('\ndata:build: the raw-file gate passed, but no asset builders exist yet, so nothing was built.');
    return 1;
  }
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  },
);
