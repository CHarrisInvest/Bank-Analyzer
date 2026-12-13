/**
 * The stress test of deposit runs (08_deposits_funding_liquidity.md §8; 23_roadmap.md, Phase 5:
 * "runs reproduce a 2023-style failure archetype in a stress test"), run by
 * `pnpm sim:calibrate --layer runs --markets`. Three questions, each asked of the game's own
 * engine:
 *
 *   1. In ordinary times, is the industry as seeded quiet? Next to no bank's score is where a
 *      run may begin.
 *   2. After a year of sharply rising rates, with depositors everywhere made as alarmed as they
 *      can be and no emergency facility, on which banks do the runs fall? They must be the banks
 *      highest in uninsured deposits and in losses on their securities.
 *   3. A bank of the player's built to the pattern of 2023 (deposits mostly uninsured and of one
 *      kind, long securities held to maturity) and an ordinary community bank are played through
 *      the same years and the same rise in rates. The first must be run on and run out of
 *      liquidity; the second must not be run on.
 *
 * The economy is made to follow the rise in rates by the engine's test override, with runs drawn
 * as in a game; the game itself never does that.
 */
import { bankConfig, LIQUIDITY_FLOORS, LIQUIDITY_LIMITS, loanProducts, RATE_RISK_MEASURES } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema, regionalMetaSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEngine, createIndustryRuns, industryFailures, industryRuns, money, monthIndex, runScore, scenarioPath, type Engine, type EngineAssets, type GameState, type IndustryState } from '../src/index';

export interface RunStressOptions {
  /** Folder of the shipped data assets, and the version in it. */
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** The county markets as shipped; left out, a run takes a bank's deposits off its balance sheet and the player's banks are in no county. */
  readonly markets?: EngineAssets['markets'];
  /** Lists the banks run on. */
  readonly detail?: boolean;
}

/** How far rates rise, over a year: the rise of 2022 was a little more. */
const RISE = 0.04;
const RISE_MONTHS = 12;
/** Months depositors are kept as alarmed as they can be, with no facility, after the rise. */
const FORCED_MONTHS = 3;
/** Months the player's banks are played before rates rise, and after the rise begins. */
const BUILD_MONTHS = 60;
/** Where the two banks open, by county code, and what the bank built to the pattern pays over its market on the accounts it offers. */
const PATTERN_COUNTY = '06085';
const PATTERN_PREMIUM = 0.014;
const WATCHED_MONTHS = 24;
/** Of the banks in ordinary times, no more than this share may stand where a run may begin. */
const QUIET_SHARE = 0.005;
/** The runs fall on the banks highest in a trait when the middle bank run on is above this share of all banks in it. */
const TOP_SHARE = 0.75;

const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
const at = (sorted: readonly number[], share: number): number => (sorted.length === 0 ? 0 : (sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] as number));
const sortedCopy = (values: Iterable<number>): number[] => [...values].sort((a, b) => a - b);
/** The share of `sorted` at or below `value`. */
const rank = (sorted: readonly number[], value: number): number => {
  let below = 0;
  for (const other of sorted) if (other <= value) below += 1;
  return sorted.length > 0 ? below / sorted.length : 0;
};

