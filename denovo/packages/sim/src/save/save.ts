/**
 * Save files (01_architecture.md §5, §7): a small readable header, then the game state
 * compressed with fflate.
 *
 *   bytes 0-3   "DNSV"
 *   byte  4     container version
 *   bytes 5-8   header length (little-endian)
 *   header      JSON (`saveHeaderSchema`)
 *   body        zlib of: JSON length (4 bytes), state JSON, padding to 8 bytes, array data
 *
 * From container version 2 the bytes of each array are regrouped before compression (see
 * `regroupBytes`), which makes a save with every bank in it about a tenth smaller. The state
 * hash is taken over the body before regrouping, so it does not depend on the container.
 */
import { DECISION_AREAS, OFFICE_KINDS } from '@denovo/config';
import { NO_AUTOMATION } from '../agents/assemble';
import { SAVE_FORMAT, saveHeaderSchema, type SaveHeader } from '@denovo/data-schema';
import { unzlibSync, zlibSync } from 'fflate';
import { checkBank, createPlayerBank } from '../bank/bank';
import { createLoanBook } from '../bank/loan-book';
import type { Catalog } from '../bank/catalog';
import { fingerprint } from '../core/hash';
import type { MarketRates } from '../bank/market-rates';
import type { EngineAssets, GameState } from '../game/state';
import type { IndustryModel } from '../industry/model';
import { bookIndex, bookReference, createIndustryState, industryFailures, industryStateProblem, type IndustryState } from '../industry/state';
import { buildFranchiseModel, reconcileFranchise } from '../game/franchise';
import { segmentRates, surveyDepositRates } from '../markets/clearing';
import { createMacroState, type MacroState } from '../macro/state';
import { createLoanGrid, LATE_SLOTS } from '../kernels/loan-grid';
import { defaultAllowanceSettings, defaultLoanTerms, defaultMaterialSettings } from '../game/decisions';
import { createMaterialBook, type LoanAction, type MaterialSettings } from '../bank/material';
import { createWorkoutBook, defaultWorkoutSettings, inForeclosure, type PropertyAction, type WorkoutSettings } from '../bank/workouts';
import { createSalesBook } from '../bank/sales';
import { createProgramsState, defaultPartnerSettings, programsProblem, type PartnerSettings } from '../game/programs';
import { defaultLoanSaleSettings, defaultPolicies, type LoanSaleSettings } from '../game/decisions';
import { creditStateProblem, type CreditState } from '../credit/conditions';
import { createGuest, type Guest } from '../markets/guest';
import { countyNamed, type MarketModel } from '../markets/model';
import { createMarketState, marketFailures, marketStateProblem, type MarketState } from '../markets/state';
import type { RegionalModel } from '../regional/model';
import { createRegionalState, regionalStateProblem } from '../regional/state';
import { arraySections, CodecError, decodeTree, encodeTree, regroupBytes } from './codec';

/** Version of the state layout. Raise it with every change to `GameState`, and add a migration from the version before. */
export const SAVE_VERSION = 25;
const CONTAINER_VERSION = 2;
/** The first container version, whose arrays were compressed as they lay. Still opened. */
const PLAIN_CONTAINER = 1;
const MAGIC = [0x44, 0x4e, 0x53, 0x56]; // "DNSV"
const PREFIX = MAGIC.length + 1 + 4;
const ALIGN = 8;

export type SaveErrorCode = 'notASave' | 'newerVersion' | 'noMigration' | 'corrupt' | 'incompatible';

export class SaveError extends Error {
  constructor(
    readonly code: SaveErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SaveError';
  }
}

/** What a migration may draw on: the catalog the save is opened on, and the starting data when the engine has it. */
export interface MigrationContext {
  readonly catalog: Catalog;
  readonly assets: EngineAssets | null;
  /** The regional model, when the engine has regional data. */
  readonly regional: RegionalModel | null;
  /** The other banks' model, when the engine has their starting data. */
  readonly industry: IndustryModel | null;
  /** The county markets' model, when the engine has the banks and the market data. */
  readonly markets: MarketModel | null;
}

/** Rewrites a decoded state tree of one save version into the next. Keyed by the version it reads. */
export type Migrations = Readonly<Record<number, (tree: Record<string, unknown>, context: MigrationContext) => Record<string, unknown>>>;

