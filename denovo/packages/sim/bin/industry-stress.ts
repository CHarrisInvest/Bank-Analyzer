/**
 * A severe recession forced on every bank (22_calibration_and_validation.md §4), run by
 * `pnpm sim:calibrate --layer stress`: the banks as the game starts with them are played, with
 * no player in their markets, through the forecast's severely adverse scenario from the first
 * month. It passes when the worst quarter of every kind of loan the banks hold much of is
 * within the band of appendix B's severe-recession figure for the product that stands for it,
 * the banks closed in its worst year are within 6.P7's share of all of them, those closed stand
 * above the industry in commercial real estate, uninsured deposits and how long their securities
 * run (of the banks that hold any), and every bank's books tie at the end
 * (`regulation/resolution.json`, `checks`).
 *
 * The economy is made to follow the scenario by the engine's test override; the game never does.
 */
import {
  bankConfig,
  creditCalibrationConfig,
  examsConfig,
  industryConfig,
  loanProducts,
  PCA_CATEGORIES,
  resolutionConfig,
} from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bankAssets, capitalCounts, createEngine, createIndustryCapital, industryFailures, industryResults, LATE, LATE_SLOTS, money, scenarioPath, type EngineAssets, type IndustryState } from '../src/index';

export interface StressOptions {
  /** Folder of the shipped data assets, and the version in it. */
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** The county markets as shipped, to clear deposits and loans among the banks; left out, each bank grows at its own pace. */
  readonly markets?: EngineAssets['markets'];
}

const QUARTER = 3;
const MONTHS_PER_YEAR = 12;
/** A kind of loan the banks hold less of than this share of all their loans is shown and not held to the band: too few loans for its rate to mean much. */
const HELD_SHARE = 0.005;
/** Equity under this share of assets is where a bank is critically undercapitalized. */
const CRITICAL = 0.02;

