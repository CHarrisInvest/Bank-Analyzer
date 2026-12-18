/**
 * The failure check (22_calibration_and_validation.md §4; 14_ai_banks_and_competition.md §5;
 * OWNER_DECISIONS 6.P7), run by `pnpm sim:calibrate --layer failures`: the game's own economy,
 * drawn as in a game, played for so many years on each of so many seeds with every bank and the
 * county markets, a bank of the player's in no county market lending nothing. Each year is set
 * beside the economy it had: years without a recession, nor one in the two years before, must
 * average no more failures than the band allows, and a recession that is not severe must close so many banks in its worst year (from
 * the year it began to two years after it ended). A severe recession is shown and not held: the
 * severe recession of the stress layer is. Each year also shows what the banks together earned,
 * beside 22 §4's ranges for a long game, and the report ends with the years and recessions summed
 * by the economy they had and by the year of the game, with the banks' leverage at each year's end
 * (theirs together, and the tenth percentile of theirs: whether capital thins as the game runs on),
 * and their efficiency ratio by size, each size's median over each year of the game, the mean over
 * the seeds, beside the median of that size's banks as filed: the sizes `industry/costs.json`'s check
 * names must stay within its points of it through the game (13 §8; OWNER_DECISIONS 7.P10).
 *
 * Every invariant is checked every month, the books of the banks closed and of their buyers among
 * them.
 */
import { bankConfig, capitalConfig, industryCostsConfig, macroModelConfig, resolutionConfig, type ResolutionKind } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { countyDeposits, createEngine, createIndustryCapital, industryResults, money, openBanks, type EngineAssets, type FailedBank, type IndustryCapital, type IndustryModel, type IndustryState } from '../src/index';
import { bridge, earnings, industryTrace, type IndustryClose } from './earnings';

