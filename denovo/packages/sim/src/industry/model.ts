/**
 * The industry's fixed parts (14_ai_banks_and_competition.md §2): every bank as its filings
 * showed it at the start, read from `institutions/seeds.*` and joined to the engine's config.
 * Built once per engine; never part of a save. What changes during play is in `state.ts`.
 */
import type { BenchmarkId, CreditConfig, DepositBehaviorConfig, IndustryConfig, LoanProduct, MacroModelConfig, TiersConfig } from '@denovo/config';
import type { BankSeedsMeta, BanksFile, ColumnArray, ColumnTable } from '@denovo/data-schema';
import { pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { buildCreditModel, seasoningAges, type CreditModel } from '../credit/model';

/** What the banks' credit model is built from: the credit config, the loan catalog its books name products of, and the economy's property types. */
export interface IndustryCreditParts {
  readonly config: CreditConfig;
  readonly loans: readonly LoanProduct[];
  readonly propertyTypes: readonly string[];
}

/** The parts of an engine's config the banks' credit model is built from. */
export function industryCreditParts(config: { readonly credit: CreditConfig; readonly loanProducts: readonly LoanProduct[]; readonly macro: MacroModelConfig }): IndustryCreditParts {
  return { config: config.credit, loans: config.loanProducts, propertyTypes: config.macro.commercialRealEstate.types.map((type) => type.id) };
}

/** The banks a game starts with: `institutions/banks.json`, and `institutions/seeds.json` with its decoded table. */
export interface IndustryAssets {
  readonly banks: BanksFile;
  readonly seeds: { readonly meta: BankSeedsMeta; readonly table: ColumnTable };
}

const QUARTERS_PER_YEAR = 4;
export const TIER_SETS = ['consumer', 'commercial'] as const;
export type TierSet = (typeof TIER_SETS)[number];

/** The balance sheet every bank carries, line by line, as `institutions/seeds.json` lists it. */
export interface SheetLayout {
  readonly count: number;
  readonly columns: readonly string[];
  readonly labels: readonly string[];
  readonly groups: readonly string[];
  /** +1 for an asset, −1 for a contra-asset, a liability or equity: a sheet ties when Σ sign × line is zero. */
  readonly sign: Float64Array;
  /** +1 for an asset, −1 for a contra-asset, 0 otherwise: Σ gives total assets. */
  readonly assetSign: Float64Array;
  readonly cash: number;
  readonly allowance: number;
  readonly retainedEarnings: number;
  readonly plugBorrowing: number;
  readonly borrowings: readonly number[];
  readonly debtSecurities: readonly number[];
  readonly otherEarningAssets: readonly number[];
  readonly equity: readonly number[];
  /** Deposit lines, in the order of the config. */
  readonly deposits: readonly { readonly line: number; readonly type: IndustryConfig['lines']['deposits'][number]['type'] }[];
}

/** One loan book of the seeds, with how the engine carries it. */
export interface BookModel {
  readonly id: string;
  readonly label: string;
  /** Position of the book's balance in the sheet. */
  readonly line: number;
  readonly tierSet: number;
  readonly termMonths: number;
  /** True when part of the book follows an index month by month at some bank. */
  readonly floating: boolean;
  /** The index that part follows; null for a book with no such part. */
  readonly floatingBenchmark: BenchmarkId | null;
  /** The share of the book that follows it, 0 to 1, at a large bank and at a community bank. */
  readonly floatingShare: number;
  readonly communityFloatingShare: number;
  /** What the rest of the book is priced off when a loan is made or its rate set again; null where the rest keeps the yield it started with. */
  readonly fixedBenchmark: BenchmarkId | null;
  /** Months of a loan's life after which the fixed part's rate is set again, and every so many after; 0 for never. */
  readonly resetMonths: number;
  /** The share of the fixed part that resets. */
  readonly resetShare: number;
  /** The seasoning bucket whose loans reset as they leave it; -1 for a book that does not reset. */
  readonly resetBucket: number;
  /** Share of the balance that leaves in a year, as the seeds dated the book's loans with. */
  readonly runoff: number;
  /** By bank: what the bank earned on the book over its latest year, decimal a year. Books of one income line share one figure. */
  readonly yield: ColumnArray;
  /** By bank: how far the yield of its latest quarters stands from that; null where the seeds do not say. */
  readonly yieldDrift: ColumnArray | null;
  /** By bank: net charge-offs a year over the balance, and the shares past due and on nonaccrual at the start. */
  readonly chargeOff: ColumnArray;
  readonly pastDue30: ColumnArray;
  readonly pastDue90: ColumnArray;
  readonly nonaccrual: ColumnArray;
  /** By seasoning bucket, by bank: share of the starting balance. */
  readonly seasoning: readonly ColumnArray[];
}

/** The share of a book that leaves in a month beyond scheduled payments: the book's yearly turnover, less a straight-line payment. */
export function monthlyPrepayment(book: Pick<BookModel, 'runoff' | 'termMonths'>): number {
  return Math.max(0, 1 - pow(1 - Math.min(0.999, book.runoff), 1 / MONTHS_PER_YEAR) - 1 / book.termMonths);
}

export interface IndustryModel {
  readonly config: IndustryConfig;
  readonly count: number;
  readonly asOf: string;
  /** Identity of each bank: fictional name, holding company, head office, charter. */
  readonly banks: BanksFile['banks'];
  /** 1 for a bank seeded from its own call report; 0 for an insured branch of a foreign bank, seeded from its deposits. */
  readonly filed: ColumnArray;
  readonly peerGroup: ColumnArray;
  readonly peerGroups: BankSeedsMeta['peerGroups'];
  /** 1 for a bank whose yearly income rests on a full year of filings. */
  readonly established: Uint8Array;
  readonly sheet: SheetLayout;
  readonly books: readonly BookModel[];
  /** The credit model the books lose by (07 §7): one product for each book, the one its entry names, over the seasoning buckets. */
  readonly credit: CreditModel;
  /** The credit tiers and what each standards level approves of them. */
  readonly tierSets: TiersConfig;
  readonly tiers: number;
  /** Sets of cohorts kept for each loan book: one, with the tiers as shares of the book, or one for each tier. */
  readonly cohortTiers: number;
  /** Months a loan spends in each seasoning bucket; one open-ended bucket follows. */
  readonly seasoningWidths: readonly number[];
  readonly buckets: number;
  /** Average age in months of the loans in each bucket at the start. */
  readonly bucketAge: readonly number[];
  /** Share of each bank's lending in each credit tier: bank × tier set × tier. */
  readonly tierShare: Float64Array;
  /** Rate each tier pays over or under the book's average for the bank: bank × tier set × tier. */
  readonly tierRateAdd: Float64Array;
  /** Yield on debt securities at the start, by bank. */
  readonly securitiesYield: Float64Array;
  /** Share of debt securities in each repricing bucket of the seeds, by bucket, by bank. */
  readonly securitiesBuckets: readonly ColumnArray[];
  /** Rate paid on each deposit line at the start: bank × deposit line. */
  readonly depositRate: Float64Array;
  /** How far each deposit line's rate follows the policy rate up and down: bank × deposit line. */
  readonly betaRising: Float64Array;
  readonly betaFalling: Float64Array;
  /**
   * What each bank's filings say of its deposits beyond their lines, by bank: as shares of its
   * domestic deposits, what is over the insurance limit and what came through brokers, a
   * reciprocal network or a listing service or is held by states and municipalities; and the
   * average balance of one of its accounts, dollars (0 where the filing has no count).
   */
  /**
   * Money moving between a bank's deposit lines as rates move (08 §3.4), as the player's own
   * does: for each shift, the lines it leaves, the lines of each kind it goes to with the kind's
   * share, and the share of balances that moves for each point of the policy rate. Empty where
   * the model was built without the setting.
   */
  readonly shifts: readonly { readonly from: readonly number[]; readonly to: readonly { readonly lines: readonly number[]; readonly share: number }[]; readonly perPoint: number }[];
  readonly shiftPace: { readonly adjustmentMonths: number; readonly reverseSpeed: number };
  readonly depositFacts: { readonly uninsured: Float64Array; readonly brokered: Float64Array; readonly reciprocal: Float64Array; readonly listing: Float64Array; readonly publicFunds: Float64Array; readonly averageAccount: Float64Array };
  /**
   * By bank, as its filings had them (09 §3): what its debt securities were worth over (below zero:
   * under) their cost, dollars, held within half their cost; and the share of them held to
   * maturity, whose marks are in no account.
   */
  readonly securitiesFacts: { readonly unrealizedGain: Float64Array; readonly heldToMaturityShare: Float64Array };
  /**
   * What each bank's filings show it earning and spending, carried forward as rates, by bank: a
   * bank without a full year of filings takes the median of its peer group.
   */
  readonly rates: {
    /** Interest on cash and balances over cash, a year. */
    readonly cash: Float64Array;
    /** Interest on the other earning assets over those assets. */
    readonly otherAssets: Float64Array;
    /** Interest on borrowed money over borrowed money; NaN-free: a bank that borrows nothing takes its peers' rate. */
    readonly borrowings: Float64Array;
    /** Noninterest income and noninterest expense over average assets. */
    readonly noninterestIncome: Float64Array;
    readonly noninterestExpense: Float64Array;
    /** Income tax over income before tax. */
    readonly tax: Float64Array;
  };
  /** Cash over assets at the start, by bank: what the bank keeps cash at. */
  readonly cashShare: Float64Array;
  /** By bank: its advertising and marketing a year over its assets as filed (capped where it did not itemise them): where its budget starts (11 §5). Kept at the state's precision, so that a budget that has not moved is what it filed to the bit. */
  readonly marketingRate: Float32Array;
  /** By bank: 1 where it itemised its marketing, 0 where the seeds anchored it at its peers' median: the peer markers read the first alone. */
  readonly marketingOwn: Uint8Array;
  /** Loans over deposits at the start, by bank: what the bank's need for funding is measured from. Zero for a bank with no deposits. */
  readonly loansToDeposits: Float64Array;
  /** The seeds themselves, for whatever else a module reads by column name. */
  readonly seeds: ColumnTable;
  column(name: string): ColumnArray;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** The seasoning bucket that ends at the age a book's loans reset at, or -1 for a book that does not reset. */
function resetBucketOf(book: string, resetMonths: number | undefined, widths: readonly number[]): number {
  if (resetMonths === undefined) return -1;
  let age = 0;
  for (let k = 0; k < widths.length; k++) {
    age += widths[k] as number;
    if (age === resetMonths) return k;
  }
  throw new RangeError(`industry/books.json: ${book} resets at ${resetMonths} months, which is not where a seasoning bucket of credit/cohorts.json ends`);
}

/** Approval rate by tier at a credit standards level between two whole levels. */
function approvalAt(tiers: TiersConfig, level: number): number[] {
  const held = Math.min(tiers.standards.length, Math.max(1, level));
  const low = Math.floor(held);
  const high = Math.min(tiers.standards.length, low + 1);
  const weight = held - low;
  const a = tiers.standards[low - 1]?.approval ?? [];
  const b = tiers.standards[high - 1]?.approval ?? a;
  return a.map((rate, t) => rate + ((b[t] ?? rate) - rate) * weight);
}

export function buildIndustryModel(config: IndustryConfig, tiers: TiersConfig, seasoningWidths: readonly number[], assets: IndustryAssets, creditParts: IndustryCreditParts, mergeTiers = true, mixShift?: DepositBehaviorConfig['mixShift']): IndustryModel {
  const { meta, table } = assets.seeds;
  const n = meta.count;
  if (table.count !== n) throw new RangeError(`institutions/seeds.bin has ${table.count} banks, described as ${n}`);
  if (assets.banks.banks.length !== n) throw new RangeError(`institutions/banks.json lists ${assets.banks.banks.length} banks and the seeds ${n}`);
  if (meta.seasoningBuckets.length !== seasoningWidths.length + 1) throw new RangeError(`the seeds date loans in ${meta.seasoningBuckets.length} buckets and credit/cohorts.json has ${seasoningWidths.length + 1}`);
  const column = (name: string): ColumnArray => {
    const values = table.columns[name];
    if (!values) throw new RangeError(`institutions/seeds.bin has no column ${name}`);
    return values;
  };

  // ---- The balance sheet ----
  const columns = meta.balanceSheet.map((line) => line.column);
  const lineOf = (name: string, what: string): number => {
    const at = columns.indexOf(name);
    if (at < 0) throw new RangeError(`industry/books.json names ${name} as ${what}, which is not a balance sheet line of the seeds`);
    return at;
  };
  for (const name of columns) column(name);
  const sheet: SheetLayout = {
    count: columns.length,
    columns,
    labels: meta.balanceSheet.map((line) => line.label),
    groups: meta.balanceSheet.map((line) => line.group),
    sign: Float64Array.from(meta.balanceSheet, (line) => (line.side === 'asset' ? 1 : -1)),
    assetSign: Float64Array.from(meta.balanceSheet, (line) => (line.side === 'asset' ? 1 : line.side === 'contraAsset' ? -1 : 0)),
    cash: lineOf(config.lines.cash, 'cash'),
    allowance: lineOf(config.lines.allowance, 'the allowance'),
    retainedEarnings: lineOf(config.lines.retainedEarnings, 'retained earnings'),
    plugBorrowing: lineOf(config.lines.plugBorrowing, 'the borrowing line'),
    borrowings: config.lines.borrowings.map((name) => lineOf(name, 'borrowed money')),
    debtSecurities: config.lines.debtSecurities.map((name) => lineOf(name, 'a debt security')),
    otherEarningAssets: config.lines.otherEarningAssets.map((name) => lineOf(name, 'an earning asset')),
    equity: meta.balanceSheet.flatMap((line, at) => (line.side === 'equity' ? [at] : [])),
    deposits: config.lines.deposits.map((entry) => ({ line: lineOf(entry.line, 'a deposit line'), type: entry.type })),
  };
  const depositGroup = meta.balanceSheet.flatMap((line, at) => (line.group === 'deposits' ? [at] : []));
  const listed = new Set(sheet.deposits.map((entry) => entry.line));
  const unlisted = depositGroup.filter((at) => !listed.has(at)).map((at) => columns[at]);
  if (unlisted.length > 0 || listed.size !== sheet.deposits.length) throw new RangeError(`industry/books.json must list each deposit line of the seeds once; missing or repeated: ${unlisted.join(', ') || 'a repeated line'}`);

  // ---- Loan books ----
  const established = Uint8Array.from(column(config.income.quarters), (quarters) => (quarters >= QUARTERS_PER_YEAR ? 1 : 0));
  const yieldOf = new Map(meta.yieldGroups.map((group) => [group.id as string, column(group.column)]));
  const driftOf = new Map(meta.yieldGroups.map((group) => [group.id as string, group.driftColumn === undefined ? null : column(group.driftColumn)]));
  const books: BookModel[] = meta.books.map((book) => {
    const entry = config.books[book.id];
    if (!entry) throw new RangeError(`industry/books.json has no entry for the loan book ${book.id}`);
    const yields = yieldOf.get(book.yieldGroup);
    if (!yields) throw new RangeError(`the seeds give no yield for ${book.yieldGroup}`);
    return {
      id: book.id,
      label: book.label,
      line: lineOf(book.column, `the balance of ${book.id}`),
      tierSet: TIER_SETS.indexOf(entry.tiers),
      termMonths: entry.termMonths,
      floating: entry.floating !== undefined,
      floatingBenchmark: entry.floating?.benchmark ?? null,
      floatingShare: entry.floating?.share ?? 0,
      communityFloatingShare: entry.floating?.communityShare ?? entry.floating?.share ?? 0,
      fixedBenchmark: entry.fixed?.benchmark ?? null,
      resetMonths: entry.fixed?.resetMonths ?? 0,
      resetShare: entry.fixed?.resetMonths === undefined ? 0 : (entry.fixed.resetShare ?? 1),
      resetBucket: resetBucketOf(book.id, entry.fixed?.resetMonths, seasoningWidths),
      runoff: book.runoff,
      yield: yields,
      yieldDrift: driftOf.get(book.yieldGroup) ?? null,
      chargeOff: column(book.chargeOffColumn),
      pastDue30: column(book.pastDue30Column),
      pastDue90: column(book.pastDue90Column),
      nonaccrual: column(book.nonaccrualColumn),
      seasoning: book.seasoningColumns.map(column),
    };
  });
  const extra = Object.keys(config.books).filter((id) => !meta.books.some((book) => book.id === id));
  if (extra.length > 0) throw new RangeError(`industry/books.json has entries for loan books the seeds do not have: ${extra.join(', ')}`);

  // The credit model, read for the product each book names.
  const standIns = books.map((book) => {
    const id = config.books[book.id]?.product;
    const product = creditParts.loans.find((loan) => loan.id === id);
    if (!product) throw new RangeError(`industry/books.json: the book ${book.id} names the loan product ${id}, which the catalog does not have`);
    return product;
  });
  const credit = buildCreditModel(creditParts.config, standIns, tiers, seasoningAges(seasoningWidths), creditParts.propertyTypes);
  for (const book of books) if (config.behavior.credit.lumpy.averageLoan[book.id] === undefined) throw new RangeError(`industry/books.json gives no size of an ordinary loan for the book ${book.id}`);

  // Average age of a bucket's loans: the middle of the bucket; the open-ended one starts where the last ends.
  const bucketAge: number[] = [];
  let age = 0;
  for (const width of seasoningWidths) {
    bucketAge.push(age + width / 2);
    age += width;
  }
  bucketAge.push(age + config.openBucketExtraMonths);

  // ---- Credit tiers: a bank lends to the tiers its standards approve (appendix B §3.2-§3.3) ----
  const T = tiers.labels.length;
  const S = TIER_SETS.length;
  const tierShare = new Float64Array(n * S * T);
  const tierRateAdd = new Float64Array(n * S * T);
  const standards = column(config.parameters.standardsLevel);
  for (let b = 0; b < n; b++) {
    const approval = approvalAt(tiers, standards[b] as number);
    TIER_SETS.forEach((set, s) => {
      const { applicantMix, rateAdd } = tiers[set];
      const weights = applicantMix.map((mix, t) => mix * (approval[t] ?? 0));
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      // The tiers' rates average the bank's yield on the book, so the starting income is what the bank reported.
      let average = 0;
      weights.forEach((weight, t) => {
        const share = total > 0 ? weight / total : (applicantMix[t] as number);
        tierShare[(b * S + s) * T + t] = share;
        average += share * (rateAdd[t] as number);
      });
      rateAdd.forEach((add, t) => (tierRateAdd[(b * S + s) * T + t] = add - average));
    });
  }

  // ---- Securities and deposits: what the bank earns and pays at the start ----
  const established1 = (b: number) => established[b] === 1;
  const securitiesIncome = column(config.income.securities);
  const debtColumns = sheet.debtSecurities.map((at) => column(columns[at] as string));
  const ownYield = new Float64Array(n).fill(Number.NaN);
  for (let b = 0; b < n; b++) {
    let balance = 0;
    for (const values of debtColumns) balance += values[b] as number;
    if (established1(b) && balance > 0) ownYield[b] = Math.min(config.rates.maxSecuritiesYield, Math.max(0, (securitiesIncome[b] as number) / balance));
  }
  // A bank too new to show a year of income, or with no securities, takes the median bank's yield.
  // What the filings say of the securities' marks: a figure out of all proportion to the securities themselves is held to half their cost.
  const reportedGain = column(config.parameters.securitiesFacts.unrealizedGain);
  const reportedHeld = column(config.parameters.securitiesFacts.heldToMaturity);
  const debtHeld = (b: number): number => debtColumns.reduce((sum, values) => sum + (values[b] as number), 0);
  const securitiesFacts = {
    unrealizedGain: Float64Array.from(reportedGain, (gain, b) => Math.min(debtHeld(b) / 2, Math.max(-debtHeld(b) / 2, gain))),
    heldToMaturityShare: Float64Array.from(reportedHeld, (held, b) => (debtHeld(b) > 0 ? Math.min(1, Math.max(0, held / debtHeld(b))) : 0)),
  };
  const typicalYield = median(Array.from(ownYield).filter(Number.isFinite));
  const securitiesYield = ownYield.map((value) => (Number.isFinite(value) ? value : typicalYield));

  const D = sheet.deposits.length;
  const depositRate = new Float64Array(n * D);
  const depositCost = column(config.parameters.depositCost);
  const expenseColumns = [...new Set(config.lines.deposits.flatMap((entry) => (entry.expense ? [entry.expense] : [])))];
  for (const expense of expenseColumns) {
    const paid = column(expense);
    const members = config.lines.deposits.flatMap((entry, d) => (entry.expense === expense ? [d] : []));
    const driftColumn = meta.depositDrift?.find((entry) => entry.expenseColumn === expense)?.column;
    const drift = driftColumn === undefined ? null : column(driftColumn);
    const balances = members.map((d) => column(columns[sheet.deposits[d]?.line ?? 0] as string));
    for (let b = 0; b < n; b++) {
      let balance = 0;
      for (const values of balances) balance += values[b] as number;
      // The lines an income line covers are priced together: the filing does not split its interest among them.
      // What they cost over the year, moved to where the cost stood in the latest quarters.
      const rate = (established1(b) && balance > 0 ? (paid[b] as number) / balance : (depositCost[b] as number)) + (drift ? (drift[b] as number) : 0);
      for (const d of members) depositRate[b * D + d] = Math.min(config.rates.maxDepositRate, Math.max(0, rate));
    }
  }

  // ---- Deposit betas, line by line ----
  const betaRising = new Float64Array(n * D);
  const betaFalling = new Float64Array(n * D);
  config.lines.deposits.forEach((entry, d) => {
    const betas = config.parameters.betas[entry.type];
    if (!betas) return;
    const rising = column(betas.rising);
    const falling = column(betas.falling);
    // The filings' beta on time deposits is of the rate paid; what is offered on new ones moves further.
    const offered = entry.type === 'time' ? config.behavior.deposits.timeOfferedBeta : 1;
    for (let b = 0; b < n; b++) {
      betaRising[b * D + d] = (rising[b] as number) * offered;
      betaFalling[b * D + d] = (falling[b] as number) * offered;
    }
  });

  // ---- What the filings say of deposits beyond their lines, as shares of each bank's domestic deposits ----
  const domestic = new Float64Array(n);
  config.lines.deposits.forEach((entry) => {
    if (entry.type === 'foreign') return;
    const held = column(entry.line);
    for (let b = 0; b < n; b++) domestic[b] = (domestic[b] as number) + Math.max(0, held[b] as number);
  });
  const shareOf = (name: string) => {
    const reported = column(name);
    return Float64Array.from(domestic, (held, b) => (held > 0 ? Math.min(1, Math.max(0, (reported[b] as number) / held)) : 0));
  };
  const facts = config.parameters.depositFacts;
  const accounts = column(facts.accounts);
  const depositFacts = {
    uninsured: shareOf(facts.uninsured),
    brokered: shareOf(facts.brokered),
    reciprocal: shareOf(facts.reciprocal),
    listing: shareOf(facts.listing),
    publicFunds: shareOf(facts.publicFunds),
    averageAccount: Float64Array.from(domestic, (held, b) => ((accounts[b] as number) > 0 ? held / (accounts[b] as number) : 0)),
  };

  // ---- What a bank earns and spends beyond loans, securities and deposits, as rates it carries forward ----
  const peerGroup = column(meta.peerGroupColumn);
  const sumOf = (names: readonly string[]) => {
    const columnsOf = names.map(column);
    return (b: number) => columnsOf.reduce((total, values) => total + (values[b] as number), 0);
  };
  const lineSum = (lines: readonly number[]) => sumOf(lines.map((at) => columns[at] as string));
  const averageAssets = column(config.income.averageAssets);
  const netIncome = column(config.income.netIncome);
  const taxes = column(config.income.taxes);
  const carried = (over: (b: number) => number, base: (b: number) => number, highest: number): Float64Array => {
    const own = new Float64Array(n).fill(Number.NaN);
    for (let b = 0; b < n; b++) if (established1(b) && base(b) > 0) own[b] = Math.min(highest, Math.max(0, over(b) / base(b)));
    // A bank that cannot show the figure takes the median of its peer group, or of all banks where the group has none.
    const everyone = median(Array.from(own).filter(Number.isFinite));
    const groups = new Map<number, number[]>();
    for (let b = 0; b < n; b++) if (Number.isFinite(own[b])) groups.set(peerGroup[b] as number, [...(groups.get(peerGroup[b] as number) ?? []), own[b] as number]);
    const peers = new Map([...groups].map(([group, values]) => [group, median(values)]));
    return own.map((value, b) => (Number.isFinite(value) ? value : (peers.get(peerGroup[b] as number) ?? everyone)));
  };
  const cashLine = column(config.lines.cash);
  const assetsAtStart = (b: number) => sheet.assetSign.reduce((total, sign, at) => total + sign * (column(columns[at] as string)[b] as number), 0);
  const rates = {
    cash: carried((b) => column(config.income.cash)[b] as number, (b) => cashLine[b] as number, config.rates.maxSecuritiesYield),
    otherAssets: carried((b) => column(config.income.otherInterest)[b] as number, lineSum(sheet.otherEarningAssets.filter((at) => at !== sheet.cash)), config.rates.maxSecuritiesYield),
    borrowings: carried(sumOf(config.income.borrowings), lineSum(sheet.borrowings), config.rates.maxSecuritiesYield),
    noninterestIncome: carried(sumOf(config.income.noninterestIncome), (b) => averageAssets[b] as number, 1),
    noninterestExpense: carried(sumOf(config.income.noninterestExpense), (b) => averageAssets[b] as number, 1),
    tax: carried((b) => taxes[b] as number, (b) => (netIncome[b] as number) + (taxes[b] as number), config.behavior.tax.maxRate),
  };
  const cashShare = Float64Array.from({ length: n }, (_, b) => {
    const assets = assetsAtStart(b);
    return assets > 0 ? Math.min(1, Math.max(0, (cashLine[b] as number) / assets)) : 0;
  });

  const filedMarketing = column(config.parameters.marketing);
  const marketingRate = Float32Array.from(filedMarketing, (value) => (Number.isFinite(value) ? Math.min(config.rates.maxMarketingRate, Math.max(0, value)) : 0));
  const anchorBit = meta.parameters.find((entry) => entry.column === config.parameters.marketing)?.anchorBit ?? null;
  const anchored = meta.anchoredColumn !== undefined && table.columns[meta.anchoredColumn] ? column(meta.anchoredColumn) : null;
  const marketingOwn = Uint8Array.from({ length: n }, (_, b) => (anchorBit !== null && anchored && ((anchored[b] as number) >> anchorBit) & 1 ? 0 : 1));

  const loansOf = lineSum(books.map((book) => book.line));
  const depositsOf = lineSum(sheet.deposits.map((entry) => entry.line));
  const loansToDeposits = Float64Array.from({ length: n }, (_, b) => (depositsOf(b) > 0 ? loansOf(b) / depositsOf(b) : 0));

  return {
    config,
    count: n,
    asOf: meta.asOf,
    banks: assets.banks.banks,
    filed: column(meta.filedColumn),
    peerGroup: column(meta.peerGroupColumn),
    peerGroups: meta.peerGroups,
    established,
    sheet,
    books,
    credit,
    tierSets: tiers,
    tiers: T,
    cohortTiers: mergeTiers ? 1 : T,
    seasoningWidths: [...seasoningWidths],
    buckets: seasoningWidths.length + 1,
    bucketAge,
    tierShare,
    tierRateAdd,
    securitiesYield,
    securitiesBuckets: meta.repricing.securitiesColumns.map(column),
    depositRate,
    betaRising,
    betaFalling,
    depositFacts,
    securitiesFacts,
    shifts: (mixShift?.shifts ?? []).map((shift) => ({
      from: config.lines.deposits.flatMap((entry, d) => ((shift.from as readonly string[]).includes(entry.type) ? [d] : [])),
      to: Object.entries(shift.to).map(([kind, share]) => ({ lines: config.lines.deposits.flatMap((entry, d) => (entry.type === kind ? [d] : [])), share })),
      perPoint: shift.perPoint,
    })),
    shiftPace: { adjustmentMonths: mixShift?.adjustmentMonths ?? 1, reverseSpeed: mixShift?.reverseSpeed ?? 1 },
    rates,
    cashShare,
    marketingRate,
    marketingOwn,
    loansToDeposits,
    seeds: table,
    column,
  };
}
