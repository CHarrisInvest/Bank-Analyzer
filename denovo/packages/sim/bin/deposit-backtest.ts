/**
 * The beta backtest (23_roadmap.md, Phase 5; `OWNER_DECISIONS.md` 5.P3), run by
 * `pnpm sim:calibrate --layer deposits`: the banks as the game starts with them are played
 * through the rates of a past cycle (January 2022 to December 2025, as shipped), the rest of
 * the economy held where the game starts, and what each comes to pay on its deposits is set
 * against the betas its filings showed over the same quarters. With the county markets, a bank
 * of the player's that prices at the middle of its market is played among them and held to the
 * same record.
 *
 * It passes when the middle bank's beta on interest-bearing deposits, when rates rose and when
 * they fell, is within its tolerance of the filings' middle bank's; each kind of account within
 * its own; the share of deposits in checking that pays nothing falls, for each point the policy
 * rate rose, by a share inside appendix B's band; and the bank that prices at its market's
 * middle comes out within its tolerance of the filings' middle bank.
 *
 * The economy is made to follow the rates by the engine's test override; the game never does.
 */
import { bankConfig, depositBacktestConfig, gameConfig, type BankConfig } from '@denovo/config';
import { bankSeedsMetaSchema, banksFileSchema, decodeColumns, macroHistoryMetaSchema, macroInitialStateSchema, type MacroInitialState } from '@denovo/data-schema';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bankAssets, createEngine, createMacroState, industryFailures, money, paidRate, type EngineAssets, type GameState, type IndustryState, type MacroPath } from '../src/index';
import { monthStates, type MacroMonths } from './backtest';

export interface DepositBacktestOptions {
  /** Folder of the shipped data assets, and the version in it. */
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** The county markets as shipped: the bank that prices at its market's middle is played in them. Left out, the other banks grow at their own pace and that bank is not played. */
  readonly markets?: EngineAssets['markets'];
}

const MONTHS_PER_YEAR = 12;
const MONTHS_PER_QUARTER = 3;
const POINT = 0.01;
/** The groups of deposit line a beta is measured on, as the filings' were: by the kinds of line in each. */
const GROUPS = [
  { id: 'interestBearing', label: 'Interest-bearing deposits', kinds: ['ib_transaction', 'savings', 'mmda', 'time'], suffix: '' },
  { id: 'transaction', label: 'Interest checking', kinds: ['ib_transaction'], suffix: 'Transaction' },
  { id: 'savings', label: 'Savings and money market', kinds: ['savings', 'mmda'], suffix: 'Savings' },
  { id: 'time', label: 'Certificates', kinds: ['time'], suffix: 'Time' },
] as const;
const G = GROUPS.length;

const monthNumber = (label: string): number => Number(label.slice(0, 4)) * MONTHS_PER_YEAR + Number(label.slice(5, 7)) - 1;
const monthLabel = (month: number): string => `${Math.floor(month / MONTHS_PER_YEAR)}-${String((month % MONTHS_PER_YEAR) + 1).padStart(2, '0')}`;
/** The first month of a quarter such as "2023Q4", as a month number. */
const quarterStart = (label: string): number => Number(label.slice(0, 4)) * MONTHS_PER_YEAR + (Number(label.slice(5)) - 1) * MONTHS_PER_QUARTER;

