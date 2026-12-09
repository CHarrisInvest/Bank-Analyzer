/**
 * The other banks under the Community Reinvestment Act (10_capital_and_regulation.md §13): what
 * examiners read of each bank from its filings and its place in the county markets, its rating as
 * the game opens and on its own cycle after. A bank's assessment area is the counties where it has
 * offices; its lending in them is what it holds in their markets, its lending outside them what it
 * holds away from its offices. Its loans and branches reach low- and moderate-income geographies at
 * each county's share of households in them (on county figures, OWNER_DECISIONS 6.P6), against what
 * its area's households would give.
 *
 * What the data cannot show of a bank (how it reaches such borrowers, its outreach, its community
 * development) is a lean drawn once for it from a generator of its own seed, the same in every
 * game, as its published rating would be: wider where it favors the bank, as the agencies' ratings
 * are lopsided (one bank in ten outstanding, one or two in a hundred below satisfactory). A bank
 * weak in management is weaker here too. Credit card and international banks, industrial banks
 * and banks that make none of the loans the test counts are limited-purpose banks, rated on
 * community development alone. Ratings are public: the player can see each.
 */
import { CAMELS_COMPONENTS, CRA_RATINGS, type CraConfig, type CraRating, type CraSize } from '@denovo/config';
import { RATING_SLOTS } from '../bank/camels';
import { craCycle, craSize, rateCra, type CraFigures, type CraResult } from '../bank/cra';
import { derivedRng, parseSeed } from '../core/rng';
import { countyHouseholds, countyLowModerate, type IncomeAreas } from '../markets/income-areas';
import type { MarketModel } from '../markets/model';
import type { MarketState } from '../markets/state';
import type { IndustryCapital } from './capital';
import type { IndustryModel } from './model';
import type { IndustryState } from './state';

export interface IndustryCra {
  /** What examiners would measure of a bank today, its size and whether it is a limited-purpose bank; null for one that files no capital (an insured branch of a foreign bank), which is not rated. */
  figures(state: IndustryState, markets: MarketState | null, bank: number): { readonly figures: CraFigures; readonly size: CraSize; readonly limitedPurpose: boolean } | null;
  /** What an evaluation would make of a bank today. */
  evaluate(state: IndustryState, markets: MarketState | null, bank: number): CraResult | null;
  /**
   * The month's evaluations: every bank not yet rated is rated from its figures as the game opens,
   * its next evaluation spread over its cycle; every bank whose evaluation falls this month is
   * evaluated. Returns how many banks were evaluated.
   */
  step(state: IndustryState, markets: MarketState | null, month: number): number;
  /** A bank's rating; null before it is first rated. */
  rating(state: IndustryState, bank: number): CraRating | null;
  /** How many banks stand at each rating. */
  byRating(state: IndustryState): Record<CraRating, number>;
}

const MANAGEMENT = CAMELS_COMPONENTS.indexOf('management');