/** Runs the scenario and prints its report. Returns true when every kind of loan held to the band is inside it and every bank ties. */
export function runIndustryStress(options: StressOptions, fail: (message: string) => never): boolean {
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
  const config = bankConfig;
  const industry = { banks, seeds: { meta: seeds, table: decodeColumns(bytes(`institutions/${seeds.file}`)) } };
  const engine = createEngine(config, { checkInvariants: true, assets: { macro: initial, industry, ...(options.markets ? { markets: options.markets } : {}) } });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');

  // The banks as they start, played with a bank of the player's that is in no market. Its deposit rates are left to follow the market down, or the scenario's fall in rates would sink it.
  const game = engine.newGame({ seed: 'STRESS', bankName: 'Stress Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'chair' });
  if (!game.macro || !game.industry) return fail('the game was started without an economy or without the banks');
  // It lends nothing, so that it is still there at the end: the test is of the other banks.
  const idle = engine.submitDecisions(game, { loanOffered: Object.fromEntries(loanProducts.map((product) => [product.id, false])) });
  if (!idle.ok) return fail(`the player's bank could not be set to lend nothing: ${idle.issues.map((issue) => `${issue.control} ${issue.code}`).join(', ')}`);
  const months = creditCalibrationConfig.severe.months;
  const path = scenarioPath(engine.catalog.macro, game.macro, { month: 0, monthOfYear: engine.calendar.monthOfYear(game.meta.monthIndex) }, months, 'severelyAdverse');
  const { layout } = engine.catalog.macro;

  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const B = books.length;
  const state = game.industry as IndustryState;
  const owedBy = (out: Float64Array): Float64Array => {
    out.fill(0);
    for (let b = 0; b < n; b++) for (let p = 0; p < B; p++) out[p] = (out[p] as number) + (state.sheet[b * L + (books[p]?.line ?? 0)] as number);
    return out;
  };
  const equityShare = (b: number): number => {
    const assets = bankAssets(model, state, b);
    let equity = 0;
    for (const line of sheet.equity) equity += state.sheet[b * L + line] as number;
    return assets > 0 ? equity / assets : 1;
  };
  const critical = () => Array.from({ length: n }, (_, b) => b).filter((b) => model.filed[b] === 1 && equityShare(b) < CRITICAL).length;
  const startOwed = owedBy(new Float64Array(B)).slice();
  // What each bank was as the scenario opened: its commercial real estate over its loans, its uninsured deposits over its domestic deposits, and how long its securities run (years; none for a bank that holds no securities). The banks that fail must stand above the industry in each.
  const creLines = examsConfig.otherBanks.commercialRealEstateBooks.map((id) => books.find((book) => book.id === id)?.line ?? -1).filter((line) => line >= 0);
  const domesticLines = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  const Q = model.securitiesBuckets.length;
  const traitsAtStart = Array.from({ length: n }, (_, b) => {
    let loans = 0;
    for (const book of books) loans += Math.max(0, state.sheet[b * L + book.line] as number);
    let cre = 0;
    for (const line of creLines) cre += Math.max(0, state.sheet[b * L + line] as number);
    let domestic = 0;
    for (const line of domesticLines) domestic += Math.max(0, state.sheet[b * L + line] as number);
    let held = 0;
    let months = 0;
    for (let q = 0; q < Q; q++) {
      held += state.securities[b * Q + q] as number;
      months += (state.securities[b * Q + q] as number) * (industryConfig.behavior.securities.reinvestAtMonths[q] as number);
    }
    return { cre: loans > 0 ? cre / loans : 0, uninsured: domestic > 0 ? (state.uninsured[b] as number) / domestic : 0, duration: held > 0 ? months / held / MONTHS_PER_YEAR : null };
  });
  const banksAtStart = Array.from({ length: n }, (_, b) => b).filter((b) => model.filed[b] === 1).length;
  const allLoans = startOwed.reduce((sum, owed) => sum + owed, 0);
  const criticalAtStart = critical();
  const regulatory = createIndustryCapital(model, bankConfig.capital);
  const categoriesAtStart = capitalCounts(model, regulatory, state);

  const quarters = Math.floor(months / QUARTER);
  const lost = new Float64Array(quarters * B);
  const owed = new Float64Array(quarters * B);
  const behind = new Float64Array(quarters);
  const returns: number[] = [];
  const work = new Float64Array(B);
  let worstGap = 0;
  const problemsByYear: number[] = [];
  /** Banks under a formal agreement or a consent order, made public, which turn around (14 §4.5). */
  const publicByYear: number[] = [];
  const underPublic = () => {
    const actions = engine.enforcement(game).industry?.byAction;
    return actions ? actions.formal + actions.consent : 0;
  };
  const started = performance.now();
  for (let month = 0; month < quarters * QUARTER; month++) {
    if (game.status !== 'active') return fail(`the player's bank, which lends nothing, was closed in month ${game.failure?.month} (${game.failure?.reason}); the scenario cannot be played to its end`);
    // The banks the rules close are closed and resolved as the scenario goes (10 §10, 6.P7).
    engine.playAlong(game, path, 1, { failures: true });
    // The problem banks as examiners rate them through the scenario: the first month rates every bank from its filings.
    if (month === 0) {
      problemsByYear.push(engine.supervision(game).industry?.problemBanks ?? 0);
      publicByYear.push(underPublic());
    }
    if (month % MONTHS_PER_YEAR === MONTHS_PER_YEAR - 1) {
      problemsByYear.push(engine.supervision(game).industry?.problemBanks ?? 0);
      publicByYear.push(underPublic());
    }
    const q = Math.floor(month / QUARTER);
    owedBy(work);
    for (let p = 0; p < B; p++) {
      lost[q * B + p] = (lost[q * B + p] as number) + (state.bookChargeOffs[p] as number);
      owed[q * B + p] = (owed[q * B + p] as number) + (work[p] as number) / QUARTER;
    }
    if (month % QUARTER === QUARTER - 1) {
      let late = 0;
      for (let i = 0; i < n * B; i++) late += (state.late[i * LATE_SLOTS + LATE.days90] as number) + (state.late[i * LATE_SLOTS + LATE.liquidation] as number);
      behind[q] = late / work.reduce((sum, value) => sum + value, 0);
    }
    if (month % MONTHS_PER_YEAR === MONTHS_PER_YEAR - 1) returns.push(industryResults(model, state).returnOnAssets);
    worstGap = Math.max(worstGap, (game.macro.values[layout.at.unemploymentRate] as number) - (game.macro.values[layout.at.nairu] as number));
  }
  const elapsed = performance.now() - started;
  const untied = industryFailures(model, state);

  const pct = (value: number, digits = 2) => `${(value * 100).toFixed(digits)}%`;
  console.log(`The banks as the game starts with them: ${n} banks with $${(allLoans / 1e12).toFixed(2)} trillion of loans.`);
  console.log(`Played ${quarters * QUARTER} months through the forecast's severely adverse scenario (unemployment reaches ${pct(worstGap, 1)} over its natural rate), ${options.markets ? 'with deposits and loans cleared among them in the county markets' : 'each bank growing at its own pace (no county markets)'}; ${(elapsed / (quarters * QUARTER)).toFixed(0)} ms a month.`);

  const band = creditCalibrationConfig.bands.severePeak;
  console.log(`\n${'Kind of loan'.padEnd(52)}${'loans'.padStart(10)}${'worst quarter'.padStart(16)}${'when'.padStart(8)}${'appendix B'.padStart(13)}${'of it'.padStart(9)}`);
  let missed = 0;
  let industryPeak = 0;
  for (let q = 0; q < quarters; q++) {
    let l = 0;
    let o = 0;
    for (let p = 0; p < B; p++) {
      l += lost[q * B + p] as number;
      o += owed[q * B + p] as number;
    }
    industryPeak = Math.max(industryPeak, o > 0 ? (l / o) * (MONTHS_PER_YEAR / QUARTER) : 0);
  }
  books.forEach((book, p) => {
    const product = loanProducts.find((loan) => loan.id === industryConfig.books[book.id]?.product);
    if (!product) return;
    let peak = 0;
    let when = 0;
    for (let q = 0; q < quarters; q++) {
      const rate = (owed[q * B + p] as number) > 0 ? ((lost[q * B + p] as number) / (owed[q * B + p] as number)) * (MONTHS_PER_YEAR / QUARTER) : 0;
      if (rate > peak) {
        peak = rate;
        when = q;
      }
    }
    const share = allLoans > 0 ? (startOwed[p] as number) / allLoans : 0;
    // A product the credit calibration holds to the episode of 2008 to 2012, and not to appendix B's figure, is not held to it here either.
    const episode = creditCalibrationConfig.peakInEpisode[product.id] !== undefined;
    const held = share >= HELD_SHARE && !episode;
    const ratio = product.credit.severeNco > 0 ? peak / product.credit.severeNco : 0;
    const pass = ratio >= band.low && ratio <= band.high;
    if (held && !pass) missed += 1;
    const mark = !held ? '    ' : pass ? 'ok  ' : 'MISS';
    console.log(`${mark}  ${book.label.slice(0, 44).padEnd(46)}${`$${((startOwed[p] as number) / 1e9).toFixed(0)}B`.padStart(10)}${pct(peak).padStart(16)}${`Q${when + 1}`.padStart(8)}${pct(product.credit.severeNco).padStart(13)}${ratio.toFixed(2).padStart(9)}${episode ? '  (not held: see the credit calibration)' : ''}`);
  });
  console.log(`      Held to: ${band.low} to ${band.high} of appendix B's severe-recession figure for the product that stands for the book; kinds of loan under ${pct(HELD_SHARE, 1)} of all loans are shown and not held.`);

  console.log(`\nAll loans: the worst quarter's net charge-offs were ${pct(industryPeak)} a year. Loans 90 days late, written down or not accruing peaked at ${pct(Math.max(...behind))} of loans.`);
  console.log(`Return on assets by year of the scenario: ${returns.map((value) => pct(value)).join(', ')}.`);
  console.log(`Banks with equity under ${pct(CRITICAL, 0)} of assets: ${criticalAtStart} at the start, ${critical()} at the end, the banks closed among them no longer counted.`);
  // Failures (10 §10; 6.P7): the worst year's share of the banks, and the closed banks against the industry.
  const failed = state.failures;
  const byYear = Array.from({ length: Math.ceil((quarters * QUARTER) / MONTHS_PER_YEAR) }, (_, y) => failed.filter((entry) => entry.month >= y * MONTHS_PER_YEAR && entry.month < (y + 1) * MONTHS_PER_YEAR).length);
  const worst = Math.max(0, ...byYear);
  const [lowShare, highShare] = resolutionConfig.checks.severeWorstYearShare;
  const worstShare = banksAtStart > 0 ? worst / banksAtStart : 0;
  const failuresPass = (worstShare >= lowShare && worstShare <= highShare) || !resolutionConfig.checks.held.severe;
  /** The mean of a trait over the banks that have it: how long securities run is no trait of a bank that holds none. */
  const mean = (list: readonly number[], pick: (b: number) => number | null) => {
    const values = list.map(pick).filter((value): value is number => value !== null);
    return values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : 0;
  };
  const everyBank = Array.from({ length: n }, (_, b) => b).filter((b) => model.filed[b] === 1);
  const closedBanks = failed.map((entry) => entry.bank);
  const traits = (['cre', 'uninsured', 'duration'] as const).map((trait) => ({ trait, failed: mean(closedBanks, (b) => traitsAtStart[b]?.[trait] ?? null), all: mean(everyBank, (b) => traitsAtStart[b]?.[trait] ?? null) }));
  const traitsMet = closedBanks.length > 0 && traits.every((entry) => entry.failed > entry.all);
  const traitsPass = traitsMet || !resolutionConfig.checks.held.severe;
  const worstMet = worstShare >= lowShare && worstShare <= highShare;
  const markOf = (met: boolean) => (met ? 'ok  ' : resolutionConfig.checks.held.severe ? 'MISS' : 'miss');
  const kinds = new Map<string, number>();
  for (const entry of failed) kinds.set(entry.kind, (kinds.get(entry.kind) ?? 0) + 1);
  const cost = failed.reduce((total, entry) => total + entry.cost, 0);
  const assetsFailed = failed.reduce((total, entry) => total + entry.assets, 0);
  console.log(`${markOf(worstMet)}  Banks closed by year of the scenario: ${byYear.join(', ')}; the worst year ${pct(worstShare)} of the ${banksAtStart} banks (${pct(lowShare, 0)} to ${pct(highShare, 0)}). ${[...kinds.entries()].map(([kind, count]) => `${count} ${kind}`).join(', ')}; ${failed.filter((entry) => entry.lossShare).length} with loss share; they cost $${(cost / 1e9).toFixed(1)}B, ${assetsFailed > 0 ? pct(cost / assetsFailed) : '-'} of their $${(assetsFailed / 1e9).toFixed(0)}B of assets.`);
  if (!resolutionConfig.checks.held.severe) console.log('      ("miss": shown, and not held in the chain: regulation/resolution.json, checks.held)');
  console.log(`${markOf(traitsMet)}  The banks closed against every bank as the scenario opened: ${traits.map((entry) => `${entry.trait === 'cre' ? 'commercial real estate' : entry.trait === 'uninsured' ? 'uninsured deposits' : 'securities\' years (of the banks that hold any)'} ${entry.trait === 'duration' ? entry.failed.toFixed(2) : pct(entry.failed)} against ${entry.trait === 'duration' ? entry.all.toFixed(2) : pct(entry.all)}`).join('; ')}.`);
  // By the rules' capital (10 §2-§4), as the game measures it: what closing for capital will meet.
  const categories = (counts: ReturnType<typeof capitalCounts>) => PCA_CATEGORIES.map((category, i) => `${counts.byCategory[i]} ${category}`).join(', ');
  console.log(`By capital category at the start: ${categories(categoriesAtStart)}. At the end: ${categories(capitalCounts(model, regulatory, state))}.`);
  console.log(`Problem banks as examiners rate them (composite 4 or 5): ${problemsByYear[0] ?? 0} as the scenario opens, then at the end of each year ${problemsByYear.slice(1).join(', ')}.`);
  console.log(`Banks under a formal agreement or a consent order, turning around: ${publicByYear[0] ?? 0} as the scenario opens, then at the end of each year ${publicByYear.slice(1).join(', ')}.`);
  if (untied.length > 0) console.log(`\nBanks that do not tie at the end:\n  ${untied.join('\n  ')}`);
  const passed = missed === 0 && untied.length === 0 && failuresPass && traitsPass;
  console.log(passed ? `\nPASS: every kind of loan held to the band is inside it, ${resolutionConfig.checks.held.severe ? 'the failures are within theirs' : 'the failures are shown (not held)'}, and every bank ties.` : `\n${missed} kinds of loan are outside the band${failuresPass && traitsPass ? '' : ', the failures miss their check'}${untied.length > 0 ? ', and banks do not tie' : ''}.`);
  return passed;
}
