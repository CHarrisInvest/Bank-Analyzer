/**
 * How the other banks' loans go bad (07_lending_and_credit.md §7-§8; 14_ai_banks_and_competition.md
 * §4.1, §4.5). A bank's book loses by the same credit model as the player's loans: the default
 * probability and the loss on a default of the product that stands for the book, tier by tier
 * and age by age, in the economy as it is. The model is read once a month for the whole
 * industry, on collateral worth what the economy's history has made of it at each age. Each
 * bank's book then takes it at its own mix of tiers and ages, times the bank's own record and
 * what its standards have done to the loans it made, and its loans fall behind, catch up and
 * are charged off stage by stage as the player's do.
 *
 * What a downturn adds to a book's defaults is the model's for the industry, spread over the banks
 * by their standing against their peers and by their concentration in construction and
 * commercial real estate past the supervisors' guidance, and taken out of the middle where the
 * weakest take more: the industry's book loses what the model says it does (14 §4.5, §5).
 *
 * Where it is lighter than the player's book: one set of stages for a book and not one for each
 * cohort; a loss taken net of what will be recovered the month it is charged off; and no list
 * of large loans, a book with few loans losing in lumps instead.
 */
import type { CreditConfig, ExamsConfig } from '@denovo/config';
import type { Rng } from '../core/rng';
import { exp, pow } from '../core/dmath';
import type { StruckLoans } from '../shocks/effects';
import { MONTHS_PER_YEAR } from '../core/time';
import { balanceLeft, COLLATERAL_AT } from '../credit/model';
import { createBookConditions, ordinaryConditions, SERIES, type BookConditions, type SeriesSource } from '../credit/conditions';
import { createLossRates, lossRates } from '../credit/losses';
import { createLoanGrid, LATE, LATE_SLOTS, type LoanGrid } from '../kernels/loan-grid';
import { TIER_SETS, type IndustryModel } from './model';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, titledBooks, type IndustryState } from './state';

/** What the month's credit pass needs of the world outside the banks. Left out, the banks lend in ordinary times and nothing is drawn. */
export interface IndustryCreditEnv {
  /** The nation's conditions as the banks' credit model reads them (`IndustryModel.credit`). */
  readonly conditions?: BookConditions;
  /** The economy's history, for what collateral has come to be worth since loans of each age were made, and how many months back it reaches. */
  readonly source?: SeriesSource;
  readonly historyMonths?: number;
  /** By bank: the factor of the area its head office is in, in the logit (07 §7.1). */
  readonly areaFactor?: ArrayLike<number>;
  /** A generator for one bank's draws this month. Without it every book takes its expected figure. */
  readonly rng?: (bank: number) => Rng;
  /** Loans in counties a storm struck this month, which fall behind beside the month's others. */
  readonly struck?: StruckLoans;
}

/** What lenders everywhere are doing with their standards: the net share tightening, by kind of loan. */
export interface Tightening {
  readonly consumer: number;
  readonly business: number;
  readonly commercialRealEstate: number;
}

export interface IndustryCredit {
  /**
   * The month's defaults, cures and charge-offs of every bank's books, after the month's
   * payments. Adds what was collected on loans written down to `repaid`, and writes the loss
   * taken to `chargedOff` (both bank × book). Sets every bank's record and its loans by stage
   * the first month it is called on a state.
   */
  step(state: IndustryState, env: IndustryCreditEnv, repaid: Float64Array, chargedOff: Float64Array): void;
  /** Before the month: each bank's standards answer to lenders' tightening and to its own losses, and `tighterBy(bank)` levels more where a bank is turning around. */
  decide(state: IndustryState, tightening: Tightening | null, tighterBy?: ((bank: number) => number) | null): void;
  /** By book: what the credit model expects the industry's book to lose in a year as things stand, over what it expected at the start. Valid after `step`. */
  readonly outlook: Float64Array;
}

/** What a bank holds in commercial real estate and in construction over what the supervisors' guidance allows on its capital, as a multiple: 1 at the guidance (10 §6.3; 07 §7.4). */
export type ConcentrationMeasure = (state: IndustryState, bank: number, totalCapital: number) => number;

