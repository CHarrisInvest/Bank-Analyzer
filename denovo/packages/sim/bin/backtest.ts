/**
 * The backtest of the other banks (22_calibration_and_validation.md §3), run by
 * `pnpm sim:calibrate --layer agents`: every bank as it reported two years before the data date
 * is played, with no player in its markets, through the economy as it actually went, and set
 * against what it reported at the data date. The economy is made to follow history by the
 * engine's test override; the game never replays it.
 *
 * It passes when, on every figure, the middle bank's gap is within the figure's tolerance and
 * at least as many banks are within it as a forecast that knows nothing of the two years would
 * put there, and every total of the banks together is within its tolerance of the reported one.
 *
 * Inputs come from `pnpm data:backtest` (`data/processed/backtest/`) and the shipped data assets.
 */
import {
  backtestConfig,
  capitalConfig,
  coaConfig,
  cohortsConfig,
  depositProducts,
  gameConfig,
  industryConfig,
  liquidityConfig,
  loanProducts,
  macroModelConfig,
  marketDynamicsConfig,
  marketStructureConfig,
  newGameConfig,
  officesConfig,
  opexConfig,
  outlookConfig,
  playerDefaults,
  regionalModelConfig,
  securitiesConfig,
  standinConfig,
  taxConfig,
  creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, tiersConfig,
  type BacktestFigure,
} from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroInitialStateSchema, type MacroInitialState } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bankAssets, buildIndustryModel, industryCreditParts, createEngine, createIndustryState, createMacroState, industryFailures, industryTotals, marketRatesOf, money, RESULT_AT, RESULT_LINES, RESULT_MONTHS, type BankConfig, type EngineAssets, type IndustryModel, type IndustryState, type MacroPath } from '../src/index';

export interface BacktestOptions {
  /** Folder of the shipped data assets, and the version in it. */
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** Folder `pnpm data:backtest` wrote. */
  readonly backtestDir: string;
  /** The county markets as shipped, to clear deposits and loans among the banks; left out, each bank grows at its own pace. */
  readonly markets?: EngineAssets['markets'];
  readonly detail: boolean;
}

interface MacroMonths {
  start: string;
  months: number;
  series: Record<string, (number | null)[]>;
}

const FIGURES: readonly { id: BacktestFigure; label: string; points: boolean }[] = [
  { id: 'netInterestMargin', label: 'Net interest margin', points: false },
  { id: 'efficiencyRatio', label: 'Efficiency ratio', points: true },
  { id: 'loanGrowth', label: 'Loan growth, a year', points: true },
  { id: 'depositGrowth', label: 'Deposit growth, a year', points: true },
  { id: 'chargeOffRate', label: 'Net charge-offs over loans', points: false },
  { id: 'leverageRatio', label: 'Leverage ratio', points: false },
];