/** Migrations of shipped versions. */
export const MIGRATIONS: Migrations = {
  // Version 2 added the founding record (county name, charter, business model) and the list of
  // products offered. Version 1 games offered every product and had no charter choice.
  1: (tree, { catalog }) => {
    const setup = tree.setup as Record<string, unknown>;
    const settings = tree.settings as { depositRates: unknown[]; loanPricingLevel: unknown[] };
    const decisions = tree.decisions as Record<string, unknown> | null;
    // Every product of its day, all of which a bank may still add from Lending.
    const loanOffered = settings.loanPricingLevel.map((_, i) => catalog.loanOfferable[i] ?? true);
    const depositOffered = settings.depositRates.map(() => true);
    // Keys in the order a version 2 game writes them, so a migrated game hashes like one played natively.
    const { orders, ...kept } = settings as typeof settings & { orders: unknown };
    return {
      ...tree,
      setup: { bankName: setup.bankName, homeState: setup.homeState, countyName: '', countyDeposits: setup.countyDeposits, charter: 'stateNonmember', charterNumber: 0, businessModel: null },
      settings: { ...kept, loanOffered, depositOffered, orders },
      decisions: decisions ? { ...decisions, loanOffered, depositOffered } : null,
    };
  },
  // Version 3 added the economy. A version 2 game was played with rates frozen at the starting
  // data's, so its economy starts from that same data in the month it is opened; where the engine
  // has no starting data its rates stay frozen.
  2: (tree, { catalog, assets }) => {
    const setup = tree.setup as Record<string, unknown>;
    return {
      ...tree,
      setup: { ...setup, volatility: catalog.config.newGame.defaultVolatility },
      macro: tree.macro ?? (assets ? createMacroState(catalog.macro, assets.macro, catalog.config.newGame.defaultVolatility) : null),
    };
  },
  // Version 4 added the regional economy. A version 3 game had none, so its counties start from
  // the regional data in the month it is opened, set against the national economy as it then
  // stands; where the engine has no regional data, or the game no economy, it stays without one.
  3: (tree, { catalog, regional }) => {
    const macro = (tree.macro ?? null) as MacroState | null;
    return { ...tree, regional: macro && regional ? createRegionalState(regional, catalog.macro, macro) : null };
  },
  // Version 5 added the other banks. A version 4 game was played without them, so they start as
  // their filings showed them for the starting date, in the month the game is opened, with floating
  // rates set against that month's market rates; where the engine has no data for them it stays
  // without them (owner decision, December 2026).
  // A save opened where there is no data for the banks comes out as version 5 without them: the next
  // migration must give the banks to any game that still has none, or that game would never get them.
  4: (tree, { industry }) => ({ ...tree, industry: industry ? createIndustryState(industry, tree.rates as MarketRates) : null }),
  // Version 6 added the county markets. They are laid out as the starting data shows them, which is
  // how the banks stand until something moves them. A game that came through version 5 where there
  // was no data for the banks is given them here.
  5: (tree, { industry, markets }) => {
    const banks = tree.industry ?? (industry ? createIndustryState(industry, tree.rates as MarketRates) : null);
    return { ...tree, industry: banks, markets: banks && industry && markets ? createMarketState(markets, industry, banks as IndustryState) : null };
  },
  // Version 7 gave the banks a month of their own: what each offers on deposits, its pace of
  // growth, and a year of results. Nothing had moved the banks or the markets before, so both
  // are laid out afresh from the starting data in the month the game is opened.
  6: (tree, { industry, markets }) => {
    const banks = industry ? createIndustryState(industry, tree.rates as MarketRates) : null;
    return { ...tree, industry: banks, markets: banks && industry && markets ? createMarketState(markets, industry, banks) : null };
  },
  // Version 8 cleared deposits among banks: a bank gained a premium on its rates that answers to
  // its need for funding (none yet), and the markets what customers take each bank to be paying
  // (what it offers, at the month the game is opened) and where that stands against the nation's.
  7: (tree, { industry, markets }) => {
    const banks = (tree.industry ?? null) as IndustryState | null;
    if (!banks || !industry) return tree;
    banks.depositPremium = new Float32Array(industry.count);
    const held = (tree.markets ?? null) as MarketState | null;
    if (held && markets) {
      const segments = markets.segments.length;
      held.perceivedRate = Float32Array.from(segmentRates(markets.segmentLines, segments, industry, banks, new Float64Array(industry.count * segments)));
      // Version 8 also kept where each bank's rate stood against the nation's; version 15 keeps what customers expect of the bank in its place.
      held.habitRate = Float32Array.from(segmentRates(markets.segmentLines, segments, industry, banks, new Float64Array(industry.count * segments), false));
    }
    return tree;
  },
  // Version 9 cleared loans among lenders: a bank gained a pricing posture (none yet) and the
  // spread its floating books paid over their index. The spread at the start is not kept, so it
  // is taken from each book's loans as they stand in the month the game is opened.
  8: (tree, { industry }) => {
    const banks = (tree.industry ?? null) as IndustryState | null;
    if (!banks || !industry) return tree;
    const B = industry.books.length;
    const perBook = banks.loans.tiers * banks.loans.buckets;
    banks.loanPosture = new Float32Array(industry.count);
    banks.bookSpread = new Float32Array(industry.count * B);
    for (let bp = 0; bp < industry.count * B; bp++) {
      if (!industry.books[bp % B]?.floating) continue;
      let held = 0;
      let weighted = 0;
      for (let i = bp * perBook, end = i + perBook; i < end; i++) {
        held += banks.loans.balance[i] as number;
        weighted += (banks.loans.balance[i] as number) * (banks.loans.spread[i] as number);
      }
      banks.bookSpread[bp] = held > 0 ? weighted / held : 0;
    }
    return tree;
  },
  // Version 10 put the player's bank into the county markets. A game from before knows its home
  // county by name: where the market data can find it, and the game has the markets, the bank
  // takes its place there with one branch and the deposits and loans it already has; elsewhere
  // it carries on as before, with a share of its home county's business.
  9: (tree, { catalog, industry, markets }) => {
    const setup = tree.setup as Record<string, unknown>;
    const homeCounty = markets ? countyNamed(markets, String(setup.countyName ?? ''), String(setup.homeState ?? '')) : -1;
    const held = (tree.markets ?? null) as MarketState | null;
    const banks = (tree.industry ?? null) as IndustryState | null;
    // Keys in the order a version 10 game writes them, so a migrated game hashes like one played natively.
    const { bankName, homeState, countyName, ...rest } = setup;
    const founded = (county: number | null) => ({ bankName, homeState, countyName, homeCounty: county, ...rest });
    if (!markets || !industry || !held || !banks || homeCounty < 0) return { ...tree, setup: founded(null), franchise: null };
    const guest = createGuest(homeCounty, markets.segments.length, markets.loanMarkets.length);
    guest.survey = surveyDepositRates(markets, industry, held, banks, guest.counties);
    // What the bank already holds is placed in its home county; the county's total takes it in.
    const game = tree as unknown as GameState;
    reconcileFranchise(catalog, buildFranchiseModel(catalog, markets), guest, game.bank.deposits, game.bank.loans, held);
    return { ...tree, setup: founded(homeCounty), franchise: guest };
  },
  // Version 11 keeps one set of cohorts for each loan book of an AI bank where there was one for
  // each credit tier: the tiers' cohorts of a book and age are added together, at the rate, spread
  // and remaining term their balances average to.
  10: (tree, { industry }) => {
    const banks = (tree.industry ?? null) as IndustryState | null;
    if (!banks || !industry || banks.loans.tiers === industry.cohortTiers || industry.cohortTiers !== 1) return tree;
    const { tiers: T, buckets: K, banks: n, products: B } = banks.loans;
    const one = createLoanGrid({ banks: n, products: B, tiers: 1, scheme: banks.loans.scheme, quantized: false });
    for (let bp = 0; bp < n * B; bp++) {
      for (let k = 0; k < K; k++) {
        let held = 0;
        let coupon = 0;
        let spread = 0;
        let term = 0;
        for (let t = 0; t < T; t++) {
          const i = (bp * T + t) * K + k;
          const balance = banks.loans.balance[i] as number;
          held += balance;
          coupon += balance * (banks.loans.coupon[i] as number);
          spread += balance * (banks.loans.spread[i] as number);
          term += balance * (banks.loans.remTerm[i] as number);
        }
        const to = bp * K + k;
        one.balance[to] = held;
        if (held > 0) {
          one.coupon[to] = coupon / held;
          one.spread[to] = spread / held;
          one.remTerm[to] = term / held;
        }
      }
    }
    banks.loans = one;
    return tree;
  },
  // Version 12 lets the bank open offices: none are queued or under way in an older game.
  11: (tree) => {
    const settings = { ...(tree.settings as object), offices: [] };
    const decisions = tree.decisions ? { ...(tree.decisions as object), offices: [] } : tree.decisions;
    const guest = (tree.franchise ?? null) as Omit<Guest, 'opening'> | null;
    if (!guest) return { ...tree, settings, decisions };
    const { counties, branches, loanOffices, ...rest } = guest;
    return { ...tree, settings, decisions, franchise: { counties, branches, loanOffices, opening: [], ...rest } };
  },
  // Version 13 has automated pricing answer to the bank's funding: the house band and moves, no product taken over, and pricing where the market is.
  12: (tree, { catalog }) => {
    const { fundingBand, loanPricingMoves } = catalog.config.player;
    const settings = { ...(tree.settings as object), fundingBand: { ...fundingBand }, loanPricingMoves: { ...loanPricingMoves }, takenOver: { deposits: catalog.deposits.map(() => false), loans: catalog.loans.map(() => false) } };
    return { ...tree, settings, automation: { ...NO_AUTOMATION } };
  },
  // Version 14 had a floating loan book follow only a share of its benchmark, and restated each
  // loan's spread over the share. Version 15 restates every spread from what the loan pays, so
  // there is nothing left for this step to do.
  13: (tree) => tree,
  // Version 15 carries every book as a floating part and a fixed part (industry/books.json), and
  // prices a bank's new loans off its own margin on the book. Each loan's spread is restated over
  // the share of its index that its book now follows, at today's rates, so that every loan pays
  // what it paid. The margin is not in an older game: it is what the book's newest loans pay over
  // the index and the fixed part's benchmark as they stand, or the whole book where it has none.
  // In the deposit markets, where a bank's rate stood against the nation's at the start gives way
  // to what customers expect of it: what it offers before anything added for its funding.
  // The bank's own loans gain the rate each cohort was made at (what they pay now: none of an older game's loans has had its rate set
  // again) and the month's balloons paid off (none).
  14: (tree, { catalog, industry, markets }) => {
    const own = (tree.bank as GameState['bank']).loans;
    if (own.grid.firstCoupon === undefined) {
      tree = { ...tree, bank: { ...(tree.bank as object), loans: { ...own, grid: withAfter(own.grid, 'fresh', 'firstCoupon', Float32Array.from(own.grid.coupon)), flows: { ...own.flows, matured: new Float64Array(catalog.loans.length) } } } };
    }
    const banks = (tree.industry ?? null) as IndustryState | null;
    if (!banks || !industry) return tree;
    const held = (tree.markets ?? null) as (MarketState & { rateStanding?: Float32Array }) | null;
    if (held && markets && held.rateStanding !== undefined) {
      const segments = markets.segments.length;
      const { rateStanding: _standing, habitRate: _habit, ...rest } = held;
      void _standing;
      void _habit;
      tree = { ...tree, markets: { ...rest, habitRate: Float32Array.from(segmentRates(markets.segmentLines, segments, industry, banks, new Float64Array(industry.count * segments), false)) } };
    }
    const rates = tree.rates as MarketRates;
    const B = industry.books.length;
    const { tiers: T, buckets: K, balance, coupon, spread } = banks.loans;
    // Banks laid out afresh by an earlier step of this opening already stand the new way. An older game shows itself
    // by a loan of a book with no floating part that pays a rate and carries no spread: one such loan tells for all.
    let older = false;
    for (let p = 0; p < B && !older; p++) {
      if (industry.books[p]?.floatingBenchmark !== null) continue;
      for (let b = 0; b < industry.count && !older; b++) {
        for (let i = (b * B + p) * T * K, end = i + T * K; i < end && !older; i++) older = (coupon[i] as number) > 0 && (spread[i] as number) === 0;
      }
    }
    if (!older) return tree;
    banks.bookSpread = new Float32Array(industry.count * B);
    industry.books.forEach((book: IndustryModel['books'][number], p) => {
      for (let b = 0; b < industry.count; b++) {
        const community = industry.banks[b]?.flags.communityBank === true;
        const index = bookIndex(book, rates, community);
        const bp = b * B + p;
        const paid = { newest: 0, newestHeld: 0, all: 0, allHeld: 0 };
        for (let t = 0; t < T; t++) {
          for (let k = 0; k < K; k++) {
            const i = (bp * T + t) * K + k;
            const held = balance[i] as number;
            // A cell that never held a loan has no rate to restate.
            spread[i] = (coupon[i] as number) === 0 ? 0 : (coupon[i] as number) - index;
            paid.all += held * (coupon[i] as number);
            paid.allHeld += held;
            if (k === 0) {
              paid.newest += held * (coupon[i] as number);
              paid.newestHeld += held;
            }
          }
        }
        if (!(paid.allHeld > 0)) continue;
        const pays = paid.newestHeld > 0 ? paid.newest / paid.newestHeld : paid.all / paid.allHeld;
        banks.bookSpread[bp] = pays - index - bookReference(book, rates, community);
      }
    });
    return tree;
  },
  // Version 16 defers loan fees and lets the bank add loan products. An older game took every fee as income when the loan was
  // made, so it has none left to earn; and it was adding no product.
  15: (tree) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    const none = settings.loanPricingLevel.map(() => -1);
    // A game that already carries them (laid out afresh on the way here) is left as it is.
    return {
      ...tree,
      bank: bank.loans.deferredFees === undefined ? { ...bank, loans: withAfter(bank.loans, 'accrued', 'deferredFees', new Float64Array(bank.loans.accrued.length)) } : bank,
      settings: settings.loanOpens === undefined ? withAfter(settings, 'loanOffered', 'loanOpens', [...none]) : settings,
      decisions: decisions && decisions.loanOpens === undefined ? withAfter(decisions, 'depositOffered', 'loanOpens', [...none]) : decisions,
    };
  },
  // Version 17 brings the credit model. An older game's loans were made on ordinary standards at the market's rate, as far as
  // anything recorded says, and their collateral is taken to be worth what it was when they were made; no factor has moved yet.
  16: (tree, { catalog, regional }) => {
    const bank = tree.bank as GameState['bank'];
    let { grid } = bank.loans;
    // A game that already carries them (laid out afresh on the way here) is left as it is.
    if (grid.value === undefined) {
      const held = Float32Array.from(grid.balance, (balance) => (balance !== 0 ? 1 : 0));
      grid = withAfter(grid, 'firstCoupon', 'value', held);
      grid = withAfter(grid, 'value', 'risk', new Float32Array(held.length));
      grid = withAfter(grid, 'risk', 'severity', held.slice());
    }
    const products = (tree.settings as GameState['settings']).loanPricingLevel.length;
    const areas = tree.regional && regional ? regional.areaCount : null;
    const held = tree.credit as CreditState | undefined;
    const credit: CreditState = {
      factor: held?.factor ?? catalog.credit.pdModels.map(() => 0),
      // A game given its counties on the way here has their factors yet to move.
      area: areas === null ? null : held?.area?.length === areas ? held.area : new Float32Array(areas),
      local: held?.local ?? new Array<number>(products).fill(0),
    };
    return withAfter({ ...tree, bank: { ...bank, loans: { ...bank.loans, grid } } }, 'franchise', 'credit', credit);
  },
  // Version 18 follows loans through delinquency and reckons the allowance on a forecast. An older game has no loan behind, has
  // lost nothing it kept a record of by vintage, and took its losses net: nothing is owed back on them. What each cohort was lent
  // is not known, and is taken as what it still owes.
  17: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    let { loans } = bank;
    // A game that already carries them (laid out afresh on the way here) is left as it is.
    if (loans.grid.late === undefined) {
      const cells = loans.grid.balance.length;
      let grid = withAfter(loans.grid, 'severity', 'late', new Float64Array(cells * LATE_SLOTS));
      grid = withAfter(grid, 'late', 'made', Float64Array.from(loans.grid.balance));
      grid = withAfter(grid, 'made', 'lost', new Float64Array(cells));
      loans = { ...loans, grid };
    }
    if (loans.recoveries === undefined) {
      const products = loans.allowance.length;
      const quarters = loans.grid.buckets - 1;
      const each = () => new Float64Array(products);
      // The allowance as it stood before the last month's provision and charge-offs, so that it rolls forward to what it is.
      const before = Float64Array.from(loans.allowance, (held, p) => held - (loans.provision[p] as number) + (loans.chargedOff[p] as number));
      loans = { ...loans, recovered: each(), liquidated: each(), curedInterest: each(), provisionUnfunded: each(), allowanceBegin: before, unfunded: each(), recoveries: new Float64Array(products * catalog.config.credit.recoveries.toMonth), vintages: new Float32Array(products * quarters * quarters) };
    }
    // The allowance's settings come last, as a game of today lays them out, whatever order the steps before this one restored the rest in.
    const last = <T extends { allowance?: GameState['settings']['allowance'] }>(value: T): T => {
      const { allowance, ...rest } = value;
      return { ...rest, allowance: allowance ?? defaultAllowanceSettings(catalog) } as T;
    };
    return { ...tree, bank: { ...bank, loans }, settings: last(settings), decisions: decisions ? last(decisions) : null };
  },
  // Version 19 brings the funnel: a pipeline of loans approved and not yet closed, a term sheet and tier limits. An older game
  // closed every loan the month it was approved, on every term's default, with no tier held back.
  18: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    let { loans } = bank;
    const products = loans.allowance.length;
    const rows = products * loans.grid.tiers;
    // The pipeline and the month's funnel come last in the loan book, as a game of today lays them out; a game that already carries them keeps its own.
    {
      const waiting = () => new Float64Array(rows * catalog.pipelineSlots);
      const { pipeline, applied, approved, booked, waitedOut, ...rest } = loans;
      loans = {
        ...rest,
        pipeline: pipeline ?? { volume: waiting(), coupon: waiting(), spread: waiting(), risk: waiting(), severity: waiting() },
        applied: applied ?? new Float64Array(rows),
        approved: approved ?? new Float64Array(rows),
        booked: booked ?? new Float64Array(rows),
        waitedOut: waitedOut ?? new Float64Array(products),
      };
    }
    // The term sheet and the tier limits come last, as a game of today lays them out.
    const last = <T extends { loanTerms?: readonly number[]; loanTierLimits?: readonly number[] }>(value: T): T => {
      const { loanTerms, loanTierLimits, ...rest } = value;
      return { ...rest, loanTerms: loanTerms ?? defaultLoanTerms(catalog, products), loanTierLimits: loanTierLimits ?? new Array<number>(rows).fill(1) } as unknown as T;
    };
    return { ...tree, bank: { ...bank, loans }, settings: last(settings), decisions: decisions ? last(decisions) : null };
  },
  // Version 20 carries commitments: each cohort of a line of credit keeps what share of its commitment is drawn. An older
  // game's lines are taken as drawn to their product's ordinary share; its construction loans were lent whole.
  19: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    // What is drawn of each commitment comes last in the grid, and the month's draws last in the loan book, as a game of today lays them out; a game that already carries them keeps its own.
    const { drawn, ...loans } = bank.loans;
    const { used, ...grid } = loans.grid;
    let share = used;
    if (share === undefined) {
      const { tiers, buckets, balance } = grid;
      share = new Float64Array(balance.length);
      const products = Math.min(catalog.credit.use.length, balance.length / (tiers * buckets));
      for (let p = 0; p < products; p++) {
        const use = catalog.credit.use[p] as number;
        if (use === 0) continue;
        for (let cell = p * tiers * buckets, end = cell + tiers * buckets; cell < end; cell++) if ((balance[cell] as number) !== 0) share[cell] = use;
      }
    }
    return { ...tree, bank: { ...bank, loans: { ...loans, grid: withAfter(grid, 'lost', 'used', share), drawn: drawn ?? new Float64Array(loans.allowance.length) } } };
  },
  // Version 21 puts the other banks on the credit model: each book keeps its mix of tiers, its loans by stage of delinquency, the
  // bank's own record and what its standards have done. An older game's banks start as a new game's do: at the tiers their
  // starting standards approve, with their records and stages set, the first month played, from what they reported at the start.
  20: (tree, { industry }) => {
    const banks = (tree.industry ?? null) as IndustryState | null;
    if (!banks || !industry) return tree;
    const { tierMix, late, record, peerRecord, risk, standards, appetite, startCycle, startStress, referenceLoss, bookChargeOffs, creditMonths, ...rest } = banks;
    const fresh = createIndustryState(industry, tree.rates as MarketRates);
    return {
      ...tree,
      industry: {
        ...rest,
        tierMix: tierMix ?? fresh.tierMix,
        late: late ?? fresh.late,
        record: record ?? fresh.record,
        peerRecord: peerRecord ?? fresh.peerRecord,
        risk: risk ?? fresh.risk,
        standards: standards ?? fresh.standards,
        appetite: appetite ?? fresh.appetite,
        startCycle: startCycle ?? fresh.startCycle,
        startStress: startStress ?? 0,
        referenceLoss: referenceLoss ?? fresh.referenceLoss,
        bookChargeOffs: bookChargeOffs ?? fresh.bookChargeOffs,
        creditMonths: creditMonths ?? 0,
      },
    };
  },
  // Version 22 keeps large loans one by one. An older game has none yet: every loan it holds is a loan of its cohort like any
  // other, and the loans it makes from here are kept one by one where they are large enough.
  21: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    const { material, ...loans } = bank.loans;
    const last = <T extends { material?: MaterialSettings; loanActions?: readonly LoanAction[] }>(value: T): T => {
      const { material: held, loanActions, ...rest } = value;
      return { ...rest, material: held ?? defaultMaterialSettings(catalog), loanActions: loanActions ?? [] } as unknown as T;
    };
    return { ...tree, bank: { ...bank, loans: { ...loans, material: material ?? createMaterialBook(loans.allowance.length) } }, settings: last(settings), decisions: decisions ? last(decisions) : null };
  },
  // Version 23 forecloses on real property and holds what it takes, and modifies loans (07 §8.3, §8.4). An older game holds no
  // property and has modified no loan of a cohort. What is left of its written-down loans on real property, which it was
  // collecting month by month, now waits for a foreclosure, the collateral reckoned to bring what the loans are carried at.
  22: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    const { workouts, ...loans } = bank.loans;
    const products = loans.allowance.length;
    const grid = loans.grid.modified ? loans.grid : withAfter(loans.grid, 'used', 'modified', new Float64Array(loans.grid.cells));
    const book = workouts ?? createWorkoutBook(products);
    if (!workouts) inForeclosure(catalog, grid, book.foreclosing);
    // The term sheet gained a term, after the ones it had: an older game's loans are appraised where the regulators require it.
    const terms = catalog.terms.length;
    const sheet = (list: readonly number[]): number[] => {
      const was = products > 0 ? list.length / products : terms;
      if (!Number.isInteger(was) || was >= terms) return [...list];
      const out = defaultLoanTerms(catalog, products);
      for (let p = 0; p < products; p++) for (let k = 0; k < was; k++) out[p * terms + k] = list[p * was + k] as number;
      return out;
    };
    const last = <T extends { loanTerms: readonly number[]; workouts?: WorkoutSettings; propertyActions?: readonly PropertyAction[] }>(value: T): T => {
      const { workouts: held, propertyActions, ...rest } = value;
      return { ...rest, loanTerms: sheet(value.loanTerms), workouts: held ?? defaultWorkoutSettings(catalog, products), propertyActions: propertyActions ?? [] } as unknown as T;
    };
    return { ...tree, bank: { ...bank, loans: { ...loans, grid, workouts: book } }, settings: last(settings), decisions: decisions ? last(decisions) : null };
  },
  // Version 24 sells loans, lends under guarantees and through partners, and buys parts of other banks' loans (07 §11, §13-§15).
  // An older game holds nothing for sale, has paid no partner, has applied for no approval and has been offered nothing. Each
  // loan it keeps one by one is the bank's own, with what it sold of it at closing as the part other banks hold.
  23: (tree, { catalog }) => {
    const bank = tree.bank as GameState['bank'];
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    const { sales, ...loans } = bank.loans;
    const products = loans.allowance.length;
    const material = {
      ...loans.material,
      loans: loans.material.loans.map((loan) => {
        const { share, lead, ...rest } = loan;
        return { ...rest, share: share ?? (loan.lent + loan.participated > 0 ? loan.lent / (loan.lent + loan.participated) : 1), lead: lead ?? '' };
      }),
    };
    const last = <T extends { loanSales?: LoanSaleSettings; poolSales?: unknown; applications?: unknown; partners?: PartnerSettings; partnerActions?: unknown; participationOrders?: unknown }>(value: T): T => {
      const { loanSales, poolSales, applications, partners, partnerActions, participationOrders, ...rest } = value;
      return { ...rest, loanSales: loanSales ?? defaultLoanSaleSettings(catalog, products), poolSales: poolSales ?? [], applications: applications ?? [], partners: partners ?? defaultPartnerSettings(catalog), partnerActions: partnerActions ?? [], participationOrders: participationOrders ?? [] } as unknown as T;
    };
    const { programs, ...rest } = tree as Record<string, unknown> & { programs?: GameState['programs'] };
    return { ...rest, bank: { ...bank, loans: { ...loans, material, sales: sales ?? createSalesBook(products) } }, settings: last(settings), decisions: decisions ? last(decisions) : null, programs: programs ?? createProgramsState(catalog) };
  },
  // Version 25 lets a policy or a department head run credit administration, the loans kept one by one, mortgage sales and the
  // allowance, and gives loan pricing a risk appetite and a floor on return (26 §2). An older game keeps these in the player's
  // own hands, as they were, until the player hands them over; its policies are the ones a bank opens with.
  24: (tree, { catalog }) => {
    const settings = tree.settings as GameState['settings'];
    const decisions = (tree.decisions ?? null) as GameState['decisions'];
    const automation = (tree.automation ?? NO_AUTOMATION) as GameState['automation'];
    const modesOf = (modes: GameState['settings']['modes']) => {
      const all = { ...modes } as Record<string, unknown>;
      for (const area of DECISION_AREAS) all[area] = (modes as Partial<typeof modes>)[area] ?? 'manual';
      return all as typeof modes;
    };
    const policies = defaultPolicies(catalog);
    const { lendingPolicy, workoutPolicy, materialPolicy, mortgagePolicy, allowancePolicy, ...held } = settings as typeof settings & Partial<typeof policies>;
    const { standards, tierSqueeze, floorMoves, mortgageTrigger, allowanceOverlay, standardsHeld, ...carried } = automation as typeof automation & Partial<typeof automation>;
    return {
      ...tree,
      settings: { ...held, modes: modesOf(settings.modes), lendingPolicy: lendingPolicy ?? policies.lendingPolicy, workoutPolicy: workoutPolicy ?? policies.workoutPolicy, materialPolicy: materialPolicy ?? policies.materialPolicy, mortgagePolicy: mortgagePolicy ?? policies.mortgagePolicy, allowancePolicy: allowancePolicy ?? policies.allowancePolicy },
      decisions: decisions ? (({ ruledLoanActions, ...rest }: typeof decisions & { ruledLoanActions?: number }) => ({ ...rest, modes: modesOf(decisions.modes), ruledLoanActions: ruledLoanActions ?? 0 }))(decisions) : null,
      automation: { ...carried, standards: standards ?? [], tierSqueeze: tierSqueeze ?? [], floorMoves: floorMoves ?? [], mortgageTrigger: mortgageTrigger ?? 0, allowanceOverlay: allowanceOverlay ?? 0, standardsHeld: standardsHeld ?? [] },
    };
  },
};

