/**
 * The failure check (22_calibration_and_validation.md §4; 14_ai_banks_and_competition.md §5;
 * OWNER_DECISIONS 6.P7), run by `pnpm sim:calibrate --layer failures`: the game's own economy,
 * drawn as in a game, played for so many years on each of so many seeds with every bank and the
 * county markets, a bank of the player's in no county market lending nothing. Each year is set
 * beside the economy it had: years without a recession must average no more failures than the
 * band allows, and a recession that is not severe must close tens of banks in its worst year (from
 * the year it began to two years after it ended). A severe recession is shown and not held: the
 * severe recession of the stress layer is.
 *
 * Every invariant is checked every month, the books of the banks closed and of their buyers among
 * them.
 */
import { bankConfig, macroModelConfig, resolutionConfig, type ResolutionKind } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEngine, money, type EngineAssets, type FailedBank } from '../src/index';

export interface FailuresOptions {
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** The county markets as shipped. */
  readonly markets?: EngineAssets['markets'];
  /** Seeds and years to play; the config's when left out. */
  readonly seeds?: number;
  readonly years?: number;
  /** Lists every failure. */
  readonly detail?: boolean;
}

const MONTHS_PER_YEAR = 12;
const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const billions = (dollars: number) => `$${(dollars / 1e9).toFixed(1)}B`;

interface YearPlayed {
  readonly seed: string;
  readonly year: number;
  readonly failures: number;
  readonly assets: number;
  readonly cost: number;
  /** The worst severity of a recession in the year, or null for a year without one. */
  readonly recession: string | null;
}