export interface FailuresOptions {
  readonly earnings?: boolean;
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

// When the first expansion month arrives, close the observed recession window.
export function lastRecessionYearAtExit(year: number, month: number): number {
  return month === 0 ? year - 1 : year;
}

interface YearPlayed {
  readonly seed: string;
  readonly year: number;
  readonly failures: number;
  readonly assets: number;
  readonly cost: number;
  /** The worst severity of a recession in the year, or null for a year without one. */
  readonly recession: string | null;
  /** Whether a recession ran in the two years before (the aftermath, excluded from quiet years). */
  readonly after: boolean;
  /** Every open bank together over the year: margin, return on assets, net charge-offs over loans. */
  readonly margin: number;
  readonly returnOnAssets: number;
  readonly chargeOffs: number;
  /** At the year's end: banks open, and banks rated a problem. */
  readonly open: number;
  readonly problems: number;
  /** At the year's end: every open bank's tier 1 over its leverage assets together, and the tenth percentile of their leverage ratios (the thin tail). */
  readonly leverage: number;
  readonly leverageTenth: number;
  /** By size (the seeds' peer groups), the median efficiency ratio of the open banks of that size over the year; null for a size with none. */
  readonly efficiency: readonly (number | null)[];
}

/** The open banks' leverage at a year's end: theirs together, and the tenth percentile of theirs. */
function leverageOf(model: IndustryModel, capital: IndustryCapital, state: IndustryState): { readonly leverage: number; readonly tenth: number } {
  const ratios: number[] = [];
  let tier1 = 0;
  let assets = 0;
  for (let b = 0; b < model.count; b++) {
    if ((state.closed[b] as number) >= 0 || model.filed[b] !== 1) continue;
    const measured = capital.measure(state, b);
    ratios.push(measured.leverageRatio);
    tier1 += measured.tier1;
    assets += measured.leverageAssets;
  }
  ratios.sort((a, b) => a - b);
  return { leverage: assets > 0 ? tier1 / assets : 0, tenth: ratios[Math.floor((ratios.length - 1) / 10)] ?? 0 };
}

const median = (values: readonly number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
};

// Annual diagnostics only. Include each surviving filer once regardless of size.
// Use positive balances so an unused deposit line cannot set the tails.
function depositRates(model: IndustryModel, state: IndustryState) {
  const { sheet } = model;
  return sheet.deposits.flatMap(({ type, line }, d) => {
    if (type === 'nib') return [];
    const paid: number[] = [];
    for (let b = 0; b < model.count; b++) {
      if (model.filed[b] !== 1 || (state.closed[b] as number) >= 0 || (state.sheet[b * sheet.count + line] as number) <= 0) continue;
      paid.push(state.depositRate[b * sheet.deposits.length + d] as number);
    }
    if (!paid.length) return [];
    paid.sort((a, b) => a - b);
    const at = (p: number) => paid[Math.floor(p * (paid.length - 1))];
    return [{ line: sheet.columns[line], count: paid.length, low: at(0), p10: at(0.1), p90: at(0.9), high: at(1) }];
  });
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
  const trace = options.earnings ? industryTrace() : null;
  const fees = new Map<number, number>();
  const engine = createEngine(bankConfig, { checkInvariants: true, assets, ...(trace && { observeIndustry: (line: Parameters<typeof trace.observe>[0]) => {
    trace.observe(line);
    fees.set(line.bank, (fees.get(line.bank) ?? 0) + line.fees);
  } }) });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');
  const capital = createIndustryCapital(model, capitalConfig);
  const checks = resolutionConfig.checks;
  const seedCount = options.seeds ?? checks.seeds;
  const years = options.years ?? checks.years;
  const crisis = new Set(macroModelConfig.regime.severities.filter((severity) => severity.crisis === true).map((severity) => severity.id));
  const rank = new Map(macroModelConfig.regime.severities.map((severity, i) => [severity.id, i]));

  const played: YearPlayed[] = [];
  /** Each size's label and its banks' median efficiency ratio as filed. */
  let filed: { label: string; efficiency: number | null }[] | null = null;
  /** Each recession: its seed, the years it ran in, its severity and its type (a financial crisis, a pandemic and so on). */
  const recessions: { seed: string; from: number; to: number; severity: string; type: string }[] = [];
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
    let open: { from: number; severity: string; type: string } | null = null;
    let lastRecessionYear = Number.NEGATIVE_INFINITY;
    let base: ReturnType<typeof earnings> | undefined;
    for (let year = 0; year < years; year++) {
      const closes: (IndustryClose & { policy: number })[] = [];
      let worst: string | null = null;
      for (let month = 0; month < MONTHS_PER_YEAR; month++) {
        if (game.status !== 'active') return fail(`the player's bank, which lends nothing, was closed in month ${game.failure?.month} on seed ${seed}`);
        engine.advanceMonth(game);
        if (trace) closes.push({ ...trace.close(model, game.industry), policy: game.rates.fedFunds });
        const macro = game.macro;
        const severity = macro.inRecession ? (macro.recession?.severity ?? 'mild') : null;
        if (severity && (worst === null || (rank.get(severity) ?? 0) > (rank.get(worst) ?? 0))) worst = severity;
        if (severity && !open) open = { from: year, severity, type: macro.recession?.type ?? 'ordinary' };
        else if (severity && open && (rank.get(severity) ?? 0) > (rank.get(open.severity) ?? 0)) open.severity = severity;
        else if (!severity && open) {
          recessions.push({ seed, from: open.from, to: lastRecessionYearAtExit(year, month), severity: open.severity, type: open.type });
          open = null;
        }
      }
      const closed = game.industry.failures.filter((entry) => entry.month >= year * MONTHS_PER_YEAR && entry.month < (year + 1) * MONTHS_PER_YEAR);
      const results = industryResults(model, game.industry, MONTHS_PER_YEAR);
      const problems = engine.supervision(game).industry?.problemBanks ?? 0;
      const leverage = leverageOf(model, capital, game.industry);
      const costs = engine.industryCosts(game);
      if (trace) {
        // Separate from the H5 bridge so its historical format remains comparable.
        const placements = game.industry.placements ?? [];
        const from = year * MONTHS_PER_YEAR;
        const settled = placements.filter(p => p.closed !== null && p.closed >= from);
        console.log('Capital ' + JSON.stringify({ seed, year: year + 1,
          attempts: placements.filter(p => p.filed >= from).length,
          settled, fundCost: closed.reduce((sum, entry) => sum + entry.cost, 0),
          cohorts: model.peerGroups.map((group, g) => {
            const members = [...fees].filter(([bank]) => model.peerGroup[bank] === g)
              .sort((a, b) => b[1] - a[1]);
            return { size: group.label, total: members.reduce((sum, [, fee]) => sum + fee, 0),
              top: members.slice(0, 5) };
          }) }));
        fees.clear();
        const period = earnings(closes);
        const history = earnings(closes.map(c => ({ amounts: c.stored })));
        if (Math.abs(history.net - results.netIncome) > 0.01 || history.margin === null || history.roa === null ||
          Math.abs(history.margin - results.netInterestMargin) > 1e-12 || Math.abs(history.roa - results.returnOnAssets) > 1e-12) return fail('Industry earnings do not tie');
        base ??= period;
        const hhi: number[] = [];
        if (engine.markets && game.markets) {
          for (let c = 0; c < engine.markets.counties; c++) {
            const county = countyDeposits(engine.markets, game.markets, c);
            if (county.held > 0) hhi.push(county.hhi);
          }
        }
        console.log('H5 ' + JSON.stringify({ seed, year: year + 1, worst, failures: closed.length,
          problems, openBanks: openBanks(game.industry), chargeOffRate: results.chargeOffRate,
          medianCountyHHI: hhi.length ? median(hhi) : null, paidRates: depositRates(model, game.industry),
          outlooks: closes.map(c => c.peak), policy: closes.map(c => c.policy), leverage, period, historyRounding: history.net - period.net, fromFirst: bridge(base, period),
          sizes: model.peerGroups.map((group, g) => ({ size: group.label,
            period: earnings(closes.map(c => ({ amounts: c.groups[g] as typeof c.amounts }))) })) }));
      }
      if (costs && !filed) filed = costs.groups.map((group) => ({ label: group.label, efficiency: group.filedEfficiency }));
      played.push({ seed, year, failures: closed.length, assets: closed.reduce((total, entry) => total + entry.assets, 0), cost: closed.reduce((total, entry) => total + entry.cost, 0), recession: worst, after: worst === null && year - lastRecessionYear <= 2, margin: results.netInterestMargin, returnOnAssets: results.returnOnAssets, chargeOffs: results.chargeOffRate, open: openBanks(game.industry), problems, leverage: leverage.leverage, leverageTenth: leverage.tenth, efficiency: costs ? costs.groups.map((group) => group.efficiency) : [] });
      if (worst !== null) lastRecessionYear = year;
    }
    if (open) recessions.push({ seed, from: open.from, to: years - 1, severity: open.severity, type: open.type });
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
  const ranges = checks.ranges;
  const inside = (value: number, [low, high]: readonly [number, number]) => value >= low && value <= high;
  console.log(`\n${'Seed'.padEnd(12)}${'year'.padStart(5)}${'recession'.padStart(11)}${'failures'.padStart(10)}${'assets'.padStart(10)}${'cost to the fund'.padStart(18)}${'margin'.padStart(9)}${'return'.padStart(9)}${'charge-offs'.padStart(13)}${'problems'.padStart(10)}${'open'.padStart(7)}`);
  for (const row of played) {
    const flag = (value: number, range: readonly [number, number]) => `${pct(value, 2)}${inside(value, range) ? ' ' : '*'}`;
    console.log(`${row.seed.padEnd(12)}${String(row.year + 1).padStart(5)}${(row.recession ?? (row.after ? '(after)' : '')).padStart(11)}${String(row.failures).padStart(10)}${billions(row.assets).padStart(10)}${`${billions(row.cost)} (${row.assets > 0 ? pct(row.cost / row.assets) : '-'})`.padStart(18)}${flag(row.margin, ranges.netInterestMargin).padStart(9)}${flag(row.returnOnAssets, ranges.returnOnAssets).padStart(9)}${pct(row.chargeOffs, 2).padStart(13)}${String(row.problems).padStart(10)}${String(row.open).padStart(7)}`);
  }
  console.log(`(* outside 22 §4's range for a long game: margin ${pct(ranges.netInterestMargin[0])} to ${pct(ranges.netInterestMargin[1])}, return on assets ${pct(ranges.returnOnAssets[0])} to ${pct(ranges.returnOnAssets[1])}; shown, not held)`);

  let missed = 0;
  // A year counts once: in a recession's window (the years it ran and the two after) or among the quiet years.
  const quiet = played.filter((row) => row.recession === null && !row.after);
  const quietAverage = quiet.length > 0 ? quiet.reduce((total, row) => total + row.failures, 0) / quiet.length : 0;
  const quietPass = quiet.length === 0 || quietAverage <= checks.quietYearAverage;
  if (!quietPass && checks.held.quietYears) missed += 1;
  const mark = (pass: boolean, held: boolean) => (pass ? 'ok  ' : held ? 'MISS' : 'miss');
  console.log(`\n${quiet.length === 0 ? '    ' : mark(quietPass, checks.held.quietYears)}  Years without a recession, nor one in the two years before: ${quiet.length}, averaging ${quietAverage.toFixed(1)} failures (no more than ${checks.quietYearAverage}).`);
  const worstYears: { severity: string; worst: number }[] = [];
  for (const recession of recessions) {
    const span = played.filter((row) => row.seed === recession.seed && row.year >= recession.from && row.year <= recession.to + 2);
    const worst = span.reduce((most, row) => Math.max(most, row.failures), 0);
    worstYears.push({ severity: recession.severity, worst });
    const severe = crisis.has(recession.severity);
    const [low, high] = checks.recessionWorstYear;
    const pass = worst >= low && worst <= high;
    if (!severe && !pass && checks.held.recessions) missed += 1;
    console.log(`${severe ? '    ' : mark(pass, checks.held.recessions)}  A ${recession.severity} recession (${recession.type}) on ${recession.seed}, years ${recession.from + 1} to ${recession.to + 1}: ${worst} failures in its worst year${severe ? ' (severe: the stress layer holds it)' : ` (${low} to ${high})`}.`);
  }
  if (recessions.length === 0) console.log('      No recession came on these seeds.');
  if (!checks.held.recessions) console.log('      ("miss": shown, and not held in the chain: regulation/resolution.json, checks.held)');

  // The years summed by the economy they had: failures, and what the banks earned.
  const summary = (label: string, rows: readonly YearPlayed[]) => {
    if (rows.length === 0) return;
    const failures = rows.map((row) => row.failures);
    const spread = (pick: (row: YearPlayed) => number) => `${pct(Math.min(...rows.map(pick)), 2)} to ${pct(Math.max(...rows.map(pick)), 2)}`;
    console.log(`${label.padEnd(34)}${String(rows.length).padStart(6)}${(failures.reduce((a, b) => a + b, 0) / rows.length).toFixed(1).padStart(9)}${median(failures).toFixed(1).padStart(8)}${String(Math.max(...failures)).padStart(6)}${spread((row) => row.margin).padStart(18)}${spread((row) => row.returnOnAssets).padStart(19)}${pct(Math.max(...rows.map((row) => row.chargeOffs)), 2).padStart(10)}`);
  };
  console.log(`\n${'Years'.padEnd(34)}${'years'.padStart(6)}${'average'.padStart(9)}${'median'.padStart(8)}${'most'.padStart(6)}${'margin'.padStart(18)}${'return on assets'.padStart(19)}${'most lost'.padStart(10)}`);
  summary('All', played);
  const without = played.filter((row) => row.recession === null);
  summary('Without a recession', without);
  summary('  nor one in the two years before', quiet);
  summary('  in the two years after one', without.filter((row) => row.after));
  for (const severity of macroModelConfig.regime.severities) summary(`With a ${severity.id} recession`, played.filter((row) => row.recession === severity.id));
  console.log(`\n${'Recessions: their worst year'.padEnd(34)}${'count'.padStart(6)}${'average'.padStart(9)}${'median'.padStart(8)}${'least'.padStart(7)}${'most'.padStart(6)}`);
  for (const severity of macroModelConfig.regime.severities) {
    const worst = worstYears.filter((entry) => entry.severity === severity.id).map((entry) => entry.worst);
    if (worst.length === 0) continue;
    console.log(`${severity.id.padEnd(34)}${String(worst.length).padStart(6)}${(worst.reduce((a, b) => a + b, 0) / worst.length).toFixed(1).padStart(9)}${median(worst).toFixed(1).padStart(8)}${String(Math.min(...worst)).padStart(7)}${String(Math.max(...worst)).padStart(6)}`);
  }
  // The same years by the year of the game, across the seeds: whether anything drifts as the game runs on.
  if (seedCount > 1) {
    console.log(`\n${'Year of the game'.padEnd(18)}${'failures'.padStart(10)}${'margin'.padStart(9)}${'return'.padStart(9)}${'problems'.padStart(10)}${'open'.padStart(7)}${'leverage'.padStart(10)}${'tenth'.padStart(8)}${'in recession'.padStart(14)}`);
    for (let year = 0; year < years; year++) {
      const rows = played.filter((row) => row.year === year);
      const mean = (pick: (row: YearPlayed) => number) => rows.reduce((total, row) => total + pick(row), 0) / rows.length;
      console.log(`${String(year + 1).padEnd(18)}${mean((row) => row.failures).toFixed(1).padStart(10)}${pct(mean((row) => row.margin), 2).padStart(9)}${pct(mean((row) => row.returnOnAssets), 2).padStart(9)}${mean((row) => row.problems).toFixed(0).padStart(10)}${mean((row) => row.open).toFixed(0).padStart(7)}${pct(mean((row) => row.leverage), 2).padStart(10)}${pct(mean((row) => row.leverageTenth), 2).padStart(8)}${`${rows.filter((row) => row.recession !== null).length} of ${rows.length}`.padStart(14)}`);
    }
  }
  // The other banks' efficiency by size, by the year of the game: each size's median, the mean over the seeds, beside its banks' as filed.
  if (filed) {
    const check = industryCostsConfig.check;
    const held = model.peerGroups.map((group, g) => group.minAssets >= check.fromAssets && (model.peerGroups[g + 1]?.minAssets ?? Number.POSITIVE_INFINITY) <= check.belowAssets);
    const shown = filed.map((group, g) => ({ group, g })).filter(({ group }) => group.efficiency !== null);
    console.log(`\nThe other banks' efficiency ratio by size, by the year of the game: each size's median over the year, the mean over the seeds (* more than ${(check.points * 100).toFixed(0)} points from the size's median as filed; held for ${shown.filter(({ g }) => held[g]).map(({ group }) => group.label).join(', ')}${check.held ? '' : ', shown and not held'})`);
    console.log(`${'Year of the game'.padEnd(18)}${shown.map(({ group }) => group.label.replace(/ million/g, 'M').replace(/ billion/g, 'B').replace('Under ', '<').replace(' and over', '+').replace(' to ', '-').padStart(14)).join('')}`);
    console.log(`${'As filed'.padEnd(18)}${shown.map(({ group }) => pct(group.efficiency as number).padStart(14)).join('')}`);
    let off = 0;
    for (let year = 0; year < years; year++) {
      const rows = played.filter((row) => row.year === year);
      const cells = shown.map(({ group, g }) => {
        const values = rows.map((row) => row.efficiency[g]).filter((value): value is number => value !== null && value !== undefined);
        if (values.length === 0) return '-'.padStart(14);
        const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
        const outside = Math.abs(mean - (group.efficiency as number)) > check.points;
        if (outside && held[g]) off += 1;
        return `${pct(mean)}${outside ? '*' : ' '}`.padStart(14);
      });
      console.log(`${String(year + 1).padEnd(18)}${cells.join('')}`);
    }
    const pass = off === 0;
    if (!pass && check.held) missed += 1;
    console.log(`${mark(pass, check.held)}  The sizes held stay within ${(check.points * 100).toFixed(0)} points of their medians as filed${pass ? '' : `: ${off} years and sizes do not`}.`);
  }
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
