/**
 * Everything a stage is checked with before it is pushed, in one run with one summary:
 *
 *   pnpm verify            lint, typecheck and unit tests; the backtest of the other banks, the
 *                          start checks, the credit model's calibration, the banks' deposit
 *                          betas against their filings, the stress test of deposit runs, the failure check, what the
 *                          default bank pays to win customers and its efficiency against its peers, and a ten-year game on
 *                          the data already built, held to the budgets of game.json as at a stage
 *                          (a month, a forecast and a preview within the stage's allowance of their
 *                          budgets, the save within its own); the web build and the browser tests
 *   pnpm verify --release  eight independent calibrations and pinned portable replay, no timing gate
 *   pnpm verify --acceptance
 *                          the same, the ten-year game held to the budgets themselves, each timed
 *                          figure over more runs: at a phase's acceptance (the owner, 2026-12-12)
 *   pnpm verify --data     first rebuilds the data and the backtest's inputs (after a change to
 *                          the data pipeline or to what the seeds carry)
 *   pnpm verify --quick    lint, typecheck, unit tests and the browser tests only
 *
 * The unit tests and the calibrations run side by side; the ten-year game and the browser tests
 * run alone, since one is timed and the others time what they see. No unit test holds a figure near its
 * budget: beside other work, or on GitHub's slower runners, such a figure says more of the machine than
 * of the engine. The few that are timed hold a month to six times or more what it takes, against a gross
 * slowdown. Each step's full output is kept in `.verify/`. Exits with 1 if any step
 * fails.
 */
import { inspectRun, outcome, pinned, timings } from './verification/pins';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus, totalmem } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const logs = resolve(root, '.verify');
mkdirSync(logs, { recursive: true });
const memory = Math.min(totalmem(), process.constrainedMemory?.() || Infinity);
const cores = availableParallelism();
const parallel = cores >= 4 && memory >= 8 * 1024 ** 3;
// Measured with Chromium on Linux. Leave Edge and smaller machines at their existing defaults.
const browserWorkers = parallel && process.platform === 'linux' ? ' --workers=3' : '';
const flags = new Set(process.argv.slice(2).filter((arg) => arg !== '--'));
const release = flags.has('--release');
if (release && flags.size !== 1) throw new Error('--release must run alone');
const unknown = [...flags].filter((flag) => !['--data', '--quick', '--acceptance', '--release'].includes(flag));
if (unknown.length > 0) {
  console.error(`verify: unknown option ${unknown.join(', ')}. Options: --data, --quick, --acceptance, --release.`);
  process.exit(2);
}

// The calibrations and the ten-year game read the built data, which is committed (CLAUDE.md §8.9).
const manifest = resolve(root, 'apps/web/public/data/current.json');
const built = [manifest, resolve(root, '../data/processed/backtest/seeds.bin'), resolve(root, '../data/processed/macro/credit-history.json')];
const absent = built.filter((path) => !existsSync(path));
if (absent.length > 0 && !flags.has('--quick') && !flags.has('--data')) {
  console.error('verify: the built data is not on this machine:');
  for (const path of absent) console.error(`  ${path}`);
  console.error('It is committed, so the checkout is incomplete: restore it with git. `pnpm data:build` and `pnpm data:backtest` rebuild it');
  console.error('where the raw files of data/raw/ are. Until then only `pnpm verify --quick` can run, and the rest is owed.');
  process.exit(2);
}

interface StepResult {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly seconds: number;
  readonly note: string;
  readonly command: string;
  readonly diagnostics: string[];
  readonly measurements?: ReturnType<typeof timings>;
  readonly replay?: ReturnType<typeof inspectRun>;
}
type Step = () => Promise<StepResult>;