/** Plays the seeds and prints the report. Returns true when every band held is met and every month's invariants held. */
export function runFailures(options: FailuresOptions, fail: (message: string) => never): boolean {
  const shipped = resolve(options.dataRoot, options.dataVersion);
  const bytes = (file: string): Buffer => {
    try {
      return readFileSync(resolve(shipped, file));
    } catch {
      return fail(`cannot read ${resolve(shipped, file)}. Run pnpm data:build first.`);
    }
  };
  const json = (file: string): unknown => JSON.parse(bytes(file).toString('utf8'));
  const banks = banksFileSchema.parse(json('institutions/banks.json'));
  const seedsMeta = bankSeedsMetaSchema.parse(json('institutions/seeds.json'));
  const initial = macroInitialStateSchema.parse(json('macro/initial-state.json'));
  const regionalMeta = regionalMetaSchema.parse(json('markets/regional.json'));
  const assets: EngineAssets = {
    macro: initial,
    industry: { banks, seeds: { meta: seedsMeta, table: decodeColumns(bytes(`institutions/${seedsMeta.file}`)) } },
    regional: { meta: regionalMeta, table: decodeColumns(bytes(`markets/${regionalMeta.file}`)) },
    ...(options.markets ? { markets: options.markets } : {}),
  };
  const engine = createEngine(bankConfig, { checkInvariants: true, assets });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');
  const checks = resolutionConfig.checks;
  const seedCount = options.seeds ?? checks.seeds;
  const years = options.years ?? checks.years;
  const crisis = new Set(macroModelConfig.regime.severities.filter((severity) => severity.crisis === true).map((severity) => severity.id));
  const rank = new Map(macroModelConfig.regime.severities.map((severity, i) => [severity.id, i]));

  const played: YearPlayed[] = [];
  /** Each recession: its seed, the years it ran in, and its severity. */
  const recessions: { seed: string; from: number; to: number; severity: string }[] = [];
  const byKind = new Map<ResolutionKind, number>();
  const all: FailedBank[] = [];
  let lossShared = 0;
  let unmarketed = 0;
  let systemic = 0;
  const started = performance.now();
  for (let s = 0; s < seedCount; s++) {
    const seed = `FAILURES-${s + 1}`;
    const game = engine.newGame({ seed, bankName: 'Failure Check Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'chair' });
    const idle = engine.submitDecisions(game, { loanOffered: Object.fromEntries(engine.catalog.loans.map((product) => [product.id, false])) });
    if (!idle.ok) return fail(`the player's bank could not be set to lend nothing: ${idle.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
    if (!game.industry || !game.macro) return fail('the game was started without the banks or an economy');
    let open: { from: number; severity: string } | null = null;
    for (let year = 0; year < years; year++) {
      let worst: string | null = null;
      for (let month = 0; month < MONTHS_PER_YEAR; month++) {
        if (game.status !== 'active') return fail(`the player's bank, which lends nothing, was closed in month ${game.failure?.month} on seed ${seed}`);
        engine.advanceMonth(game);
        const macro = game.macro;
        const severity = macro.inRecession ? (macro.recession?.severity ?? 'mild') : null;
        if (severity && (worst === null || (rank.get(severity) ?? 0) > (rank.get(worst) ?? 0))) worst = severity;
        if (severity && !open) open = { from: year, severity };
        else if (severity && open && (rank.get(severity) ?? 0) > (rank.get(open.severity) ?? 0)) open.severity = severity;
        else if (!severity && open) {
          recessions.push({ seed, from: open.from, to: year, severity: open.severity });
          open = null;
        }
      }
      const closed = game.industry.failures.filter((entry) => entry.month >= year * MONTHS_PER_YEAR && entry.month < (year + 1) * MONTHS_PER_YEAR);
      played.push({ seed, year, failures: closed.length, assets: closed.reduce((total, entry) => total + entry.assets, 0), cost: closed.reduce((total, entry) => total + entry.cost, 0), recession: worst });
    }
    if (open) recessions.push({ seed, from: open.from, to: years - 1, severity: open.severity });
    for (const entry of game.industry.failures) {
      all.push(entry);
      byKind.set(entry.kind, (byKind.get(entry.kind) ?? 0) + 1);
      if (entry.lossShare) lossShared += 1;
      if (entry.marketedMonths === 0) unmarketed += 1;
      if (entry.systemic) systemic += 1;
    }
  }
  const elapsed = (performance.now() - started) / 1000;

  console.log(`The game's economy on ${seedCount} seeds of ${years} years, every bank and the county markets${options.markets ? '' : ' (none: each bank grows at its own pace)'}, every invariant checked every month (${elapsed.toFixed(0)} s).`);
  console.log(`\n${'Seed'.padEnd(12)}${'year'.padStart(5)}${'recession'.padStart(11)}${'failures'.padStart(10)}${'assets'.padStart(10)}${'cost to the fund'.padStart(18)}`);
  for (const row of played) console.log(`${row.seed.padEnd(12)}${String(row.year + 1).padStart(5)}${(row.recession ?? '').padStart(11)}${String(row.failures).padStart(10)}${billions(row.assets).padStart(10)}${`${billions(row.cost)} (${row.assets > 0 ? pct(row.cost / row.assets) : '-'})`.padStart(18)}`);

  let missed = 0;
  const quiet = played.filter((row) => row.recession === null);
  const quietAverage = quiet.length > 0 ? quiet.reduce((total, row) => total + row.failures, 0) / quiet.length : 0;
  const quietPass = quiet.length === 0 || quietAverage <= checks.quietYearAverage;
  if (!quietPass && checks.held.quietYears) missed += 1;
  const mark = (pass: boolean, held: boolean) => (pass ? 'ok  ' : held ? 'MISS' : 'miss');
  console.log(`\n${quiet.length === 0 ? '    ' : mark(quietPass, checks.held.quietYears)}  Years without a recession: ${quiet.length}, averaging ${quietAverage.toFixed(1)} failures (no more than ${checks.quietYearAverage}).`);
  for (const recession of recessions) {
    const span = played.filter((row) => row.seed === recession.seed && row.year >= recession.from && row.year <= recession.to + 2);
    const worst = span.reduce((most, row) => Math.max(most, row.failures), 0);
    const severe = crisis.has(recession.severity);
    const [low, high] = checks.recessionWorstYear;
    const pass = worst >= low && worst <= high;
    if (!severe && !pass && checks.held.recessions) missed += 1;
    console.log(`${severe ? '    ' : mark(pass, checks.held.recessions)}  A ${recession.severity} recession on ${recession.seed}, years ${recession.from + 1} to ${recession.to + 1}: ${worst} failures in its worst year${severe ? ' (severe: the stress layer holds it)' : ` (${low} to ${high})`}.`);
  }
  if (recessions.length === 0) console.log('      No recession came on these seeds.');
  if (!checks.held.recessions) console.log('      ("miss": shown, and not held in the chain: regulation/resolution.json, checks.held)');
  const total = all.length;
  const assetsAll = all.reduce((sum, entry) => sum + entry.assets, 0);
  const costAll = all.reduce((sum, entry) => sum + entry.cost, 0);
  const payoffAll = all.reduce((sum, entry) => sum + entry.payoffCost, 0);
  console.log(`\n${total} failures in all, ${billions(assetsAll)} of assets: ${[...byKind.entries()].map(([kind, count]) => `${count} ${kind}`).join(', ')}; ${lossShared} with loss share, ${unmarketed} before they could be marketed, ${systemic} under the systemic risk exception.`);
  console.log(`They cost the fund ${billions(costAll)} (${assetsAll > 0 ? pct(costAll / assetsAll) : '-'} of their assets); paying off their insured depositors would have cost ${billions(payoffAll)}.`);
  if (options.detail) for (const entry of all) console.log(`  month ${entry.month} ${model.banks[entry.bank]?.name ?? entry.bank}: ${entry.reason}, ${entry.kind}${entry.buyer >= 0 ? ` to ${model.banks[entry.buyer]?.name ?? entry.buyer}` : ''}, ${billions(entry.assets)} of assets, cost ${billions(entry.cost)}, ${entry.bids} bids, marketed ${entry.marketedMonths} months`);
  const passed = missed === 0;
  console.log(passed ? '\nPASS: failures come at the rates the bands allow, and every invariant held.' : `\n${missed} of the checks miss.`);
  return passed;
}