export function createIndustryCra(model: IndustryModel, markets: MarketModel | null, areas: IncomeAreas | null, config: CraConfig, capital: IndustryCapital): IndustryCra {
  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const lines = config.areas;
  const loanLines = books.map((book) => book.line);
  const countedLines = books.filter((book) => config.lending.books.includes(book.id)).map((book) => book.line);
  const consumerLines = books.filter((book) => config.lending.consumer.books.includes(book.id)).map((book) => book.line);
  const depositLines = sheet.deposits.filter((entry) => entry.type !== 'foreign').map((entry) => entry.line);
  for (const id of [...config.lending.books, ...config.lending.consumer.books]) if (!books.some((book) => book.id === id)) throw new RangeError(`regulation/cra.json: no book "${id}" among the banks' loans`);
  const M = markets?.loanMarkets.length ?? 0;
  /** The loan markets the lending test counts; and those of consumer loans, which it counts where they are most of what a bank lends. */
  const marketsOf = (ids: readonly string[]) => (markets ? markets.loanMarkets.flatMap((market, m) => (ids.includes(books[market.book]?.id ?? '') ? [m] : [])) : []);
  const craMarkets = marketsOf(config.lending.books);
  const consumerMarkets = marketsOf(config.lending.consumer.books);
  const limited = new Set(config.otherBanks.limitedPurpose.specGroups);
  const limitedPurpose = Uint8Array.from(model.banks, (bank) => (limited.has(bank.specGroup) || (config.otherBanks.limitedPurpose.industrial && bank.flags.industrial) ? 1 : 0));
  // What the data cannot show of each bank, and where its first evaluation falls in its cycle: drawn once, the same in every game.
  const record = parseSeed(config.otherBanks.recordSeed);
  const lean = new Float64Array(n);
  const spread = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    const rng = derivedRng(record, 'regulation', b, 0);
    const draw = rng.normal();
    lean[b] = draw * (draw < 0 ? config.otherBanks.judgment.better : config.otherBanks.judgment.worse);
    spread[b] = rng.uniform();
  }
  // What each bank's area's households give, and its branches in low- and moderate-income geographies against that: fixed, as its offices are.
  const benchmark = new Float64Array(n);
  const branches = new Float64Array(n).fill(Number.NaN);
  /** The area of the offices of `banks` together: what its households give, and its branches in such geographies against that. */
  const areaOf = (held: readonly number[]): { benchmark: number; branches: number } => {
    let weighted = 0;
    let households = 0;
    let reached = 0;
    let offices = 0;
    if (markets) {
      for (const b of held) {
        for (let at = markets.bankPairStart[b] as number; at < (markets.bankPairStart[b + 1] as number); at++) {
          const p = markets.bankPairs[at] as number;
          const county = markets.pairCounty[p] as number;
          const share = countyLowModerate(lines, areas, county);
          const h = countyHouseholds(areas, county);
          weighted += h * share;
          households += h;
          const full = markets.fullService[markets.pairHolder[p] as number] as number;
          reached += full * share;
          offices += full;
        }
      }
    }
    const mark = households > 0 ? weighted / households : 0;
    return { benchmark: mark, branches: offices > 0 && mark > 0 ? reached / offices / mark : Number.NaN };
  };
  if (markets) {
    for (let b = 0; b < n; b++) {
      const area = areaOf([b]);
      benchmark[b] = area.benchmark;
      branches[b] = area.branches;
    }
  }
  /** The banks whose offices a bank holds: its own, and those of the failed banks it took over (`MarketState.owner`). */
  const heldBy = (state: IndustryState, marketState: MarketState | null, bank: number): number[] => {
    if (!marketState || state.failures.length === 0) return [bank];
    const held = [bank];
    for (let b = 0; b < n; b++) if (b !== bank && marketState.owner[b] === bank) held.push(b);
    return held;
  };
  const sum = (state: IndustryState, bank: number, at: readonly number[]) => at.reduce((total, line) => total + Math.max(0, state.sheet[bank * L + line] as number), 0);

  function figures(state: IndustryState, marketState: MarketState | null, bank: number, remote?: Float64Array): { figures: CraFigures; size: CraSize; limitedPurpose: boolean } | null {
    if (model.filed[bank] !== 1 || (state.closed[bank] as number) >= 0) return null;
    const held = heldBy(state, marketState, bank);
    const area = held.length > 1 ? areaOf(held) : { benchmark: benchmark[bank] as number, branches: branches[bank] as number };
    const measured = capital.measure(state, bank);
    const deposits = sum(state, bank, depositLines);
    const countedHeld = sum(state, bank, countedLines);
    const consumerHeld = sum(state, bank, consumerLines);
    // Consumer loans count where they are most of what the bank lends (12 CFR 345.22(a)).
    const withConsumer = consumerHeld > 0 && consumerHeld > config.lending.consumer.countedFrom * (consumerHeld + countedHeld);
    let inArea: number | null = null;
    let geographic: number | null = null;
    if (markets && marketState) {
      const away = remote ?? remoteTotals(marketState);
      const read = withConsumer ? [...craMarkets, ...consumerMarkets] : craMarkets;
      let local = 0;
      let reached = 0;
      for (const b of held) {
        for (let at = markets.bankPairStart[b] as number; at < (markets.bankPairStart[b + 1] as number); at++) {
          const p = markets.bankPairs[at] as number;
          const share = countyLowModerate(lines, areas, markets.pairCounty[p] as number);
          for (const m of read) {
            const amount = Math.max(0, marketState.loanLocal[p * M + m] as number);
            local += amount;
            reached += amount * share;
          }
        }
      }
      let awayHeld = 0;
      for (const m of read) awayHeld += Math.max(0, marketState.remoteShare[bank * M + m] as number) * (away[m] as number);
      if (local + awayHeld > 0) inArea = local / (local + awayHeld);
      if (local > 0 && area.benchmark > 0) geographic = reached / local / area.benchmark;
    }
    const spreadOfBranches = area.branches;
    return {
      figures: {
        loanToDeposit: deposits > 0 ? sum(state, bank, loanLines) / deposits : null,
        inArea,
        geographic,
        // How a bank's lending reaches such borrowers, and its outreach and community development, are not in its filings: they are in its lean.
        borrower: null,
        development: 1,
        branches: Number.isFinite(spreadOfBranches) ? spreadOfBranches : null,
        services: 1,
      },
      size: craSize(config, measured.totalAssets),
      // A bank that makes none of the loans the test counts (a trust bank, a bankers' bank) is rated on community development alone.
      limitedPurpose: limitedPurpose[bank] === 1 || !(countedHeld > 0 || withConsumer),
    };
  }

  /** By loan market: what banks hold away from their offices, all counties together. */
  function remoteTotals(marketState: MarketState): Float64Array {
    const totals = new Float64Array(M);
    if (!markets) return totals;
    for (let c = 0; c < markets.counties; c++) for (const m of [...craMarkets, ...consumerMarkets]) totals[m] = (totals[m] as number) + Math.max(0, marketState.loanRemote[c * M + m] as number);
    return totals;
  }

  function leanOf(state: IndustryState, bank: number): number {
    const management = state.camels[bank * RATING_SLOTS + MANAGEMENT] as number;
    return (lean[bank] as number) + (management > 2 ? config.otherBanks.management * (management - 2) : 0);
  }

  function evaluate(state: IndustryState, marketState: MarketState | null, bank: number, remote?: Float64Array): CraResult | null {
    const seen = figures(state, marketState, bank, remote);
    return seen ? rateCra(config, seen.size, seen.figures, leanOf(state, bank), seen.limitedPurpose) : null;
  }

  function step(state: IndustryState, marketState: MarketState | null, month: number): number {
    let examined = 0;
    let remote: Float64Array | undefined;
    for (let b = 0; b < n; b++) {
      const scheduled = state.craNext[b] as number;
      if ((scheduled >= 0 && scheduled !== month) || (state.closed[b] as number) >= 0) continue;
      if (!remote && marketState) remote = remoteTotals(marketState);
      const result = evaluate(state, marketState, b, remote);
      if (!result) continue;
      state.craRating[b] = CRA_RATINGS.indexOf(result.rating) + 1;
      const cycle = craCycle(config, result.size, result.rating);
      if (scheduled === month) {
        state.craNext[b] = month + cycle;
        examined += 1;
      } else {
        // Rated from its filings as the game opens: its last evaluation was some time in the cycle before, and the next falls in the coming one.
        state.craNext[b] = month + 1 + Math.floor((spread[b] as number) * cycle);
      }
    }
    return examined;
  }

  function rating(state: IndustryState, bank: number): CraRating | null {
    const kept = state.craRating[bank] as number;
    return kept >= 1 ? (CRA_RATINGS[kept - 1] as CraRating) : null;
  }

  function byRating(state: IndustryState): Record<CraRating, number> {
    const counts = Object.fromEntries(CRA_RATINGS.map((id) => [id, 0])) as Record<CraRating, number>;
    for (let b = 0; b < n; b++) {
      if ((state.closed[b] as number) >= 0) continue;
      const at = rating(state, b);
      if (at) counts[at] += 1;
    }
    return counts;
  }

  return { figures: (state, marketState, bank) => figures(state, marketState, bank), evaluate: (state, marketState, bank) => evaluate(state, marketState, bank), step, rating, byRating };
}