/** A copy of `value` with `key` added after `after`: keys in the order a game of today writes them, so a migrated game hashes like one played natively. */
function withAfter<T extends object>(value: T, after: string, key: string, added: unknown): T {
  const out: Record<string, unknown> = {};
  for (const [name, held] of Object.entries(value)) {
    if (name !== key) out[name] = held;
    if (name === after) out[key] = added;
  }
  return out as T;
}

/**
 * Fits a game saved on an older catalog to today's, where today's only adds to it: loan products
 * after the ones the save knows, and accounts anywhere in the chart. The ledger is laid out again
 * by account code, the loan book gains empty cohorts for the new products, and each new product
 * takes the settings of a product the bank does not offer. Any other difference cannot be opened.
 */
function fitCatalog(tree: Record<string, unknown>, saved: SaveHeader['catalog'], catalog: Catalog): Record<string, unknown> {
  const now = catalogSignature(catalog);
  if (same(saved.loans, now.loans) && same(saved.accounts, now.accounts)) return tree;
  if (saved.loans.length > now.loans.length || !saved.loans.every((id, i) => now.loans[i] === id)) throw new SaveError('incompatible', 'this save was made with a different set of loans');
  const moved = saved.accounts.map((code) => catalog.chart.leafByCode.get(code) ?? -1);
  if (moved.includes(-1)) throw new SaveError('incompatible', 'this save was made with a different set of accounts');
  const state = tree as unknown as GameState;
  const leaves = catalog.chart.leaves.length;
  const place = (old: Float64Array): Float64Array => {
    const out = new Float64Array(leaves);
    for (let i = 0; i < old.length; i++) out[moved[i] as number] = old[i] as number;
    return out;
  };
  const { ledger } = state.bank;
  const fitted = {
    ...ledger,
    balances: place(ledger.balances),
    journal: ledger.journal.map((entry) => ({ ...entry, lines: entry.lines.map((line) => ({ ...line, account: moved[line.account] as number })) })),
    periods: ledger.periods.map((period) => ({ ...period, closing: place(period.closing), activity: place(period.activity), equityMoves: period.equityMoves.map((move) => ({ ...move, account: moved[move.account] as number })) })),
  };
  // The loan book of today's catalog, with what the save holds at its head: a bank's cohorts lie product after product.
  const old = state.bank.loans;
  const fresh = createLoanBook(catalog);
  if (old.grid.tiers !== fresh.grid.tiers || old.grid.buckets !== fresh.grid.buckets) throw new SaveError('incompatible', 'this save was made with products of a different shape (loans.grid)');
  const fill = (into: Record<string, unknown>, from: Record<string, unknown>) => {
    for (const [key, target] of Object.entries(into)) {
      const held = from[key];
      if (ArrayBuffer.isView(target) && ArrayBuffer.isView(held)) (target as unknown as Float64Array).set((held as unknown as Float64Array).subarray(0, (target as unknown as Float64Array).length));
      else if (target !== null && typeof target === 'object' && !ArrayBuffer.isView(target) && held !== null && typeof held === 'object') fill(target as Record<string, unknown>, held as Record<string, unknown>);
    }
  };
  fill(fresh as unknown as Record<string, unknown>, old as unknown as Record<string, unknown>);
  // The loans kept one by one are not arrays by product: they come across as they are, with the two that are.
  fresh.material = { ...old.material, pending: fresh.material.pending, forming: fresh.material.forming };
  // So do the properties held one by one, with the figures of the month's news.
  fresh.workouts = { ...fresh.workouts, properties: old.workouts.properties, nextId: old.workouts.nextId, news: old.workouts.news };
  const n = now.loans.length;
  const grown = <T>(list: readonly T[], with_: T): T[] => [...list, ...new Array<T>(Math.max(0, n - list.length)).fill(with_)];
  const { tiers } = catalog.config;
  const standard = defaultWorkoutSettings(catalog, n);
  const lists = <T extends { loanPricingLevel: readonly number[]; loanStandardsLevel: readonly number[]; loanOffered: readonly boolean[]; loanOpens: readonly number[]; loanTerms: readonly number[]; loanTierLimits: readonly number[]; workouts: WorkoutSettings; loanSales: LoanSaleSettings }>(value: T): T => ({
    ...value,
    loanPricingLevel: grown(value.loanPricingLevel, tiers.defaultPricingLevel),
    loanStandardsLevel: grown(value.loanStandardsLevel, tiers.defaultStandardsLevel),
    loanOffered: grown(value.loanOffered, false),
    loanOpens: grown(value.loanOpens, -1),
    // A new product takes every term at its default and holds no tier back.
    loanTerms: [...value.loanTerms, ...defaultLoanTerms(catalog, n).slice(value.loanTerms.length)],
    loanTierLimits: [...value.loanTierLimits, ...new Array<number>(Math.max(0, n * catalog.tiers - value.loanTierLimits.length)).fill(1)],
    // A new product is on no program, and what is taken on its loans is disposed of in the ordinary way.
    workouts: { program: [...value.workouts.program, ...standard.program.slice(value.workouts.program.length)], disposition: [...value.workouts.disposition, ...standard.disposition.slice(value.workouts.disposition.length)] },
    // None of a new product's loans is made for sale.
    loanSales: { mortgageShare: grown(value.loanSales.mortgageShare, 0) },
  });
  const settings = lists(state.settings);
  return {
    ...tree,
    bank: { ...state.bank, ledger: fitted, loans: fresh },
    settings: { ...settings, takenOver: { ...settings.takenOver, loans: grown(settings.takenOver.loans, false) } },
    decisions: state.decisions ? lists(state.decisions) : null,
    credit: { ...state.credit, local: grown(state.credit.local, 0) },
  };
}