export function runRunStress(options: RunStressOptions, fail: (message: string) => never): boolean {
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
  const seeds = bankSeedsMetaSchema.parse(json('institutions/seeds.json'));
  const initial = macroInitialStateSchema.parse(json('macro/initial-state.json'));
  const regionalMeta = regionalMetaSchema.parse(json('markets/regional.json'));
  const industry = { banks, seeds: { meta: seeds, table: decodeColumns(bytes(`institutions/${seeds.file}`)) } };
  const assets: EngineAssets = { macro: initial, industry, regional: { meta: regionalMeta, table: decodeColumns(bytes(`markets/${regionalMeta.file}`)) }, ...(options.markets ? { markets: options.markets } : {}) };
  const engine = createEngine(bankConfig, { checkInvariants: true, assets });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');
  const rules = bankConfig.runs;
  const scorer = createIndustryRuns(model, { runs: rules, borrowing: bankConfig.borrowing, capital: bankConfig.capital, loans: bankConfig.loanProducts });
  const n = model.count;
  const L = model.sheet.count;
  const twist = bankConfig.rateRisk.twist;
  const rising = (game: GameState, months: number) => {
    if (!game.macro) return fail('the game has no economy');
    return scenarioPath(engine.catalog.macro, game.macro, { month: game.meta.monthIndex, monthOfYear: engine.calendar.monthOfYear(game.meta.monthIndex) }, months, { rates: { move: { kind: 'ramp', shift: RISE, months: RISE_MONTHS }, twist } });
  };
  let missed = 0;
  const verdict = (pass: boolean, text: string) => {
    if (!pass) missed += 1;
    console.log(`${pass ? 'ok  ' : 'MISS'}  ${text}`);
  };

  // ---- 1 and 2: every bank ----
  const game = engine.newGame({ seed: 'RUNS', bankName: 'Stress Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'chair' });
  const state = game.industry as IndustryState | null;
  if (!game.macro || !state) return fail('the game was started without an economy or without the banks');
  // The player's bank lends nothing, so that it is still there at the end: the test is of the other banks.
  const idle = engine.submitDecisions(game, { loanOffered: Object.fromEntries(loanProducts.map((product) => [product.id, false])) });
  if (!idle.ok) return fail('the player’s bank could not be set to lend nothing');
  const domestic = (b: number): number => model.sheet.deposits.reduce((sum, entry) => sum + (entry.type === 'foreign' ? 0 : Math.max(0, state.sheet[b * L + entry.line] as number)), 0);
  const measured = (panic: number) => Array.from({ length: n }, (_, b) => (domestic(b) > 0 ? runScore(rules, scorer.traits(state, b), panic) : Number.NEGATIVE_INFINITY));
  const spread = (label: string, scores: readonly number[]) => {
    const held = sortedCopy(scores.filter(Number.isFinite));
    const over = (level: number) => held.filter((score) => score >= level).length;
    console.log(`  ${label.padEnd(46)} median ${at(held, 0.5).toFixed(2)}, 90th ${at(held, 0.9).toFixed(2)}, 99th ${at(held, 0.99).toFixed(2)}, highest ${(held.at(-1) ?? 0).toFixed(2)}; uneasy (${rules.score.watch}) ${over(rules.score.watch)}, a run may begin (${rules.score.threshold}) ${over(rules.score.threshold)}, certain (${rules.score.certain}) ${over(rules.score.certain)}`);
    return { held, mayBegin: over(rules.score.threshold) };
  };
  console.log(`Deposit runs: ${n} banks as the game starts with them${options.markets ? ', in the county markets' : ' (no county markets)'}.`);
  console.log('\nRun scores:');
  const atStart = measured(0);
  const calm = spread('at the start, depositors calm', atStart);
  if (options.detail) {
    console.log('  The banks that score highest at the start:');
    for (const b of Array.from({ length: n }, (_, bank) => bank).sort((x, y) => (atStart[y] as number) - (atStart[x] as number)).slice(0, 15)) {
      const own = scorer.traits(state, b);
      console.log(`    ${(model.banks[b]?.name ?? '').padEnd(40)}deposits $${(domestic(b) / 1e9).toFixed(2)}B, ${pct(own.uninsuredShare)} uninsured and unsecured, equity ${pct(own.equityToAssets)} of assets (${pct(own.equityAllInToAssets)} all in), accounts of $${Math.round(own.averageAccount).toLocaleString('en-US')}, score ${(atStart[b] as number).toFixed(2)}`);
    }
  }
  spread('at the start, depositors as alarmed as can be', measured(1));

  const path = rising(game, RISE_MONTHS + FORCED_MONTHS);
  const started = performance.now();
  // The rise itself is played with no run drawn: the question is what a panic at its end falls on.
  engine.playAlong(game, path, RISE_MONTHS);
  spread(`after rates rise ${pct(RISE, 0)} in a year, calm`, measured(0));
  const feared = measured(1);
  spread('the same, as alarmed as can be', feared);
  const traits = Array.from({ length: n }, (_, b) => scorer.traits(state, b));
  const uninsured = traits.map((own) => own.uninsuredShare);
  /** How far equity all in stands under equity by the books, as a share of assets: what the marks have taken. */
  const marks = traits.map((own) => Math.max(0, own.equityToAssets - own.equityAllInToAssets));
  const depositsBefore = Array.from({ length: n }, (_, b) => domestic(b));
  const ranOn = new Uint8Array(n);
  let fled = 0;
  for (let month = 0; month < FORCED_MONTHS; month++) {
    game.runs.panic = 1;
    game.runs.facilityMonths = 0;
    engine.playAlong(game, path, 1, { runs: true });
    for (let b = 0; b < n; b++) {
      if ((state.runMonths[b] as number) > 0) ranOn[b] = 1;
      fled += state.runFled[b] as number;
    }
  }
  const elapsed = performance.now() - started;
  const hit = Array.from({ length: n }, (_, b) => b).filter((b) => ranOn[b] === 1);
  const allUninsured = sortedCopy(uninsured.filter((_, b) => (depositsBefore[b] as number) > 0));
  const allMarks = sortedCopy(marks.filter((_, b) => (depositsBefore[b] as number) > 0));
  const middle = (values: readonly number[]) => at(sortedCopy(hit.map((b) => values[b] as number)), 0.5);
  const hitDeposits = hit.reduce((sum, b) => sum + (depositsBefore[b] as number), 0);
  const allDeposits = depositsBefore.reduce((sum, held) => sum + held, 0);
  const after = industryRuns(model, state, options.detail ? 25 : 8, rules.score.watch);
  console.log(`\nA year of rates rising ${pct(RISE, 0)}, then ${FORCED_MONTHS} months with depositors as alarmed as can be and no emergency facility (${(elapsed / (RISE_MONTHS + FORCED_MONTHS)).toFixed(0)} ms a month):`);
  console.log(`  Runs began at ${hit.length} banks holding $${(hitDeposits / 1e9).toFixed(0)} billion of deposits (${pct(allDeposits > 0 ? hitDeposits / allDeposits : 0)} of the industry's); $${(fled / 1e9).toFixed(1)} billion left them. ${after.onEmergency} banks ended on emergency borrowing of $${(after.emergencyOwed / 1e9).toFixed(1)} billion.`);
  console.log(`  The middle bank run on: ${pct(middle(uninsured))} of its deposits uninsured and unsecured (all banks: median ${pct(at(allUninsured, 0.5))}, three quarters under ${pct(at(allUninsured, TOP_SHARE))}); marks on securities of ${pct(middle(marks))} of assets not in its equity (all banks: median ${pct(at(allMarks, 0.5))}, three quarters under ${pct(at(allMarks, TOP_SHARE))}).`);
  for (const bank of after.largest) console.log(`    ${bank.name.padEnd(40)}deposits $${(bank.deposits / 1e9).toFixed(2)}B, ${pct(uninsured[bank.bank] as number)} uninsured and unsecured, marks ${pct(marks[bank.bank] as number)} of assets, score ${(feared[bank.bank] as number).toFixed(2)}${bank.months > 0 ? `, month ${bank.months} of a run` : ''}${bank.emergency > 0 ? `, $${(bank.emergency / 1e6).toFixed(0)}M of emergency borrowing` : ''}`);
  const untied = industryFailures(model, state);
  console.log('');
  verdict(calm.mayBegin <= QUIET_SHARE * calm.held.length, `In ordinary times ${calm.mayBegin} of ${calm.held.length} banks stand where a run may begin (no more than ${pct(QUIET_SHARE)} of them).`);
  verdict(hit.length > 0, `Forced on every bank, runs begin (${hit.length} banks).`);
  verdict(hit.length > 0 && rank(allUninsured, middle(uninsured)) >= TOP_SHARE, `The middle bank run on is above ${pct(rank(allUninsured, middle(uninsured)), 0)} of all banks in uninsured deposits (at least ${pct(TOP_SHARE, 0)}).`);
  verdict(hit.length > 0 && rank(allMarks, middle(marks)) >= TOP_SHARE, `And above ${pct(rank(allMarks, middle(marks)), 0)} of them in what the marks on its securities take from its equity (at least ${pct(TOP_SHARE, 0)}).`);
  verdict(untied.length === 0, untied.length === 0 ? 'Every bank ties at the end.' : `Banks do not tie at the end: ${untied.join('; ')}`);

  // ---- 3: a bank built to the pattern, and an ordinary one ----
  console.log(`\nTwo banks of the player's, ${BUILD_MONTHS} months on the default economy, then the same rise in rates (${WATCHED_MONTHS} months watched):`);
  const pattern = playBank(engine, fail, rising, 'A bank built to the pattern', true);
  const ordinary = playBank(engine, fail, rising, 'An ordinary community bank', false);
  console.log('');
  verdict(pattern.ranOn, `The bank built to the pattern is run on${pattern.ranOn ? ` (${engine.calendar.monthLabel(monthIndex(pattern.runMonth))}, score ${pattern.scoreAtRun.toFixed(2)}, $${(pattern.fled / 1e8).toFixed(1)}M gone)` : ''}.`);
  verdict(pattern.failure === 'liquidity', `It runs out of liquidity: every step of its waterfall is exhausted${pattern.failure ? ` (closed for ${pattern.failure})` : ' (it was not closed)'}.`);
  verdict(!ordinary.ranOn && ordinary.failure === null, `The ordinary bank in the same economy is not run on (highest score ${ordinary.highest.toFixed(2)}${ordinary.failure ? `; closed for ${ordinary.failure}` : ''}).`);

  console.log(missed === 0 ? '\nPASS: runs fall where they should, and a bank built to the pattern of 2023 fails as those banks did.' : `\n${missed} of the checks miss.`);
  return missed === 0;
}

interface Played {
  readonly ranOn: boolean;
  readonly runMonth: number;
  readonly scoreAtRun: number;
  readonly fled: number;
  readonly highest: number;
  readonly failure: 'liquidity' | 'capital' | null;
}

/**
 * Plays one bank of the player's. Built to the pattern: three branches from the start, taking
 * only businesses' deposits, in checking and money market accounts, for which it pays over its
 * market; it lends nothing, puts everything but its operating minimum of cash into thirty-year
 * mortgage securities held to maturity, and has joined no Home Loan Bank. Otherwise: the bank a new game opens with.
 */
function playBank(engine: Engine, fail: (message: string) => never, rising: (game: GameState, months: number) => ReturnType<typeof scenarioPath>, label: string, pattern: boolean): Played {
  const geo = engine.markets?.assets.geo;
  const tam = engine.markets?.assets.depositTam.table.columns.tamDeposits;
  // A county with many businesses' deposits in it.
  const homeCounty = geo ? geo.counties.findIndex((county) => county.fips === PATTERN_COUNTY) : -1;
  const game = engine.newGame({
    seed: 'DE-NOVO',
    bankName: pattern ? 'Pattern Bank' : 'Ordinary Bank',
    homeState: 'CA',
    countyDeposits: homeCounty >= 0 && tam ? (tam[homeCounty] as number) : 2_000_000_000,
    ...(homeCounty >= 0 ? { homeCounty, countyName: geo?.counties[homeCounty]?.name ?? '' } : {}),
    commonStock: money.fromDollars(3_000_000),
    surplus: money.fromDollars(27_000_000),
    preOpeningCosts: money.fromDollars(1_500_000),
    style: 'balanced',
    businessModel: pattern ? 'commercial' : 'consumer',
  });
  if (pattern) {
    const catalog = engine.catalog;
    const kept = new Set(['dda_business', 'business_interest_checking', 'mmda']);
    const offered = engine.submitDecisions(game, { depositOffered: Object.fromEntries(catalog.deposits.filter((product) => product.source === 'customers').map((product) => [product.id, kept.has(product.id)])) });
    const paid = (kind: string) => (game.franchise?.survey[kind] ?? 0.015) + PATTERN_PREMIUM;
    const result = engine.submitDecisions(game, {
      // Its treasury is run by hand, with no rule holding it to a limit, and its board lets the portfolio be all mortgage securities at any duration: that is the pattern.
      // The board's limits on liquidity and interest-rate risk are set around what the bank does, at their loosest, so that it is held to no examiners' finding
      // on them: a finding left past due keeps an enforcement action in force (OWNER_DECISIONS 6.12.2), which would hold the growth the pattern is made of.
      modes: { securities: 'policy', depositPricing: 'manual', funding: 'manual', rateRisk: 'manual' },
      investmentLimits: { durationYears: bankConfig.investment.limits.durationYears.highest, sectors: { mortgage: 1 } },
      liquidityLimits: Object.fromEntries(LIQUIDITY_LIMITS.map((limit) => [limit, LIQUIDITY_FLOORS.includes(limit) ? bankConfig.liquidity.limits[limit].lowest : bankConfig.liquidity.limits[limit].highest])),
      rateRiskLimits: Object.fromEntries(RATE_RISK_MEASURES.map((measure) => [measure, Object.fromEntries(bankConfig.rateRisk.limits.shocks.map((shock, i) => [String(Math.round(shock * 10_000)), bankConfig.rateRisk.limits[measure][i]?.highest ?? 1]))])),
      depositRates: { mmda: paid('mmda'), business_interest_checking: paid('ib_transaction') },
      loanOffered: Object.fromEntries(catalog.loans.map((product) => [product.id, false])),
      // Fully invested: no more cash than its operating minimum.
      securitiesPolicy: { mix: { agency_mbs_30: 1 }, method: 'bullet', maturityMonths: 360, heldToMaturityShare: 1, targetCashShareOfAssets: bankConfig.player.minimumCashShareOfDeposits },
      ...(homeCounty >= 0 ? { offices: [{ county: homeCounty, kind: 'branch' as const }, { county: homeCounty, kind: 'branch' as const }] } : {}),
    });
    for (const outcome of [offered, result]) if (!outcome.ok) return fail(`the bank built to the pattern could not be set up: ${outcome.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
  }
  for (let month = 0; month < BUILD_MONTHS && game.status === 'active'; month++) engine.advanceMonth(game);
  if (game.status !== 'active') return fail(`${label} was closed in month ${game.failure?.month} (${game.failure?.reason}), before rates rose`);
  const before = engine.runs(game);
  const summary = game.summaries.at(-1);
  console.log(`  ${label}: $${((summary?.deposits ?? 0) / 1e8).toFixed(0)}M of deposits, ${pct(before.traits.uninsuredShare)} of them uninsured and unsecured, $${((summary?.securities ?? 0) / 1e8).toFixed(0)}M of securities, equity ${pct(before.traits.equityToAssets)} of assets (${pct(before.traits.equityAllInToAssets)} all in); run score ${before.score.toFixed(2)}; satisfaction ${Array.from(game.satisfaction.score, (score) => score.toFixed(0)).join(' and ')}.`);
  const path = rising(game, WATCHED_MONTHS);
  let ranOn = false;
  let runMonth = -1;
  let scoreAtRun = 0;
  let fled = 0;
  let highest = before.score;
  for (let month = 0; month < WATCHED_MONTHS && game.status === 'active'; month++) {
    const score = game.runs.player.score;
    // As for the other banks: no emergency facility comes to the rescue, as none had in March 2023.
    game.runs.facilityMonths = 0;
    engine.playAlong(game, path, 1, { runs: true });
    const own = game.runs.player;
    if (own.fled > 0) {
      if (!ranOn) {
        ranOn = true;
        runMonth = game.meta.monthIndex - 1;
        scoreAtRun = score;
      }
      fled += own.fled;
    }
    highest = Math.max(highest, own.score);
  }
  const end = engine.runs(game);
  const last = game.summaries.at(-1);
  console.log(`  ${''.padEnd(label.length)}  after the rise: equity ${pct(end.traits.equityToAssets)} of assets (${pct(end.traits.equityAllInToAssets)} all in), highest score ${highest.toFixed(2)}, satisfaction ${Array.from(game.satisfaction.score, (score) => score.toFixed(0)).join(' and ')}; ${ranOn ? `run on from ${engine.calendar.monthLabel(monthIndex(runMonth))}, $${(fled / 1e8).toFixed(1)}M gone` : 'not run on'}; ${game.failure ? `closed in ${engine.calendar.monthLabel(monthIndex(game.failure.month))} (${game.failure.reason})` : `still open with $${((last?.deposits ?? 0) / 1e8).toFixed(0)}M of deposits`}.`);
  return { ranOn, runMonth, scoreAtRun, fled, highest, failure: game.failure ? game.failure.reason : null };
}
