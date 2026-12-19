/**
 * Fees on deposit accounts, account features and debit card interchange
 * (08_deposits_funding_liquidity.md §5; 11_customers_satisfaction_marketing.md §3; appendix B §6).
 * No account is kept one by one: the checking accounts a bank has are those its customers'
 * checking balances come to at the average balance of their kind. Each family of accounts is
 * charged by its fee schedule: what one account pays follows from how the balances of its kind
 * spread around their average (a monthly charge waived over a balance, an earnings credit on what
 * a business keeps in checking), how often households overdraw, and the federal funds rate. Each
 * account carries debit cards, whose purchases earn interchange (capped for an issuer of $10
 * billion or more) and cost network fees, processing and fraud. What the bank gives back (ATM
 * fees reimbursed, opening bonuses) and the digital features it buys are paid here too.
 */
import type { FeeAmount, FeeControl, FeeSchedule } from '@denovo/config';
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { along } from '../core/curve';
import { exp, log, normalCdf } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Catalog } from './catalog';
import type { DepositBook } from './deposit-book';

const CENTS = 100;

export interface FeeState {
  /** Consumer prices when the bank opened: what a purchase and its fees have risen from. 0 in a game whose economy is frozen. */
  priceReference: number;
  /** True while the cap on debit interchange covers the bank, and its assets at the last December 31, cents. */
  covered: boolean;
  yearEndAssets: number;
  /** This month, cents: service charges by family, what debit cards earned and cost, and what the reciprocal network charged. */
  serviceCharges: Float64Array;
  interchange: number;
  cardCosts: number;
  networkFees: number;
  /** This month, cents: ATM fees reimbursed, opening bonuses paid, and what the digital features cost. */
  reimbursed: number;
  bonuses: number;
  features: number;
  /** This month: checking accounts by family, new ones by family, active debit cards, and purchases on them. */
  accounts: Float64Array;
  opened: Float64Array;
  cards: number;
  purchases: number;
}

export function createFeeState(catalog: Catalog): FeeState {
  const families = catalog.config.fees.families.length;
  return { priceReference: 0, covered: false, yearEndAssets: 0, serviceCharges: new Float64Array(families), interchange: 0, cardCosts: 0, networkFees: 0, reimbursed: 0, bonuses: 0, features: 0, accounts: new Float64Array(families), opened: new Float64Array(families), cards: 0, purchases: 0 };
}

/** The schedule of a preset, for a family: a copy. */
export function presetSchedule(catalog: Catalog, family: number, preset: number): FeeSchedule {
  const schedule = catalog.config.fees.families[family]?.presets[preset];
  if (!schedule) throw new RangeError(`no fee preset ${preset} for family ${family}`);
  return { ...schedule };
}

/** The preset a schedule is, by position; -1 where it is none of them (set control by control). */
export function presetOf(catalog: Catalog, family: number, schedule: FeeSchedule): number {
  const presets = catalog.config.fees.families[family]?.presets ?? [];
  return presets.findIndex((preset) => (Object.keys(preset) as FeeControl[]).every((control) => preset[control] === schedule[control]));
}

/** What a control is when a family does not have it: nothing, or for the daily cap no cap at all. */
export function controlUnused(catalog: Catalog, control: FeeAmount): number {
  return control === 'dailyCap' ? catalog.config.fees.limits.dailyCap.highest : 0;
}

/** The share of accounts whose balance is under `threshold`, where balances spread as a lognormal of mean `mean` and log deviation `sigma`. */
export function shareUnder(threshold: number, mean: number, sigma: number): number {
  if (!(threshold > 0)) return 0;
  if (!(mean > 0)) return 1;
  if (!(sigma > 0)) return threshold > mean ? 1 : 0;
  return normalCdf((log(threshold / mean) + (sigma * sigma) / 2) / sigma);
}

/** What a charge of `charge` leaves on average once each account's credit, spread as a lognormal of mean `mean` and log deviation `sigma`, is set against it: E[max(0, charge - credit)]. */
export function chargeLeft(charge: number, mean: number, sigma: number): number {
  if (!(charge > 0)) return 0;
  if (!(mean > 0)) return charge;
  if (!(sigma > 0)) return Math.max(0, charge - mean);
  const d1 = (log(mean / charge) + (sigma * sigma) / 2) / sigma;
  return Math.max(0, charge * normalCdf(-(d1 - sigma)) - mean * normalCdf(-d1));
}

