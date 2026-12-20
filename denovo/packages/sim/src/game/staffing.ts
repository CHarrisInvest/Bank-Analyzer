import { payAward } from '../governance/performance';
/**
 * Staffing (13_costs_staffing_operations.md §2; appendix B §9.1): the people the bank's work calls
 * for, function by function, read from its size and its books as each month opens; the people it
 * has, who follow what is needed as fast as posts can be filled and are let go, with severance,
 * only once well past it; and what they are paid: a role's salary and its loading, rising with the
 * bank's size, set by where its people work and raised each January. Lenders are kept by kind of
 * loan, and what they close in a month is what the bank can close (4.P4 answered: 7.P2). No person
 * is kept one by one: a function's people are a number, and its pay their roles' average.
 *
 * The work is read in dollars of the bank's opening: as prices rise a loan of the same kind takes
 * no more work, while pay rises with the raises.
 */
import { LOAN_FAMILIES, STAFF_FUNCTIONS, STAFF_POSTURES, STAFFED_FUNCTIONS, type LoanFamily, type StaffedFunction, type StaffFunction, type StaffingConfig, type StaffPosture } from '@denovo/config';
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { loanBalances } from '../bank/loan-book';
import { totalAssets } from '../bank/measures';
import { log, pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { MarketAssets, MarketModel } from '../markets/model';
import type { PlayerDecisions } from './decisions';
import type { GameState } from './state';
import { officeCounts } from './premises';
import { technologyEffects } from './technology';

const CENTS = 100;
const MILLION = 1_000_000;
const THOUSAND = 1_000;
const F = STAFFED_FUNCTIONS.length;
const LENDING = STAFF_FUNCTIONS.indexOf('lending');

export interface StaffState {
  /** By function of `STAFFED_FUNCTIONS`: people on staff, full-time. */
  headcount: Float64Array;
  /** By kind of loan, in the order of `catalog.families`: lenders on staff. */
  lenders: Float64Array;
  /** What the work called for as the month opened, before the posture: by function, and lenders by kind of loan. */
  required: Float64Array;
  requiredLenders: Float64Array;
  /** By kind of loan: what lenders are hired for, cents a month: what was ready to close, smoothed over the months. */
  asked: Float64Array;
  /** Prices against the bank's opening, as the month opened (1 where the economy is frozen): what a dollar of work is read in. */
  prices: number;
  /** The bank's assets as the month opened, in dollars of its opening: what pay is scaled by. */
  assets: number;
  /** The raises since the bank opened, compounded each January: 1 at opening. */
  payIndex: number;
  /** False until the opening team is hired, in the bank's first month. */
  opened: boolean;
  /** This month: pay, commissions and severance, cents; people hired and let go. */
  month: { pay: number; commission: number; severance: number; hired: number; cut: number };
}

export function createStaffState(catalog: Catalog): StaffState {
  const families = catalog.families.length;
  return {
    headcount: new Float64Array(F),
    lenders: new Float64Array(families),
    required: new Float64Array(F),
    requiredLenders: new Float64Array(families),
    asked: new Float64Array(families),
    prices: 1,
    assets: 0,
    payIndex: 1,
    opened: false,
    month: { pay: 0, commission: 0, severance: 0, hired: 0, cut: 0 },
  };
}

export function staffStateProblem(catalog: Catalog, staff: StaffState | undefined): string | null {
  const families = catalog.families.length;
  if (!staff || typeof staff !== 'object') return 'this save keeps no record of the bank’s staff';
  const sized = [staff.headcount, staff.required].every((list) => list instanceof Float64Array && list.length === F) && [staff.lenders, staff.requiredLenders, staff.asked].every((list) => list instanceof Float64Array && list.length === families);
  if (!sized) return 'this save was made with a different set of functions or kinds of loan';
  const month = staff.month;
  const numbers = [staff.prices, staff.assets, staff.payIndex, month?.pay, month?.commission, month?.severance, month?.hired, month?.cut].every((value) => typeof value === 'number' && Number.isFinite(value));
  if (!numbers || typeof staff.opened !== 'boolean' || !(staff.payIndex > 0) || !(staff.prices > 0)) return 'the bank’s record of its staff is not valid';
  return null;
}

/** What the bank's work turns on as a month opens, in dollars of its opening. */
export interface StaffVolumes {
  readonly assets: number;
  /** By kind of loan, in the order of `catalog.families`. */
  readonly loans: Float64Array;
  readonly depositAccounts: number;
  readonly branches: number;
  readonly loanOffices: number;
  /** By kind of loan: true where the bank offers, or is adding, a product its own lenders make. */
  readonly lendsIn: readonly boolean[];
  /** By function of `STAFFED_FUNCTIONS`: people the compliance programs, the size thresholds and the back office run in-house call for beside the function's own work (`operations.ts`). */
  readonly extra?: ArrayLike<number>;
  /** By function: what multiplies its own work, from the platforms it works on and the upgrades live (`technology.ts`); 1 where left out. */
  readonly scale?: ArrayLike<number>;
}

/** By kind of loan: true where the bank offers, or is adding, a product of the kind that its own lenders make (not a partner's, nor one bought). */
export function familiesLentIn(catalog: Catalog, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens'>): boolean[] {
  const out = catalog.families.map(() => false);
  catalog.loans.forEach((p, i) => {
    const own = p.offered.through === 'lending' || p.offered.through === 'business';
    if (own && (decided.loanOffered[i] === true || (decided.loanOpens[i] as number) >= 0)) out[catalog.loanFamily[i] as number] = true;
  });
  return out;
}

/** The checking, savings and certificate accounts the bank's customers' balances come to, at each kind of depositor's average balance; `prices` deflates the balances to the bank's opening. */
export function depositAccountCount(catalog: Catalog, state: Pick<GameState, 'bank'>, prices = 1): number {
  const book = state.bank.deposits;
  const S = catalog.depositSegments.length;
  let accounts = 0;
  catalog.depositSegments.forEach((segment, s) => {
    if (!segment.market) return;
    let balance = 0;
    for (let i = 0; i < catalog.deposits.length; i++) if(!book.programs?.[catalog.deposits[i]?.id??''])balance += book.segmentBalance[i * S + s] as number;
    accounts += balance / CENTS / prices / segment.averageBalance;
  });
  return accounts+Object.values(book.programs??{}).reduce((v,p)=>v+p.accounts,0);
}

/** The bank's branches, an in-store or limited office at its share of a branch's people, and its loan production offices (`premises.ts`). */
function offices(catalog: Catalog, state: GameState): { branches: number; loanOffices: number } {
  const counts = officeCounts(catalog, state);
  return { branches: counts.staffed, loanOffices: counts.loanOffices };
}

/** Prices against the bank's opening: consumer prices now over those it opened at; 1 where the economy is frozen. */
function pricesSinceOpening(catalog: Catalog, state: GameState): number {
  const reference = state.bank.fees.priceReference;
  const index = state.macro ? (state.macro.values[catalog.macro.layout.at.consumerPriceIndex] as number) : 0;
  return reference > 0 && index > 0 ? index / reference : 1;
}

/** The bank's size and books as the month opens, read in dollars of its opening. */
export function staffVolumes(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens'>, prices: number): StaffVolumes {
  const balances = state.bank.ledger.balances;
  const byProduct = new Float64Array(catalog.loans.length);
  loanBalances(state.bank.loans, byProduct);
  const loans = new Float64Array(catalog.families.length);
  for (let i = 0; i < catalog.loans.length; i++) {
    const f = catalog.loanFamily[i] as number;
    loans[f] = (loans[f] as number) + (byProduct[i] as number) / CENTS / prices;
  }
  return { assets: totalAssets(catalog, balances) / CENTS / prices, loans, depositAccounts: depositAccountCount(catalog, state, prices), ...offices(catalog, state), lendsIn: familiesLentIn(catalog, decided) };
}

/** What each function's work calls for, by `STAFFED_FUNCTIONS`, given the lenders it has: `ofOthers` reads every other function's people, lenders among them. */
export function requiredStaff(config: StaffingConfig, volumes: StaffVolumes, lenders: ArrayLike<number>, out: Float64Array = new Float64Array(F)): Float64Array {
  let others = 0;
  for (let f = 0; f < lenders.length; f++) others += lenders[f] as number;
  STAFFED_FUNCTIONS.forEach((id, k) => {
    const fn = config.functions[id];
    let need = (fn.fixed ?? 0) + ((fn.perAssets ?? 0) * volumes.assets) / MILLION + ((fn.perDepositAccounts ?? 0) * volumes.depositAccounts) / THOUSAND + (fn.perBranch ?? 0) * volumes.branches + (fn.perLoanOffice ?? 0) * volumes.loanOffices;
    LOAN_FAMILIES.forEach((family, f) => (need += ((fn.perLoans?.[family] ?? 0) * (volumes.loans[f] as number)) / MILLION));
    if (fn.doublings && volumes.assets > fn.doublings.from) need += (fn.doublings.each * log(volumes.assets / fn.doublings.from)) / log(2);
    need *= (volumes.scale?.[k] as number | undefined) ?? 1;
    need += (volumes.extra?.[k] as number | undefined) ?? 0;
    out[k] = need;
    if (!fn.ofOthers) others += need;
  });
  STAFFED_FUNCTIONS.forEach((id, k) => {
    const share = config.functions[id].ofOthers;
    if (share) out[k] = (out[k] as number) + share * others;
  });
  return out;
}

/**
 * Lenders the work calls for, by kind of loan: for each kind the bank lends in, those its offices
 * keep however little it lends, or enough to close what it is asked to at the target use, if more.
 * `productivity` is by kind what multiplies what a lender closes (`technology.ts`).
 */
export function requiredLenders(catalog: Catalog, volumes: StaffVolumes, asked: ArrayLike<number>, prices: number, out: Float64Array = new Float64Array(catalog.families.length), productivity?: ArrayLike<number>): Float64Array {
  const { lenders } = catalog.config.staffing;
  catalog.families.forEach((family, f) => {
    if (!volumes.lendsIn[f]) {
      out[f] = 0;
      return;
    }
    const keep = lenders.fixed[family] + lenders.perBranch[family] * volumes.branches + lenders.perLoanOffice[family] * volumes.loanOffices;
    const busy = (asked[f] as number) / CENTS / (lenders.closesPerMonth[family] * ((productivity?.[f] as number | undefined) ?? 1) * prices * lenders.targetUse);
    out[f] = Math.max(keep, busy);
  });
  return out;
}

/** A role's pay a year at the bank's size, dollars before the wage index and the raises: its salary and loading, rising with size. */
export function rolePay(config: StaffingConfig, role: string, assets: number): number {
  const entry = config.roles[role];
  if (!entry) throw new RangeError(`costs/staffing.json has no role ${role}`);
  const { pay } = config;
  const scale = Math.min(pay.highest, Math.max(pay.lowest, pow(Math.max(assets, 1) / pay.reference, entry.elasticity ?? pay.elasticity)));
  return entry.salary * pay.loading * scale;
}

/** A function's pay for one of its people a year, dollars before the wage index and the raises: its roles' average. */
export function functionPay(config: StaffingConfig, fn: StaffedFunction, assets: number): number {
  let sum = 0;
  for (const [role, share] of Object.entries(config.functions[fn].roles)) sum += share * rolePay(config, role, assets);
  return sum;
}

const nationalPay = new WeakMap<object, number>();

/** A county's wage index (13 §2.1): what its businesses pay an employee against the nation's, to the config's exponent and within its bounds; 1 where the game has no county figures. */
export function countyWageIndex(config: StaffingConfig, assets: MarketAssets | null, county: number): number {
  const wages = assets?.wages;
  if (!wages) return 1;
  let nation = nationalPay.get(wages);
  if (nation === undefined) {
    let payroll = 0;
    let employment = 0;
    for (let c = 0; c < wages.payroll.length; c++) {
      const p = wages.payroll[c] as number;
      const e = wages.employment[c] as number;
      if (Number.isFinite(p) && Number.isFinite(e) && p > 0 && e > 0) {
        payroll += p;
        employment += e;
      }
    }
    nation = employment > 0 ? payroll / employment : 0;
    nationalPay.set(wages, nation);
  }
  const p = wages.payroll[county] as number;
  const e = wages.employment[county] as number;
  if (!(nation > 0) || !(p > 0) || !(e > 0)) return 1;
  const { exponent, lowest, highest } = config.wageIndex;
  return Math.min(highest, Math.max(lowest, pow(p / e / nation, exponent)));
}

/** Where the bank's people work: its head office's county for the corporate functions, and its offices' counties, weighed by office, for its branches' staff and its lenders. */
export function wageIndexes(config: StaffingConfig, markets: MarketModel | null, state: GameState): { head: number; offices: number } {
  const assets = markets?.assets ?? null;
  const home = state.setup.homeCounty;
  const head = home === null ? 1 : countyWageIndex(config, assets, home);
  const guest = state.franchise;
  if (!guest) return { head, offices: head };
  let weight = 0;
  let sum = 0;
  guest.counties.forEach((county, k) => {
    const count = (guest.branches[k] as number) + (guest.loanOffices[k] as number) + (guest.limited[k] as number);
    if (count > 0) {
      weight += count;
      sum += count * countyWageIndex(config, assets, county);
    }
  });
  return { head, offices: weight > 0 ? sum / weight : head };
}

/** The functions whose people work in the bank's offices: everyone else works at its head office. */
const IN_OFFICES: readonly StaffedFunction[] = ['branches'];

/** The raise of a January: consumer inflation over the last year and a share of how far unemployment stands under its natural rate, within the bounds; the frozen rate where there is no economy. */
export function januaryRaise(catalog: Catalog, state: GameState): number {
  const { raises } = catalog.config.staffing;
  const macro = state.macro;
  if (!macro) return raises.frozen;
  const { at } = catalog.macro.layout;
  const inflation = macro.values[at.cpiInflation12m] as number;
  const slack = (macro.values[at.nairu] as number) - (macro.values[at.unemploymentRate] as number);
  return Math.min(raises.highest, Math.max(raises.lowest, inflation + raises.perSlack * slack));
}

/** A function's posture by its position in `STAFF_FUNCTIONS`, as a share of what is needed. */
function postureShare(config: StaffingConfig, postures: readonly number[], at: number): number {
  const posture = STAFF_POSTURES[postures[at] ?? 1] ?? 'standard';
  return config.postures[posture];
}

/** What a month's staffing is decided with: each function's posture, a hiring freeze, and the lenders the player holds by kind of loan (-1 to follow the rule). */
export interface StaffingChoices {
  readonly postures: readonly number[];
  readonly hiringFreeze: boolean;
  readonly lenders: readonly number[];
}

/**
 * What the rest of the bank adds to the work as the month opens (`operations.ts`): the people
 * the compliance programs, the thresholds and the back office run in-house call for, given the
 * month's volumes; and how much more the head office's functions need while it is crowded.
 */
export interface StaffAdded {
  readonly extra: (volumes: StaffVolumes) => ArrayLike<number>;
  /** 1, or more where the head office is crowded: what the functions there need is multiplied by it (not the branches', nor the lenders'). */
  readonly crowding: number;
  /** By function, what multiplies its own work; by kind of loan, what a lender closes (`technology.ts`). */
  readonly scale?: ArrayLike<number>;
  readonly productivity?: ArrayLike<number>;
}

/**
 * The month opens (13 §2.2): January's raise; what lenders are hired for moves toward what was
 * ready to close last month; what the work calls for is read; and the people on staff move toward
 * it, at the posture: as fast as posts fill where there are too few; as people leave and are not
 * replaced where there are too many, or by cuts, with severance, once past it by more than the
 * config allows. The bank's first month hires its opening team whole.
 */
export function openStaffMonth(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens'>, choices: StaffingChoices, monthOfYear: number, pay: { head: number; offices: number }, added?: StaffAdded): void {
  const config = catalog.config.staffing;
  const staff = state.staff;
  if (staff.opened && monthOfYear === config.raises.monthOfYear) staff.payIndex *= 1 + januaryRaise(catalog, state);
  staff.prices = pricesSinceOpening(catalog, state);
  // What was ready to close last month, whether or not the lenders had room for it.
  const ready = state.bank.loans.ready;
  for (let f = 0; f < staff.asked.length; f++) {
    const gap = (ready[f] as number) - (staff.asked[f] as number);
    staff.asked[f] = (staff.asked[f] as number) + gap * (gap > 0 ? config.lenders.smoothing.up : config.lenders.smoothing.down);
  }
  const read = staffVolumes(catalog, state, decided, staff.prices);
  const volumes = added ? { ...read, extra: added.extra(read), ...(added.scale ? { scale: added.scale } : {}) } : read;
  staff.assets = volumes.assets;
  requiredLenders(catalog, volumes, staff.asked, staff.prices, staff.requiredLenders, added?.productivity);
  const month = { pay: 0, commission: 0, severance: 0, hired: 0, cut: 0 };
  const { hiring } = config;
  // One person's pay a month, cents, for severance.
  const monthly = (yearly: number, where: number) => (yearly * where * staff.payIndex * CENTS) / MONTHS_PER_YEAR;
  const follow = (onStaff: number, target: number, months: number, held: boolean, monthlyPay: number): number => {
    if (!staff.opened) return target;
    if (onStaff < target) {
      if (choices.hiringFreeze) return onStaff;
      const hired = (target - onStaff) / months;
      month.hired += hired;
      return onStaff + hired;
    }
    // The player's own number is kept to; what a posture or the work calls for is cut only once well past it, and otherwise reached as people leave and are not replaced.
    if (onStaff > target * (1 + (held ? 0 : hiring.keepOver))) {
      const cut = onStaff - target;
      month.cut += cut;
      month.severance += cut * monthlyPay * hiring.severanceMonths;
      return target;
    }
    return onStaff - Math.min(onStaff - target, onStaff * hiring.turnover);
  };
  const lendingShare = postureShare(config, choices.postures, LENDING);
  catalog.families.forEach((family, f) => {
    const held = (choices.lenders[f] ?? -1) >= 0;
    const target = held ? (choices.lenders[f] as number) : (staff.requiredLenders[f] as number) * lendingShare;
    const each = monthly(rolePay(config, config.lenders.roles[family as LoanFamily], volumes.assets), pay.offices);
    staff.lenders[f] = follow(staff.lenders[f] as number, target, hiring.producerMonths, held, each);
  });
  requiredStaff(config, volumes, staff.lenders, staff.required);
  if (added && added.crowding !== 1) {
    STAFFED_FUNCTIONS.forEach((id, k) => {
      if (!IN_OFFICES.includes(id)) staff.required[k] = (staff.required[k] as number) * added.crowding;
    });
  }
  STAFFED_FUNCTIONS.forEach((id, k) => {
    const target = (staff.required[k] as number) * postureShare(config, choices.postures, STAFF_FUNCTIONS.indexOf(id));
    const each = monthly(functionPay(config, id, volumes.assets), IN_OFFICES.includes(id) ? pay.offices : pay.head);
    staff.headcount[k] = follow(staff.headcount[k] as number, target, hiring.staffMonths, false, each);
  });
  staff.opened = true;
  staff.month = month;
}

/** What the bank's lenders can close this month by kind of loan, cents, in the order of `catalog.families`: as many as are on staff, each closing more on a better loan origination system and with automated underwriting (`technology.ts`). */
export function lendingCapacityOf(catalog: Catalog, state: GameState): Float64Array {
  const { closesPerMonth } = catalog.config.staffing.lenders;
  const { lenders, prices } = state.staff;
  const productivity = technologyEffects(catalog, state.technology).lenders;
  return Float64Array.from(catalog.families, (family, f) => (lenders[f] as number) * closesPerMonth[family] * (productivity[f] as number) * prices * CENTS);
}

/** A month's pay a year, dollars: each function's people at its pay and each kind of loan's lenders at theirs, at the bank's size as the month opened, where they work and the raises so far. */
export function annualPay(catalog: Catalog, state: GameState, pay: { head: number; offices: number }): { byFunction: Float64Array; lenders: Float64Array } {
  const config = catalog.config.staffing;
  const staff = state.staff;
  const assets = staff.assets;
  const byFunction = Float64Array.from(STAFFED_FUNCTIONS, (id, k) => (staff.headcount[k] as number) * functionPay(config, id, assets) * (IN_OFFICES.includes(id) ? pay.offices : pay.head) * staff.payIndex);
  const lenders = Float64Array.from(catalog.families, (family, f) => (staff.lenders[f] as number) * rolePay(config, config.lenders.roles[family as LoanFamily], assets) * pay.offices * staff.payIndex);
  return { byFunction, lenders };
}

/**
 * The month's pay, paid in cash: a twelfth of a year's pay for the people on staff, the loan
 * officers' commission on what closed (`commission`, cents), and severance for those let go.
 */
export function payStaff(catalog: Catalog, state: GameState, period: number, commission: number, pay: { head: number; offices: number }): void {
  const { chart, roles } = catalog;
  const staff = state.staff;
  const yearly = annualPay(catalog, state, pay);
  let annual = 0;
  for (const value of yearly.byFunction) annual += value;
  for (const value of yearly.lenders) annual += value;
  const award = payAward(catalog, state, period, Number(yearly.byFunction[STAFFED_FUNCTIONS.indexOf('executive')]) * CENTS);
  const wages = Math.max(0, roundHalfAway((annual * CENTS) / MONTHS_PER_YEAR)) + award;
  const severance = Math.max(0, roundHalfAway(staff.month.severance));
  const commissions = Math.max(0, roundHalfAway(commission));
  staff.month.pay = wages;
  staff.month.commission = commissions;
  staff.month.severance = severance;
  const account = catalog.config.opex.lines.find((line) => line.id === catalog.config.staffing.line)?.account;
  if (!account) throw new RangeError(`costs/staffing.json: "${catalog.config.staffing.line}" is not an expense line`);
  const lines: PostingLine[] = [];
  if (wages + severance > 0) lines.push(debit(account, cents(wages + severance), { line: catalog.config.staffing.line }));
  if (commissions > 0) lines.push(debit(roles.loanOfficerCommissions, cents(commissions)));
  if (lines.length === 0) return;
  lines.push(credit(roles.cash, cents(wages + severance + commissions)));
  post(chart, state.bank.ledger, { period, phase: 'opex', source: 'staff.paid', lines });
}

/** The commission due on the month's own closings, cents: `closed` by product × tier row, `funded` the share the bank had the money for. */
export function commissionOn(catalog: Catalog, closed: ArrayLike<number>, funded: number, alreadyFunded?: number): number {
  const T = catalog.tiers;
  let due = 0;
  for (let row = 0; row < closed.length; row++) {
    const product = (row / T) | 0;
    const rate = catalog.loanCommission[product] as number;
    if (rate > 0) due += (closed[row] as number) * (alreadyFunded === product ? 1 : funded) * rate;
  }
  return due;
}

/** Read model for Operations > Staffing (19 §3). People in full-time equivalents; money in dollars of today. */
export interface StaffView {
  readonly functions: readonly {
    readonly id: StaffFunction;
    readonly name: string;
    readonly posture: StaffPosture;
    /** What the work calls for, at the standard; the people on staff. */
    readonly required: number;
    readonly onStaff: number;
    /** A year's pay for one of them, and for all, with loading. */
    readonly payEach: number;
    readonly annual: number;
  }[];
  readonly lenders: readonly {
    readonly family: LoanFamily;
    readonly required: number;
    readonly onStaff: number;
    /** The lenders the player holds whatever the rule calls for; null where the rule is followed. */
    readonly held: number | null;
    /** What one lender closes in a month, and what they all can; what was ready to close last month, and their use of what they can close. */
    readonly closesEach: number;
    readonly capacity: number;
    readonly ready: number;
    readonly use: number | null;
  }[];
  readonly total: { readonly people: number; readonly annual: number; readonly perMillionAssets: number | null; readonly payEach: number | null };
  /** Last month: pay, commissions and severance; people hired and let go. */
  readonly month: { readonly pay: number; readonly commission: number; readonly severance: number; readonly hired: number; readonly cut: number };
  /** The raises since opening, as a multiple; prices against the opening; the wage index of the head office and of the offices. */
  readonly payIndex: number;
  readonly prices: number;
  readonly wageIndex: { readonly head: number; readonly offices: number };
  readonly hiringFreeze: boolean;
}

export function staffView(catalog: Catalog, markets: MarketModel | null, state: GameState): StaffView {
  const staff = state.staff;
  const config = catalog.config.staffing;
  const choices = state.settings.staffing;
  const pay = wageIndexes(config, markets, state);
  const yearly = annualPay(catalog, state, pay);
  const capacity = lendingCapacityOf(catalog, state);
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
  const lendersOn = staff.lenders.reduce((sum, value) => sum + value, 0);
  const lendersAnnual = yearly.lenders.reduce((sum, value) => sum + value, 0);
  const functions = STAFF_FUNCTIONS.map((id, at) => {
    const posture = STAFF_POSTURES[choices.postures[at] ?? 1] ?? 'standard';
    if (id === 'lending') return { id, name: 'Lending', posture, required: staff.requiredLenders.reduce((sum, value) => sum + value, 0), onStaff: lendersOn, payEach: lendersOn > 0 ? lendersAnnual / lendersOn : 0, annual: lendersAnnual };
    const k = STAFFED_FUNCTIONS.indexOf(id);
    const onStaff = staff.headcount[k] as number;
    const annual = yearly.byFunction[k] as number;
    const each = onStaff > 0 ? annual / onStaff : functionPay(config, id, staff.assets) * (IN_OFFICES.includes(id) ? pay.offices : pay.head) * staff.payIndex;
    return { id, name: config.functions[id].name, posture, required: staff.required[k] as number, onStaff, payEach: each, annual };
  });
  const people = functions.reduce((sum, entry) => sum + entry.onStaff, 0);
  const annual = functions.reduce((sum, entry) => sum + entry.annual, 0);
  return {
    functions,
    lenders: catalog.families.map((family, f) => {
      const held = choices.lenders[f] ?? -1;
      const can = (capacity[f] as number) / CENTS;
      const ready = (state.bank.loans.ready[f] as number) / CENTS;
      return { family, required: staff.requiredLenders[f] as number, onStaff: staff.lenders[f] as number, held: held >= 0 ? held : null, closesEach: config.lenders.closesPerMonth[family] * staff.prices, capacity: can, ready, use: can > 0 ? Math.min(ready, can) / can : null };
    }),
    total: { people, annual, perMillionAssets: assets > 0 ? people / (assets / MILLION) : null, payEach: people > 0 ? annual / people : null },
    month: { pay: staff.month.pay / CENTS, commission: staff.month.commission / CENTS, severance: staff.month.severance / CENTS, hired: staff.month.hired, cut: staff.month.cut },
    payIndex: staff.payIndex,
    prices: staff.prices,
    wageIndex: pay,
    hiringFreeze: choices.hiringFreeze,
  };
}