const text = new TextEncoder();
const fromText = new TextDecoder('utf-8', { fatal: true });

function catalogSignature(catalog: Catalog): SaveHeader['catalog'] {
  return {
    loans: catalog.loans.map((p) => p.id),
    deposits: catalog.deposits.map((p) => p.id),
    securities: catalog.securities.map((c) => c.id),
    accounts: catalog.chart.leaves.map((a) => a.code),
    macro: [...catalog.macro.layout.names],
  };
}

/** A body laid out from its two parts; `binary` as the arrays lie, or regrouped for the file. */
function layOut(json: string, binary: Uint8Array): Uint8Array {
  const jsonBytes = text.encode(json);
  const binaryStart = Math.ceil((4 + jsonBytes.length) / ALIGN) * ALIGN;
  const body = new Uint8Array(binaryStart + binary.length);
  new DataView(body.buffer).setUint32(0, jsonBytes.length, true);
  body.set(jsonBytes, 4);
  body.set(binary, binaryStart);
  return body;
}

/** The uncompressed body of a save: what the state hash covers. */
function bodyOf(tree: unknown): Uint8Array {
  const { json, binary } = encodeTree(tree);
  return layOut(json, binary);
}

/** Sixteen hex digits that differ whenever two game states differ in any value. */
export function stateHash(state: GameState): string {
  return fingerprint(bodyOf(state));
}