/** What an account's charges are reckoned with: the federal funds rate (an earnings credit is a share of it), the share of its kind's customers for whom the bank is primary (a waiver by relationship waives theirs), and prices since the bank opened (balances grow with them; the schedule is in today's dollars). */
export interface ChargeContext {
  readonly policyRate: number;
  readonly primary: number;
  readonly prices: number;
}

/** What one checking account of a kind of depositor pays a year on a schedule, dollars, by part. */
export interface AccountCharges {
  readonly maintenance: number;
  readonly overdraft: number;
  readonly returned: number;
  readonly analysis: number;
  readonly total: number;
}

/** What one checking account of segment `s` (of family `family`) pays a year on `schedule`. */
export function accountCharges(catalog: Catalog, s: number, family: number, schedule: FeeSchedule, ctx: ChargeContext): AccountCharges {
  const config = catalog.config.fees;
  const segment = catalog.depositSegments[s];
  if (!segment) throw new RangeError(`no deposit segment ${s}`);
  const mean = segment.averageBalance * ctx.prices;
  const sigma = segment.balanceSigma;
  const under = shareUnder(schedule.waiverBalance, mean, sigma);
  const others = Math.max(0, 1 - ctx.primary);
  const paying = schedule.waiver === 'balance' ? under : schedule.waiver === 'relationship' ? others : schedule.waiver === 'either' ? under * others : 1;
  const maintenance = schedule.maintenanceFee * MONTHS_PER_YEAR * paying;
  // Overdrafts: those within the limit are paid and charged, past a de minimis amount and under the daily cap; the rest are returned.
  const { overdraft: od } = config;
  const attempts = schedule.overdraftFee > 0 || schedule.returnedItemFee > 0 ? od.attemptsPerAccount : 0;
  const within = along(od.withinLimit, schedule.overdraftLimit);
  const kept = along(od.keptUnderCap, schedule.dailyCap);
  const overdraft = attempts * within * (1 - along(od.underDeMinimis, schedule.deMinimis)) * kept * schedule.overdraftFee;
  const returned = attempts * (1 - within) * kept * schedule.returnedItemFee;
  // Account analysis, less the earnings credit on what the business keeps in checking that pays nothing.
  const activity = config.families[family]?.activity[segment.id] ?? 1;
  const credit = (schedule.earningsCredit * Math.max(0, ctx.policyRate) * mean * (catalog.checkingNib[s] as number)) / MONTHS_PER_YEAR;
  const analysis = chargeLeft(schedule.analysisFee * activity, credit, sigma) * MONTHS_PER_YEAR;
  return { maintenance, overdraft, returned, analysis, total: maintenance + overdraft + returned + analysis };
}

/** What a checking account's owner is reimbursed of other banks' ATM fees a month, on average across every account, dollars. */
export function atmReimbursedPerAccount(catalog: Catalog, schedule: FeeSchedule, prices: number): number {
  const { atm } = catalog.config.fees;
  if (!(schedule.atmReimbursement > 0)) return 0;
  const mean = atm.feesPerUser * prices;
  // What a user is charged spreads as an exponential: what is reimbursed is the part of it up to the limit.
  const each = schedule.atmReimbursement >= atm.unlimited ? mean : mean * (1 - exp(-schedule.atmReimbursement / mean));
  return atm.users * each;
}

/** What a schedule does to the kind of depositor's choosing and leaving: its charges against the market's, and an opening bonus. */
export interface FeeEffects {
  /** By segment: what multiplies the bank's pull on new money, and the pace at which its relationship customers leave. */
  readonly appeal: Float64Array;
  readonly attrition: Float64Array;
  /** By segment: an account's charges a year at the bank's schedule and at the market's, dollars; and what an overdraft costs at each. */
  readonly charged: Float64Array;
  readonly market: Float64Array;
  readonly overdraftFee: Float64Array;
  readonly marketOverdraftFee: Float64Array;
}

