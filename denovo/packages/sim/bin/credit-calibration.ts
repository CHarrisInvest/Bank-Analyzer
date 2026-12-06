/**
 * The credit model held to the record (22_calibration_and_validation.md §1, §7):
 *
 *   pnpm sim:calibrate --layer credit
 *   pnpm sim:calibrate --layer credit --out fit.json    (also writes each product's fitted `credit.cycle`)
 *
 * A book of every loan product is run through the economy as it went from 1985, and then through
 * the forecast's severely adverse scenario from the start of play. Its losses are set against
 * the figures appendix B gives each product, and, kind of loan by kind of loan, against the
 * Federal Reserve's charge-off rates. Then each product's level and sharpness are fitted to
 * its two figures, and printed beside what the config holds: a person copies them in.
 */
import { cohortsConfig, creditCalibrationConfig, creditConfig, loanProducts, macroModelConfig, outlookConfig, tiersConfig, type LoanProduct } from '@denovo/config';
import { creditHistorySchema, decodeColumns, loanFeeTamMetaSchema, macroHistoryMetaSchema, macroInitialStateSchema } from '@denovo/data-schema';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildCreditModel,
  buildMacroModel,
  createBookConditions,
  createDrivers,
  createMacroState,
  createReplayBook,
  createVintageRules,
  CREDIT_DRIVER_AT,
  CREDIT_SERIES,
  LATE_SLOTS,
  nationalConditions,
  nationalDrivers,
  creditPathSource,
  replayMonth,
  scenarioPath,
  vintageAges,
  type CreditModel,
  type CreditSeriesSource,
  type ReplayBook,
} from '../src/index';

const MONTHS_PER_YEAR = 12;
const QUARTER = 3;

export interface CreditCalibrationOptions {
  readonly dataRoot: string;
  readonly dataVersion: string;
  /** `macro/credit-history.json` as the data pipeline wrote it. */
  readonly targetsFile: string;
  /** Where to write the fitted `credit.cycle` of each product, if anywhere. */
  readonly out?: string;
}

type Cycle = LoanProduct['credit']['cycle'];

/** A month as months since year 0, and a quarter as quarters since year 0. */
const monthNumber = (text: string) => Number(text.slice(0, 4)) * MONTHS_PER_YEAR + Number(text.slice(5, 7)) - 1;
const quarterLabel = (quarter: number) => `${Math.floor(quarter / 4)}Q${(quarter % 4) + 1}`;
const pct = (value: number, digits = 2) => `${(value * 100).toFixed(digits)}%`;

/** A run of the book: each product's yearly loss rate, quarter by quarter. */
interface Run {
  /** Quarters since year 0 of the first quarter kept. */
  readonly firstQuarter: number;
  /** Product × quarter: net charge-offs at a yearly rate, and the share of loans that is behind (30 days or more, with what is not accruing). */
  readonly rates: number[][];
  readonly behind: number[][];
  readonly book: ReplayBook;
}