function median(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** Runs the replay and prints its report. Returns true when every check passes. */
export function runDepositBacktest(options: DepositBacktestOptions, fail: (message: string) => never): boolean {
  const cfg = depositBacktestConfig;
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
  const historyMeta = macroHistoryMetaSchema.parse(json('macro/history.json'));
  const history = decodeColumns(bytes(`macro/${historyMeta.file}`));

  // ---- The rates as they went, from the shipped history; everything else stays where the game starts ----
  const first = monthNumber(cfg.start);
  const historyStart = monthNumber(historyMeta.start);
  const known = (name: string, month: number): number | null => {
    const column = history.columns[name];
    const meta = historyMeta.columns.find((entry) => entry.name === name);
    const row = month - historyStart;
    return !column || !meta || row < meta.firstRow || row > meta.lastRow ? null : (column[row] as number);
  };
  const rate = (name: string, month: number): number => known(name, month) ?? fail(`the shipped history has no ${name} for ${monthLabel(month)}`);
  const window = initial.recent.months;
  const before: MacroInitialState = {
    ...initial,
    month: monthLabel(first - 1),
    values: { ...initial.values, ...Object.fromEntries(cfg.rateSeries.map((name) => [name, { value: rate(name, first - 1), estimated: false }])) },
    recent: { start: monthLabel(first - window), months: window, series: { ...initial.recent.series, ...Object.fromEntries(cfg.rateSeries.map((name) => [name, Array.from({ length: window }, (_, i) => known(name, first - window + i))])) } },
  };
  const path: MacroMonths = { start: cfg.start, months: cfg.months, series: Object.fromEntries(cfg.rateSeries.map((name) => [name, Array.from({ length: cfg.months }, (_, i) => rate(name, first + i))])) };
  const policy = path.series[cfg.policyRate] as number[];
  if (!policy) return fail(`industry/deposit-backtest.json: ${cfg.policyRate} is not one of its rate series`);

  const config: BankConfig = { ...bankConfig, game: { ...gameConfig, startDate: `${cfg.start}-01` } };
  const industry = { banks, seeds: { meta: seeds, table: decodeColumns(bytes(`institutions/${seeds.file}`)) } };
  const engine = createEngine(config, { checkInvariants: true, assets: { macro: before, industry, ...(options.markets ? { markets: options.markets } : {}) } });
  const model = engine.industry;
  if (!model) return fail('the engine was built without the banks');
  const layout = engine.catalog.macro.layout;
  const driven: MacroPath = { start: 0, months: cfg.months, values: new Float64Array(cfg.months * layout.count), inRecession: new Uint8Array(cfg.months) };
  monthStates(before, path).forEach((month, i) => {
    const state = createMacroState(engine.catalog.macro, month, 'historical');
    driven.values.set(state.values, i * layout.count);
    driven.inRecession[i] = state.inRecession ? 1 : 0;
  });

  // ---- The player's bank: in a county's markets where there are markets, pricing its deposits at their middle ----
  const geo = options.markets?.geo;
  const tam = options.markets?.depositTam.table.columns.tamDeposits;
  let home = -1;
  if (geo && tam && options.markets?.states) {
    const states = options.markets.states.states;
    geo.counties.forEach((county, c) => {
      if (states[county.state]?.abbr !== cfg.follower.state) return;
      if (home < 0 || Math.abs((tam[c] as number) - cfg.follower.countyDeposits) < Math.abs((tam[home] as number) - cfg.follower.countyDeposits)) home = c;
    });
  }
  const follows = home >= 0 && tam !== undefined;
  const game = engine.newGame({
    seed: 'BETAS',
    bankName: 'Follower Bank',
    homeState: cfg.follower.state,
    countyDeposits: follows && tam ? (tam[home] as number) : cfg.follower.countyDeposits,
    ...(follows && geo ? { homeCounty: home, countyName: geo.counties[home]?.name ?? '' } : {}),
    commonStock: money.fromDollars(3_000_000),
    surplus: money.fromDollars(27_000_000),
    preOpeningCosts: money.fromDollars(1_500_000),
    style: 'balanced',
  });
  // Its deposit rates are its market's, with nothing added for its own funding: the band is as wide as it can be.
  const priced = engine.submitDecisions(game, { depositOffsetVsMarket: 0, fundingBand: { low: 0, high: 2 } });
  if (!priced.ok) return fail('the follower bank could not be set to price at its market');
  const state = game.industry as IndustryState;
  if (!state) return fail('the game was started without the banks');

  // ---- What is measured: each quarter's average of what each bank pays on each group of lines ----
  const quarters = [cfg.rising.from, cfg.rising.to, cfg.falling.from, cfg.falling.to].map((label) => quarterStart(label) - first);
  if (quarters.some((start) => start < 0 || start + MONTHS_PER_QUARTER > cfg.months)) return fail('industry/deposit-backtest.json: a quarter of its windows is outside the months replayed');
  const n = model.count;
  const D = model.sheet.deposits.length;
  const L = model.sheet.count;
  const linesOf = GROUPS.map((group) => model.sheet.deposits.flatMap((entry, d) => ((group.kinds as readonly string[]).includes(entry.type) ? [d] : [])));
  /** Quarter × bank × group: the sum over its months of the rate paid, and of the group's share of the bank's assets. */
  const paid = new Float64Array(quarters.length * n * G);
  const held = new Float64Array(quarters.length * n * G);
  // Diagnostics only. Hold the same balance weights for offers and the installed book.
  // Interest accrued is a flow, annualized over the quarter's three closing balances.
  const quoted = new Float64Array(quarters.length * G);
  const accrued = new Float64Array(quarters.length * G);
  const own = { paid: new Float64Array(quarters.length * G), balance: new Float64Array(quarters.length * G) };
  const groupOf = engine.catalog.deposits.map((product) => GROUPS.map((group) => (group.kinds as readonly string[]).includes(product.type)));
  const shareOfChecking = (banksNow: IndustryState): number => {
    let noninterest = 0;
    let domestic = 0;
    for (let b = 0; b < n; b++) {
      for (const entry of model.sheet.deposits) {
        if (entry.type === 'foreign') continue;
        const balance = Math.max(0, banksNow.sheet[b * L + entry.line] as number);
        domestic += balance;
        if (entry.type === 'nib') noninterest += balance;
      }
    }
    return domestic > 0 ? noninterest / domestic : Number.NaN;
  };
  const checkingAtStart = shareOfChecking(state);
  let checkingAtPeak = Number.NaN;
  let failedIn = -1;
  const started = performance.now();
  for (let m = 0; m < cfg.months; m++) {
    if (game.status !== 'active') {
      failedIn = failedIn < 0 ? m : failedIn;
      break;
    }
    engine.playAlong(game, driven, 1);
    const q = quarters.findIndex((start) => m >= start && m < start + MONTHS_PER_QUARTER);
    if (q < 0) continue;
    for (let b = 0; b < n; b++) {
      const assets = bankAssets(model, state, b);
      for (let g = 0; g < G; g++) {
        let balance = 0;
        let interest = 0;
        for (const d of linesOf[g] as number[]) {
          const line = Math.max(0, state.sheet[b * L + (model.sheet.deposits[d]?.line ?? 0)] as number);
          balance += line;
          interest += line * (state.depositRate[b * D + d] as number);
        }
        const at = (q * n + b) * G + g;
        paid[at] = (paid[at] as number) + (balance > 0 ? interest / balance : Number.NaN);
        held[at] = (held[at] as number) + (assets > 0 ? balance / assets : 0);
      }
    }
    const book = (game as GameState).bank.deposits;
    engine.catalog.deposits.forEach((_, i) => {
      for (let g = 0; g < G; g++) {
        if (!groupOf[i]?.[g]) continue;
        const cell = q * G + g;
        quoted[cell] = (quoted[cell] as number) + (book.balance[i] as number) * (book.rate[i] as number);
        accrued[cell] = (accrued[cell] as number) + (book.interest[i] as number) - (book.penalties[i] as number);
        own.paid[q * G + g] = (own.paid[q * G + g] as number) + (book.balance[i] as number) * paidRate(engine.catalog, book, i);
        own.balance[q * G + g] = (own.balance[q * G + g] as number) + (book.balance[i] as number);
      }
    });
    if (m === (quarters[1] as number) + MONTHS_PER_QUARTER - 1) checkingAtPeak = shareOfChecking(state);
  }
  const elapsed = performance.now() - started;
  const untied = industryFailures(model, state);

  // ---- Betas: the change in what is paid over the change in the policy rate, quarter average to quarter average ----
  const policyIn = (q: number): number => {
    let sum = 0;
    for (let k = 0; k < MONTHS_PER_QUARTER; k++) sum += policy[(quarters[q] as number) + k] as number;
    return sum / MONTHS_PER_QUARTER;
  };
  const moves = [policyIn(1) - policyIn(0), policyIn(3) - policyIn(2)] as const;
  const clamp = (value: number): number => Math.min(cfg.clamp.max, Math.max(cfg.clamp.min, value));
  const filed = model.column(seeds.filedColumn);
  const rows: { label: string; simulated: number; reported: number; within: number; banks: number; held: boolean }[] = [];
  const reportedMiddle: number[] = [];
  [0, 1].forEach((side) => {
    const [from, to] = side === 0 ? [0, 1] : [2, 3];
    GROUPS.forEach((group, g) => {
      const reported = model.column(`${side === 0 ? 'betaRising' : 'betaFalling'}${group.suffix}`);
      const simulated: number[] = [];
      const record: number[] = [];
      for (let b = 0; b < n; b++) {
        if ((filed[b] as number) !== 1) continue;
        const a = (from * n + b) * G + g;
        const z = (to * n + b) * G + g;
        if (!((held[a] as number) / MONTHS_PER_QUARTER >= cfg.minBalanceShare && (held[z] as number) / MONTHS_PER_QUARTER >= cfg.minBalanceShare)) continue;
        const beta = ((paid[z] as number) - (paid[a] as number)) / MONTHS_PER_QUARTER / (moves[side] as number);
        if (!Number.isFinite(beta) || !Number.isFinite(reported[b] as number)) continue;
        simulated.push(clamp(beta));
        record.push(reported[b] as number);
      }
      reportedMiddle.push(median(record));
      rows.push({ label: `${group.label}, rates ${side === 0 ? 'rising' : 'falling'}`, simulated: median(simulated), reported: median(record), within: g === 0 ? cfg.tolerances.interestBearing : cfg.tolerances.kind, banks: simulated.length, held: true });
    });
  });

  // ---- The bank that prices at its market's middle: its beta on each kind, and on all at the mix it ends each window with ----
  const follower: typeof rows = [];
  if (follows && failedIn < 0) {
    [0, 1].forEach((side) => {
      const [from, to] = side === 0 ? [0, 1] : [2, 3];
      const betaOf = (g: number): number => {
        const a = (own.balance[from * G + g] as number) > 0 ? (own.paid[from * G + g] as number) / (own.balance[from * G + g] as number) : Number.NaN;
        const z = (own.balance[to * G + g] as number) > 0 ? (own.paid[to * G + g] as number) / (own.balance[to * G + g] as number) : Number.NaN;
        return clamp((z - a) / (moves[side] as number));
      };
      // A new bank's deposits change in kind as it grows: its beta on all of them is taken at the mix it has when the window ends.
      let weight = 0;
      let blended = 0;
      for (let g = 1; g < G; g++) {
        const beta = betaOf(g);
        if (!Number.isFinite(beta)) continue;
        weight += own.balance[to * G + g] as number;
        blended += (own.balance[to * G + g] as number) * beta;
      }
      follower.push({ label: `${GROUPS[0].label}, rates ${side === 0 ? 'rising' : 'falling'}`, simulated: weight > 0 ? blended / weight : Number.NaN, reported: reportedMiddle[side * G] as number, within: cfg.tolerances.follower, banks: 1, held: true });
      for (let g = 1; g < G; g++) follower.push({ label: `${GROUPS[g]?.label ?? ''}, rates ${side === 0 ? 'rising' : 'falling'}`, simulated: betaOf(g), reported: reportedMiddle[side * G + g] as number, within: cfg.tolerances.follower, banks: 1, held: false });
    });
  }

  // ---- The report ----
  const points = (value: number) => `${value >= 0 ? '+' : ''}${(value / POINT).toFixed(2)} points`;
  console.log(`The banks as the game starts with them: ${n} banks, played ${cfg.months} months from ${cfg.start} through the rates as they went${options.markets ? ', with deposits and loans cleared among them in the county markets' : ', each growing at its own pace'}, the rest of the economy held still (${(elapsed / cfg.months).toFixed(0)} ms a month, every bank checked every month).`);
  console.log(`The policy rate moved ${points(moves[0])} from ${cfg.rising.from} to ${cfg.rising.to}, and ${points(moves[1])} from ${cfg.falling.from} to ${cfg.falling.to}.`);
  let missed = 0;
  const print = (row: (typeof rows)[number]): void => {
    const gap = row.simulated - row.reported;
    const pass = Number.isFinite(gap) && Math.abs(gap) <= row.within;
    if (row.held && !pass) missed += 1;
    console.log(`${!row.held ? '    ' : pass ? 'ok  ' : 'MISS'}  ${row.label.padEnd(44)}${row.simulated.toFixed(2).padStart(8)}${row.reported.toFixed(2).padStart(10)}${(gap >= 0 ? '+' : '') + gap.toFixed(2)}`.padEnd(74) + `${row.held ? `within ${row.within.toFixed(2)}` : 'shown'}${row.banks > 1 ? `   ${row.banks} banks` : ''}`);
  };
  console.log(`\nThe middle bank's beta                            simulated   filings     apart`);
  rows.forEach(print);
  const rose = moves[0] / POINT;
  const lost = (1 - checkingAtPeak / checkingAtStart) / rose;
  const band = cfg.noninterestLossPerPoint;
  const lossOk = Number.isFinite(lost) && lost >= band.low && lost <= band.high;
  if (!lossOk) missed += 1;
  console.log(`\n${lossOk ? 'ok  ' : 'MISS'}  Checking that pays nothing: ${(checkingAtStart * 100).toFixed(1)}% of domestic deposits at the start, ${(checkingAtPeak * 100).toFixed(1)}% at the end of ${cfg.rising.to}: ${(lost * 100).toFixed(1)}% of its share lost for each point the policy rate rose (band ${(band.low * 100).toFixed(0)}% to ${(band.high * 100).toFixed(0)}%).`);
  if (!options.markets) {
    console.log('\nThe bank that prices at its market\'s middle is played only with the county markets (--markets): not checked.');
    missed += 1;
  } else if (failedIn >= 0) {
    console.log(`\nMISS  The bank that prices at its market's middle failed in month ${failedIn} of the replay.`);
    missed += 1;
  } else {
    console.log(`\nA bank opened in ${geo?.counties[home]?.name ?? 'its county'}, ${cfg.follower.state}, pricing every deposit at the middle of its market (its beta on all of them at the mix it ends each window with):`);
    follower.forEach(print);
    console.log('  Player diagnostics, quarter mix as observed. Changes in bp and betas vs policy, without clipping:');
    for (const [side, move] of moves.entries()) {
      GROUPS.forEach((group, g) => {
        const a = side * 2 * G + g;
        const z = a + G;
        const first = own.balance[a] as number;
        const last = own.balance[z] as number;
        const change = (sum: Float64Array, factor = 1) => {
          if (!(first > 0 && last > 0)) return 'n/a';
          const delta = factor * ((sum[z] as number) / last - (sum[a] as number) / first);
          return `${(delta * 10000).toFixed(1)} bp (beta ${move ? (delta / move).toFixed(2) : 'n/a'})`;
        };
        console.log(`    ${side === 0 ? 'Rising' : 'Falling'} ${group.label}: quote ${change(quoted)}, book ${change(own.paid)}, accrued cost ${change(accrued, MONTHS_PER_YEAR)}`);
      });
    }
  }
  if (untied.length > 0) console.log(`\nBanks that do not tie after the replay:\n  ${untied.slice(0, 10).join('\n  ')}`);
  const passed = missed === 0 && untied.length === 0;
  console.log(passed ? '\nPASS: every beta and the shift out of checking meet the rule.' : `\n${missed} of the checks miss.`);
  return passed;
}