/**
 * By segment of a family: what the bank's schedule against the market's does to new customers'
 * choice (by e to minus a figure for each multiple of the market's charge over one), and what an
 * opening bonus does to its pull and to how fast its customers leave. `primary` is the share of
 * each segment's customers for whom the bank is primary; `features` the features bought.
 */
export function feeEffects(catalog: Catalog, schedules: readonly FeeSchedule[], features: readonly boolean[], ctx: Omit<ChargeContext, 'primary'> & { readonly primary: ArrayLike<number> }, out?: FeeEffects): FeeEffects {
  const S = catalog.depositSegments.length;
  const config = catalog.config.fees;
  const made = out ?? { appeal: new Float64Array(S), attrition: new Float64Array(S), charged: new Float64Array(S), market: new Float64Array(S), overdraftFee: new Float64Array(S), marketOverdraftFee: new Float64Array(S) };
  made.appeal.fill(1);
  made.attrition.fill(1);
  made.charged.fill(0);
  made.market.fill(0);
  made.overdraftFee.fill(0);
  made.marketOverdraftFee.fill(0);
  // What the features bought do to new money, by score's kind of customer.
  let retailAppeal = 1;
  let commercialAppeal = 1;
  config.features.forEach((feature, i) => {
    if (!features[i]) return;
    retailAppeal *= feature.effects.retailAppeal ?? 1;
    commercialAppeal *= feature.effects.commercialAppeal ?? 1;
  });
  const retail = retailSegments(catalog);
  const { appeal, bonus } = config;
  for (let s = 0; s < catalog.marketSegments; s++) {
    const f = catalog.feeFamilyOf[s] as number;
    const featured = retail[s] ? retailAppeal : commercialAppeal;
    if (f < 0) {
      made.appeal[s] = featured;
      continue;
    }
    const schedule = schedules[f] as FeeSchedule;
    const at = { policyRate: ctx.policyRate, prices: ctx.prices, primary: ctx.primary[s] as number };
    const own = accountCharges(catalog, s, f, schedule, at).total;
    const market = accountCharges(catalog, s, f, presetSchedule(catalog, f, catalog.feeMarket), at).total;
    made.charged[s] = own;
    made.market[s] = market;
    made.overdraftFee[s] = schedule.overdraftFee;
    made.marketOverdraftFee[s] = config.families[f]?.presets[catalog.feeMarket]?.overdraftFee ?? 0;
    const load = (own + appeal.floor) / (market + appeal.floor);
    const fromFees = Math.min(appeal.highest, Math.max(appeal.lowest, exp(-appeal.perLoad * (load - 1))));
    const hundreds = schedule.openingBonus / 100;
    made.appeal[s] = fromFees * featured * exp(bonus.appealPerHundred * hundreds);
    made.attrition[s] = exp(bonus.attritionPerHundred * hundreds);
  }
  return made;
}

const retailMaps = new WeakMap<Catalog, Uint8Array>();
/** By deposit segment: 1 for one whose customers are of the retail score (`customers/satisfaction.json`). */
export function retailSegments(catalog: Catalog): Uint8Array {
  const known = retailMaps.get(catalog);
  if (known) return known;
  const { kinds } = catalog.config.customers;
  const retail = new Set<string>();
  for (const kind of catalog.config.satisfaction.scores.retail) for (const id of Object.values(kinds[kind].segments)) retail.add(id);
  const made = Uint8Array.from(catalog.depositSegments, (segment) => (retail.has(segment.id) ? 1 : 0));
  retailMaps.set(catalog, made);
  return made;
}

/**
 * By segment: the checking accounts its balances come to. What the segment's relationship
 * customers keep in checking, over what an account of the kind keeps there: the segment's average
 * balance, thinner or fatter as rates have moved money out of checking or back (`lines`, segment
 * × kind of account, as shifted). Money that came for the rate brings no everyday account.
 */