/**
 * Assembles a save file from a header and a state tree. `encodeSave` is the normal way in; this
 * exists for migration tests, which may also ask for the first container.
 */
export function packSave(header: Omit<SaveHeader, 'stateHash'>, tree: unknown, container: number = CONTAINER_VERSION): Uint8Array {
  const { json, binary } = encodeTree(tree);
  const headerBytes = text.encode(JSON.stringify({ ...header, stateHash: fingerprint(layOut(json, binary)) } satisfies SaveHeader));
  const compressed = zlibSync(container === PLAIN_CONTAINER ? layOut(json, binary) : layOut(json, regroupBytes(binary, arraySections(json), false)), { level: 3 });
  const out = new Uint8Array(PREFIX + headerBytes.length + compressed.length);
  out.set(MAGIC, 0);
  out[MAGIC.length] = container;
  new DataView(out.buffer).setUint32(MAGIC.length + 1, headerBytes.length, true);
  out.set(headerBytes, PREFIX);
  out.set(compressed, PREFIX + headerBytes.length);
  return out;
}

/** `savedAt` is the host's timestamp for the save list; the engine has no clock of its own. */
export function encodeSave(catalog: Catalog, state: GameState, savedAt: string | null = null): Uint8Array {
  return packSave(
    {
      format: SAVE_FORMAT,
      saveVersion: SAVE_VERSION,
      bankName: state.setup.bankName,
      seed: state.meta.seed,
      monthIndex: state.meta.monthIndex,
      status: state.status,
      savedAt,
      catalog: catalogSignature(catalog),
    },
    state,
  );
}