export function runCreditCalibration(options: CreditCalibrationOptions, fail: (message: string) => never): boolean {
  const config = creditCalibrationConfig;
  const read = (file: string): Buffer => {
    try {
      return readFileSync(file);
    } catch {
      return fail(`cannot read ${file}. Build the data assets first (pnpm data:build).`);
    }
  };
  const shipped = (file: string) => read(resolve(options.dataRoot, options.dataVersion, file));
  const meta = macroHistoryMetaSchema.parse(JSON.parse(shipped('macro/history.json').toString('utf8')));
  const table = decodeColumns(shipped(`macro/${meta.file}`));
  const targets = creditHistorySchema.parse(JSON.parse(read(options.targetsFile).toString('utf8')));
  const tam = loanFeeTamMetaSchema.parse(JSON.parse(shipped('markets/loan-fee-tam.json').toString('utf8')));
  const column = (name: string): ArrayLike<number> => {
    const values = table.columns[name];
    if (!values) return fail(`the macro history has no column ${name}, which the credit model reads`);
    return values as ArrayLike<number>;
  };
  const first = monthNumber(meta.start);
  const months = meta.count;
  const macro = buildMacroModel(macroModelConfig, outlookConfig);
  const propertyTypes = macroModelConfig.commercialRealEstate.types.map((type) => type.id);

  const columns: ArrayLike<number>[] = [];
  columns[CREDIT_SERIES.unemployment] = column('unemploymentRate');
  columns[CREDIT_SERIES.housePrices] = column('housePriceIndex');
  columns[CREDIT_SERIES.prime] = column('primeRate');
  columns[CREDIT_SERIES.vehiclePrices] = column('usedVehiclePriceIndex');
  columns[CREDIT_SERIES.farmPrices] = column('farmPriceIndex');
  // The history has one index of commercial property prices. Each property type is given its own from it: the index's
  // falls, times what the national economy makes that type's share of a fall (`recessionMultiple`), and its rises as they
  // are. So the types part ways in the replay as they do in the game, and a product is fitted on prices like those it will meet.
  const property = column('crePriceIndex');
  columns[CREDIT_SERIES.property] = property;
  macroModelConfig.commercialRealEstate.types.forEach((type, k) => {
    const own = new Float64Array(months);
    own[0] = property[0] as number;
    for (let i = 1; i < months; i++) {
      const moved = Math.log((property[i] as number) / (property[i - 1] as number));
      own[i] = (own[i - 1] as number) * Math.exp(moved < 0 ? moved * type.recessionMultiple : moved);
    }
    columns[CREDIT_SERIES.property + 1 + k] = own;
  });
  for (const [series, values] of columns.entries()) {
    if (series === CREDIT_SERIES.naturalUnemployment) continue;
    for (let i = 0; i < months; i++) if (!Number.isFinite(values[i])) return fail(`the macro history has no value in month ${i} of a series the credit model reads`);
  }
  // Before the history begins, the economy of its first month.
  const historySource = (month: number): CreditSeriesSource => ({
    value: (series, monthsAgo) => (series === CREDIT_SERIES.naturalUnemployment ? config.replay.naturalUnemployment : ((columns[series] as ArrayLike<number>)[Math.max(0, month - monthsAgo)] as number)),
  });

  // How each loan's rate and term run, as the bank's catalog resolves them: balloons and interest-only years.
  const quarters = cohortsConfig.playerVintageQuarters;
  const rules = createVintageRules({ products: loanProducts.length, tiers: tiersConfig.labels.length });
  loanProducts.forEach((p, i) => {
    if (!p.term.balloon) return;
    rules.balloonQuarter[i] = p.term.months / QUARTER;
    rules.refinancedShare[i] = p.term.refinancedShare ?? 0;
  });
  const interestOnlyQuarters = Int32Array.from(loanProducts, (p) => (p.term.ioMonths ?? 0) / QUARTER);
  const build = (cycles: readonly Cycle[]): CreditModel =>
    buildCreditModel(creditConfig, loanProducts.map((p, i) => ({ ...p, credit: { ...p.credit, cycle: cycles[i] as Cycle } })), tiersConfig, vintageAges(quarters), propertyTypes);

  const from = monthNumber(config.replay.from);
  const firstQuarter = Math.ceil(from / QUARTER);
  const lastQuarter = Math.floor((first + months) / QUARTER) - 1;
  const quarterCount = lastQuarter - firstQuarter + 1;

  /** The book through the history. */
  const replay = (model: CreditModel): Run => {
    const book = createReplayBook(model, { loans: loanProducts, tiers: tiersConfig, quarters, rules, interestOnlyQuarters, coupon: creditConfig.referenceCoupon });
    const drivers = createDrivers(model);
    const conditions = createBookConditions(model);
    const lost = loanProducts.map(() => new Array<number>(quarterCount).fill(0));
    const owed = loanProducts.map(() => new Array<number>(quarterCount).fill(0));
    const late = loanProducts.map(() => new Array<number>(quarterCount).fill(0));
    for (let i = -config.replay.warmUpMonths; i < months; i++) {
      nationalConditions(model, nationalDrivers(model, historySource(i), drivers), null, conditions);
      const calendar = first + i;
      replayMonth(model, book, conditions, ((calendar % QUARTER) + QUARTER) % QUARTER, config.replay.bookGrowth);
      const q = Math.floor(calendar / QUARTER) - firstQuarter;
      if (q < 0 || q >= quarterCount) continue;
      for (let p = 0; p < loanProducts.length; p++) {
        (lost[p] as number[])[q] = ((lost[p] as number[])[q] as number) + (book.lost[p] as number);
        (owed[p] as number[])[q] = ((owed[p] as number[])[q] as number) + (book.owed[p] as number) / QUARTER;
        let behind = 0;
        for (let s = 0; s < LATE_SLOTS; s++) behind += book.late[p * LATE_SLOTS + s] as number;
        (late[p] as number[])[q] = ((late[p] as number[])[q] as number) + behind / QUARTER;
      }
    }
    const over = (amounts: number[][], times: number) => amounts.map((row, p) => row.map((amount, q) => (((owed[p] as number[])[q] as number) > 0 ? (times * amount) / ((owed[p] as number[])[q] as number) : 0)));
    return { firstQuarter, rates: over(lost, 4), behind: over(late, 1), book };
  };

  const excluded = (quarter: number) => config.replay.exclude.some((span) => quarter * QUARTER + 2 >= monthNumber(span.from) && quarter * QUARTER <= monthNumber(span.to));
  const counted = Array.from({ length: quarterCount }, (_, q) => !excluded(firstQuarter + q));
  const inEpisode = Array.from({ length: quarterCount }, (_, q) => (firstQuarter + q) * QUARTER + 2 >= monthNumber(config.episode.from) && (firstQuarter + q) * QUARTER <= monthNumber(config.episode.to));
  const mean = (values: readonly number[], keep: readonly boolean[]) => {
    let sum = 0;
    let n = 0;
    values.forEach((value, q) => {
      if (keep[q]) {
        sum += value;
        n += 1;
      }
    });
    return n > 0 ? sum / n : 0;
  };
  const peak = (values: readonly number[], keep: readonly boolean[]) => values.reduce((best, value, q) => (keep[q] && (best < 0 || value > (values[best] as number)) ? q : best), -1);
  const heldTo = (p: LoanProduct) => config.peakInEpisode[p.id]?.peak ?? p.credit.severeNco;
  // "Through the cycle" is the ordinary run of good years and recessions: the severe recession has its own figure, and is left out of this one.
  const ordinary = counted.map((keep, q) => keep && !inEpisode[q]);

  // What the config holds, through the history.
  const current = loanProducts.map((p) => p.credit.cycle);
  const model = build(current);
  const run = replay(model);

  console.log(`The credit model through the economy as it went, ${meta.start} to ${meta.end}: a book of every loan product, lending growing ${pct(config.replay.bookGrowth, 0)} a year at ordinary standards.`);
  console.log(`Losses are counted from ${config.replay.from}. Left out of every average: ${config.replay.exclude.map((span) => `${span.from} to ${span.to}`).join(', ')}.\n`);
  console.log(`Each product against appendix B: yearly net charge-offs over the history without ${config.episode.from.slice(0, 4)} to ${config.episode.to.slice(0, 4)}, and in its worst quarter of those years.`);
  console.log(`${'      Product'.padEnd(32)}${'over the cycle'.padStart(16)}${'held to'.padStart(9)}${'worst quarter'.padStart(16)}${'held to'.padStart(9)}`);
  let missed = 0;
  const within = (value: number, target: number, band: { low: number; high: number }) => target > 0 && value / target >= band.low && value / target <= band.high;
  loanProducts.forEach((p, i) => {
    const rates = run.rates[i] as number[];
    const average = mean(rates, ordinary);
    const worst = rates[peak(rates, inEpisode)] ?? 0;
    const ok = within(average, p.credit.ttcNco, config.bands.productMean) && within(worst, heldTo(p), config.bands.productPeak);
    if (!ok) missed += 1;
    console.log(`${ok ? 'ok  ' : 'MISS'}  ${p.id.padEnd(26)}${pct(average, 3).padStart(16)}${pct(p.credit.ttcNco, 3).padStart(9)}${pct(worst).padStart(16)}${pct(heldTo(p)).padStart(9)}${config.peakInEpisode[p.id] ? '  (see note)' : ''}`);
  });
  for (const [id, note] of Object.entries(config.peakInEpisode)) console.log(`      Note, ${id}: ${note.reason}`);

  // Kind of loan by kind of loan against the Federal Reserve's rates. Each product weighs what banks hold of it today.
  const weight = loanProducts.map((p) => {
    const market = tam.loans.find((entry) => entry.products.includes(p.id));
    if (!market) return 0;
    const sharing = market.products.reduce((sum, id) => sum + (loanProducts.find((other) => other.id === id)?.marketShare ?? 0), 0);
    return sharing > 0 ? (market.national.banks * (p.marketShare ?? 0)) / sharing : 0;
  });
  const releaseFirst = Number(targets.start.slice(0, 4)) * 4 + Number(targets.start.slice(5)) - 1;
  console.log(`\nEach kind of loan against the Federal Reserve's charge-off rates (${targets.start} to ${targets.end}), products weighed by what banks hold of each today.`);
  console.log(`${'      Kind of loan'.padEnd(38)}${'average'.padStart(9)}${'release'.padStart(9)}${'worst'.padStart(9)}${'when'.padStart(8)}${'release'.padStart(9)}${'when'.padStart(8)}${'moves with it'.padStart(15)}`);
  for (const category of config.categories) {
    const members = category.products.map((id) => loanProducts.findIndex((p) => p.id === id));
    if (members.some((i) => i < 0)) return fail(`credit/calibration.json: ${category.id} names a product that is not in the catalog`);
    const series = targets.series.find((entry) => entry.measure === 'chargeOff' && entry.banks === 'all' && entry.loans === category.id);
    if (!series) return fail(`the charge-off history has no series for ${category.id}`);
    const total = members.reduce((sum, i) => sum + (weight[i] as number), 0);
    if (!(total > 0)) return fail(`no product of ${category.id} is in a loan market, so the kind cannot be weighed`);
    const modelled = Array.from({ length: quarterCount }, (_, q) => members.reduce((sum, i) => sum + (weight[i] as number) * ((run.rates[i] as number[])[q] as number), 0) / total);
    const release = Array.from({ length: quarterCount }, (_, q) => series.values[firstQuarter + q - releaseFirst] ?? null);
    const both = counted.map((keep, q) => keep && release[q] !== null);
    const actual = release.map((value) => value ?? 0);
    const averages = [mean(modelled, both), mean(actual, both)] as const;
    const episode = inEpisode.map((keep, q) => keep && release[q] !== null);
    const peaks = [peak(modelled, episode), peak(actual, episode)] as const;
    let covariance = 0;
    let varianceModel = 0;
    let varianceRelease = 0;
    both.forEach((keep, q) => {
      if (!keep) return;
      const a = (modelled[q] as number) - averages[0];
      const b = (actual[q] as number) - averages[1];
      covariance += a * b;
      varianceModel += a * a;
      varianceRelease += b * b;
    });
    const correlation = varianceModel > 0 && varianceRelease > 0 ? covariance / Math.sqrt(varianceModel * varianceRelease) : 0;
    const worst = [modelled[peaks[0]] ?? 0, actual[peaks[1]] ?? 0] as const;
    const ok =
      within(averages[0], averages[1], config.bands.categoryMean) &&
      within(worst[0], worst[1], config.bands.categoryPeak) &&
      Math.abs(peaks[0] - peaks[1]) <= config.bands.categoryPeakQuarters &&
      correlation >= (category.correlation ?? config.bands.categoryCorrelation);
    if (!ok) missed += 1;
    console.log(
      `${ok ? 'ok  ' : 'MISS'}  ${category.label.padEnd(32)}${pct(averages[0]).padStart(9)}${pct(averages[1]).padStart(9)}${pct(worst[0]).padStart(9)}${quarterLabel(firstQuarter + peaks[0]).padStart(8)}${pct(worst[1]).padStart(9)}${quarterLabel(firstQuarter + peaks[1]).padStart(8)}${correlation.toFixed(2).padStart(15)}`,
    );
  }
  // The same kinds against the release's delinquency rates: loans 30 days or more past due, and those no longer accruing.
  console.log(`\nEach kind of loan's delinquency rate against the release's.`);
  console.log(`${'      Kind of loan'.padEnd(38)}${'ordinary'.padStart(10)}${'release'.padStart(9)}${'highest'.padStart(9)}${'when'.padStart(8)}${'release'.padStart(9)}${'when'.padStart(8)}`);
  for (const category of config.categories) {
    const members = category.products.map((id) => loanProducts.findIndex((p) => p.id === id));
    const series = targets.series.find((entry) => entry.measure === 'delinquency' && entry.banks === 'all' && entry.loans === category.id);
    if (!series) return fail(`the delinquency history has no series for ${category.id}`);
    const total = members.reduce((sum, i) => sum + (weight[i] as number), 0);
    const modelled = Array.from({ length: quarterCount }, (_, q) => members.reduce((sum, i) => sum + (weight[i] as number) * ((run.behind[i] as number[])[q] as number), 0) / total);
    const release = Array.from({ length: quarterCount }, (_, q) => series.values[firstQuarter + q - releaseFirst] ?? null);
    const actual = release.map((value) => value ?? 0);
    const calm = ordinary.map((keep, q) => keep && release[q] !== null);
    const averages = [mean(modelled, calm), mean(actual, calm)] as const;
    const episode = inEpisode.map((keep, q) => keep && release[q] !== null);
    const peaks = [peak(modelled, episode), peak(actual, episode)] as const;
    const worst = [modelled[peaks[0]] ?? 0, actual[peaks[1]] ?? 0] as const;
    const ok = within(averages[0], averages[1], config.bands.delinquencyMean) && within(worst[0], worst[1], config.bands.delinquencyPeak);
    if (!ok) missed += 1;
    console.log(
      `${ok ? 'ok  ' : 'MISS'}  ${category.label.padEnd(32)}${pct(averages[0]).padStart(10)}${pct(averages[1]).padStart(9)}${pct(worst[0]).padStart(9)}${quarterLabel(firstQuarter + peaks[0]).padStart(8)}${pct(worst[1]).padStart(9)}${quarterLabel(firstQuarter + peaks[1]).padStart(8)}`,
    );
  }
  console.log(`      Held to: in ordinary years ${config.bands.delinquencyMean.low} to ${config.bands.delinquencyMean.high} of the release's, at the highest of ${config.episode.from.slice(0, 4)} to ${config.episode.to.slice(0, 4)} ${config.bands.delinquencyPeak.low} to ${config.bands.delinquencyPeak.high} of it.`);

  const b = config.bands;
  for (const category of config.categories) if (category.note) console.log(`      Note, ${category.label}: held to a correlation of ${category.correlation ?? b.categoryCorrelation}. ${category.note}`);
  console.log(
    `      Held to: average ${b.categoryMean.low} to ${b.categoryMean.high} of the release's, worst quarter ${b.categoryPeak.low} to ${b.categoryPeak.high} of it and within ${b.categoryPeakQuarters} quarters, correlation ${b.categoryCorrelation} or more.`,
  );

  // The forecast's severely adverse scenario from the start of play, on the book the history left.
  const initial = macroInitialStateSchema.parse(JSON.parse(shipped('macro/initial-state.json').toString('utf8')));
  const economy = createMacroState(macro, initial, 'historical');
  const startMonth = first + months;
  const path = scenarioPath(macro, economy, { month: 0, monthOfYear: (startMonth % MONTHS_PER_YEAR) + 1 }, config.severe.months, 'severelyAdverse');
  const severeQuarters = Math.floor(config.severe.months / QUARTER);
  const severeLost = loanProducts.map(() => new Array<number>(severeQuarters).fill(0));
  const severeOwed = loanProducts.map(() => new Array<number>(severeQuarters).fill(0));
  const drivers = createDrivers(model);
  const conditions = createBookConditions(model);
  let worstGap = 0;
  for (let ahead = 0; ahead < severeQuarters * QUARTER; ahead++) {
    nationalConditions(model, nationalDrivers(model, creditPathSource(model, macro, economy, path, ahead), drivers), null, conditions);
    worstGap = Math.max(worstGap, drivers.values[CREDIT_DRIVER_AT.unemploymentGap] as number);
    replayMonth(model, run.book, conditions, (startMonth + ahead) % QUARTER, config.replay.bookGrowth);
    const q = Math.floor(ahead / QUARTER);
    for (let p = 0; p < loanProducts.length; p++) {
      (severeLost[p] as number[])[q] = ((severeLost[p] as number[])[q] as number) + (run.book.lost[p] as number);
      (severeOwed[p] as number[])[q] = ((severeOwed[p] as number[])[q] as number) + (run.book.owed[p] as number) / QUARTER;
    }
  }
  console.log(`\nThe forecast's severely adverse scenario from the start of play, ${config.severe.months} months (unemployment reaches ${pct(worstGap, 1)} over its natural rate): each product's worst quarter.`);
  console.log(`${'      Product'.padEnd(32)}${'worst quarter'.padStart(16)}${'appendix B'.padStart(12)}${'quarter'.padStart(9)}`);
  loanProducts.forEach((p, i) => {
    const rates = (severeLost[i] as number[]).map((amount, q) => (((severeOwed[i] as number[])[q] as number) > 0 ? (4 * amount) / ((severeOwed[i] as number[])[q] as number) : 0));
    const at = rates.reduce((best, value, q) => (value > (rates[best] as number) ? q : best), 0);
    const ok = within(rates[at] as number, p.credit.severeNco, config.bands.severePeak) || config.peakInEpisode[p.id] !== undefined;
    if (!ok) missed += 1;
    console.log(`${ok ? 'ok  ' : 'MISS'}  ${p.id.padEnd(26)}${pct(rates[at] as number).padStart(16)}${pct(p.credit.severeNco).padStart(12)}${String(at + 1).padStart(9)}${config.peakInEpisode[p.id] ? '  (not held: see note above)' : ''}`);
  });
  console.log(`      Held to: ${b.severePeak.low} to ${b.severePeak.high} of appendix B's severe-recession figure.`);

  // The fit: each product's level and sharpness, moved until its losses over the history and its worst quarter of the episode are the two figures it is held to.
  const fitted = current.map((cycle) => ({ ...cycle }));
  for (let round = 0; round < 16; round++) {
    const trial = replay(build(fitted));
    loanProducts.forEach((p, i) => {
      const rates = trial.rates[i] as number[];
      const average = mean(rates, ordinary);
      const worst = rates[peak(rates, inEpisode)] ?? 0;
      const cycle = fitted[i] as { offset: number; scale: number };
      if (!(average > 0) || !(worst > 0) || !(p.credit.ttcNco > 0)) return;
      // Sharpness first: the worst quarter over the average is what it sets. Then the level.
      const want = Math.log(heldTo(p) / p.credit.ttcNco);
      const have = Math.log(worst / average);
      if (have > 0.02 && want > 0) cycle.scale = Math.min(5, Math.max(0.05, cycle.scale * Math.min(1.5, Math.max(0.67, want / have))));
      cycle.offset = Math.min(5, Math.max(-5, cycle.offset + Math.log(p.credit.ttcNco / average)));
    });
  }
  const rounded = fitted.map((cycle) => ({ offset: Math.round(cycle.offset * 1000) / 1000, scale: Math.round(cycle.scale * 1000) / 1000 }));
  const moved = loanProducts.filter((p, i) => Math.abs((rounded[i] as Cycle).offset - p.credit.cycle.offset) > 0.02 || Math.abs((rounded[i] as Cycle).scale - p.credit.cycle.scale) > 0.02);
  console.log(`\nThe fit of each product's "credit.cycle" to its two figures (${moved.length === 0 ? 'the config holds it' : `${moved.length} products differ from the config`}):`);
  console.log(`${'      Product'.padEnd(32)}${'offset'.padStart(9)}${'config'.padStart(9)}${'scale'.padStart(9)}${'config'.padStart(9)}`);
  loanProducts.forEach((p, i) => {
    const fit = rounded[i] as Cycle;
    console.log(`${moved.includes(p) ? 'NEW ' : '    '}  ${p.id.padEnd(26)}${fit.offset.toFixed(3).padStart(9)}${p.credit.cycle.offset.toFixed(3).padStart(9)}${fit.scale.toFixed(3).padStart(9)}${p.credit.cycle.scale.toFixed(3).padStart(9)}`);
  });
  if (options.out) {
    writeFileSync(options.out, `${JSON.stringify(Object.fromEntries(loanProducts.map((p, i) => [p.id, rounded[i]])), null, 2)}\n`);
    console.log(`\nWrote the fit to ${options.out}. Nothing in the config was changed.`);
  }
  console.log(missed === 0 ? '\nPASS: every product and every kind of loan is within its band.' : `\n${missed} figures are outside their band.`);
  return missed === 0;
}
