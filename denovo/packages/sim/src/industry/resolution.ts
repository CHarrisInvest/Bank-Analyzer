/**
 * Failure and resolution of the banks other than the player's (10_capital_and_regulation.md §10;
 * 14_ai_banks_and_competition.md §5; 16_mergers_and_acquisitions.md §7).
 *
 * At each month end every open bank's capital is measured. One critically undercapitalized at so
 * many month ends in a row, or with no tangible equity left, is closed for its capital; one that
 * has borrowed beyond what anyone would lend it (`IndustryState.emergency`) is closed for want of
 * liquidity. The FDIC markets a bank to the other banks from the month it is critically
 * undercapitalized, or short of capital and in a terminal liquidity trend (being run on, or on the
 * window's secondary credit): a bank that fails before it could be marketed draws fewer bids.
 *
 * Bidders are the other banks in or beside its counties fit to buy it (well capitalized, rated
 * well, under no formal action, large enough, and well capitalized still on every ratio once they
 * have taken its assets and paid their premium, which their capital leaves out). Each bids a
 * premium on the core deposits it would take and a discount on its loans beyond what they are
 * expected to lose. The FDIC sets each bid against what paying off the insured depositors would
 * cost and takes the least costly (the least-cost test, 12 U.S.C. 1823(c)(4)): a buyer of the
 * whole bank, of every deposit with the cash and securities, or of the insured deposits with them;
 * otherwise a payoff. Secured lenders are paid from their collateral
 * first; depositors share what is left with the FDIC ahead of every other creditor. In a crisis the
 * FDIC offers to share the losses on the loans a buyer of the whole bank takes. Under the systemic
 * risk exception every failing bank's uninsured depositors are covered, and what that cost beyond
 * the least costly resolution is recovered later by a special assessment.
 *
 * A buyer takes what it bought onto its own books, line by line and cohort by cohort, its loans at
 * their balances with the discount it bid as their allowance, its securities at what they are
 * worth; the FDIC pays it the difference to the deposits it assumed, less its premium, which it
 * carries as an intangible that its capital leaves out. In the county markets its offices, its
 * pools of deposits and its loans become the buyer's. In a payoff the insured depositors, and the
 * uninsured with what the receivership pays them, take their money to their counties' other
 * holders in the next month's clearing, and its loans go to lenders that are not banks. A closed
 * bank's books are empty. Its resolution's cost is the fund's loss, in a game; a replay of the
 * banks' past keeps no fund.
 */