function split(bytes: Uint8Array): { header: SaveHeader; compressed: Uint8Array; container: number } {
  if (bytes.length < PREFIX || MAGIC.some((b, i) => bytes[i] !== b)) throw new SaveError('notASave', 'this is not a De Novo save file');
  const container = bytes[MAGIC.length] as number;
  if (container !== CONTAINER_VERSION && container !== PLAIN_CONTAINER) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(MAGIC.length + 1, true);
  if (PREFIX + headerLength > bytes.length) throw new SaveError('corrupt', 'the save file is cut short');
  let raw: unknown;
  try {
    raw = JSON.parse(fromText.decode(bytes.subarray(PREFIX, PREFIX + headerLength)));
  } catch {
    throw new SaveError('corrupt', 'the save header cannot be read');
  }
  const parsed = saveHeaderSchema.safeParse(raw);
  if (!parsed.success) throw new SaveError('corrupt', 'the save header is not valid');
  return { header: parsed.data, compressed: bytes.subarray(PREFIX + headerLength), container };
}

/** Reads the header alone, for listing saves. */
export function readSaveHeader(bytes: Uint8Array): SaveHeader {
  return split(bytes).header;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * The first place a saved book is laid out differently from one built on today's catalog, or
 * null when they match: every array of figures must have the same type and length, and every
 * list that describes a layout (ladder lengths) the same values.
 */
const RECORDS: readonly string[] = ['loans.material.loans', 'loans.workouts.properties'];
function layoutMismatch(saved: unknown, fresh: unknown, path: string): string | null {
  if (ArrayBuffer.isView(fresh)) {
    const length = (view: unknown) => (view as { length: number }).length;
    return ArrayBuffer.isView(saved) && saved.constructor === fresh.constructor && length(saved) === length(fresh) ? null : path;
  }
  if (Array.isArray(fresh)) {
    // The loans kept one by one, and the properties, are lists of records, as long as the bank has made them: no layout to compare.
    if (RECORDS.includes(path)) return Array.isArray(saved) ? null : path;
    if (!Array.isArray(saved) || saved.length !== fresh.length) return path;
    return fresh.every((value, i) => typeof value !== 'number' || value === saved[i]) ? null : path;
  }
  if (fresh !== null && typeof fresh === 'object') {
    if (saved === null || typeof saved !== 'object') return path;
    for (const key of Object.keys(fresh)) {
      const found = layoutMismatch((saved as Record<string, unknown>)[key], (fresh as Record<string, unknown>)[key], `${path}.${key}`);
      if (found) return found;
    }
  }
  return null;
}

/**
 * What a save's product ids cannot show: a product whose term, a security whose longest maturity,
 * or a tier or vintage count that has changed since the save was written, and a state whose own
 * parts disagree. Returns what is wrong, or null.
 */
function stateProblem(catalog: Catalog, header: SaveHeader, state: GameState, regional: RegionalModel | null, industry: IndustryModel | null, markets: MarketModel | null): { code: SaveErrorCode; message: string } | null {
  const fresh = createPlayerBank(catalog, state.bank.name);
  const moved = layoutMismatch(state.bank.loans, fresh.loans, 'loans') ?? layoutMismatch(state.bank.deposits, fresh.deposits, 'deposits') ?? layoutMismatch(state.bank.securities, fresh.securities, 'securities');
  if (moved) return { code: 'incompatible', message: `this save was made with products of a different shape (${moved})` };
  const { macro } = state;
  if (macro) {
    const { layout } = catalog.macro;
    const whole = macro.values.length === layout.count && macro.history.length % layout.count === 0 && macro.historyRows * layout.count <= macro.history.length && macro.curveResidual.length === layout.tenors.length && macro.observedFrom.length === layout.count && macro.outlook.path.length === macro.outlook.pathMonths * layout.count && macro.outlook.errors.length === catalog.macro.outlook.series.length;
    if (!whole) return { code: 'incompatible', message: 'this save was made with a different set of economic series' };
  }
  if (state.regional) {
    if (!macro) return { code: 'corrupt', message: 'the save has a regional economy and no national one' };
    if (!regional) return { code: 'incompatible', message: 'this save has a regional economy, and the game was started here without regional data' };
    const wrong = regionalStateProblem(regional, state.regional);
    if (wrong) return { code: 'incompatible', message: wrong };
  }
  if (!state.credit || !Array.isArray(state.credit.factor) || !Array.isArray(state.credit.local)) return { code: 'corrupt', message: 'the save does not hold the credit factors' };
  if (!state.programs || typeof state.programs !== 'object') return { code: 'corrupt', message: 'the save does not hold the bank’s approvals and partners' };
  const programsWrong = programsProblem(catalog, state.programs);
  if (programsWrong) return { code: 'incompatible', message: `this save was made with different programs: ${programsWrong}` };
  if (!Array.isArray(state.settings.loanSales?.mortgageShare) || state.settings.loanSales.mortgageShare.length !== catalog.loans.length) return { code: 'corrupt', message: 'the save does not say which loans the bank makes for sale' };
  const creditWrong = creditStateProblem(catalog.credit, state.credit, state.regional && regional ? regional.areaCount : null);
  if (creditWrong) return { code: 'incompatible', message: `this save was made with a different credit model: ${creditWrong}` };
  if (state.industry) {
    if (!industry) return { code: 'incompatible', message: 'this save has other banks in it, and the game was started here without their data' };
    const wrong = industryStateProblem(industry, state.industry);
    if (wrong) return { code: 'incompatible', message: wrong };
    const untied = industryFailures(industry, state.industry, 1);
    if (untied.length > 0) return { code: 'corrupt', message: `the save does not tie out: ${untied[0]}` };
  }
  if (state.markets) {
    if (!state.industry || !industry) return { code: 'corrupt', message: 'the save has county markets and no banks to hold them' };
    if (!markets) return { code: 'incompatible', message: 'this save has county markets in it, and the game was started here without their data' };
    const wrong = marketStateProblem(markets, industry, state.markets);
    if (wrong) return { code: 'incompatible', message: wrong };
    const untied = marketFailures(markets, industry, state.markets, state.industry, 1, state.franchise);
    if (untied.length > 0) return { code: 'corrupt', message: `the save does not tie out: ${untied[0]}` };
  }
  if (state.franchise) {
    if (!markets) return { code: 'incompatible', message: 'this save has the bank in the county markets, and the game was started here without their data' };
    const S = markets.segments.length;
    const M = markets.loanMarkets.length;
    const guest = state.franchise;
    const k = Array.isArray(guest.counties) ? guest.counties.length : -1;
    const whole = k > 0 && guest.counties.every((county, i) => Number.isInteger(county) && county >= 0 && county < markets.counties && (i === 0 || county > (guest.counties[i - 1] as number)));
    const sized = whole && [guest.branches, guest.loanOffices].every((list) => Array.isArray(list) && list.length === k) && [guest.deposits, guest.depositLost, guest.depositGained].every((list) => Array.isArray(list) && list.length === k * S) && [guest.loans, guest.lending].every((list) => Array.isArray(list) && list.length === k * M) && Array.isArray(guest.perceivedRate) && guest.perceivedRate.length === S && typeof guest.survey === 'object' && guest.survey !== null && [guest.depositMarket, guest.loanMarket].every(Array.isArray);
    if (!sized) return { code: 'incompatible', message: 'this save was made with a different set of markets' };
    const kinds: readonly string[] = OFFICE_KINDS;
    const planned = (office: { county?: unknown; kind?: unknown }) => Number.isInteger(office?.county) && (office.county as number) >= 0 && (office.county as number) < markets.counties && kinds.includes(office.kind as string);
    if (!Array.isArray(guest.opening) || !guest.opening.every((office) => planned(office) && Number.isInteger(office.started) && Number.isInteger(office.opens) && guest.counties.includes(office.county))) return { code: 'corrupt', message: 'the save does not say which offices the bank is opening' };
    if (!Array.isArray(state.settings.offices) || !state.settings.offices.every(planned)) return { code: 'corrupt', message: 'the save does not say which offices the bank means to open' };
  }
  const band = state.settings.fundingBand;
  const moves = state.settings.loanPricingMoves;
  const automated = state.automation;
  if (!band || !(band.low < band.high) || !moves || !Number.isInteger(moves.down) || !Number.isInteger(moves.up) || !automated || !Number.isFinite(automated.depositPremium) || !Number.isFinite(automated.loanPosture)) return { code: 'corrupt', message: 'the save does not say how the bank prices by policy' };
  const lists: readonly (readonly [readonly unknown[] | undefined, number])[] = [
    [state.settings.takenOver?.deposits, catalog.deposits.length],
    [state.settings.takenOver?.loans, catalog.loans.length],
    [state.settings.depositRates, catalog.deposits.length],
    [state.settings.depositOffered, catalog.deposits.length],
    [state.settings.loanPricingLevel, catalog.loans.length],
    [state.settings.loanStandardsLevel, catalog.loans.length],
    [state.settings.loanOffered, catalog.loans.length],
    [state.decisions?.depositRates ?? state.settings.depositRates, catalog.deposits.length],
    [state.decisions?.loanPricingLevel ?? state.settings.loanPricingLevel, catalog.loans.length],
  ];
  if (lists.some(([list, length]) => !Array.isArray(list) || list.length !== length)) return { code: 'corrupt', message: 'the save does not hold a setting for every product' };
  if (state.meta.monthIndex !== header.monthIndex || state.meta.seed !== header.seed) return { code: 'corrupt', message: 'the save header does not describe the game inside it' };
  // One period for opening and one for each month played.
  if (state.bank.ledger.periods.length !== state.meta.monthIndex + 1) return { code: 'corrupt', message: 'the ledger and the calendar of the save disagree' };
  return null;
}

export function decodeSave(catalog: Catalog, bytes: Uint8Array, migrations: Migrations = MIGRATIONS, assets: EngineAssets | null = null, regional: RegionalModel | null = null, industry: IndustryModel | null = null, markets: MarketModel | null = null): GameState {
  const { header, compressed, container } = split(bytes);
  if (header.saveVersion > SAVE_VERSION) throw new SaveError('newerVersion', 'this save was written by a newer version of the game');
  let wire: Uint8Array;
  try {
    wire = unzlibSync(compressed);
  } catch {
    throw new SaveError('corrupt', 'the save file is damaged');
  }
  let tree: Record<string, unknown>;
  try {
    if (wire.length < 4) throw new CodecError('the save is cut short');
    const jsonLength = new DataView(wire.buffer, wire.byteOffset, wire.byteLength).getUint32(0, true);
    const binaryStart = Math.ceil((4 + jsonLength) / ALIGN) * ALIGN;
    if (binaryStart > wire.length) throw new CodecError('the save is cut short');
    const json = fromText.decode(wire.subarray(4, 4 + jsonLength));
    const binary = container === PLAIN_CONTAINER ? wire.subarray(binaryStart) : regroupBytes(wire.subarray(binaryStart), arraySections(json), true);
    // The hash is of the body as the arrays lie, whichever way the file packed them.
    if (fingerprint(container === PLAIN_CONTAINER ? wire : layOut(json, binary)) !== header.stateHash) throw new SaveError('corrupt', 'the save file is damaged');
    tree = decodeTree(json, binary) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof CodecError || error instanceof TypeError || error instanceof RangeError) throw new SaveError('corrupt', 'the save file is damaged');
    throw error;
  }
  for (let version = header.saveVersion; version < SAVE_VERSION; version++) {
    const migrate = migrations[version];
    if (!migrate) throw new SaveError('noMigration', `saves of version ${version} can no longer be opened`);
    tree = migrate(tree, { catalog, assets, regional, industry, markets });
  }
  const now = catalogSignature(catalog);
  for (const key of ['deposits', 'securities'] as const) {
    if (!same(header.catalog[key], now[key])) throw new SaveError('incompatible', `this save was made with a different set of ${key}`);
  }
  // A catalog that has only gained loan products and accounts since the save was written is fitted to; any other difference is refused.
  try {
    tree = fitCatalog(tree, header.catalog, catalog);
  } catch (error) {
    if (error instanceof SaveError) throw error;
    throw new SaveError('corrupt', 'the save does not hold a complete game');
  }
  // Saves from before the economy list no series; they gain today's when they are migrated.
  if (header.catalog.macro && !same(header.catalog.macro, now.macro ?? [])) throw new SaveError('incompatible', 'this save was made with a different set of economic series');
  const state = tree as unknown as GameState;
  // The books must be laid out as today's catalog lays them out, and tie exactly as they did when the save was written.
  let failures: string[];
  let problem: ReturnType<typeof stateProblem>;
  try {
    problem = stateProblem(catalog, header, state, regional, industry, markets);
    failures = problem ? [] : checkBank(catalog, state.bank);
  } catch {
    throw new SaveError('corrupt', 'the save does not hold a complete game');
  }
  if (problem) throw new SaveError(problem.code, problem.message);
  if (failures.length > 0) throw new SaveError('corrupt', `the save does not tie out: ${failures[0]}`);
  return state;
}