export function checkingAccounts(catalog: Catalog, book: DepositBook, lines: ArrayLike<number>, out: Float64Array): Float64Array {
  const S = catalog.depositSegments.length;
  const K = catalog.depositKinds.length;
  const checking = catalog.config.fees.checkingKinds.map((kind) => catalog.depositKinds.indexOf(kind));
  out.fill(0);
  for (let s = 0; s < catalog.marketSegments; s++) {
    let before = 0;
    let now = 0;
    for (const k of checking) {
      before += catalog.segmentLines[s * K + k] as number;
      now += lines[s * K + k] as number;
    }
    if (!(before > 0 && now > 0)) continue;
    let held = 0;
    for (let i = 0; i < catalog.deposits.length; i++) {
      if (catalog.depositChecking[i]) held += (book.segmentBalance[i * S + s] as number) - (book.rateBalance[i * S + s] as number);
    }
    out[s] = held / CENTS / ((catalog.depositSegments[s]?.averageBalance ?? 1) * (now / before));
  }
  return out;
}

/** What one account of a family is charged in a year on a preset, at the market's federal funds rate and the bank's opening prices, its customers primary at the reference share: the family's segments at their accounts' weights as the segments' lines have them. Dollars. */
export function presetPerAccountPerYear(catalog: Catalog, family: number, preset: number, policyRate: number, primary = catalog.config.customers.relationship.primaryReference): number {
  return schedulePerAccountPerYear(catalog, family, presetSchedule(catalog, family, preset), { policyRate, primary, prices: 1 });
}

/** What one account of a family pays a year on a schedule, dollars: its segments weighed by how many accounts each has in the markets as a whole (their money over their average balance). */
export function schedulePerAccountPerYear(catalog: Catalog, family: number, schedule: FeeSchedule, ctx: ChargeContext): number {
  let accounts = 0;
  let charged = 0;
  for (let s = 0; s < catalog.marketSegments; s++) {
    if (catalog.feeFamilyOf[s] !== family) continue;
    const weight = 1 / (catalog.depositSegments[s]?.averageBalance ?? 1);
    accounts += weight;
    charged += weight * accountCharges(catalog, s, family, schedule, ctx).total;
  }
  return accounts > 0 ? charged / accounts : 0;
}

/** What the month's economy does to debit cards: purchases on a card, and how far prices have risen since the bank opened. */
export interface CardEconomy {
  readonly purchasesPerCard: number;
  readonly prices: number;
}

/** Purchases on an active card this month, and prices against the bank's first month; `economy` is the national economy's values, or null where it is frozen. */
export function cardEconomy(catalog: Catalog, fees: FeeState, economy: ArrayLike<number> | null): CardEconomy {
  const card = catalog.config.fees.interchange;
  if (!economy) return { purchasesPerCard: card.purchasesPerCardPerMonth, prices: 1 };
  const { at } = catalog.macro.layout;
  const gap = economy[at.outputGap] as number;
  const index = economy[at.consumerPriceIndex] as number;
  return {
    purchasesPerCard: Math.min(card.purchasesRange.highest, Math.max(card.purchasesRange.lowest, card.purchasesPerCardPerMonth * exp(card.purchasesPerOutputGap * gap))),
    prices: fees.priceReference > 0 && index > 0 ? index / fees.priceReference : 1,
  };
}

/** What an issuer earns on one debit purchase, dollars: the networks' fee, or the cap where it covers the bank. */
export function interchangePerPurchase(catalog: Catalog, covered: boolean, prices: number): number {
  const card = catalog.config.fees.interchange;
  return covered ? card.covered.base + card.covered.shareOfTicket * card.averageTicket * prices + card.covered.fraudAdjustment : card.exemptFee * prices;
}

/** What one debit purchase costs the issuer, dollars: the networks' and the processor's charges, and fraud (`fraud` multiplies what fraud takes: card controls lower it). */
export function costPerPurchase(catalog: Catalog, prices: number, fraud = 1): number {
  const card = catalog.config.fees.interchange;
  return (card.costPerPurchase + card.fraudLossShare * fraud * card.averageTicket) * prices;
}

/** What multiplies fraud on the bank's cards: the features bought that lower it. */
export function featureFraud(catalog: Catalog, features: readonly boolean[]): number {
  let fraud = 1;
  catalog.config.fees.features.forEach((feature, i) => {
    if (features[i]) fraud *= feature.effects.fraud ?? 1;
  });
  return fraud;
}