import { CAMELS_COMPONENTS, CRA_RATINGS, ENFORCEMENT_ACTIONS, PCA_CATEGORIES, type FailureReason, type IndustryCostsConfig, type LoanProduct, type ResolutionConfig, type ResolutionKind } from '@denovo/config';
import { RATING_SLOTS } from '../bank/camels';
import { instId } from '../core/ids';
import { roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { BANK, CHANNEL, type MarketModel } from '../markets/model';
import type { MarketState } from '../markets/state';
import type { IndustryCapital } from './capital';
import type { IndustryBusinesses } from './businesses';
import { mergeCosts } from './costs';
import { assumeMatchedLoan } from './matched-loans';
import type { IndustryModel } from './model';
import { FUND_AT, indexRights, RESULT_AT, RESULT_LINES, RESULT_MONTHS, SPECIAL_AT, titledBooks, type FailedBank, type IndustryState } from './state';

const QUARTERS_PER_YEAR = 4;
const COMPOSITE = CAMELS_COMPONENTS.length;
const CRITICAL = PCA_CATEGORIES.indexOf('criticallyUndercapitalized');

/** What a month's resolutions read beyond the banks themselves. */
export interface ResolutionMonth {
  readonly month: number;
  /** A generator for each failing bank's bids; null takes every bid at its expected value. */
  readonly rng: ((bank: number) => Rng) | null;
  /** The alarm among depositors everywhere, 0 to 1. */
  readonly alarm: number;
  /** Months the systemic risk exception has still to run, the coming one included (0 where it is not in force). */
  readonly exceptionMonths: number;
  /** The draw for whether the exception is invoked; null takes the likely outcome. */
  readonly exceptionDraw: Rng | null;
  /** True where the Deposit Insurance Fund is kept (a game); a replay of the banks' past keeps none. */
  readonly fund: boolean;
  /** True in the last month of a quarter: the special assessment counts a quarter down, and is levied. */
  readonly quarterEnd: boolean;
  /** The player's bank's uninsured deposits, dollars: its base for the special assessment. */
  readonly playerUninsured: number;
}

/** What a month's resolutions came to. */
export interface ResolutionResult {
  readonly closed: readonly FailedBank[];
  /** The exception's months left once this month is done, and whether it was invoked this month. */
  readonly exceptionMonths: number;
  readonly invoked: boolean;
  /** The special assessment levied this month, its rate a year; null where none was. */
  readonly levied: number | null;
}

/** One bid: a bank's premium on core deposits and its discount on loans beyond what they are expected to lose, decimal. */
export interface Bid {
  readonly bidder: number;
  readonly premium: number;
  readonly margin: number;
  /** How much of the failing bank's deposits are in or beside the bidder's counties, 0 to 1. */
  readonly fit: number;
}

/** A resolution the FDIC could choose, and what it would cost the fund. Dollars. */
export interface ResolutionOption {
  readonly kind: ResolutionKind;
  /** The bid behind it; null for a payoff. */
  readonly bid: Bid | null;
  readonly lossShare: boolean;
  readonly cost: number;
  /** The share of their claims depositors not covered get back from the receivership. */
  readonly recovery: number;
}

/** What a failing bank's figures come to as the FDIC reads them. Dollars. */
export interface FailingFigures {
  readonly assets: number;
  readonly deposits: number;
  readonly insured: number;
  readonly uninsured: number;
  readonly core: number;
  readonly secured: number;
  /** By book: loans, and what they are expected to lose. */
  readonly loans: Float64Array;
  readonly expectedLoss: Float64Array;
  /** Cash and fed funds sold; securities at what they are worth; the rest of the assets at their book, by what they bring. */
  readonly cash: number;
  readonly securities: number;
  readonly premises: number;
  readonly otherRealEstate: number;
  readonly otherAssets: number;
}

/** Every resolution the FDIC weighed for a bank, and the one it took. */
export interface ResolutionQuote {
  readonly figures: FailingFigures;
  readonly stress: number;
  readonly bids: readonly Bid[];
  readonly options: readonly ResolutionOption[];
  readonly chosen: ResolutionOption;
  /** What a payoff would cost. */
  readonly payoff: number;
}

export interface IndustryResolution {
  /** How stressed the banking system is, 0 to 1: the alarm, or a year of charge-offs against what loans lose through the cycle. */
  stress(state: IndustryState, alarm: number): number;
  /** What a failing bank's figures come to. */
  figures(state: IndustryState, bank: number): FailingFigures;
  /** The banks that would bid for `bank`, best fit first, at `stress` (0 where left out): each well capitalized still once it has taken its assets and paid its premium, which its capital leaves out. */
  bidders(state: IndustryState, markets: MarketState | null, bank: number, marketed: boolean, stress?: number): { readonly bank: number; readonly fit: number }[];
  /** What resolving `bank` would come to now, every bid at its expected value unless `rng` is given. */
  quote(state: IndustryState, markets: MarketState | null, bank: number, options: { readonly stress: number; readonly systemic: boolean; readonly marketed: boolean; readonly rng?: Rng | null }): ResolutionQuote;
  /** The month end: closures, marketing, resolutions, the exception and the special assessment. */
  step(state: IndustryState, markets: MarketState | null, env: ResolutionMonth): ResolutionResult;
}

export interface ResolutionParts {
  readonly config: ResolutionConfig;
  readonly capital: IndustryCapital;
  readonly loans: readonly LoanProduct[];
  /** What every bank charged off over a year against what loans lose through the cycle (`IndustrySupervision.peerLosses`); 1 where left out. */
  readonly peerLosses?: (state: IndustryState) => number;
  /** How the banks' costs are built in a game: a buyer takes over the failed bank's people and what they cost (`mergeCosts`). Nothing is taken over where left out. */
  readonly costs?: IndustryCostsConfig;
  /** Where the banks' fee income comes from in a game: a failed bank's lines go to its buyer or end. Nothing is taken over where left out. */
  readonly businesses?: IndustryBusinesses | null;
}

export function createIndustryResolution(model: IndustryModel, markets: MarketModel | null, parts: ResolutionParts): IndustryResolution {
  const { config, capital } = parts;
  const { count: n, sheet, books, cohortTiers: T, buckets: K } = model;
  const L = sheet.count;
  const B = books.length;
  const Q = model.securitiesBuckets.length;
  const R = RESULT_LINES.length;
  const lineOf = new Map(sheet.columns.map((column, line) => [column, line]));
  const optional = (column: string): number => lineOf.get(column) ?? -1;
  const cashLines = [sheet.cash, optional('fedFundsSold')].filter((line) => line >= 0);
  const bookLines = new Set(books.map((book) => book.line));
  const debt = new Set(sheet.debtSecurities);
  const premisesLine = optional('premises');
  const oreLine = optional('otherRealEstate');
  const intangibleLines = new Set([optional('goodwill'), optional('otherIntangibles')].filter((line) => line >= 0));
  const intangibleLine = optional('otherIntangibles');
  /** Assets that pass at their book to a buyer of the cash and securities: equity securities and trading assets. */
  const markedLines = sheet.columns.flatMap((_, line) => (sheet.groups[line] === 'securities' && !debt.has(line) && sheet.assetSign[line] === 1 ? [line] : []));
  /** Every other asset, valued at the recovery of `otherAssets`. */
  const restLines = sheet.columns.flatMap((_, line) => (sheet.assetSign[line] === 1 && !cashLines.includes(line) && !debt.has(line) && !markedLines.includes(line) && !bookLines.has(line) && line !== premisesLine && line !== oreLine && !intangibleLines.has(line) ? [line] : []));
  /** Lenders secured by collateral: the Home Loan Bank, and what the bank borrows on its borrowing line (the window among it). */
  const securedLines = [optional('fhlbAdvances'), sheet.plugBorrowing].filter((line, i, all) => line >= 0 && all.indexOf(line) === i);
  const domesticLines = sheet.deposits.filter((entry) => entry.type !== 'foreign');
  /** By book: the product that stands for it, its loss given default and what it charges off a year through the cycle. */
  const lgd = Float64Array.from(books, (book) => parts.loans.find((product) => product.id === model.config.books[book.id]?.product)?.credit.lgd ?? 0.4);
  const throughCycle = Float64Array.from(books, (book) => parts.loans.find((product) => product.id === model.config.books[book.id]?.product)?.credit.ttcNco ?? 0);
  const pastDue90 = books.map((book) => book.pastDue90);
  const nonaccrual = books.map((book) => book.nonaccrual);
  const pastDue30 = books.map((book) => book.pastDue30);
  const leastCra = CRA_RATINGS.indexOf(config.bidders.leastCra) + 1;
  const mostAction = ENFORCEMENT_ACTIONS.indexOf(config.bidders.mostAction);
  const liquidityFrom = PCA_CATEGORIES.indexOf(config.marketing.liquidityFrom);
  const adjacent = markets ? markets.assets.geo.counties.map((county) => county.adjacent) : [];
  const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
  const lerp = (calm: number, crisis: number, stress: number) => calm + (crisis - calm) * stress;

  const assetsOf = (state: IndustryState, bank: number): number => {
    let assets = 0;
    for (let line = 0, i = bank * L; line < L; line++, i++) assets += (sheet.assetSign[line] as number) * (state.sheet[i] as number);
    return assets;
  };
  const value = (state: IndustryState, bank: number, line: number) => (line >= 0 ? Math.max(0, state.sheet[bank * L + line] as number) : 0);

  function stress(state: IndustryState, alarm: number): number {
    const losses = parts.peerLosses ? parts.peerLosses(state) : 1;
    return clamp01(Math.max(alarm, (losses - 1) / Math.max(1e-9, config.bids.crisisLosses - 1)));
  }

  function figures(state: IndustryState, bank: number): FailingFigures {
    const loans = new Float64Array(B);
    const expectedLoss = new Float64Array(B);
    const cycle = Math.max(1, parts.peerLosses ? parts.peerLosses(state) : 1), titled = titledBooks(model, state);
    books.forEach((book, p) => {
      const owed = value(state, bank, book.line);
      loans[p] = owed;
      if (!(owed > 0)) return;
      let serious: number;
      let early: number;
      if (state.creditMonths === 0) {
        serious = owed * Math.max(0, ((pastDue90[p] as ArrayLike<number>)[bank] as number) + ((nonaccrual[p] as ArrayLike<number>)[bank] as number));
        early = owed * Math.max(0, (pastDue30[p] as ArrayLike<number>)[bank] as number);
      } else {
        const slot = (bank * B + p) * LATE_SLOTS;
        serious = (state.late[slot + LATE.days90] as number) + (state.late[slot + LATE.liquidation] as number);
        early = (state.late[slot + LATE.missed] as number) + (state.late[slot + LATE.troubled] as number) + (state.late[slot + LATE.days60] as number);
        const title = titled[bank * B + p];
        serious += (title?.serious ?? 0) / 100;
        early += (title?.early ?? 0) / 100;
      }
      const paying = Math.max(0, owed - serious - early);
      const loss = (serious + early * config.losses.earlyLateShare) * (lgd[p] as number) + paying * (throughCycle[p] as number) * config.losses.lifeYears * cycle * Math.max(0, state.record[bank * B + p] as number);
      expectedLoss[p] = Math.min(owed, loss);
    });
    let deposits = 0;
    for (const entry of domesticLines) deposits += Math.max(0, state.sheet[bank * L + entry.line] as number);
    const uninsured = Math.min(deposits, Math.max(0, state.uninsured[bank] as number));
    let cash = 0;
    for (const line of cashLines) cash += value(state, bank, line);
    let cost = 0;
    for (const line of sheet.debtSecurities) cost += value(state, bank, line);
    let marked = 0;
    for (const line of markedLines) marked += value(state, bank, line);
    let rest = 0;
    for (const line of restLines) rest += value(state, bank, line);
    let secured = 0;
    for (const line of securedLines) secured += value(state, bank, line);
    return {
      assets: assetsOf(state, bank),
      deposits,
      insured: deposits - uninsured,
      uninsured,
      core: clamp01(1 - (state.brokered[bank] as number)),
      secured,
      loans,
      expectedLoss,
      cash,
      securities: Math.max(0, cost + (state.securitiesGain[bank] as number)) + marked,
      premises: value(state, bank, premisesLine),
      otherRealEstate: value(state, bank, oreLine),
      otherAssets: rest,
    };
  }

  /** The banks with offices in each county, as owners now stand: the county's open holders. */
  function ownersIn(state: IndustryState, marketState: MarketState, county: number, into: Set<number>): Set<number> {
    if (!markets) return into;
    for (let h = markets.countyStart[county] as number; h < (markets.countyStart[county + 1] as number); h++) {
      if (markets.holderKind[h] !== BANK) continue;
      const owner = marketState.owner[markets.holderOwner[h] as number] as number;
      if ((state.closed[owner] as number) < 0) into.add(owner);
    }
    return into;
  }

  /** Whether a bank may bid for one of `assets` dollars, on everything but its place. */
  function eligible(state: IndustryState, bidder: number, failing: number, assets: number): boolean {
    if (bidder === failing || model.filed[bidder] !== 1 || (state.closed[bidder] as number) >= 0 || (state.marketed[bidder] as number) >= 0) return false;
    if ((state.category[bidder] as number) !== 0 || (state.emergency[bidder] as number) > 0) return false;
    const composite = state.camels[bidder * RATING_SLOTS + COMPOSITE] as number;
    const worst = assets < config.bidders.smallDeal.assets ? config.bidders.smallDeal.mostComposite : config.bidders.mostComposite;
    if (composite === 0 || composite > worst) return false;
    if ((state.enforcement[bidder] as number) > mostAction) return false;
    const cra = state.craRating[bidder] as number;
    if (cra > leastCra) return false;
    return assetsOf(state, bidder) >= config.bidders.sizeMultiple * assets;
  }

  function bidders(state: IndustryState, marketState: MarketState | null, bank: number, marketed: boolean, stressNow = 0): { bank: number; fit: number }[] {
    const assets = assetsOf(state, bank);
    const fit = new Map<number, number>();
    let held = 0;
    if (markets && marketState) {
      // Where its deposits are: the holders it holds, its own and those it took over.
      const byCounty = new Map<number, number>();
      for (let h = 0; h < markets.holders; h++) {
        if (markets.holderKind[h] !== BANK || marketState.owner[markets.holderOwner[h] as number] !== bank) continue;
        let amount = 0;
        for (let s = 0; s < markets.segments.length; s++) amount += marketState.deposits[h * markets.segments.length + s] as number;
        const county = markets.holderCounty[h] as number;
        byCounty.set(county, (byCounty.get(county) ?? 0) + amount);
        held += amount;
      }
      const present = new Set<number>();
      const beside = new Set<number>();
      for (const [county, amount] of [...byCounty.entries()].sort((a, b) => a[0] - b[0])) {
        present.clear();
        beside.clear();
        ownersIn(state, marketState, county, present);
        for (const next of adjacent[county] ?? []) ownersIn(state, marketState, next, beside);
        for (const owner of present) fit.set(owner, (fit.get(owner) ?? 0) + amount);
        for (const owner of beside) if (!present.has(owner)) fit.set(owner, (fit.get(owner) ?? 0) + amount * config.bidders.adjacentWeight);
      }
    }
    const found: { bank: number; fit: number; assets: number }[] = [];
    if (fit.size > 0) {
      for (const [owner, amount] of fit) if (eligible(state, owner, bank, assets)) found.push({ bank: owner, fit: held > 0 ? amount / held : 0, assets: assetsOf(state, owner) });
    } else {
      // A bank in no county market: any bank fit to buy it may bid.
      for (let b = 0; b < n; b++) if (eligible(state, b, bank, assets)) found.push({ bank: b, fit: 0, assets: assetsOf(state, b) });
    }
    // Large enough to stay well capitalized once it has taken the failing bank's assets and paid its premium on the core deposits, which its capital leaves out:
    // on every ratio, its leverage at least `proFormaLeverage`.
    let deposits = 0;
    for (const entry of domesticLines) deposits += Math.max(0, state.sheet[bank * L + entry.line] as number);
    const core = deposits * clamp01(1 - (state.brokered[bank] as number));
    const weighted = found.length > 0 ? capital.measure(state, bank).riskWeightedAssets : 0;
    const rate = lerp(config.bids.premium.calm, config.bids.premium.crisis, stressNow);
    const able = found.filter((entry) => {
      const measured = capital.measure(state, entry.bank);
      const premium = Math.max(0, rate * (1 + config.bids.premium.fitAdd * entry.fit)) * core;
      const leverageAssets = measured.leverageAssets + assets;
      const riskWeighted = measured.riskWeightedAssets + weighted;
      if (!(leverageAssets > 0) || !(riskWeighted > 0)) return false;
      const tier1 = measured.tier1 - premium;
      if (tier1 / leverageAssets < config.bidders.proFormaLeverage) return false;
      return capital.categoryOf({ cet1: (measured.cet1 - premium) / riskWeighted, tier1: tier1 / riskWeighted, total: (measured.totalCapital - premium) / riskWeighted, leverage: tier1 / leverageAssets, tangible: tier1 / (measured.totalAssets + assets) }) === 'wellCapitalized';
    });
    able.sort((a, b) => b.fit - a.fit || b.assets - a.assets || a.bank - b.bank);
    const most = marketed ? config.bidders.most : Math.min(config.bidders.most, config.marketing.unmarketed.bidders);
    return able.slice(0, most).map((entry) => ({ bank: entry.bank, fit: entry.fit }));
  }

  function bidsFor(state: IndustryState, marketState: MarketState | null, bank: number, stressNow: number, marketed: boolean, rng: Rng | null): Bid[] {
    const { premium, margin } = config.bids;
    return bidders(state, marketState, bank, marketed, stressNow).map((entry) => {
      const draws = rng ? [rng.normal(), rng.normal()] : [0, 0];
      return {
        bidder: entry.bank,
        premium: Math.max(premium.least, lerp(premium.calm, premium.crisis, stressNow) * (1 + premium.fitAdd * entry.fit) + premium.spread * (draws[0] as number)),
        margin: Math.max(0, lerp(config.bids.margin.calm, margin.crisis, stressNow) + margin.spread * (draws[1] as number) + (marketed ? 0 : config.marketing.unmarketed.extraMargin)),
        fit: entry.fit,
      };
    });
  }

  function quote(state: IndustryState, marketState: MarketState | null, bank: number, opts: { stress: number; systemic: boolean; marketed: boolean; rng?: Rng | null }): ResolutionQuote {
    const f = figures(state, bank);
    const bids = bidsFor(state, marketState, bank, opts.stress, opts.marketed, opts.rng ?? null);
    const list = resolutionOptions(config, f, opts.stress, opts.systemic, bids);
    let chosen = list[0] as ResolutionOption;
    for (const option of list) if (option.cost < chosen.cost) chosen = option;
    return { figures: f, stress: opts.stress, bids, options: list, chosen, payoff: (list[0] as ResolutionOption).cost };
  }

  // ---- Moving books ----

  /** Adds `amount` to a line of a bank's balance sheet. */
  const add = (state: IndustryState, bank: number, line: number, amount: number) => {
    if (line >= 0 && amount !== 0) state.sheet[bank * L + line] = (state.sheet[bank * L + line] as number) + amount;
  };

  /**
   * A buyer takes a failed bank's deposits (`keep` of each domestic line), its cash and securities,
   * and with `whole` its loans (each book's allowance the discount it bid) and the rest of its
   * assets at what it valued them. The FDIC pays it the deposits less what it took and its premium,
   * which it carries as an intangible; a premium below nothing is a gain. Returns the deposits it
   * assumed.
   */
  function absorb(state: IndustryState, failed: number, buyer: number, keep: number, uninsuredKept: number, whole: boolean, discounts: Float64Array, premium: number): number {
    const fa = failed * L;
    // Deposits: line by line, the rate paid on each blended by balance.
    const D = sheet.deposits.length;
    let assumed = 0;
    let buyerDomestic = 0;
    for (const entry of domesticLines) buyerDomestic += Math.max(0, state.sheet[buyer * L + entry.line] as number);
    sheet.deposits.forEach((entry, d) => {
      if (entry.type === 'foreign') return;
      const amount = Math.max(0, state.sheet[fa + entry.line] as number) * keep;
      if (!(amount > 0)) return;
      const held = Math.max(0, state.sheet[buyer * L + entry.line] as number);
      state.depositRate[buyer * D + d] = ((state.depositRate[buyer * D + d] as number) * held + (state.depositRate[failed * D + d] as number) * amount) / (held + amount);
      add(state, buyer, entry.line, amount);
      assumed += amount;
    });
    const failedDomestic = assumed / Math.max(1e-12, keep);
    state.uninsured[buyer] = (state.uninsured[buyer] as number) + uninsuredKept;
    if (buyerDomestic + assumed > 0) state.brokered[buyer] = ((state.brokered[buyer] as number) * buyerDomestic + (state.brokered[failed] as number) * failedDomestic * keep) / (buyerDomestic + assumed);
    // Cash, and securities at what they are worth: each bucket at the same mark, earning what it did on a new cost.
    let paid = 0;
    for (const line of cashLines) {
      const amount = value(state, failed, line);
      add(state, buyer, line, amount);
      paid += amount;
    }
    let cost = 0;
    for (const line of sheet.debtSecurities) cost += value(state, failed, line);
    const mark = cost > 0 ? Math.max(0, cost + (state.securitiesGain[failed] as number)) / cost : 1;
    for (const line of sheet.debtSecurities) add(state, buyer, line, value(state, failed, line) * mark);
    for (let q = 0; q < Q; q++) {
      const from = state.securities[failed * Q + q] as number;
      if (!(from > 0)) continue;
      const into = buyer * Q + q;
      const total = (state.securities[into] as number) + from * mark;
      state.securitiesYield[into] = total > 0 ? ((state.securities[into] as number) * (state.securitiesYield[into] as number) + from * (state.securitiesYield[failed * Q + q] as number)) / total : 0;
      state.securities[into] = total;
    }
    paid += cost * mark;
    for (const line of markedLines) {
      const amount = value(state, failed, line);
      add(state, buyer, line, amount);
      paid += amount;
    }
    if (whole) {
      // Loans cohort by cohort: balances added, rates and terms blended by balance; what is behind joins what is behind; the discount bid is their allowance.
      const grid = state.loans;
      const perBook = T * K;
      for (let p = 0; p < B; p++) {
        const owed = value(state, failed, (books[p] as (typeof books)[number]).line);
        if (!(owed > 0)) continue;
        const own = value(state, buyer, (books[p] as (typeof books)[number]).line);
        // A title is on the line and in no cohort: the pools blend by what is in them.
        const pooled = ordinary(state, failed, p);
        const mixed = pooled + ordinary(state, buyer, p);
        const fromAt = (failed * B + p) * perBook;
        const intoAt = (buyer * B + p) * perBook;
        for (let c = 0; c < perBook; c++) {
          const amount = grid.balance[fromAt + c] as number;
          if (!(amount > 0)) continue;
          const i = intoAt + c;
          const held = grid.balance[i] as number;
          const total = held + amount;
          grid.coupon[i] = ((grid.coupon[i] as number) * held + (grid.coupon[fromAt + c] as number) * amount) / total;
          grid.spread[i] = ((grid.spread[i] as number) * held + (grid.spread[fromAt + c] as number) * amount) / total;
          grid.remTerm[i] = ((grid.remTerm[i] as number) * held + (grid.remTerm[fromAt + c] as number) * amount) / total;
          grid.balance[i] = total;
        }
        for (let s = 0; s < LATE_SLOTS; s++) state.late[(buyer * B + p) * LATE_SLOTS + s] = (state.late[(buyer * B + p) * LATE_SLOTS + s] as number) + (state.late[(failed * B + p) * LATE_SLOTS + s] as number);
        const share = pooled === owed && mixed === own + owed ? owed / (own + owed) : mixed > 0 ? Math.max(0, pooled) / mixed : 0;
        const bp = buyer * B + p;
        const fp = failed * B + p;
        state.risk[bp] = (state.risk[bp] as number) + ((state.risk[fp] as number) - (state.risk[bp] as number)) * share;
        state.record[bp] = (state.record[bp] as number) + ((state.record[fp] as number) - (state.record[bp] as number)) * share;
        for (let t = 0; t < model.tiers; t++) state.tierMix[bp * model.tiers + t] = (state.tierMix[bp * model.tiers + t] as number) + ((state.tierMix[fp * model.tiers + t] as number) - (state.tierMix[bp * model.tiers + t] as number)) * share;
        const allowance = Math.min(owed, (discounts[p] as number) * owed);
        state.allowance[bp] = (state.allowance[bp] as number) + allowance;
        add(state, buyer, (books[p] as (typeof books)[number]).line, owed);
        add(state, buyer, sheet.allowance, allowance);
        paid += owed - allowance;
      }
      const { recovery } = config.values.buyer;
      const rest: [number, number][] = [[premisesLine, recovery.premises], [oreLine, recovery.otherRealEstate], ...restLines.map((line): [number, number] => [line, recovery.otherAssets])];
      for (const [line, share] of rest) {
        const amount = value(state, failed, line) * share;
        add(state, buyer, line, amount);
        paid += amount;
      }
      takeProperty(state, failed, buyer, recovery.otherRealEstate);
    }
    // The FDIC pays the difference; the premium is an intangible, or below nothing a gain.
    add(state, buyer, sheet.cash, assumed - paid - premium);
    if (premium > 0) add(state, buyer, intangibleLine >= 0 ? intangibleLine : restLines[0] ?? sheet.cash, premium);
    else if (premium < 0) {
      add(state, buyer, sheet.retainedEarnings, -premium);
      const slot = (((state.resultsAt - 1) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
      state.results[(slot * n + buyer) * R + RESULT_AT.netIncome] = (state.results[(slot * n + buyer) * R + RESULT_AT.netIncome] as number) - premium;
    }
    // A buyer left short of cash borrows it.
    const cash = state.sheet[buyer * L + sheet.cash] as number;
    if (cash < 0) {
      add(state, buyer, sheet.cash, -cash);
      add(state, buyer, sheet.plugBorrowing, -cash);
    }
    return assumed;
  }

  /** The property the failed bank took on traded loans goes on being sold by its buyer, at what the buyer valued it, in the months it was to go. */
  function takeProperty(state: IndustryState, failed: number, buyer: number, share: number): void {
    const { titledProperty: property } = state;
    if (!property) return;
    const months = property.length / n;
    let before = 0;
    let passed = 0;
    for (let k = 0; k < months; k++) {
      before += property[failed * months + k] as number;
      const after = roundHalfAway(before * share);
      property[buyer * months + k] = (property[buyer * months + k] as number) + after - passed;
      passed = after;
    }
  }

  /** A bank's own pool of a book: its line less the loans it holds by title. */
  const ordinary = (state: IndustryState, bank: number, p: number) =>
    state.matched?.positions[bank * B + p]?.ordinary ?? Number(state.sheet[bank * L + Number(books[p]?.line)]);

  /**
   * The titles a closed bank held go where its loans went: to the buyer of the whole bank, slot by
   * slot at the same face, basis and claims, or to its receiver, which is outside the banks. Read
   * the pools before the closed bank's books are emptied and pass them here after. The buyer's line
   * is its pools and its titles to the cent, whatever adding the two lines rounded to. A title no
   * bank and no player has any part in is the receiver's alone and is serviced here no longer.
   */
  function reassignTitles(state: IndustryState, failed: number, buyer: number, pools: Float64Array | null): void {
    if (!state.matched) return;
    const from = instId(failed), to = pools ? instId(buyer) : 'outside';
    const rights = state.matched.rights.map((right) => (right.loan.shares.some((share) => share.owner === from) ? { ...right, loan: assumeMatchedLoan(right.loan, from, to) } : right))
      .filter(({ loan }) => loan.shares.some((share) => share.owner !== 'outside'));
    const before = state.matched.positions;
    delete state.matched;
    if (rights.length === 0) return;
    const positions = indexRights(model, state, rights);
    for (const [key, position] of Object.entries(positions)) {
      const bp = Number(key);
      const bank = Math.floor(bp / B);
      const at = bank * L + Number(books[bp % B]?.line);
      position.ordinary = bank === buyer && pools ? pools[bp % B] as number : before[bp]?.ordinary ?? Number(state.sheet[at]);
      state.sheet[at] = position.ordinary + (position.face + position.basis) / 100;
    }
    state.matched = { rights, positions };
  }

  /** A closed bank's books emptied, and every record of it cleared but its results. */
  function empty(state: IndustryState, bank: number, month: number): void {
    state.sheet.fill(0, bank * L, (bank + 1) * L);
    const grid = state.loans;
    const from = bank * B * T * K;
    const to = (bank + 1) * B * T * K;
    grid.balance.fill(0, from, to);
    grid.coupon.fill(0, from, to);
    grid.spread.fill(0, from, to);
    grid.remTerm.fill(0, from, to);
    grid.fresh.fill(0, bank * B * T, (bank + 1) * B * T);
    state.allowance.fill(0, bank * B, (bank + 1) * B);
    state.late.fill(0, bank * B * LATE_SLOTS, (bank + 1) * B * LATE_SLOTS);
    state.securities.fill(0, bank * Q, (bank + 1) * Q);
    state.securitiesYield.fill(0, bank * Q, (bank + 1) * Q);
    state.camels.fill(0, bank * RATING_SLOTS, (bank + 1) * RATING_SLOTS);
    for (const list of [state.securitiesGain, state.uninsured, state.emergency, state.runFled, state.assessed, state.assessmentRate, state.assessmentStart, state.stepYearly, state.stepDue, state.specialBase, state.brokered]) list[bank] = 0;
    for (const list of [state.runScore, state.runSeverity, state.runRate, state.depositPremium]) list[bank] = 0;
    state.runMonths[bank] = 0;
    state.enforcement[bank] = 0;
    state.enforcementSince[bank] = -1;
    state.nextExam[bank] = -1;
    state.craRating[bank] = 0;
    state.craNext[bank] = -1;
    state.criticalMonths[bank] = 0;
    state.category[bank] = 0;
    state.windowMonths[bank] = 0;
    state.stepCovered[bank] = 0;
    if (state.titledProperty) state.titledProperty.fill(0, (bank * state.titledProperty.length) / n, ((bank + 1) * state.titledProperty.length) / n);
    state.marketed[bank] = -1;
    state.closed[bank] = month;
  }

  // ---- Moving holdings in the county markets ----

  /** Scales what a bank holds in the markets, through its offices and its pools, by `keep`: the rest leaves the counties. */
  function scaleHoldings(marketState: MarketState, bank: number, keep: number): void {
    if (!markets || keep === 1) return;
    const S = markets.segments.length;
    for (let h = 0; h < markets.holders; h++) {
      if (markets.holderKind[h] !== BANK || marketState.owner[markets.holderOwner[h] as number] !== bank) continue;
      const county = markets.holderCounty[h] as number;
      for (let s = 0; s < S; s++) {
        const before = marketState.deposits[h * S + s] as number;
        marketState.deposits[h * S + s] = before * keep;
        marketState.segments[county * S + s] = (marketState.segments[county * S + s] as number) - before * (1 - keep);
      }
    }
    // Through a channel: the channel loses the bank's share of what is lost in every county, and the bank's share falls.
    const lost = new Float64Array(markets.channels.length);
    let any = false;
    for (let k = 0; k < marketState.poolShare.length; k++) {
      if (marketState.owner[markets.poolBank[k] as number] !== bank) continue;
      const channel = markets.poolChannel[k] as number;
      lost[channel] = (lost[channel] as number) + (marketState.poolShare[k] as number) * (1 - keep);
      marketState.poolShare[k] = (marketState.poolShare[k] as number) * keep;
      any = true;
    }
    if (!any) return;
    for (let h = 0; h < markets.holders; h++) {
      if (markets.holderKind[h] !== CHANNEL) continue;
      const share = lost[markets.holderOwner[h] as number] as number;
      if (!(share > 0)) continue;
      const county = markets.holderCounty[h] as number;
      for (let s = 0; s < S; s++) {
        const before = marketState.deposits[h * S + s] as number;
        marketState.deposits[h * S + s] = before * (1 - share);
        marketState.segments[county * S + s] = (marketState.segments[county * S + s] as number) - before * share;
      }
    }
    const kept = new Float64Array(markets.channels.length);
    for (let k = 0; k < marketState.poolShare.length; k++) kept[markets.poolChannel[k] as number] = (kept[markets.poolChannel[k] as number] as number) + (marketState.poolShare[k] as number);
    for (let k = 0; k < marketState.poolShare.length; k++) {
      const total = kept[markets.poolChannel[k] as number] as number;
      if (total > 0) marketState.poolShare[k] = (marketState.poolShare[k] as number) / total;
    }
  }

  /** A bank's loans in the markets go to lenders that are neither banks nor credit unions: its receiver holds them and sells them on. */
  function releaseLoans(marketState: MarketState, bank: number): void {
    if (!markets) return;
    const M = markets.loanMarkets.length;
    for (let p = 0; p < markets.pairs; p++) {
      if (marketState.owner[markets.pairBank[p] as number] !== bank) continue;
      const county = markets.pairCounty[p] as number;
      for (let m = 0; m < M; m++) {
        marketState.loanOther[county * M + m] = (marketState.loanOther[county * M + m] as number) + (marketState.loanLocal[p * M + m] as number);
        marketState.loanLocal[p * M + m] = 0;
      }
    }
    for (let m = 0; m < M; m++) {
      const share = marketState.remoteShare[bank * M + m] as number;
      if (!(share > 0)) continue;
      marketState.remoteShare[bank * M + m] = 0;
      // What the others keep is their own shares, added up. One less the share that leaves would lose to
      // rounding most of what they hold where the bank had nearly all of it.
      let rest = 0;
      for (let b = 0; b < n; b++) rest += marketState.remoteShare[b * M + m] as number;
      for (let c = 0; c < markets.counties; c++) {
        const held = marketState.loanRemote[c * M + m] as number;
        const kept = held * Math.min(1, rest);
        marketState.loanRemote[c * M + m] = kept;
        marketState.loanOther[c * M + m] = (marketState.loanOther[c * M + m] as number) + (held - kept);
      }
      if (rest > 0) for (let b = 0; b < n; b++) marketState.remoteShare[b * M + m] = (marketState.remoteShare[b * M + m] as number) / rest;
    }
  }

  /** A bank's holdings in the markets, all segments, through its offices and its pools: those it holds now, as owners stand. */
  function marketDeposits(marketState: MarketState, bank: number): number {
    if (!markets) return 0;
    const S = markets.segments.length;
    let held = 0;
    const channels = new Float64Array(markets.channels.length);
    for (let h = 0; h < markets.holders; h++) {
      const kind = markets.holderKind[h];
      let amount = 0;
      if (kind === BANK && marketState.owner[markets.holderOwner[h] as number] === bank) {
        for (let s = 0; s < S; s++) amount += marketState.deposits[h * S + s] as number;
        held += amount;
      } else if (kind === CHANNEL) {
        for (let s = 0; s < S; s++) amount += marketState.deposits[h * S + s] as number;
        channels[markets.holderOwner[h] as number] = (channels[markets.holderOwner[h] as number] as number) + amount;
      }
    }
    for (let k = 0; k < marketState.poolShare.length; k++) if (marketState.owner[markets.poolBank[k] as number] === bank) held += (marketState.poolShare[k] as number) * (channels[markets.poolChannel[k] as number] as number);
    return held;
  }

  /** The buyer holds what the failed bank held in the markets: its offices, its pools and, where it took them, its loans. */
  function transferHoldings(marketState: MarketState, failed: number, buyer: number, loans: boolean): void {
    if (!markets) return;
    const M = markets.loanMarkets.length;
    if (loans) {
      for (let m = 0; m < M; m++) {
        marketState.remoteShare[buyer * M + m] = (marketState.remoteShare[buyer * M + m] as number) + (marketState.remoteShare[failed * M + m] as number);
        marketState.remoteShare[failed * M + m] = 0;
      }
    } else releaseLoans(marketState, failed);
    for (let b = 0; b < n; b++) if (marketState.owner[b] === failed) marketState.owner[b] = buyer;
  }

  function step(state: IndustryState, marketState: MarketState | null, env: ResolutionMonth): ResolutionResult {
    // ---- Every open bank's capital at the month end; who closes, and who is marketed ----
    const closing: { bank: number; reason: FailureReason }[] = [];
    for (let b = 0; b < n; b++) {
      if ((state.closed[b] as number) >= 0 || model.filed[b] !== 1) continue;
      const measured = capital.measure(state, b);
      const category = PCA_CATEGORIES.indexOf(measured.category);
      state.category[b] = category;
      state.criticalMonths[b] = category === CRITICAL ? Math.min(255, (state.criticalMonths[b] as number) + 1) : 0;
      const capitalGone = measured.tier1 <= 0 || (state.criticalMonths[b] as number) >= config.closure.criticallyUndercapitalizedMonths;
      const liquidityGone = (state.emergency[b] as number) > 0;
      if (capitalGone || liquidityGone) {
        closing.push({ bank: b, reason: capitalGone ? 'capital' : 'liquidity' });
        continue;
      }
      // A terminal trend: critically undercapitalized, or short of capital and being run on or owing at the window on secondary credit.
      const trend = category === CRITICAL || (category >= liquidityFrom && ((state.runMonths[b] as number) > 0 || ((state.windowMonths[b] as number) & 1) === 1));
      if (trend && (state.marketed[b] as number) < 0) state.marketed[b] = env.month;
      else if (!trend) state.marketed[b] = -1;
    }

    // ---- The systemic risk exception: a large bank failing while depositors are alarmed ----
    let exceptionMonths = env.exceptionMonths;
    let invoked = false;
    if (exceptionMonths <= 0 && env.alarm >= config.systemic.alarmAtLeast && closing.some((entry) => assetsOf(state, entry.bank) >= config.systemic.assetsAtLeast)) {
      invoked = env.exceptionDraw ? env.exceptionDraw.chance(config.systemic.chance) : config.systemic.chance >= 0.5;
      if (invoked) exceptionMonths = config.systemic.months;
    }
    const systemic = exceptionMonths > 0;

    // ---- Each closure resolved, the least costly way ----
    const stressNow = closing.length > 0 ? stress(state, env.alarm) : 0;
    const closed: FailedBank[] = [];
    for (const { bank, reason } of closing) {
      const marketedMonths = (state.marketed[bank] as number) >= 0 ? env.month - (state.marketed[bank] as number) + 1 : 0;
      const rng = env.rng ? env.rng(bank) : null;
      const quoted = quote(state, marketState, bank, { stress: stressNow, systemic, marketed: marketedMonths > 0, rng });
      const f = quoted.figures;
      const choice = quoted.chosen;
      // What the exception cost beyond the least costly resolution without it: recovered by the special assessment.
      if (systemic && env.fund) {
        const plain = resolutionOptions(config, f, stressNow, false, quoted.bids).reduce((least, option) => Math.min(least, option.cost), Number.POSITIVE_INFINITY);
        state.special[SPECIAL_AT.pending] = (state.special[SPECIAL_AT.pending] as number) + Math.max(0, choice.cost - plain);
      }
      // Depositors not covered get back what the receivership pays them; those whose deposits are assumed keep them all.
      const covered = choice.kind === 'wholeBank' || choice.kind === 'allDeposits' || systemic;
      const keptShare = f.deposits > 0 ? (covered ? 1 : (f.insured + choice.recovery * f.uninsured) / f.deposits) : 1;
      const buyer = choice.bid?.bidder ?? -1;
      let titles: Float64Array | null = null;
      if (buyer >= 0 && choice.bid) {
        const before = marketState ? marketDeposits(marketState, buyer) : 0;
        let buyerDomestic = 0;
        for (const entry of domesticLines) buyerDomestic += Math.max(0, state.sheet[buyer * L + entry.line] as number);
        const whole = choice.kind === 'wholeBank';
        const discounts = Float64Array.from(f.loans, (owed, p) => (owed > 0 ? ((f.expectedLoss[p] as number) / owed + (choice.bid?.margin ?? 0)) * (choice.lossShare ? 1 - config.lossShare.coverage : 1) : 0));
        const premiumBase = choice.kind === 'insuredDeposits' ? f.insured * f.core : f.deposits * f.core;
        const uninsuredKept = covered ? f.uninsured : choice.recovery * f.uninsured;
        const failedAssets = assetsOf(state, bank);
        const buyerAssets = assetsOf(state, buyer);
        // What the two pools come to: a book the buyer takes nothing of stays its own.
        titles = whole && state.matched ? Float64Array.from(books, (book, p) => ordinary(state, buyer, p) + (value(state, bank, book.line) > 0 ? ordinary(state, bank, p) : 0)) : null;
        const assumed = absorb(state, bank, buyer, keptShare, uninsuredKept, whole, discounts, choice.bid.premium * premiumBase);
        // Its people and what they cost go with it: all of them with the whole bank, and with its deposits alone the share of its assets they came to.
        if (parts.costs) mergeCosts(parts.costs, state, bank, buyer, whole ? 1 : Math.min(1, assumed / Math.max(1, failedAssets)), { failed: failedAssets, buyer: buyerAssets, after: assetsOf(state, buyer) });
        // Its businesses too, once: with the whole bank all of them, and with its deposits the accounts that came along.
        parts.businesses?.assume(state, bank, buyer, whole, keptShare, marketState ? marketState.owner : null);
        if (marketState && markets) {
          scaleHoldings(marketState, bank, keptShare);
          const taken = marketDeposits(marketState, bank);
          transferHoldings(marketState, bank, buyer, whole);
          // The buyer's deposits on its books over those in the markets, now that it holds both.
          const inMarkets = before + taken;
          const onBooks = buyerDomestic + assumed;
          if (inMarkets > 0 && onBooks > 0) marketState.scale[buyer] = onBooks / inMarkets;
        }
      } else if (marketState && markets) {
        // A payoff: the depositors' money, what of it they get back, moves to their counties' other holders next month.
        scaleHoldings(marketState, bank, keptShare);
        releaseLoans(marketState, bank);
      }
      // With no buyer they end, and their clients go to others.
      if (buyer < 0) parts.businesses?.assume(state, bank, -1, false, 0, marketState ? marketState.owner : null);
      const record: FailedBank = {
        month: env.month,
        bank,
        reason,
        kind: choice.kind,
        buyer,
        lossShare: choice.lossShare,
        systemic,
        marketedMonths,
        bids: quoted.bids.length,
        assets: f.assets,
        deposits: f.deposits,
        uninsured: f.uninsured,
        cost: choice.cost,
        payoffCost: quoted.payoff,
      };
      empty(state, bank, env.month);
      reassignTitles(state, bank, buyer, titles);
      if (env.fund) {
        state.fund[FUND_AT.balance] = (state.fund[FUND_AT.balance] as number) - choice.cost;
        state.fund[FUND_AT.losses] = (state.fund[FUND_AT.losses] as number) + choice.cost;
      }
      state.failures.push(record);
      closed.push(record);
    }
    if (state.failures.length > config.historyKept) state.failures.splice(0, state.failures.length - config.historyKept);

    // ---- The exception counts a month down; the special assessment counts a quarter down, and is levied once the exception has ended ----
    exceptionMonths = Math.max(0, exceptionMonths - 1);
    let levied: number | null = null;
    if (env.quarterEnd) {
      if ((state.special[SPECIAL_AT.quartersLeft] as number) > 0) state.special[SPECIAL_AT.quartersLeft] = (state.special[SPECIAL_AT.quartersLeft] as number) - 1;
      if ((state.special[SPECIAL_AT.quartersLeft] as number) <= 0) state.special[SPECIAL_AT.rate] = 0;
      const pending = state.special[SPECIAL_AT.pending] as number;
      if (pending > 0 && exceptionMonths === 0) levied = levy(state, pending, env.playerUninsured);
    }
    return { closed, exceptionMonths, invoked, levied };
  }

  /** Levies the special assessment on every open bank's uninsured deposits beyond the exemption (each bank's, where none has any beyond it), to recover `pending` over its quarters. Returns its rate a year. */
  function levy(state: IndustryState, pending: number, playerUninsured: number): number {
    const exempt = config.special.exemptUninsured;
    let base = 0;
    for (let b = 0; b < n; b++) {
      const over = (state.closed[b] as number) < 0 ? Math.max(0, (state.uninsured[b] as number) - exempt) : 0;
      state.specialBase[b] = over;
      base += over;
    }
    let player = Math.max(0, playerUninsured - exempt);
    if (!(base + player > 0)) {
      for (let b = 0; b < n; b++) {
        state.specialBase[b] = (state.closed[b] as number) < 0 ? Math.max(0, state.uninsured[b] as number) : 0;
        base += state.specialBase[b] as number;
      }
      player = Math.max(0, playerUninsured);
    }
    const years = config.special.quarters / QUARTERS_PER_YEAR;
    const rate = base + player > 0 ? pending / ((base + player) * years) : 0;
    state.special[SPECIAL_AT.rate] = rate;
    state.special[SPECIAL_AT.quartersLeft] = rate > 0 ? config.special.quarters : 0;
    state.special[SPECIAL_AT.levied] = (state.special[SPECIAL_AT.levied] as number) + (rate > 0 ? pending : 0);
    state.special[SPECIAL_AT.pending] = rate > 0 ? 0 : pending;
    state.special[SPECIAL_AT.playerBase] = player;
    return rate;
  }

  return { stress, figures, bidders, quote, step };
}

/** What the FDIC's resolution of a bank with these figures costs, the depositors it covers given. */
function costOf(f: FailingFigures, realized: number, covered: number, extra: number): { cost: number; recovery: number } {
  const left = Math.max(0, realized - f.secured);
  const toDepositors = Math.min(f.deposits, left);
  const recovery = f.deposits > 0 ? toDepositors / f.deposits : 1;
  return { cost: Math.max(0, covered - covered * recovery) + extra, recovery };
}

/**
 * Every resolution the FDIC could choose for a failing bank with these figures, and what each would
 * cost the fund: a payoff; and for each bid a purchase of the whole bank (with loss share too, at
 * `stressNow` of `lossShare.fromStress` or more), of every deposit, and of the insured deposits, in
 * that order, which is the FDIC's where two cost the same: the more of the bank goes on, the better. Under the
 * systemic risk exception every depositor is covered.
 */
export function resolutionOptions(config: ResolutionConfig, f: FailingFigures, stressNow: number, systemic: boolean, bids: readonly Bid[]): ResolutionOption[] {
const B = f.loans.length;
  const { receiver, buyer } = config.values;
  let loanBook = 0;
  let loanValue = 0;
  let expected = 0;
  for (let p = 0; p < B; p++) {
    loanBook += f.loans[p] as number;
    expected += f.expectedLoss[p] as number;
    loanValue += ((f.loans[p] as number) - (f.expectedLoss[p] as number)) * (1 - receiver.loanDiscount);
  }
  const receiverRest = f.premises * receiver.recovery.premises + f.otherRealEstate * receiver.recovery.otherRealEstate + f.otherAssets * receiver.recovery.otherAssets;
  const buyerRest = f.premises * buyer.recovery.premises + f.otherRealEstate * buyer.recovery.otherRealEstate + f.otherAssets * buyer.recovery.otherAssets;
  const restBook = f.premises + f.otherRealEstate + f.otherAssets;
  const keptCosts = config.values.receivershipCosts * (loanBook + restBook);
  const clean = f.cash + f.securities * (1 - receiver.securitiesDiscount);
  // A payoff: everything sold by the receiver, the insured paid out (every depositor, under the exception).
  const insuredCovered = systemic ? f.deposits : f.insured;
  const list: ResolutionOption[] = [];
  const payoff = costOf(f, clean + loanValue + receiverRest - config.values.receivershipCosts * (f.assets - f.cash), insuredCovered, config.values.payoutCosts * insuredCovered);
  list.push({ kind: 'payoff', bid: null, lossShare: false, ...payoff });
  const shared = stressNow >= config.lossShare.fromStress && config.lossShare.coverage > 0;
  for (const bid of bids) {
    const coreAll = f.deposits * f.core;
    const coreInsured = f.insured * f.core;
    // A buyer of the deposits with the cash and securities pays what the securities are worth; the receiver sells the rest.
    const kept = f.cash + f.securities + loanValue + receiverRest - keptCosts;
    // A buyer of the whole bank pays for its loans what they are expected to be worth less its margin.
    const whole = f.cash + f.securities + loanBook - expected - bid.margin * loanBook + buyerRest + bid.premium * coreAll;
    list.push({ kind: 'wholeBank', bid, lossShare: false, ...costOf(f, whole, f.deposits, 0) });
    if (shared) {
      // With loss share the FDIC takes `coverage` of the losses on the loans, booked as they are expected; the buyer prices in the rest, and asks that share less of a margin for the risk it no longer bears.
      const coverage = config.lossShare.coverage;
      const sharedWhole = whole + coverage * (expected + bid.margin * loanBook);
      list.push({ kind: 'wholeBank', bid, lossShare: true, ...costOf(f, sharedWhole, f.deposits, coverage * expected) });
    }
    list.push({ kind: 'allDeposits', bid, lossShare: false, ...costOf(f, kept + bid.premium * coreAll, f.deposits, 0) });
    list.push({ kind: 'insuredDeposits', bid, lossShare: false, ...costOf(f, kept + bid.premium * coreInsured, insuredCovered, 0) });
  }
  return list;
}
