/**
 * The part of the industry that changes during play (01_architecture.md §4.1): every AI bank's
 * balance sheet and loan cohorts as structure-of-arrays indexed by bank. Balances are dollars
 * (CLAUDE.md §4). Seeded from the model, saved with the game.
 */
import { benchmarkRate, type MarketRates } from '../bank/market-rates';
import { createLoanGrid, type LoanGrid } from '../kernels/loan-grid';
import { TIER_SETS, type IndustryModel } from './model';

/** Most a bank's books may be off by, in dollars (CLAUDE.md §5.1). */
export const TIE_TOLERANCE = 1;

export interface IndustryState {
  /** Bank × balance sheet line: the balance sheet as each bank's general ledger carries it. */
  sheet: Float64Array;
  /** Loan cohorts: bank × book × credit tier × seasoning bucket. A book's cells add up to its line of the sheet. */
  loans: LoanGrid;
  /** Bank × book: the allowance for credit losses. A bank's books add up to its allowance line. */
  allowance: Float64Array;
  /** Bank × repricing bucket: debt securities at cost. A bank's buckets add up to its debt security lines. */
  securities: Float64Array;
  /** Bank × repricing bucket: what the bucket's holdings yield, decimal a year. */
  securitiesYield: Float32Array;
  /** Bank × deposit line: the rate the bank pays, decimal a year. */
  depositRate: Float32Array;
}

/** Puts what rounding left over on the largest of `count` cells from `start`, so that they add up to `total`. */
function settle(values: Float64Array, start: number, count: number, total: number): void {
  let sum = 0;
  let largest = start;
  for (let i = start; i < start + count; i++) {
    sum += values[i] as number;
    if ((values[i] as number) > (values[largest] as number)) largest = i;
  }
  values[largest] = (values[largest] as number) + (total - sum);
}

/** Every bank as its filings showed it, with loans laid out by tier and age and floating rates set against `rates`. */
export function createIndustryState(model: IndustryModel, rates: MarketRates): IndustryState {
  const { count: n, sheet, books, tiers: T, buckets: K, config } = model;
  const L = sheet.count;
  const B = books.length;
  const S = TIER_SETS.length;
  const state: IndustryState = {
    sheet: new Float64Array(n * L),
    loans: createLoanGrid({ banks: n, products: B, tiers: T, scheme: { kind: 'seasoning', widthsMonths: model.seasoningWidths }, quantized: false }),
    allowance: new Float64Array(n * B),
    securities: new Float64Array(n * model.securitiesBuckets.length),
    securitiesYield: new Float32Array(n * model.securitiesBuckets.length),
    depositRate: Float32Array.from(model.depositRate),
  };
  sheet.columns.forEach((name, line) => {
    const values = model.column(name);
    for (let b = 0; b < n; b++) state.sheet[b * L + line] = values[b] as number;
  });

  // ---- Loans: each book spread over the tiers its bank lends to and the ages its history shows ----
  const { balance, coupon, spread, remTerm } = state.loans;
  const perBook = T * K;
  books.forEach((book, p) => {
    const index = benchmarkRate(rates, book.benchmark);
    for (let b = 0; b < n; b++) {
      const owed = state.sheet[b * L + book.line] as number;
      if (!(owed > 0)) continue;
      let dated = 0;
      for (const shares of book.seasoning) dated += shares[b] as number;
      const start = (b * B + p) * perBook;
      for (let t = 0; t < T; t++) {
        const at = (b * S + book.tierSet) * T + t;
        const rate = Math.min(config.rates.maxLoanCoupon, Math.max(0, (book.yield[b] as number) + (model.tierRateAdd[at] as number)));
        for (let k = 0; k < K; k++) {
          const i = start + t * K + k;
          // A book with no dated history sits in the open-ended bucket.
          const aged = dated > 0 ? (book.seasoning[k]?.[b] as number) / dated : k === K - 1 ? 1 : 0;
          balance[i] = owed * (model.tierShare[at] as number) * aged;
          coupon[i] = rate;
          spread[i] = book.floating ? rate - index : 0;
          remTerm[i] = Math.max(config.minRemainingTermMonths, book.termMonths - (model.bucketAge[k] as number));
        }
      }
      settle(balance, start, perBook, owed);
    }
  });

  // ---- Allowance: one figure a bank, shared among its books by what each is likely to lose ----
  for (let b = 0; b < n; b++) {
    const held = state.sheet[b * L + sheet.allowance] as number;
    if (held === 0) continue;
    let weights = 0;
    books.forEach((book, p) => {
      const weight = Math.max(0, state.sheet[b * L + book.line] as number) * Math.max(config.allowance.minLossRateWeight, book.chargeOff[b] as number);
      state.allowance[b * B + p] = weight;
      weights += weight;
    });
    // A bank with an allowance and no loans keeps it against its first book.
    for (let p = 0; p < B; p++) state.allowance[b * B + p] = weights > 0 ? (held * (state.allowance[b * B + p] as number)) / weights : p === 0 ? held : 0;
    settle(state.allowance, b * B, B, held);
  }

  // ---- Debt securities by when they mature or reprice ----
  const R = model.securitiesBuckets.length;
  const typical = new Float64Array(R);
  const held = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    for (const line of sheet.debtSecurities) held[b] = (held[b] as number) + (state.sheet[b * L + line] as number);
    for (let r = 0; r < R; r++) typical[r] = (typical[r] as number) + (held[b] as number) * (model.securitiesBuckets[r]?.[b] as number);
  }
  const typicalTotal = typical.reduce((sum, value) => sum + value, 0);
  for (let b = 0; b < n; b++) {
    const total = held[b] as number;
    if (!(total > 0)) continue;
    let own = 0;
    for (let r = 0; r < R; r++) own += model.securitiesBuckets[r]?.[b] as number;
    for (let r = 0; r < R; r++) {
      // A bank whose filing dates none of its securities takes the industry's spread of maturities.
      const share = own > 0 ? (model.securitiesBuckets[r]?.[b] as number) / own : typicalTotal > 0 ? (typical[r] as number) / typicalTotal : 1 / R;
      state.securities[b * R + r] = total * share;
      state.securitiesYield[b * R + r] = model.securitiesYield[b] as number;
    }
    settle(state.securities, b * R, R, total);
  }
  return state;
}