/** What the features bought cost a month, dollars at today's prices: each vendor's fixed fee and its fee for each of `users` digital users. `growth` is what opening prices have risen by. */
export function featureCost(catalog: Catalog, features: readonly boolean[], users: number, growth: number): number {
  let cost = 0;
  catalog.config.fees.features.forEach((feature, i) => {
    if (features[i]) cost += feature.monthly + feature.perUser * users;
  });
  return cost * growth;
}

/**
 * The cap on interchange covers a bank from a set month of the year after a December 31 on which
 * its assets were over the threshold, and until the same month after one on which they were not.
 * Call at the start of each month.
 */
export function stepInterchangeCoverage(catalog: Catalog, fees: FeeState, monthOfYear: number): void {
  const rule = catalog.config.fees.interchange.covered;
  if (monthOfYear === rule.fromMonthOfYear) fees.covered = fees.yearEndAssets >= rule.fromAssets * CENTS;
}

/** What a month's fees are collected on, beyond the books. */
export interface FeeMonth {
  accounts?:Float64Array;
  attached?:{seg:number;clients:number;basicNet:number};
  /** By family, the schedule in force; by feature of the config, true where it is bought. */
  readonly schedules: readonly FeeSchedule[];
  readonly features: readonly boolean[];
  /** Where each segment's money is kept as rates have moved it (segment × kind of account). */
  readonly lines: ArrayLike<number>;
  readonly economy: CardEconomy;
  readonly policyRate: number;
  /** By segment: the share of its customers for whom the bank is primary. */
  readonly primary: ArrayLike<number>;
  /** By segment: the relationship money that came into its checking accounts this month, cents (what new accounts are counted from). */
  readonly newChecking: ArrayLike<number>;
  /** Digital users, and what opening prices have risen by: what the features cost. */
  readonly users: number;
  readonly growth: number;
}

/**
 * The month's service charges and interchange, received in cash; what the cards and the reciprocal
 * network cost, the ATM fees reimbursed, the opening bonuses and the features, paid in cash. Call
 * once the month's deposits have moved.
 */