const monthNumber = (label: string): number => Number(label.slice(0, 4)) * 12 + Number(label.slice(5, 7)) - 1;
const monthLabel = (month: number): string => `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;

/** Where the economy stood in each month replayed, in the form the engine's starting data takes: the month's values, and the months behind it. */
function monthStates(initial: MacroInitialState, path: MacroMonths): MacroInitialState[] {
  const first = monthNumber(path.start);
  const window = initial.recent.months;
  const names = Object.keys(path.series);
  // A series the files only carry from later on stands at its first value until then.
  const filled = Object.fromEntries(
    names.map((name) => {
      const values = path.series[name] as (number | null)[];
      const known = values.find((value) => value !== null) ?? null;
      let last = initial.values[name]?.value ?? known;
      return [name, values.map((value) => (last = value ?? last))] as const;
    }),
  );
  return Array.from({ length: path.months }, (_, i) => {
    const values: MacroInitialState['values'] = { ...initial.values };
    const series: MacroInitialState['recent']['series'] = {};
    for (const name of names) {
      const now = (filled[name] as (number | null)[])[i];
      if (now !== null && now !== undefined) values[name] = { value: now, estimated: (path.series[name] as (number | null)[])[i] === null };
      const before = initial.recent.series[name] ?? new Array<number | null>(window).fill(null);
      series[name] = [...before, ...(filled[name] as (number | null)[]).slice(0, i + 1)].slice(-window);
    }
    const month = first + i;
    return { ...initial, month: monthLabel(month), values, recent: { start: monthLabel(month - window + 1), months: window, series }, regime: { ...initial.regime, ageMonths: initial.regime.ageMonths + i + 1 } };
  });
}

interface Figures {
  assets: number;
  loans: number;
  deposits: number;
  equity: number;
  netInterestIncome: number;
  /** A year of interest income and of interest expense, and the average earning assets they are set against. */
  interestIncome: number;
  interestExpense: number;
  earningAssets: number;
  netInterestMargin: number;
  efficiencyRatio: number;
  chargeOffRate: number;
  leverageRatio: number;
}

/** What a bank's loans and its debt securities yield as the state carries them, balance-weighted. */
function yieldsOf(model: IndustryModel, state: IndustryState, b: number): { loans: number; securities: number } {
  const perBank = model.books.length * state.loans.tiers * state.loans.buckets;
  let owed = 0;
  let paid = 0;
  for (let i = b * perBank, end = i + perBank; i < end; i++) {
    owed += state.loans.balance[i] as number;
    paid += (state.loans.balance[i] as number) * (state.loans.coupon[i] as number);
  }
  const R = model.securitiesBuckets.length;
  let held = 0;
  let earned = 0;
  for (let r = 0; r < R; r++) {
    held += state.securities[b * R + r] as number;
    earned += (state.securities[b * R + r] as number) * (state.securitiesYield[b * R + r] as number);
  }
  return { loans: owed > 0 ? paid / owed : Number.NaN, securities: held > 0 ? earned / held : Number.NaN };
}

/** What a bank's loans yield in each group of books, as the state carries them; NaN for a group the bank holds nothing in. `groupOf` is by book. */
function groupYieldsOf(model: IndustryModel, state: IndustryState, b: number, groupOf: readonly number[], groups: number): number[] {
  const perBook = state.loans.tiers * state.loans.buckets;
  const owed = new Array<number>(groups).fill(0);
  const paid = new Array<number>(groups).fill(0);
  for (let p = 0; p < model.books.length; p++) {
    const g = groupOf[p] as number;
    for (let i = (b * model.books.length + p) * perBook, end = i + perBook; i < end; i++) {
      owed[g] = (owed[g] as number) + (state.loans.balance[i] as number);
      paid[g] = (paid[g] as number) + (state.loans.balance[i] as number) * (state.loans.coupon[i] as number);
    }
  }
  return owed.map((balance, g) => (balance > 0 ? (paid[g] as number) / balance : Number.NaN));
}

const RUN_RATE_PARTS = ['loans', 'securities', 'cash', 'otherAssets', 'deposits', 'borrowings'] as const;
type RunRatePart = (typeof RUN_RATE_PARTS)[number];

/** A bank's balances and what they earn or cost in a year at the rates its state carries: where a margin stands, part by part. */
function runRateOf(model: IndustryModel, state: IndustryState, b: number, iorb: number): Record<RunRatePart, { held: number; interest: number }> {
  const { sheet, books } = model;
  const at = b * sheet.count;
  const perBank = books.length * state.loans.tiers * state.loans.buckets;
  const part = () => ({ held: 0, interest: 0 });
  const out = { loans: part(), securities: part(), cash: part(), otherAssets: part(), deposits: part(), borrowings: part() };
  for (let i = b * perBank, end = i + perBank; i < end; i++) {
    out.loans.held += state.loans.balance[i] as number;
    out.loans.interest += (state.loans.balance[i] as number) * (state.loans.coupon[i] as number);
  }
  const R = model.securitiesBuckets.length;
  for (let r = 0; r < R; r++) {
    out.securities.held += state.securities[b * R + r] as number;
    out.securities.interest += (state.securities[b * R + r] as number) * (state.securitiesYield[b * R + r] as number);
  }
  out.cash.held = Math.max(0, state.sheet[at + sheet.cash] as number);
  out.cash.interest = out.cash.held * iorb * (state.cashYieldShare[b] as number);
  for (const line of sheet.otherEarningAssets) if (line !== sheet.cash) out.otherAssets.held += state.sheet[at + line] as number;
  out.otherAssets.interest = out.otherAssets.held * (state.otherAssetYield[b] as number);
  sheet.deposits.forEach((entry, d) => {
    out.deposits.held += state.sheet[at + entry.line] as number;
    out.deposits.interest += (state.sheet[at + entry.line] as number) * (state.depositRate[b * sheet.deposits.length + d] as number);
  });
  for (const line of sheet.borrowings) out.borrowings.held += state.sheet[at + line] as number;
  out.borrowings.interest = out.borrowings.held * (state.borrowingRate[b] as number);
  return out;
}

const sumLines = (state: IndustryState, at: number, lines: readonly number[]): number => lines.reduce((total, line) => total + (state.sheet[at + line] as number), 0);

/** A bank as its filings showed it: the year its seed carries. */
function reported(model: IndustryModel, state: IndustryState, b: number): Figures {
  const { sheet, books, config } = model;
  const at = b * sheet.count;
  const column = (names: readonly string[]) => names.reduce((total, name) => total + (model.column(name)[b] as number), 0);
  const assets = bankAssets(model, state, b);
  const loans = sumLines(state, at, books.map((book) => book.line));
  const earning = sumLines(state, at, [...books.map((book) => book.line), ...sheet.debtSecurities, ...sheet.otherEarningAssets]);
  const interest = column(config.income.interestIncome) - column(config.income.interestExpense);
  const averageEarning = assets > 0 ? ((model.column(config.income.averageAssets)[b] as number) * earning) / assets : 0;
  const revenue = interest + column(config.income.noninterestIncome);
  const lost = books.reduce((total, book) => total + (book.chargeOff[b] as number) * (state.sheet[at + book.line] as number), 0);
  const leverageAssets = model.column('capLeverageAssets')[b] as number;
  return {
    assets,
    loans,
    deposits: sumLines(state, at, sheet.deposits.map((entry) => entry.line)),
    equity: sumLines(state, at, sheet.equity),
    netInterestIncome: interest,
    interestIncome: column(config.income.interestIncome),
    interestExpense: column(config.income.interestExpense),
    earningAssets: averageEarning,
    netInterestMargin: averageEarning > 0 ? interest / averageEarning : Number.NaN,
    efficiencyRatio: revenue > 0 ? column(config.income.noninterestExpense) / revenue : Number.NaN,
    chargeOffRate: loans > 0 ? lost / loans : Number.NaN,
    leverageRatio: leverageAssets > 0 ? (model.column('capTier1')[b] as number) / leverageAssets : Number.NaN,
  };
}

/** A bank as the replay left it: its last twelve months, and its balance sheet at the end. `was` is how it stood at the start. */
function simulated(model: IndustryModel, state: IndustryState, b: number, was: Figures): Figures {
  const { sheet, books } = model;
  const at = b * sheet.count;
  const R = RESULT_LINES.length;
  const sum = { interest: 0, income: 0, expense: 0, earning: 0, fees: 0, costs: 0, lost: 0 };
  for (let slot = 0; slot < RESULT_MONTHS; slot++) {
    const from = (slot * model.count + b) * R;
    sum.interest += (state.results[from + RESULT_AT.interestIncome] as number) - (state.results[from + RESULT_AT.interestExpense] as number);
    sum.income += state.results[from + RESULT_AT.interestIncome] as number;
    sum.expense += state.results[from + RESULT_AT.interestExpense] as number;
    sum.earning += state.results[from + RESULT_AT.earningAssets] as number;
    sum.fees += state.results[from + RESULT_AT.noninterestIncome] as number;
    sum.costs += state.results[from + RESULT_AT.noninterestExpense] as number;
    sum.lost += state.results[from + RESULT_AT.chargeOffs] as number;
  }
  const assets = bankAssets(model, state, b);
  const loans = sumLines(state, at, books.map((book) => book.line));
  const equity = sumLines(state, at, sheet.equity);
  // Tier 1 capital moves with equity, and the assets it is set against with total assets, from where the bank's own report had them.
  const tier1 = (model.column('capTier1')[b] as number) + equity - was.equity;
  const leverageAssets = (model.column('capLeverageAssets')[b] as number) + assets - was.assets;
  return {
    assets,
    loans,
    deposits: sumLines(state, at, sheet.deposits.map((entry) => entry.line)),
    equity,
    netInterestIncome: sum.interest,
    interestIncome: sum.income,
    interestExpense: sum.expense,
    earningAssets: sum.earning / RESULT_MONTHS,
    netInterestMargin: sum.earning > 0 ? (sum.interest / sum.earning) * RESULT_MONTHS : Number.NaN,
    efficiencyRatio: sum.interest + sum.fees > 0 ? sum.costs / (sum.interest + sum.fees) : Number.NaN,
    chargeOffRate: loans > 0 ? sum.lost / loans : Number.NaN,
    leverageRatio: leverageAssets > 0 ? tier1 / leverageAssets : Number.NaN,
  };
}

/** Runs the backtest and prints its report. Returns true when every figure and every total passes. */
export function runBacktest(options: BacktestOptions, fail: (message: string) => never): boolean {
  const bytes = (folder: string, file: string): Buffer => {
    try {
      return readFileSync(resolve(folder, file));
    } catch {
      return fail(`cannot read ${resolve(folder, file)}. Run pnpm data:build and pnpm data:backtest first.`);
    }
  };
  const json = (folder: string, file: string): unknown => JSON.parse(bytes(folder, file).toString('utf8'));
  const shipped = resolve(options.dataRoot, options.dataVersion);
  const banks = banksFileSchema.parse(json(shipped, 'institutions/banks.json'));
  const seedsNow = bankSeedsMetaSchema.parse(json(shipped, 'institutions/seeds.json'));
  const seedsThen = bankSeedsMetaSchema.parse(json(options.backtestDir, 'seeds.json'));
  const initial = macroInitialStateSchema.parse(json(options.backtestDir, 'macro-initial-state.json'));
  const path = json(options.backtestDir, 'macro-path.json') as MacroMonths;
  const mergers = json(options.backtestDir, 'mergers.json') as { banks: number[] };
  if (seedsThen.count !== seedsNow.count) fail(`the backtest's banks (${seedsThen.count}) are not the game's (${seedsNow.count}); run pnpm data:backtest again`);

  const startDate = `${path.start}-01`;
  // The replay has no counties' economies for 2024, so every market grows at one pace: the nation's as it went, not the
  // game's setting. Deposits at the pace of the banks' deposits, lending at the pace of income, which is what a county's follows.
  const paceOf = (name: string): number => {
    const from = initial.values[name]?.value;
    const to = [...(path.series[name] ?? [])].reverse().find((value) => value !== null);
    if (!(from !== undefined && from > 0) || !(to !== undefined && to !== null && to > 0)) return fail(`the backtest's economy has no ${name} to pace the markets by`);
    return (to / from) ** (12 / path.months) - 1;
  };
  const growth = { deposits: paceOf(backtestConfig.marketGrowth.deposits), loans: paceOf(backtestConfig.marketGrowth.loans) };
  const dynamics = { ...marketDynamicsConfig, deposits: { ...marketDynamicsConfig.deposits, fallbackGrowth: growth.deposits }, loans: { ...marketDynamicsConfig.loans, fallbackGrowth: growth.loans } };
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: { ...gameConfig, startDate }, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: dynamics, offices: officesConfig };
  const months = monthStates(initial, path);
  const industry = { banks, seeds: { meta: seedsThen, table: decodeColumns(bytes(options.backtestDir, seedsThen.file)) } };
  const engine = createEngine(config, { checkInvariants: true, assets: { macro: initial, industry, ...(options.markets ? { markets: options.markets } : {}) } });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');

  // The economy as it went: each month's data put through the engine's own reading of starting data.
  const layout = engine.catalog.macro.layout;
  const driven: MacroPath = { start: 0, months: path.months, values: new Float64Array(path.months * layout.count), inRecession: new Uint8Array(path.months) };
  months.forEach((month, i) => {
    const state = createMacroState(engine.catalog.macro, month, 'historical');
    driven.values.set(state.values, i * layout.count);
    driven.inRecession[i] = state.inRecession ? 1 : 0;
  });

  // The banks as they stood, played with a bank of the player's that is in no market.
  const game = engine.newGame({ seed: 'BACKTEST', bankName: 'Backtest Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: money.fromDollars(3_000_000), surplus: money.fromDollars(27_000_000), preOpeningCosts: money.fromDollars(1_500_000), style: 'handsOn' });
  const before = structuredClone(game.industry as IndustryState);
  const totalsThen = industryTotals(model, before);
  const started = performance.now();
  engine.playAlong(game, driven, path.months);
  const elapsed = performance.now() - started;
  const after = game.industry as IndustryState;
  const untied = industryFailures(model, after);

  // The same banks as they reported at the data date.
  const modelNow = buildIndustryModel(industryConfig, tiersConfig, cohortsConfig.aiSeasoningBucketMonths, { banks, seeds: { meta: seedsNow, table: decodeColumns(bytes(shipped, `institutions/${seedsNow.file}`)) } }, industryCreditParts({ credit: creditConfig, loanProducts, macro: macroModelConfig }), cohortsConfig.aiTiersMerged);
  const ratesNow = marketRatesOf(engine.catalog.macro, createMacroState(engine.catalog.macro, months[months.length - 1] as MacroInitialState, 'historical'));
  const actual = createIndustryState(modelNow, ratesNow);

  const years = path.months / 12;
  const grewBy = (end: number, start: number) => (start > 0 && end > 0 ? (end / start) ** (1 / years) - 1 : Number.NaN);
  const filedThen = model.column(seedsThen.filedColumn);
  const filedNow = modelNow.column(seedsNow.filedColumn);
  const merged = new Set(mergers.banks);
  const { tolerances, pass, minLoanShareOfAssets } = backtestConfig;
  const tally = Object.fromEntries(FIGURES.map((figure) => [figure.id, { banks: 0, inBand: 0, assets: 0, assetsInBand: 0, gaps: [] as number[] }])) as Record<BacktestFigure, { banks: number; inBand: number; assets: number; assetsInBand: number; gaps: number[] }>;
  const zero = () => ({ assets: 0, loans: 0, deposits: 0, equity: 0, netInterestIncome: 0, interestIncome: 0, interestExpense: 0, earningAssets: 0 });
  const totals = { was: zero(), sim: zero(), act: zero() };
  /**
   * A yardstick: the same comparison for a forecast that knows nothing of the two years. Each
   * bank's ratios stay as they were at the start, and every bank grows at the pace of the middle
   * bank. What the model adds is how far it beats this.
   */
  const plain = Object.fromEntries(FIGURES.map((figure) => [figure.id, [] as number[]])) as Record<BacktestFigure, number[]>;
  const grew = { loanGrowth: [] as number[], depositGrowth: [] as number[] };
  let compared = 0;
  /** Bank by bank, how far the simulated asset yield and funding cost are from the reported ones, by size of bank. */
  const side = () => ({ income: [] as number[], expense: [] as number[], loans: [] as number[], securities: [] as number[], loansMoved: [] as number[], securitiesMoved: [] as number[] });
  const sides = { community: side(), larger: side() };
  /** Every bank compared, together: balances and a year's interest at the rates each state carries, at the start, at the end of the replay and as reported. */
  const runRates = () => Object.fromEntries(RUN_RATE_PARTS.map((id) => [id, { held: 0, interest: 0 }])) as Record<RunRatePart, { held: number; interest: number }>;
  const standing = { was: runRates(), sim: runRates(), act: runRates() };
  const ratesThen = marketRatesOf(engine.catalog.macro, createMacroState(engine.catalog.macro, initial, 'historical'));
  /** The same by group of books: where the simulated yield ended against the reported one, how far each moved, and the share of the banks' loans in the group. */
  const yieldGroups = seedsThen.yieldGroups;
  const groupOf = seedsThen.books.map((book) => yieldGroups.findIndex((group) => group.id === book.yieldGroup));
  const byGroup = () => yieldGroups.map(() => ({ gap: [] as number[], simMoved: [] as number[], reportedMoved: [] as number[], balance: 0, weight: 0, weightedGap: 0 }));
  const groupSides = { community: byGroup(), larger: byGroup() };
  let left = { notFiled: 0, merged: 0 };
  const worst: { bank: number; figure: BacktestFigure; gap: number; assets: number }[] = [];
  for (let b = 0; b < model.count; b++) {
    if (!(filedThen[b] as number) || !(filedNow[b] as number)) {
      left = { ...left, notFiled: left.notFiled + 1 };
      continue;
    }
    if (merged.has(b)) {
      left = { ...left, merged: left.merged + 1 };
      continue;
    }
    const was = reported(model, before, b);
    const sim = simulated(model, after, b, was);
    const act = reported(modelNow, actual, b);
    compared += 1;
    for (const [which, parts] of [['was', runRateOf(model, before, b, ratesThen.iorb)], ['sim', runRateOf(model, after, b, game.rates.iorb)], ['act', runRateOf(modelNow, actual, b, ratesNow.iorb)]] as const) {
      for (const id of RUN_RATE_PARTS) {
        standing[which][id].held += parts[id].held;
        standing[which][id].interest += parts[id].interest;
      }
    }
    for (const key of ['assets', 'loans', 'deposits', 'equity', 'netInterestIncome', 'interestIncome', 'interestExpense', 'earningAssets'] as const) {
      totals.was[key] += was[key];
      totals.sim[key] += sim[key];
      totals.act[key] += act[key];
    }
    const side = model.banks[b]?.flags.communityBank ? sides.community : sides.larger;
    if (sim.earningAssets > 0 && act.earningAssets > 0) {
      side.income.push(sim.interestIncome / sim.earningAssets - act.interestIncome / act.earningAssets);
      side.expense.push(sim.interestExpense / sim.earningAssets - act.interestExpense / act.earningAssets);
      // The books' own yields at the end against the reported ones, and how far the reported ones moved over the months.
      const [then, end, now] = [yieldsOf(model, before, b), yieldsOf(model, after, b), yieldsOf(modelNow, actual, b)];
      if (Number.isFinite(end.loans) && Number.isFinite(now.loans)) side.loans.push(end.loans - now.loans);
      if (Number.isFinite(end.securities) && Number.isFinite(now.securities)) side.securities.push(end.securities - now.securities);
      if (Number.isFinite(then.loans) && Number.isFinite(now.loans)) side.loansMoved.push(now.loans - then.loans);
      if (Number.isFinite(then.securities) && Number.isFinite(now.securities)) side.securitiesMoved.push(now.securities - then.securities);
      const groupSide = model.banks[b]?.flags.communityBank ? groupSides.community : groupSides.larger;
      const [thenBy, endBy, nowBy] = [groupYieldsOf(model, before, b, groupOf, yieldGroups.length), groupYieldsOf(model, after, b, groupOf, yieldGroups.length), groupYieldsOf(modelNow, actual, b, groupOf, yieldGroups.length)];
      const heldBy = yieldGroups.map(() => 0);
      model.books.forEach((book, p) => {
        const held = actual.sheet[b * modelNow.sheet.count + (modelNow.books[p]?.line ?? book.line)] as number;
        heldBy[groupOf[p] as number] = (heldBy[groupOf[p] as number] as number) + held;
        const entry = groupSide[groupOf[p] as number];
        if (entry) entry.balance += held;
      });
      groupSide.forEach((entry, g) => {
        const [a, e, r] = [thenBy[g] as number, endBy[g] as number, nowBy[g] as number];
        if (!Number.isFinite(a) || !Number.isFinite(e) || !Number.isFinite(r)) return;
        entry.gap.push(e - r);
        entry.weight += heldBy[g] as number;
        entry.weightedGap += (heldBy[g] as number) * (e - r);
        entry.simMoved.push(e - a);
        entry.reportedMoved.push(r - a);
      });
    }
    const lends = was.assets > 0 && was.loans / was.assets >= minLoanShareOfAssets && act.loans / Math.max(1, act.assets) >= minLoanShareOfAssets;
    const gaps: Record<BacktestFigure, number> = {
      netInterestMargin: sim.netInterestMargin - act.netInterestMargin,
      efficiencyRatio: sim.efficiencyRatio - act.efficiencyRatio,
      loanGrowth: lends ? grewBy(sim.loans, was.loans) - grewBy(act.loans, was.loans) : Number.NaN,
      depositGrowth: grewBy(sim.deposits, was.deposits) - grewBy(act.deposits, was.deposits),
      chargeOffRate: lends ? sim.chargeOffRate - act.chargeOffRate : Number.NaN,
      leverageRatio: sim.leverageRatio - act.leverageRatio,
    };
    for (const [id, value] of [['netInterestMargin', was.netInterestMargin - act.netInterestMargin], ['efficiencyRatio', was.efficiencyRatio - act.efficiencyRatio], ['chargeOffRate', lends ? was.chargeOffRate - act.chargeOffRate : Number.NaN], ['leverageRatio', was.leverageRatio - act.leverageRatio]] as const) {
      if (Number.isFinite(value)) plain[id].push(value);
    }
    if (lends && Number.isFinite(grewBy(act.loans, was.loans))) grew.loanGrowth.push(grewBy(act.loans, was.loans));
    if (Number.isFinite(grewBy(act.deposits, was.deposits))) grew.depositGrowth.push(grewBy(act.deposits, was.deposits));
    for (const figure of FIGURES) {
      const gap = gaps[figure.id];
      if (!Number.isFinite(gap)) continue;
      const entry = tally[figure.id];
      const inBand = Math.abs(gap) <= tolerances[figure.id];
      entry.banks += 1;
      entry.assets += act.assets;
      entry.gaps.push(gap);
      if (inBand) {
        entry.inBand += 1;
        entry.assetsInBand += act.assets;
      } else worst.push({ bank: b, figure: figure.id, gap, assets: act.assets });
    }
  }

  // ---- The report ----
  const trillions = (amount: number) => `$${(amount / 1e12).toFixed(2)} trillion`;
  const percent = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;
  const shown = (figure: (typeof FIGURES)[number], value: number) => (figure.points ? `${(value * 100).toFixed(1)} pts` : `${(value * 10_000).toFixed(0)} bps`);
  const quantile = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? Number.NaN;
  console.log(`The banks as reported for ${seedsThen.asOf}: ${totalsThen.banks} banks, assets ${trillions(totalsThen.assets)}, loans ${trillions(totalsThen.loans)}, deposits ${trillions(totalsThen.deposits)}.`);
  console.log(`Played ${path.months} months, ${monthLabel(monthNumber(path.start))} to ${monthLabel(monthNumber(path.start) + path.months - 1)}, through the economy as it went, ${options.markets ? `with deposits and loans cleared among them in the county markets as shipped, the markets growing as the nation did (deposits ${percent(growth.deposits)} a year, lending ${percent(growth.loans)})` : 'each bank growing at its own pace (no county markets)'}; ${(elapsed / path.months).toFixed(0)} ms a month.`);
  console.log(`${compared} banks compared with their reports for ${seedsNow.asOf}. Left out: ${left.notFiled} that did not file in both quarters, ${left.merged} that took over another institution.\n`);
  for (const id of ['loanGrowth', 'depositGrowth'] as const) {
    const sorted = [...grew[id]].sort((a, b) => a - b);
    const middle = quantile(sorted, 0.5);
    plain[id] = sorted.map((value) => middle - value);
  }
  console.log(`${'Figure'.padEnd(30)}${'within'.padStart(10)}${'median gap'.padStart(13)}${'banks in band'.padStart(16)}${'no-change forecast'.padStart(21)}${'assets in band'.padStart(17)}${'10th to 90th'.padStart(24)}`);
  let failed = 0;
  const reasons: string[] = [];
  for (const figure of FIGURES) {
    const entry = tally[figure.id];
    const byCount = entry.banks > 0 ? entry.inBand / entry.banks : 0;
    const byAssets = entry.assets > 0 ? entry.assetsInBand / entry.assets : 0;
    const sorted = [...entry.gaps].sort((a, b) => a - b);
    const middle = quantile(sorted, 0.5);
    const unchanged = plain[figure.id].filter((gap) => Math.abs(gap) <= tolerances[figure.id]).length / Math.max(1, plain[figure.id].length);
    const centred = Math.abs(middle) <= tolerances[figure.id];
    const better = byCount >= unchanged - pass.levelWithin;
    if (!centred) reasons.push(`${figure.label}: the middle bank is ${shown(figure, middle)} from its report, outside ${shown(figure, tolerances[figure.id])}`);
    if (!better) reasons.push(`${figure.label}: ${percent(byCount)} of banks in band, more than ${percent(pass.levelWithin, 0)} fewer than the ${percent(unchanged)} of a no-change forecast`);
    if (!centred || !better) failed += 1;
    console.log(`${centred && better ? 'ok  ' : 'MISS'}  ${figure.label.padEnd(24)}${shown(figure, tolerances[figure.id]).padStart(10)}${shown(figure, middle).padStart(13)}${percent(byCount).padStart(16)}${percent(unchanged).padStart(21)}${percent(byAssets).padStart(17)}${`${shown(figure, quantile(sorted, 0.1))} to ${shown(figure, quantile(sorted, 0.9))}`.padStart(24)}`);
  }
  console.log('      no-change forecast: banks in band if each bank\'s ratios had simply stayed where they were, and every bank had grown at the middle bank\'s pace');
  console.log('      a figure passes with the middle bank\'s gap within the tolerance, and as many banks in band as the no-change forecast, or within a point of it\n');
  console.log(`${'All banks compared, together'.padEnd(30)}${'simulated'.padStart(18)}${'reported'.padStart(18)}${'apart'.padStart(10)}`);
  for (const [key, label] of [['assets', 'Assets'], ['loans', 'Loans'], ['deposits', 'Deposits'], ['equity', 'Equity'], ['netInterestIncome', 'Net interest income, a year']] as const) {
    const apart = totals.act[key] !== 0 ? totals.sim[key] / totals.act[key] - 1 : Number.NaN;
    const ok = Math.abs(apart) <= pass.aggregates;
    if (!ok) {
      failed += 1;
      reasons.push(`${label}: ${apart >= 0 ? '+' : ''}${percent(apart)} from the reported total, outside ${percent(pass.aggregates, 0)}`);
    }
    console.log(`${ok ? 'ok  ' : 'MISS'}  ${label.padEnd(24)}${trillions(totals.sim[key]).padStart(18)}${trillions(totals.act[key]).padStart(18)}${`${apart >= 0 ? '+' : ''}${percent(apart)}`.padStart(10)}`);
  }
  console.log(`      a total passes within ${percent(pass.aggregates, 0)} of the reported one`);
  if (options.detail) {
    // Where a margin comes from: what earning assets yield, and what funding them costs, each over average earning assets.
    console.log('\nAll banks compared, together, over average earning assets:');
    console.log(`${''.padEnd(30)}${'at the start'.padStart(14)}${'simulated'.padStart(12)}${'reported'.padStart(12)}`);
    const parts: readonly (readonly [string, (t: ReturnType<typeof zero>) => number])[] = [
      ['Interest income', (t) => t.interestIncome / t.earningAssets],
      ['Interest expense', (t) => t.interestExpense / t.earningAssets],
      ['Net interest margin', (t) => t.netInterestIncome / t.earningAssets],
    ];
    for (const [label, pick] of parts) console.log(`      ${label.padEnd(24)}${percent(pick(totals.was), 2).padStart(14)}${percent(pick(totals.sim), 2).padStart(12)}${percent(pick(totals.act), 2).padStart(12)}`);
    const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;
    const bps = (value: number) => `${value >= 0 ? '+' : ''}${(value * 10_000).toFixed(0)} bps`;
    console.log('\nThe middle bank\'s gap, simulated less reported, over average earning assets:');
    for (const [label, side] of [['Community banks', sides.community], ['Larger banks', sides.larger]] as const) console.log(`      ${label.padEnd(24)}${String(side.income.length).padStart(6)} banks   interest income ${bps(middle(side.income)).padStart(9)}   interest expense ${bps(middle(side.expense)).padStart(9)}`);
    console.log('\nThe middle bank\'s yields at the end, simulated less reported, and how far the reported ones moved over the months:');
    for (const [label, side] of [['Community banks', sides.community], ['Larger banks', sides.larger]] as const) console.log(`      ${label.padEnd(24)}loans ${bps(middle(side.loans)).padStart(9)} (reported moved ${bps(middle(side.loansMoved))})   securities ${bps(middle(side.securities)).padStart(9)} (reported moved ${bps(middle(side.securitiesMoved))})`);
    console.log('\nAll banks compared, together, as their books stand: share of earning assets (or of them, for what is owed) and the rate each part carries:');
    console.log(`${''.padEnd(30)}${'at the start'.padStart(20)}${'simulated'.padStart(20)}${'reported'.padStart(20)}`);
    const earningOf = (t: ReturnType<typeof runRates>) => t.loans.held + t.securities.held + t.cash.held + t.otherAssets.held;
    for (const [id, label] of [['loans', 'Loans'], ['securities', 'Debt securities'], ['cash', 'Cash'], ['otherAssets', 'Other earning assets'], ['deposits', 'Deposits'], ['borrowings', 'Borrowed money']] as const) {
      const cell = (t: ReturnType<typeof runRates>) => `${percent(t[id].held / earningOf(t), 1)} at ${percent(t[id].held > 0 ? t[id].interest / t[id].held : 0, 2)}`.padStart(20);
      console.log(`      ${label.padEnd(24)}${cell(standing.was)}${cell(standing.sim)}${cell(standing.act)}`);
    }
    const marginOf = (t: ReturnType<typeof runRates>) => (t.loans.interest + t.securities.interest + t.cash.interest + t.otherAssets.interest - t.deposits.interest - t.borrowings.interest) / earningOf(t);
    console.log(`      ${'Margin as they stand'.padEnd(24)}${percent(marginOf(standing.was), 2).padStart(20)}${percent(marginOf(standing.sim), 2).padStart(20)}${percent(marginOf(standing.act), 2).padStart(20)}`);
    console.log('\nThe same by kind of loan: the middle bank that holds the kind, with the kind\'s share of the banks\' loans:');
    for (const [label, groups] of [['Community banks', groupSides.community], ['Larger banks', groupSides.larger]] as const) {
      const loans = groups.reduce((total, entry) => total + entry.balance, 0);
      console.log(`      ${label}`);
      groups.forEach((entry, g) => {
        if (entry.gap.length === 0) return;
        console.log(`        ${(yieldGroups[g]?.label ?? '').padEnd(34)}${String(entry.gap.length).padStart(5)} banks ${percent(loans > 0 ? entry.balance / loans : 0, 0).padStart(5)} of loans   ended ${bps(middle(entry.gap)).padStart(9)} from the report (${bps(entry.weight > 0 ? entry.weightedGap / entry.weight : 0)} by dollars)   simulated moved ${bps(middle(entry.simMoved)).padStart(9)}   reported moved ${bps(middle(entry.reportedMoved)).padStart(9)}`);
      });
    }
    console.log('\nThe largest banks out of band, by figure:');
    for (const figure of FIGURES) {
      const rows = worst.filter((row) => row.figure === figure.id).sort((a, b) => b.assets - a.assets).slice(0, 5);
      for (const row of rows) console.log(`  ${figure.label.padEnd(28)}${(banks.banks[row.bank]?.name ?? '').padEnd(34)}assets $${(row.assets / 1e9).toFixed(1)}B  ${row.gap >= 0 ? '+' : ''}${shown(figure, row.gap)}`);
    }
  }
  if (untied.length > 0) console.log(`\nBanks that do not tie after the replay:\n  ${untied.join('\n  ')}`);
  console.log(failed === 0 && untied.length === 0 ? '\nPASS: every figure and every total meets the rule.' : `\n${failed} of ${FIGURES.length + 5} figures and totals miss the rule:\n  ${reasons.join('\n  ')}`);
  return failed === 0 && untied.length === 0;
}