/** Colour codes a tool writes to a terminal. */
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/** Runs one command, keeps its output, and says what came of it in a line. */
function step(id: string, label: string, command: string, tell?: (output: string) => string): Step {
  return () =>
    new Promise<StepResult>((done) => {
      const started = Date.now();
      const env = id === 'e2e' ? { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: resolve(logs, 'browser.json') } : process.env;
      const child = spawn(command, { cwd: root, shell: true, env });
      let output = '';
      child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
      child.on('close', (code) => {
        writeFileSync(resolve(logs, `${id}.log`), output);
        const plain = output.replace(COLOUR, '');
        const replay = id === 'run' ? inspectRun(plain) : undefined;
        const { ok, diagnostics } = outcome(code, plain, command.startsWith('pnpm sim:calibrate '));
        const note = (tell?.(plain) ?? '') + (replay && !replay.ok ? ' PIN MISMATCH ' + JSON.stringify(replay.checks) : '');
        done({ id, label, command, diagnostics, ...(replay ? { replay, measurements: timings(plain) } : {}), ok: ok && (!replay || replay.ok), seconds: (Date.now() - started) / 1000, note });
      });
    });
}

const last = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].at(-1);
const steps = {
  lint: step('lint', 'Lint', 'pnpm lint', (out) => last(out, /✖ (\d+ problems?)/g)?.[1] ?? ''),
  types: step('typecheck', 'Typecheck', 'pnpm typecheck'),
  unit: step('unit', 'Unit and property tests', 'pnpm test --reporter=default --reporter=json --outputFile.json=.verify/unit.json', (out) =>
    [last(out, /Tests\s+(.+)/g)?.[1], last(out, /Test Files\s+(.+)/g)?.[1]].filter(Boolean).join(', files ')),
  build: step('data-build', 'Data build', 'pnpm data:build', (out) => last(out, /data version (\S+): (\d+ files shipped)/g)?.slice(1, 3).join(', ') ?? ''),
  backtestData: step('data-backtest', 'Backtest inputs', 'pnpm data:backtest'),
  backtest: step('backtest', 'Backtest of the other banks', 'pnpm sim:calibrate --layer agents --markets', (out) => (/PASS: every figure/.test(out) ? 'every figure and total meets the rule' : (last(out, /(\d+ of \d+ figures and totals miss the rule)/g)?.[1] ?? ''))),
  industry: step('industry', 'Industry at the start', 'pnpm sim:calibrate --layer industry', (out) => {
    const margin = last(out, /Net interest margin, all banks\s+([\d.]+%)/g)?.[1];
    return margin ? `first simulated quarter margin ${margin}` : '';
  }),
  stress: step('stress', 'Severe recession, every bank', 'pnpm sim:calibrate --layer stress --markets', (out) => (/PASS: every kind of loan/.test(out) ? `${last(out, /All loans: the worst quarter's net charge-offs were ([\d.]+%)/g)?.[1] ?? ''} of loans a year at the worst` : (last(out, /(\d+ kinds of loan are outside the band)/g)?.[1] ?? ''))),
  credit: step('credit', 'Credit model against the record', 'pnpm sim:calibrate --layer credit', (out) => (/PASS: every product/.test(out) ? 'every product and kind of loan in its band' : (last(out, /(\d+ figures are outside their band)/g)?.[1] ?? ''))),
  deposits: step('deposits', 'Deposit betas against the record', 'pnpm sim:calibrate --layer deposits --markets', (out) => {
    // The first such line is the middle bank's; the bank that prices at its market's middle has one too.
    const beta = (label: string) => [...out.matchAll(new RegExp(`Interest-bearing deposits, rates ${label}\\s+([\\d.]+)\\s+([\\d.]+)`, 'g'))][0];
    const rising = beta('rising');
    const falling = beta('falling');
    const told = rising && falling ? `middle bank ${rising[1]} rising (filings ${rising[2]}), ${falling[1]} falling (${falling[2]})` : '';
    return /PASS: every beta/.test(out) ? told : (last(out, /(\d+ of the checks miss)/g)?.[1] ?? told);
  }),
  runs: step('runs', 'Deposit runs, forced', 'pnpm sim:calibrate --layer runs --markets', (out) => {
    const forced = last(out, /Runs began at (\d+) banks holding \$(\d+) billion/g);
    const told = forced ? `forced, runs fall on ${forced[1]} banks with $${forced[2]}B of deposits; the bank built to the pattern of 2023 runs out of liquidity` : '';
    return /PASS: runs fall/.test(out) ? told : (last(out, /(\d+ of the checks miss)/g)?.[1] ?? told);
  }),
  failures: step('failures', 'Failures in the game\'s economy', 'pnpm sim:calibrate --layer failures --markets', (out) => {
    const quiet = last(out, /Years without a recession, nor one in the two years before: (\d+), averaging ([\d.]+) failures/g);
    const told = quiet ? `${quiet[1]} years clear of a recession averaging ${quiet[2]} failures` : '';
    return /PASS: failures come/.test(out) ? told : (last(out, /(\d+ of the checks miss)/g)?.[1] ?? told);
  }),
  // At a stage the timed budgets are held to their allowance; at a phase's acceptance to the budgets themselves (`--strict`).
  operations: step('operations', 'Customers won and costs against peers', 'pnpm sim:calibrate --layer operations --markets', (out) => {
    const years = last(out, /between its size's quartiles as filed in (\d+) of the (\d+) years measured/g);
    const told = years ? `the default bank wins each kind of customer within appendix B's anchors; its efficiency between its size's quartiles in ${years[1]} of ${years[2]} years` : '';
    return /PASS: the default bank wins/.test(out) ? told : (last(out, /(\d+ of the checks miss)/g)?.[1] ?? told);
  }),
  run: step('run', release ? 'Shipped replay, invariants, profit and size' : flags.has('--acceptance') ? 'Ten-year game, invariants, budgets as at acceptance, profit' : 'Ten-year game, invariants, budgets, profit', `pnpm sim:run --seed ${pinned.seed} --months ${pinned.months} --industry --checkpoints --profit${release ? '' : ' --budgets'}${flags.has('--acceptance') ? ' --strict' : ''}`, (out) => {
    const hash = last(out, /State hash ([a-f0-9]+)/g)?.[1];
    const { runsPerMedian: samples, slowestQuarterEndMs: quarter, saveBytes } = timings(out);
    const pace = last(out, /([\d.]+) ms a month/g)?.[1];
    // The owner's check (game.json, profit): the run stops with an error where the quarter earns nothing.
    const profit = last(out, /Net income in the quarter to ([^,]+), the game's month \d+: (-?\$[\d.-]+M)/g);
    const earned = profit ? `; ${profit[2]} earned in the quarter to ${profit[1]}` : '';
    const failed = /The bank failed/.test(out) ? '; the bank failed' : '';
    // The budgets of game.json: the run stops with an error where the game is over one.
    const forecast = last(out, /A forecast of \d+ months\s+(\d+) ms/g)?.[1];
    const preview = last(out, /A preview of a change[^\n]*?\)\s+(\d+) ms/g)?.[1];
    const save = last(out, /The save after \d+ months\s+([\d.]+) MB/g)?.[1];
    const over = last(out, /over budget: ([^\n]+)/g)?.[1];
    const budgets = forecast && preview && save ? `; slowest quarter-end ${quarter} ms, medians (${samples} runs) forecast ${forecast} ms, preview ${preview} ms, save ${save} MB` : saveBytes ? `, save ${saveBytes} bytes` : '';
    const unearned = /no profit in the quarter/.test(out) ? '; NO PROFIT in the quarter checked' : '';
    return pace ? `${Number(pace).toFixed(0)} ms mean month, hash ${hash}${budgets}${earned}${failed}${over ? `; OVER BUDGET: ${over}` : ''}${unearned}` : '';
  }),
  web: step('web-build', 'Web build', 'pnpm web:build'),
  e2e: step('e2e', 'Browser tests', `pnpm e2e --reporter=list,json${browserWorkers}`, (out) =>
    [last(out, /(\d+ failed.*)/g)?.[1], last(out, /(\d+ passed.*)/g)?.[1]].filter(Boolean).join(', ')),
};

/** Runs steps one after another; stops at the first that fails, since the rest depend on it. */
async function inOrder(list: readonly Step[], independent = false): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const run of list) {
    const result = await run();
    results.push(result);
    if (!independent && !result.ok) break;
  }
  return results;
}