export function collectFees(catalog: Catalog, fees: FeeState, book: DepositBook, ledger: Ledger, period: number, month: FeeMonth): void {
  const { roles, chart } = catalog;
  const config = catalog.config.fees;
  const S = catalog.depositSegments.length;
  const accounts = month.accounts ?? checkingAccounts(catalog, book, month.lines, new Float64Array(S));
  const prices = month.economy.prices;
  fees.accounts.fill(0);
  fees.opened.fill(0);
  fees.serviceCharges.fill(0);
  let cards = 0;
  let reimbursed = 0;
  let bonuses = 0;
  for (let s = 0; s < S; s++) {
    const family = catalog.feeFamilyOf[s] as number;
    const count = accounts[s] as number;
    cards += count * (catalog.cardsPerAccount[s] as number);
    if (family < 0) continue;
    const schedule = month.schedules[family] as FeeSchedule;
    fees.accounts[family] = (fees.accounts[family] as number) + count;
    const charges = accountCharges(catalog, s, family, schedule, { policyRate: month.policyRate, primary: month.primary[s] as number, prices });
    fees.serviceCharges[family] = (fees.serviceCharges[family] as number) + (count * charges.total * CENTS) / MONTHS_PER_YEAR;
    if(month.attached?.seg===s)fees.serviceCharges[family]=Number(fees.serviceCharges[family])+month.attached.basicNet-month.attached.clients*charges.analysis*CENTS/MONTHS_PER_YEAR;
    reimbursed += count * atmReimbursedPerAccount(catalog, schedule, prices) * CENTS;
    // New accounts: the relationship money that came into checking, at the kind's average account.
    const fresh = Math.max(0, month.newChecking[s] as number) / CENTS / ((catalog.depositSegments[s]?.averageBalance ?? 1) * prices);
    fees.opened[family] = (fees.opened[family] as number) + fresh;
    bonuses += fresh * config.bonus.qualifying * schedule.openingBonus * CENTS;
  }
  const income: PostingLine[] = [];
  let received = 0;
  config.families.forEach((family, f) => {
    const charged = Math.max(0, roundHalfAway(fees.serviceCharges[f] as number));
    fees.serviceCharges[f] = charged;
    received += charged;
    if (charged > 0) income.push(credit(roles.serviceCharges, cents(charged), { family: family.id }));
  });
  const purchases = cards * month.economy.purchasesPerCard;
  fees.cards = cards;
  fees.purchases = purchases;
  fees.interchange = Math.max(0, roundHalfAway(purchases * interchangePerPurchase(catalog, fees.covered, prices) * CENTS));
  received += fees.interchange;
  if (fees.interchange > 0) income.push(credit(roles.interchangeIncome, cents(fees.interchange)));
  if (received > 0) post(chart, ledger, { period, phase: 'feesAndCustomers', source: 'deposits.feesCollected', lines: [debit(roles.cash, cents(received)), ...income] });

  fees.cardCosts = Math.max(0, roundHalfAway(purchases * costPerPurchase(catalog, prices, featureFraud(catalog, month.features)) * CENTS));
  const placed = catalog.reciprocal >= 0 ? (book.balance[catalog.reciprocal] as number) : 0;
  fees.networkFees = Math.max(0, roundHalfAway((placed * catalog.config.wholesale.reciprocal.networkFee) / MONTHS_PER_YEAR));
  fees.reimbursed = Math.max(0, roundHalfAway(reimbursed));
  fees.bonuses = Math.max(0, roundHalfAway(bonuses));
  fees.features = Math.max(0, roundHalfAway(featureCost(catalog, month.features, month.users, month.growth) * CENTS));
  const costs: PostingLine[] = [];
  if (fees.cardCosts > 0) costs.push(debit(roles.cardCosts, cents(fees.cardCosts)));
  if (fees.networkFees > 0) costs.push(debit(roles.depositNetworkFees, cents(fees.networkFees)));
  const lines = catalog.config.opex.lines;
  const account = (line: string): string => {
    const found = lines.find((entry) => entry.id === line)?.account;
    if (!found) throw new RangeError(`costs/opex.json has no line "${line}"`);
    return found;
  };
  // ATM fees given back are an operating cost; bonuses are spent to win accounts; features are bought from the bank's vendors.
  if (fees.reimbursed > 0) costs.push(debit(account('other'), cents(fees.reimbursed), { kind: 'atmReimbursed' }));
  if (fees.bonuses > 0) costs.push(debit(account('marketing'), cents(fees.bonuses), { kind: 'openingBonuses' }));
  if (fees.features > 0) costs.push(debit(account('dataProcessing'), cents(fees.features), { kind: 'features' }));
  const paid = fees.cardCosts + fees.networkFees + fees.reimbursed + fees.bonuses + fees.features;
  if (costs.length > 0) post(chart, ledger, { period, phase: 'feesAndCustomers', source: 'deposits.feesPaid', lines: [...costs, credit(roles.cash, cents(paid))] });
}

// One lognormal credit distribution per attached commercial account.
// Apply ECR to basic analysis first, then only the unused part to add-ons.
export function analysisInvoice(c:Catalog,s:number,family:number,schedule:FeeSchedule,policy:number,eligible:number,clients:number,extra:number){
 const segment=c.depositSegments[s];
 if(!segment)throw Error('Unknown checking segment');
 const rate=schedule.earningsCredit*Math.max(0,policy);
 const credit=roundHalfAway(eligible*rate/MONTHS_PER_YEAR);
 const basic=roundHalfAway(clients*schedule.analysisFee*(c.config.fees.families[family]?.activity[segment.id]??1)*CENTS);
 const net=(charge:number)=>clients?Math.min(charge,Math.max(charge-credit,roundHalfAway(clients*chargeLeft(charge/clients,credit/clients,segment.balanceSigma)))):0;
 const basicNet=net(basic);
 const increment=Math.max(0,Math.min(extra,net(basic+extra)-basicNet));
 return {rate,credit,basic,basicNet,increment,offset:basic+extra-basicNet-increment};
}
