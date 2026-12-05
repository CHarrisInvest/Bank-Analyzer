/**
 * Scale benchmark: `pnpm sim:bench`. Runs the synthetic industry for a few years at the Phase 1
 * size and at the full-catalog size and prints the time a month takes, by phase.
 */
import { gameConfig } from '@denovo/config';
import { createCalendar, type PhaseId } from '../src/index';
import { FULL_CATALOG_SPEC, MONTH_BUDGET_MS, PHASE1_SPEC } from './specs';
import { createSyntheticIndustry, type SyntheticSpec } from './synthetic';

const WARMUP_MONTHS = 3;
const MEASURED_MONTHS = 36;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] as number;
}

function run(label: string, spec: SyntheticSpec, checkInvariants: boolean): number {
  const calendar = createCalendar(gameConfig.startDate);
  const industry = createSyntheticIndustry(spec, { calendar, seed: 'scale-benchmark', checkInvariants, clock: () => performance.now() });
  const months: number[] = [];
  const byPhase = new Map<PhaseId, number[]>();
  for (let m = 0; m < WARMUP_MONTHS + MEASURED_MONTHS; m++) {
    const started = performance.now();
    const report = industry.runner.advanceMonth(industry.state);
    const elapsed = performance.now() - started;
    if (m < WARMUP_MONTHS) continue;
    months.push(elapsed);
    for (const t of report.timings) byPhase.set(t.phase, [...(byPhase.get(t.phase) ?? []), t.ms]);
  }
  const { loans, cds, securities } = industry.state;
  const megabytes = (loans.cells * 20 + loans.rows * 8 + (cds.cells + securities.cells) * 12) / 1e6;
  const gaps = industry.gaps();
  console.log(`\n${label}${checkInvariants ? ', invariants on' : ''}`);
  console.log(`  ${spec.banks} banks, ${loans.cells.toLocaleString('en-US')} loan cells, ${(cds.cells + securities.cells).toLocaleString('en-US')} ladder cells, ${megabytes.toFixed(0)} MB of cohort arrays`);
  console.log(`  month: median ${median(months).toFixed(1)} ms, slowest ${Math.max(...months).toFixed(1)} ms (budget ${MONTH_BUDGET_MS} ms)`);
  for (const [phase, ms] of byPhase) console.log(`    ${phase.padEnd(16)} ${median(ms).toFixed(1)} ms`);
  console.log(`  after ${WARMUP_MONTHS + MEASURED_MONTHS} months: largest balance-sheet gap $${gaps.balanceSheet.toExponential(2)}, largest cohort gap $${gaps.cohorts.toExponential(2)}`);
  return Math.max(...months);
}

const slowest = [
  run('Phase 1 products', PHASE1_SPEC, false),
  run('Phase 1 products', PHASE1_SPEC, true),
  run('Full catalog', FULL_CATALOG_SPEC, false),
  run('Full catalog', FULL_CATALOG_SPEC, true),
];
const worst = Math.max(...slowest);
console.log(`\n${worst < MONTH_BUDGET_MS ? 'PASS' : 'FAIL'}: slowest month ${worst.toFixed(1)} ms against a budget of ${MONTH_BUDGET_MS} ms.`);
if (!(worst < MONTH_BUDGET_MS)) process.exitCode = 1;