async function check(): Promise<StepResult[]> {
  const results = parallel ? await Promise.all([steps.lint(), steps.types()]) : await inOrder([steps.lint, steps.types]);
  if (results.every((result) => result.ok)) results.push(await steps.unit());
  return results;
}

async function main(): Promise<void> {
  const started = Date.now();
  const results: StepResult[] = [];
  const layers = [steps.backtest, steps.industry, steps.stress, steps.credit, steps.deposits, steps.runs, steps.failures, steps.operations];
  if (flags.has('--data')) results.push(...(await inOrder([steps.build, steps.backtestData])));
  if (release) {
    // Keep every result, including independent layers after a miss.
    results.push(...(await inOrder([...layers, steps.run], true)));
  } else if (results.every((result) => result.ok)) {
    const calibrations = flags.has('--quick') ? [] : layers;
    const [checked, calibrated] = await Promise.all([check(), inOrder(calibrations, true)]);
    results.push(...checked, ...calibrated);
    // Alone, and whatever came before: the ten-year game is timed, the browser tests time what they see, and a failed unit test says nothing about either.
    results.push(...(await inOrder(flags.has('--quick') ? [steps.e2e] : [steps.run, steps.web, steps.e2e])));
  }

  const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout?.trim();
  const revision = git('rev-parse', 'HEAD') ?? 'unknown';
  let data: string | undefined;
  if (existsSync(manifest)) {
    try {
      data = JSON.parse(readFileSync(manifest, 'utf8')).dataVersion;
    } catch {
      data = 'unreadable manifest';
    }
  }
  const environment = {
    revision, dirty: Boolean(git('status', '--porcelain')), platform: process.platform, arch: process.arch,
    node: process.version, tools: process.env.npm_config_user_agent, cpu: cpus()[0]?.model, cores, memory,
    data,
  };
  const seconds = (Date.now() - started) / 1000;
  writeFileSync(resolve(logs, 'summary.json'), JSON.stringify({ environment, flags: [...flags], seconds, results }, null, 2));
  console.log(`\n${revision.slice(0, 8)}${environment.dirty ? ' + local changes' : ''}, ${environment.data ?? 'no data'}, Node ${process.version}, ${process.platform} ${process.arch}, ${cores} CPUs`);
  if (results.some((result) => result.id === 'unit' && result.ok)) {
    const files: { name: string; startTime: number; endTime: number }[] = JSON.parse(readFileSync(resolve(logs, 'unit.json'), 'utf8')).testResults;
    const duration = (file: typeof files[number]) => file.endTime - file.startTime;
    console.log('Slowest unit files:', files.sort((a, b) => duration(b) - duration(a)).slice(0, 5).map((file) => `${basename(file.name)} ${(duration(file) / 1000).toFixed(1)}s`).join(', '));
  }
  for (const result of results) console.log(`${result.ok ? 'ok  ' : 'FAIL'}  ${result.label.padEnd(34)}${`${result.seconds.toFixed(0)} s`.padStart(7)}   ${result.note}${result.diagnostics.length ? ` (${result.diagnostics.length} marked lines)` : ''}`);
  const failed = results.filter((result) => !result.ok);
  console.log(`\n${failed.length === 0 ? 'PASS' : 'FAIL'}: ${results.length - failed.length} of ${results.length} steps passed in ${(seconds / 60).toFixed(1)} minutes. Full output of each is in .verify/.`);
  for (const result of failed) {
    const tail = readFileSync(resolve(logs, `${result.id}.log`), 'utf8').replace(COLOUR, '').trimEnd().split(/\r?\n/).slice(-25).join('\n');
    console.log(`\n---- ${result.label}: the end of its output ----\n${tail}`);
  }
  process.exit(failed.length === 0 ? 0 : 1);
}

void main();