/** The measure examiners read of the other banks, on the books `exams.otherBanks` names; 0 for a bank with no capital to measure against. */
export function createConcentrationMeasure(model: IndustryModel, guidance: CreditConfig['concentration'], books: ExamsConfig['otherBanks']): ConcentrationMeasure {
  const L = model.sheet.count;
  const linesOf = (ids: readonly string[]) =>
    ids.map((id) => {
      const book = model.books.find((entry) => entry.id === id);
      if (!book) throw new RangeError(`regulation/exams.json: no book "${id}" among the banks' loans`);
      return { line: book.line, p: model.books.indexOf(book) };
    });
  const creLines = linesOf(books.commercialRealEstateBooks);
  const constructionLines = linesOf(books.constructionBooks);
  function sum(state: IndustryState, bank: number, lines: typeof creLines) {
    const { sheet } = state, titled = titledBooks(model, state);
    let total = 0;
    for (const { line, p } of lines) total += Math.max(0, Number(sheet[bank * L + line]) - (titled[bank * model.books.length + p]?.basis ?? 0) / 100);
    return total;
  }
  return (state, bank, total) => (total > 0 ? Math.max(sum(state, bank, creLines) / (guidance.commercialRealEstate.ofCapital * total), sum(state, bank, constructionLines) / (guidance.construction.ofCapital * total)) : 0);
}

/** What a bank's concentration does to its losses: the banks' capital and the measure. Without it no bank's losses rise with its concentration. */
export interface CreditConcentration {
  /** A bank's total capital, as its regulators measure it. */
  readonly totalCapital: (state: IndustryState, bank: number) => number;
  readonly measure: ConcentrationMeasure;
}