/** Why a saved industry cannot be played on this model, or null when it can. */
export function industryStateProblem(model: IndustryModel, state: IndustryState): string | null {
  const { count: n, sheet, books, tiers, buckets } = model;
  const R = model.securitiesBuckets.length;
  const loans = state.loans;
  if (!loans || loans.banks !== n || loans.products !== books.length || loans.tiers !== tiers || loans.buckets !== buckets) return 'this save was made with a different set of banks or loan books';
  const cells = n * books.length * tiers * buckets;
  const lengths: readonly (readonly [ArrayLike<number> | undefined, number])[] = [
    [state.sheet, n * sheet.count],
    [state.allowance, n * books.length],
    [state.securities, n * R],
    [state.securitiesYield, n * R],
    [state.depositRate, n * sheet.deposits.length],
    [loans.balance, cells],
    [loans.coupon, cells],
    [loans.spread, cells],
    [loans.remTerm, cells],
    [loans.fresh, n * books.length * tiers],
  ];
  if (lengths.some(([list, length]) => !list || list.length !== length)) return 'this save was made with a different set of banks or loan books';
  return null;
}

/**
 * Everything that must hold of every bank at every month end (CLAUDE.md §5.1, §5.3, §5.6): the
 * balance sheet ties, cohorts add up to their book, the allowance and the securities buckets add
 * up to their lines, and nothing that cannot be negative is.
 */
export function industryFailures(model: IndustryModel, state: IndustryState, limit = 5): string[] {
  const { count: n, sheet, books, tiers: T, buckets: K } = model;
  const L = sheet.count;
  const B = books.length;
  const R = model.securitiesBuckets.length;
  const failures: string[] = [];
  const name = (b: number) => model.banks[b]?.name ?? `bank ${b}`;
  const fail = (text: string) => {
    if (failures.length < limit) failures.push(text);
  };
  const { balance } = state.loans;
  for (let b = 0; b < n && failures.length < limit; b++) {
    let net = 0;
    for (let line = 0; line < L; line++) net += (sheet.sign[line] as number) * (state.sheet[b * L + line] as number);
    if (!(Math.abs(net) < TIE_TOLERANCE)) fail(`${name(b)}: assets differ from liabilities plus equity by $${net}`);

    let reserved = 0;
    for (let p = 0; p < B; p++) {
      let cohorts = 0;
      for (let i = (b * B + p) * T * K, end = i + T * K; i < end; i++) {
        const cell = balance[i] as number;
        if (cell < 0) fail(`${name(b)}: a ${books[p]?.id} cohort is $${cell}`);
        cohorts += cell;
      }
      const line = state.sheet[b * L + (books[p]?.line ?? 0)] as number;
      if (!(Math.abs(cohorts - line) < TIE_TOLERANCE)) fail(`${name(b)}: ${books[p]?.id} cohorts add up to $${cohorts} and the book is $${line}`);
      reserved += state.allowance[b * B + p] as number;
    }
    const allowance = state.sheet[b * L + sheet.allowance] as number;
    if (!(Math.abs(reserved - allowance) < TIE_TOLERANCE)) fail(`${name(b)}: the allowance by book adds up to $${reserved} and the allowance is $${allowance}`);

    let debt = 0;
    for (const line of sheet.debtSecurities) debt += state.sheet[b * L + line] as number;
    let bucketed = 0;
    for (let r = 0; r < R; r++) {
      const bucket = state.securities[b * R + r] as number;
      if (bucket < 0) fail(`${name(b)}: a securities bucket is $${bucket}`);
      bucketed += bucket;
    }
    if (!(Math.abs(bucketed - debt) < TIE_TOLERANCE)) fail(`${name(b)}: securities by maturity add up to $${bucketed} and the securities lines to $${debt}`);

    for (const { line } of sheet.deposits) {
      const owed = state.sheet[b * L + line] as number;
      if (owed < 0) fail(`${name(b)}: ${sheet.columns[line]} is $${owed}`);
    }
    for (const line of [sheet.cash, sheet.plugBorrowing]) {
      const amount = state.sheet[b * L + line] as number;
      if (amount < 0) fail(`${name(b)}: ${sheet.columns[line]} is $${amount}`);
    }
  }
  return failures;
}