/** The number of events a uniform draw gives when `lambda` are expected. */
function poisson(lambda: number, u: number): number {
  let p = exp(-lambda);
  let cumulative = p;
  let n = 0;
  while (u > cumulative && n < 1000) {
    n += 1;
    p *= lambda / n;
    cumulative += p;
  }
  return n;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A figure of the standards table at a level between two whole levels. */
export function standardsAt(model: IndustryModel, level: number, pick: (entry: IndustryModel['tierSets']['standards'][number]) => number): number {
  const { standards } = model.tierSets;
  const held = clamp(level, 1, standards.length);
  const low = Math.floor(held);
  const high = Math.min(standards.length, low + 1);
  const a = pick(standards[low - 1] as (typeof standards)[number]);
  const b = pick(standards[high - 1] as (typeof standards)[number]);
  return a + (b - a) * (held - low);
}

/** The share of a kind of borrower's applications a standards level approves, tier by tier, into `out`; returns the share of all of them. */
export function approvedMix(model: IndustryModel, set: number, level: number, out: Float64Array): number {
  const { applicantMix } = model.tierSets[TIER_SETS[set] as (typeof TIER_SETS)[number]];
  let total = 0;
  for (let t = 0; t < model.tiers; t++) {
    out[t] = (applicantMix[t] as number) * standardsAt(model, level, (entry) => entry.approval[t] as number);
    total += out[t] as number;
  }
  for (let t = 0; t < model.tiers; t++) out[t] = total > 0 ? (out[t] as number) / total : (applicantMix[t] as number);
  return total;
}

export function createIndustryCredit(model: IndustryModel, concentration: CreditConcentration | null = null): IndustryCredit {
  const { count: n, sheet, books, cohortTiers: T, buckets: K, tiers: TIERS, credit, config } = model;
  const merged = T === 1;
  const L = sheet.count;
  const B = books.length;
  const S = TIER_SETS.length;
  const R = RESULT_LINES.length;
  const settings = config.behavior.credit;
  const perBook = T * K;

  // One bank's worth of every book, tier and age, to read the credit model on: a dollar in each cell.
  const shape = createLoanGrid({ banks: 1, products: B, tiers: TIERS, scheme: { kind: 'seasoning', widthsMonths: model.seasoningWidths }, quantized: false });
  const reference: LoanGrid = { ...shape, value: new Float32Array(shape.cells).fill(1), risk: new Float32Array(shape.cells), severity: new Float32Array(shape.cells).fill(1) };
  reference.balance.fill(1);
  reference.coupon.fill(credit.config.referenceCoupon);
  const ages = model.bucketAge.map((age) => Math.round(age));
  for (let p = 0; p < B; p++) {
    for (let t = 0; t < TIERS; t++) for (let k = 0; k < K; k++) reference.remTerm[(p * TIERS + t) * K + k] = Math.max(1, (credit.amortMonths[p] as number) - (ages[k] as number));
  }
  /** By book and bucket: the share of a loan of the bucket's average age that is still owed. */
  const owedOf = Float64Array.from({ length: B * K }, (_, i) => {
    const p = Math.floor(i / K);
    return balanceLeft(credit.config.referenceCoupon, reference.remTerm[p * TIERS * K + (i % K)] as number, credit.amortMonths[p] as number);
  });
  const rates = createLossRates(reference);
  const ordinary = ordinaryConditions(credit, createBookConditions(credit));
  /** Where the economy keeps the price each book's collateral follows; -1 for a book whose collateral is not followed. */
  const seriesOf = Int32Array.from({ length: B }, (_, p) => {
    const index = credit.collateral[p] as number;
    if (index < 0) return -1;
    if (index === COLLATERAL_AT.housePrices) return SERIES.housePrices;
    if (index === COLLATERAL_AT.vehiclePrices) return SERIES.vehiclePrices;
    if (index === COLLATERAL_AT.farmPrices) return SERIES.farmPrices;
    const type = credit.propertyType[p] as number;
    return type >= 0 && type < credit.propertyTypes.length ? SERIES.property + 1 + type : SERIES.property;
  });

  const averageLoan = Float64Array.from(books, (book) => settings.lumpy.averageLoan[book.id] ?? Number.POSITIVE_INFINITY);
  /** By bank: the share of its loans, at the start, on which lenders to consumers, to commercial property and to business set the tone. */
  const kind = Int8Array.from(books, (book, p) => (book.tierSet === 0 ? 0 : credit.concentrated[p] === 1 ? 1 : 2));
  const kindShare = new Float64Array(n * 3);
  const startRate = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    let loans = 0;
    let lost = 0;
    books.forEach((book, p) => {
      const owed = Math.max(0, model.column(sheet.columns[book.line] as string)[b] as number);
      kindShare[b * 3 + (kind[p] as number)] = (kindShare[b * 3 + (kind[p] as number)] as number) + owed;
      loans += owed;
      lost += owed * (book.chargeOff[b] as number);
    });
    for (let i = 0; i < 3; i++) kindShare[b * 3 + i] = loans > 0 ? (kindShare[b * 3 + i] as number) / loans : 0;
    startRate[b] = loans > 0 ? lost / loans : 0;
  }
  const startLevel = model.column(config.parameters.standardsLevel);
  const mixWork = new Float64Array(TIERS);
  /** By bank: the share of applications its starting standards approved, for a consumer and for a business. */
  const startApproved = new Float64Array(n * S);
  for (let b = 0; b < n; b++) for (let s = 0; s < S; s++) startApproved[b * S + s] = approvedMix(model, s, startLevel[b] as number, mixWork);

  const hazardOf = rates.hazard;
  const lossOf = rates.loss;
  const startRates = createLossRates(reference);
  const startHazardOf = startRates.hazard;
  const atStart = createBookConditions(credit);
  const outlook = new Float64Array(B).fill(1);
  const modelRate = new Float64Array(B);
  const owedByBook = new Float64Array(B);
  // By bank × book, what the month's first pass reads: what is owed after the month's payments, the book's default probability,
  // its loss on a default and the default probability in the starting economy at its own mix, and the bank's weight in what the
  // economy adds to them.
  const heldAt = new Float64Array(n * B);
  const hazardAt = new Float64Array(n * B);
  const lossAt = new Float64Array(n * B);
  const beforeAt = new Float64Array(n * B);
  const weightAt = new Float64Array(n * B);
  /** By book: what the economy adds to the industry's defaults, plain and as each bank's weight spreads it; their ratio scales the weights so that the industry's book takes what the model adds. */
  const addedByBook = new Float64Array(B);
  const weightedByBook = new Float64Array(B);
  const spreadOf = new Float64Array(B);
  const amplifying = settings.concentration;

  /** What a price has come to over the last `age` months: from the history as far back as it reaches, and at the collateral's ordinary pace before that. */
  function grownOver(source: SeriesSource, series: number, from: number, age: number, reach: number, trend: number): number {
    const back = Math.min(age, reach);
    const then = source.value(series, back);
    const now = source.value(series, from);
    return (then > 0 && now > 0 ? now / then : 1) * (age > back ? pow(1 + trend, age - back) : 1);
  }

  /**
   * The reference read this month: collateral at each age, then the model's month on it. `played`
   * is the months the banks have been played: the prices of each kind of commercial property
   * have a history only since then, and all commercial property together stands for them before.
   */
  function read(env: IndustryCreditEnv, played: number): void {
    const value = reference.value as Float32Array;
    const reach = env.historyMonths ?? 0;
    for (let p = 0; p < B; p++) {
      const series = seriesOf[p] as number;
      const trend = credit.trend[p] as number;
      for (let k = 0; k < K; k++) {
        const age = ages[k] as number;
        let worth = 1;
        if (series >= 0) {
          // What prices have done over the loans' life against their ordinary pace: nothing, in ordinary times.
          let against = 1;
          if (env.source) {
            const grown = series > SERIES.property && age > played ? grownOver(env.source, series, 0, played, reach, trend) * grownOver(env.source, SERIES.property, Math.min(played, reach), age, reach, trend) : grownOver(env.source, series, 0, age, reach, trend);
            against = grown / pow(1 + trend, age);
          }
          // A bucket holds loans of many ages: its collateral covers what the model takes as ordinary for the bucket, moved by what prices have done.
          worth = (credit.ordinaryCover[p * K + k] as number) * (owedOf[p * K + k] as number) * against;
        }
        for (let t = 0; t < TIERS; t++) value[(p * TIERS + t) * K + k] = worth;
      }
    }
    lossRates(credit, reference, 0, env.conditions ?? ordinary, rates);
  }

  /** The same loans in the economy the banks started in: what each bank's record was measured against. */
  function readStart(state: IndustryState): void {
    atStart.cycle.set(state.startCycle);
    atStart.stress = state.startStress;
    lossRates(credit, reference, 0, atStart, startRates);
  }

  /**
   * A book's month at its own mix of tiers and ages, before the bank's own multiples: its default
   * probability, its loss on a default, and the default probability the same loans would have
   * in the economy the banks started in.
   */
  const mixed = [0, 0, 0];
  function bookRates(state: IndustryState, b: number, p: number, held: number): void {
    const { balance } = state.loans;
    const start = (b * B + p) * perBook;
    let hazard = 0;
    let lost = 0;
    let before = 0;
    for (let t = 0; t < TIERS; t++) {
      const share = merged ? (state.tierMix[(b * B + p) * TIERS + t] as number) : 1;
      if (share === 0) continue;
      const row = (p * TIERS + t) * K;
      const cells = start + (merged ? 0 : t * K);
      for (let k = 0; k < K; k++) {
        const weight = (balance[cells + k] as number) * share;
        if (weight === 0) continue;
        const h = weight * (hazardOf[row + k] as number);
        hazard += h;
        lost += h * (lossOf[row + k] as number);
        before += weight * (startHazardOf[row + k] as number);
      }
    }
    mixed[0] = held > 0 ? hazard / held : 0;
    mixed[1] = hazard > 0 ? lost / hazard : 0;
    mixed[2] = held > 0 ? before / held : 0;
  }

  /** The first month: each bank's record against the model, and its loans by stage from what it reported past due. */
  function begin(state: IndustryState, repaid: Float64Array): void {
    const G = model.peerGroups.length;
    const reportedBy = new Float64Array(G * B);
    const expectedBy = new Float64Array(G * B);
    for (let b = 0; b < n; b++) {
      const group = groupOf[b] as number;
      for (let p = 0; p < B; p++) {
        const bp = b * B + p;
        const book = books[p] as (typeof books)[number];
        // The age grid already reflects principal runoff. Use that same base
        // for the record, its peer weights and the opening pipeline.
        const held = (state.matched?.positions[bp]?.ordinary ?? Number(state.sheet[b * L + book.line])) - (repaid[bp] as number);
        state.record[bp] = 1;
        if (!(held > 0)) continue;
        bookRates(state, b, p, held);
        const [hazard, loss] = mixed as [number, number];
        const expected = hazard * loss * MONTHS_PER_YEAR;
        const reported = Math.max(0, book.chargeOff[b] as number);
        const record = expected > 0 ? clamp(reported / expected, settings.record.lowest, settings.record.highest) : 1;
        state.record[bp] = record;
        reportedBy[group * B + p] = (reportedBy[group * B + p] as number) + reported * held;
        expectedBy[group * B + p] = (expectedBy[group * B + p] as number) + expected * held;
        // Its loans by stage as they stand when loans flow through the stages evenly at its own rate of loss, so that it goes on
        // charging off what it reported charging off.
        const at = bp * LATE_SLOTS;
        const troubled = (held * Math.min(settings.mostDefaultsPerMonth, hazard * record)) / (credit.reaches[p] as number);
        const leaving60 = (credit.roll60[p] as number) + (credit.cure60[p] as number);
        const days60 = leaving60 > 0 ? troubled / leaving60 : 0;
        const leaving90 = (credit.roll90[p] as number) + (credit.cure90[p] as number);
        const days90 = leaving90 > 0 ? (days60 * (credit.roll60[p] as number)) / leaving90 : 0;
        const sellRate = credit.liquidationRate[p] as number;
        const written = credit.collections[p] !== 1 && sellRate < 1;
        const selling = written ? (days90 * (credit.roll90[p] as number) * (1 - loss)) / sellRate : 0;
        const missed = (held * (credit.late[p] as number)) / (credit.lateCure[p] as number);
        state.late[at + LATE.missed] = missed;
        state.late[at + LATE.troubled] = troubled;
        state.late[at + LATE.days60] = days60;
        state.late[at + LATE.days90] = days90;
        state.late[at + LATE.liquidation] = selling;
        // What it reported past due beyond that is behind without being on its way to a loss: payments missed, and loans
        // already written down to their collateral.
        const more30 = Math.max(0, book.pastDue30[b] as number) * held - (missed + troubled + days60);
        if (more30 > 0) state.late[at + LATE.missed] = missed + more30;
        const more90 = (Math.max(0, book.pastDue90[b] as number) + Math.max(0, book.nonaccrual[b] as number)) * held - (days90 + selling);
        if (more90 > 0) state.late[at + (written ? LATE.liquidation : LATE.days90)] = (written ? selling : days90) + more90;
        // Never more behind than is owed.
        let behind = 0;
        for (let s = 0; s < LATE_SLOTS; s++) behind += state.late[at + s] as number;
        if (behind > held) for (let s = 0; s < LATE_SLOTS; s++) state.late[at + s] = ((state.late[at + s] as number) * held) / behind;
      }
    }
    // What the banks of each size lost on each book, together, against what the model expects of their books.
    for (let i = 0; i < G * B; i++) state.peerRecord[i] = (expectedBy[i] as number) > 0 ? clamp((reportedBy[i] as number) / (expectedBy[i] as number), settings.record.lowest, settings.record.highest) : 1;
  }

  /** The peer group each bank is in, as a position among the groups. */
  const groupOf = Int32Array.from(model.peerGroup, (at) => Math.min(model.peerGroups.length - 1, Math.max(0, at)));

  function step(state: IndustryState, env: IndustryCreditEnv, repaid: Float64Array, chargedOff: Float64Array): void {
    read(env, state.creditMonths);
    const first = state.creditMonths === 0;
    if (first) {
      // The economy the banks start in, as their model reads it: what each one's record is measured against from here on.
      const met = env.conditions ?? ordinary;
      state.startCycle.set(met.cycle);
      state.startStress = met.stress;
    }
    readStart(state);
    if (first) begin(state, repaid);
    const { standing } = settings.record;
    const { balance } = state.loans, titled = titledBooks(model, state);
    // A bad record fades more slowly while the economy is bad: in proportion to how hard it is pressed, 0 in ordinary times to 1 in a severe recession.
    const stress = clamp(env.conditions?.stress ?? 0, 0, 1);
    const fade = settings.record.fadePerYear;
    const fadeAbove = (fade.above + (fade.aboveInSevere - fade.above) * stress) / MONTHS_PER_YEAR;
    const fadeBelow = fade.below / MONTHS_PER_YEAR;
    modelRate.fill(0);
    owedByBook.fill(0);
    addedByBook.fill(0);
    weightedByBook.fill(0);
    state.bookChargeOffs.fill(0);

    // ---- Each book's month at its own mix, and the bank's weight in what the economy adds to it ----
    for (let b = 0; b < n; b++) {
      // What its concentration in construction and commercial real estate does to what the economy adds to those books, on its capital as the
      // month opens: measured once, for a bank that holds any of them.
      let amplified = -1;
      for (let p = 0; p < B; p++) {
        const bp = b * B + p;
        const book = books[p] as (typeof books)[number];
        // What is owed after the month's payments.
        const held = (titled[bp]?.ordinary ?? Number(state.sheet[b * L + book.line])) - (repaid[bp] as number);
        heldAt[bp] = held;
        if (!(held > 0)) continue;
        bookRates(state, b, p, held);
        const [hazard, loss, before] = mixed as [number, number, number];
        hazardAt[bp] = hazard;
        lossAt[bp] = loss;
        beforeAt[bp] = before;
        // What the economy adds is spread by the bank's standing against the banks of its size: a record earned in good years says
        // little of what a recession will cost, and the weakest lose several times what their peers do.
        const norm = state.peerRecord[(groupOf[b] as number) * B + p] as number;
        const own = state.record[bp] as number;
        let weight = clamp(norm > 0 ? own / norm : 1, standing.lowest, standing.highest);
        if (concentration && credit.concentrated[p] === 1) {
          if (amplified < 0) {
            amplified = 1;
            if (model.filed[b] === 1 && (state.closed[b] as number) < 0) {
              const total = concentration.totalCapital(state, b);
              // A bank with no capital left is as concentrated as can be.
              const times = total > 0 ? concentration.measure(state, b, total) : Number.POSITIVE_INFINITY;
              amplified = Math.min(amplifying.highest, 1 + amplifying.perMultiple * Math.max(0, times - 1));
            }
          }
          weight *= amplified;
        }
        weightAt[bp] = weight;
        if (hazard > before) {
          // On the loans still paying, which are what fall into trouble.
          let behind = 0;
          for (let s = 0, at = bp * LATE_SLOTS; s < LATE_SLOTS; s++) behind += state.late[at + s] as number;
          const paying = Math.max(0, held - behind);
          addedByBook[p] = (addedByBook[p] as number) + paying * (hazard - before);
          weightedByBook[p] = (weightedByBook[p] as number) + paying * (hazard - before) * weight;
        }
      }
    }
    // The industry's book takes what the model adds: where the weakest take more, the rest take less.
    for (let p = 0; p < B; p++) spreadOf[p] = (weightedByBook[p] as number) > 0 ? (addedByBook[p] as number) / (weightedByBook[p] as number) : 1;

    for (let b = 0; b < n; b++) {
      let rng: Rng | null = null;
      const area = env.areaFactor ? (env.areaFactor[b] as number) : 0;
      for (let p = 0; p < B; p++) {
        const bp = b * B + p;
        chargedOff[bp] = 0;
        const held = heldAt[bp] as number;
        if (!(held > 0)) {
          if ((state.sheet[b * L + (books[p] as (typeof books)[number]).line] as number) > 0) state.late.fill(0, bp * LATE_SLOTS, (bp + 1) * LATE_SLOTS);
          continue;
        }
        const hazard = hazardAt[bp] as number;
        const loss = lossAt[bp] as number;
        const before = beforeAt[bp] as number;
        modelRate[p] = (modelRate[p] as number) + held * hazard * loss;
        owedByBook[p] = (owedByBook[p] as number) + held;

        // What the bank loses as the economy stood at the start is its own record. What the economy has added since is the
        // model's, by the bank's weight; what it has taken away comes off in proportion.
        const norm = state.peerRecord[(groupOf[b] as number) * B + p] as number;
        const own = state.record[bp] as number;
        let rate = own * before;
        if (hazard >= before) rate += (hazard - before) * (weightAt[bp] as number) * (spreadOf[p] as number);
        else if (before > 0) rate *= hazard / before;
        // Then what its standards made of the loans, and its area's share of the cycle.
        let multiple = exp(state.risk[bp] as number);
        if (area !== 0) multiple *= exp((credit.scale[p] as number) * (credit.areaLoading[p] as number) * area);
        const defaults = Math.min(settings.mostDefaultsPerMonth, rate * multiple);
        // Its record drifts toward that of the banks of its size: soon where it loses more than they do, slowly where it loses less.
        state.record[bp] = own + (norm - own) * (own > norm ? fadeAbove : fadeBelow);

        const at = bp * LATE_SLOTS;
        let behind = 0;
        for (let s = 0; s < LATE_SLOTS; s++) behind += state.late[at + s] as number;
        // Never more behind than is owed: a book that has shrunk under its troubled loans (a bank that has all but stopped lending) keeps them in proportion, or what is collected on them would come to more than the book.
        if (behind > held) {
          for (let s = 0; s < LATE_SLOTS; s++) state.late[at + s] = ((state.late[at + s] as number) * held) / behind;
          behind = held;
        }
        const performing = Math.max(0, held - behind);
        let lost = 0;
        let collected = 0;

        // Collateral awaiting sale: some is sold, and pays down what was left of its loans.
        const waiting = state.late[at + LATE.liquidation] as number;
        if (waiting > 0) {
          const sold = waiting * (credit.liquidationRate[p] as number);
          state.late[at + LATE.liquidation] = waiting - sold;
          collected += sold;
        }
        // 90 days late: caught up, charged off, or still there.
        const at90 = state.late[at + LATE.days90] as number;
        if (at90 > 0) {
          const off = at90 * (credit.roll90[p] as number);
          const back = Math.min(at90 - off, at90 * (credit.cure90[p] as number));
          state.late[at + LATE.days90] = at90 - off - back;
          lost = off * loss;
          // A loan charged off whole is taken net of what will be collected on it, which comes in now; one written down waits for its collateral to be sold.
          if (credit.collections[p] === 1 || (credit.liquidationRate[p] as number) >= 1) collected += off - lost;
          else state.late[at + LATE.liquidation] = (state.late[at + LATE.liquidation] as number) + (off - lost);
        }
        // 60 days late: caught up, 90 days late, or still there.
        const at60 = state.late[at + LATE.days60] as number;
        if (at60 > 0) {
          const on = at60 * (credit.roll60[p] as number);
          const back = Math.min(at60 - on, at60 * (credit.cure60[p] as number));
          state.late[at + LATE.days60] = at60 - on - back;
          state.late[at + LATE.days90] = (state.late[at + LATE.days90] as number) + on;
        }
        // In trouble a month ago: 60 days late now. A missed payment: some catch up.
        state.late[at + LATE.days60] = (state.late[at + LATE.days60] as number) + (state.late[at + LATE.troubled] as number);
        state.late[at + LATE.troubled] = 0;
        state.late[at + LATE.missed] = (state.late[at + LATE.missed] as number) * (1 - (credit.lateCure[p] as number));

        // The month's paying loans: some miss a payment, and some are in trouble. Few enough of them, and it is this loan or that one.
        if (performing > 0) {
          let troubled = Math.min(performing, (performing * defaults) / (credit.reaches[p] as number));
          if (env.rng && troubled > 0) {
            const size = Math.min(averageLoan[p] as number, performing);
            const expected = troubled / size;
            if (expected < settings.lumpy.exactAboveDefaults) {
              rng ??= env.rng(b);
              troubled = Math.min(performing, poisson(expected, rng.uniform()) * size);
            }
          }
          let missed = (performing - troubled) * (credit.late[p] as number);
          // Of the loans still paying in counties struck this month, most miss a payment and catch up and some are in trouble: nothing is charged off here.
          if (env.struck) {
            const hit = (performing - troubled - missed) * (env.struck.share[bp] as number);
            troubled += hit * env.struck.troubled;
            missed += hit * (1 - env.struck.troubled);
          }
          state.late[at + LATE.troubled] = troubled;
          state.late[at + LATE.missed] = (state.late[at + LATE.missed] as number) + missed;
        }

        // What left the book: the loss, and what was collected. Off every cohort alike.
        const gone = lost + collected;
        if (gone > 0) {
          const kept = Math.max(0, 1 - gone / held);
          for (let i = bp * perBook, end = i + perBook; i < end; i++) if ((balance[i] as number) !== 0) balance[i] = (balance[i] as number) * kept;
          chargedOff[bp] = lost;
          repaid[bp] = (repaid[bp] as number) + collected;
          state.bookChargeOffs[p] = (state.bookChargeOffs[p] as number) + lost;
        }
      }
    }
    // What the model makes of the industry's books this month, against the first month's.
    for (let p = 0; p < B; p++) {
      const yearly = (owedByBook[p] as number) > 0 ? ((modelRate[p] as number) / (owedByBook[p] as number)) * MONTHS_PER_YEAR : 0;
      if (first) state.referenceLoss[p] = yearly;
      const base = state.referenceLoss[p] as number;
      outlook[p] = base > 0 && yearly > 0 ? yearly / base : 1;
    }
    state.creditMonths += 1;
  }

  function decide(state: IndustryState, tightening: Tightening | null, tighterBy: ((bank: number) => number) | null = null): void {
    const { standards } = settings;
    const levels = model.tierSets.standards.length;
    const titled = titledBooks(model, state);
    const index = [tightening?.consumer ?? 0, tightening?.commercialRealEstate ?? 0, tightening?.business ?? 0];
    for (let b = 0; b < n; b++) {
      // Its charge-offs over the last year against where they started.
      let lost = 0;
      for (let slot = 0; slot < RESULT_MONTHS; slot++) lost += state.results[(slot * n + b) * R + RESULT_AT.chargeOffs] as number;
      let loans = 0;
      for (let p = 0; p < B; p++) loans += Number(state.sheet[b * L + Number(books[p]?.line)]) - (titled[b * B + p]?.basis ?? 0) / 100;
      const rate = loans > 0 ? lost / loans : 0;
      const tone = (kindShare[b * 3] as number) * (index[0] as number) + (kindShare[b * 3 + 1] as number) * (index[1] as number) + (kindShare[b * 3 + 2] as number) * (index[2] as number);
      const moved = clamp(standards.perTightening * tone + standards.perChargeOffPoint * (rate - (startRate[b] as number)) * 100, -standards.mostMove, standards.mostMove);
      const target = clamp((startLevel[b] as number) + moved + (tighterBy ? tighterBy(b) : 0), 1, levels);
      const level = (state.standards[b] as number) + (target - (state.standards[b] as number)) * standards.adjustmentPerMonth;
      state.standards[b] = level;
      // It lends as much less, or more, as its standards now approve against what they approved at the start.
      const start = (kindShare[b * 3] as number) * (startApproved[b * S] as number) + (1 - (kindShare[b * 3] as number)) * (startApproved[b * S + 1] as number);
      const now = (kindShare[b * 3] as number) * approvedMix(model, 0, level, mixWork) + (1 - (kindShare[b * 3] as number)) * approvedMix(model, 1, level, mixWork);
      state.appetite[b] = start > 0 ? now / start : 1;
    }
  }

  return { step, decide, outlook };
}
