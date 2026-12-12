/**
 * Premises, vendors and the back office (13_costs_staffing_operations.md §3, §4, §6, §7;
 * appendix B §9.2-§9.3): what the bank runs on beside its people, built each month from its
 * space, its platforms and the functions it buys or runs itself, its board, its insurance and what
 * each person and each account costs to keep. With staff (`staffing.ts`) they make the bank's
 * operating costs; the lines of `costs/opex.json` hold nothing of their own but marketing's.
 *
 * Space is priced where it is: a county's price of housing against the nation's. The head office
 * leases seats for the people who work there, with room to grow, and leases more as they fill it;
 * past its seats it is crowded, and its functions need more people for the same work. The
 * compliance programs and the size thresholds are part people, part vendors: their people are
 * read here into what each function's work calls for. A back-office function run in-house is
 * people too, and what is bought beside them.
 *
 * Dollar amounts are at opening prices and rise as the bank's other costs do
 * (`costs/opex.json`, `annualGrowth`); rates are on the bank's balances. Counts of work (accounts,
 * applications) are read in dollars of the bank's opening, as staffing reads them.
 */
import { BACK_OFFICE_FUNCTIONS, COMPLIANCE_PROGRAMS, PLATFORMS, SOURCINGS, STAFFED_FUNCTIONS, type BackOfficeFunction, type OfficeKind, type OperationsConfig, type Platform, type PlatformTier, type Sourcing, type StaffedFunction } from '@denovo/config';
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { grossLoans, totalAssets } from '../bank/measures';
import { log, pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { hasBit, stepCost } from '../bank/thresholds';
import type { MarketAssets, MarketModel } from '../markets/model';
import { complianceDrivers, priceLevel, programNeeds } from './compliance';
import type { PlayerDecisions } from './decisions';
import { depositAccountCount, familiesLentIn, functionPay } from './staffing';
import type { GameState } from './state';
import { agingCost, tierOf, upgradesMonth } from './technology';

const CENTS = 100;
const MILLION = 1_000_000;
const F = STAFFED_FUNCTIONS.length;
const BRANCHES = STAFFED_FUNCTIONS.indexOf('branches');

/** The parts of what the bank runs on, in the order the month's record keeps them. */
export const COST_PARTS = ['headOffice', 'fitOut', 'offices', 'atms', 'equipment', 'core', 'digital', 'origination', 'upgrades', 'projects', 'backOffice', 'audit', 'advice', 'board', 'insurance', 'people', 'accounts', 'officeOther'] as const;
export type CostPart = (typeof COST_PARTS)[number];
const PART = Object.fromEntries(COST_PARTS.map((part, i) => [part, i])) as Record<CostPart, number>;

export interface OperationsState {
  /** The head office's seats, leased. */
  seats: number;
  /** More leased and not yet ready: seats, and the month they are ready. */
  leases: { seats: number; ready: number }[];
  /** People who work at the head office, as the month's staff were set. */
  atHead: number;
  /** What fitting out the space leased this month costs, cents: paid with the month's costs. */
  fitOutDue: number;
  /** This month's costs by part of `COST_PARTS`, cents. */
  month: Float64Array;
}

export function createOperationsState(): OperationsState {
  return { seats: 0, leases: [], atHead: 0, fitOutDue: 0, month: new Float64Array(COST_PARTS.length) };
}

export function operationsStateProblem(state: OperationsState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s premises and vendors';
  if (!(state.month instanceof Float64Array) || state.month.length !== COST_PARTS.length) return 'this save was made with another set of operating costs';
  const numbers = [state.seats, state.atHead, state.fitOutDue].every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0);
  const leases = Array.isArray(state.leases) && state.leases.every((lease) => Number.isFinite(lease?.seats) && lease.seats > 0 && Number.isInteger(lease?.ready));
  if (!numbers || !leases) return 'the bank’s record of its premises is not valid';
  return null;
}

/** A county's price of space against the nation's (13 §7.1): its price parity for housing to the config's exponent, within its bounds; 1 where the game has no county figures. */
export function spaceIndex(config: OperationsConfig, assets: MarketAssets | null, county: number | null): number {
  const housing = assets?.housing;
  if (!housing || county === null) return 1;
  const parity = housing[county] as number;
  if (!(parity > 0) || !Number.isFinite(parity)) return 1;
  const { exponent, lowest, highest } = config.space;
  return Math.min(highest, Math.max(lowest, pow(parity, exponent)));
}

/** A year of running an office in a county once open, dollars at opening prices, by expense line: its rent and upkeep and its ATMs to premises, the rest to other operating expenses. */
export function officeYear(config: OperationsConfig, assets: MarketAssets | null, county: number | null, kind: OfficeKind): Readonly<Record<string, number>> {
  const office = config.offices[kind];
  const rent = office.squareFeet * (kind === 'branch' ? config.space.branchRent : config.space.officeRent) * spaceIndex(config, assets, county);
  return { [config.lines.premises]: rent + office.operating + office.atms * config.atm, [config.lines.other]: office.other };
}

/** The bank's offices, county by county: its one office in its home county where it is not in the county markets. */
function officesOf(state: GameState): { county: number | null; branches: number; loanOffices: number }[] {
  const guest = state.franchise;
  if (!guest) return [{ county: state.setup.homeCounty, branches: 1, loanOffices: 0 }];
  return guest.counties.map((county, k) => ({ county, branches: guest.branches[k] as number, loanOffices: guest.loanOffices[k] as number }));
}

/** The people on staff: every function's and every lender. */
function peopleOnStaff(state: GameState): number {
  let people = 0;
  for (const value of state.staff.headcount) people += value;
  for (const value of state.staff.lenders) people += value;
  return people;
}

/** The people who work at the head office: everyone but branch staff and the lenders of loan production offices. */
export function headOfficePeople(catalog: Catalog, state: GameState): number {
  const { lenders } = catalog.config.staffing;
  let loanOffices = 0;
  for (const office of officesOf(state)) loanOffices += office.loanOffices;
  let away = state.staff.headcount[BRANCHES] as number;
  catalog.families.forEach((family, f) => (away += Math.min(state.staff.lenders[f] as number, lenders.perLoanOffice[family] * loanOffices)));
  return Math.max(0, peopleOnStaff(state) - away);
}

/** How crowded the head office is as the month opens: the share its people stand over its seats, within the config's most; 0 before it is leased. */
export function crowding(config: OperationsConfig, state: GameState): number {
  const { seats, atHead } = state.operations;
  if (!(seats > 0)) return 0;
  return Math.min(config.headquarters.crowding.most, Math.max(0, atHead / seats - 1));
}

/** The month opens: space leased earlier is ready. Returns how crowded the head office was as the month opened. */
export function openOperationsMonth(catalog: Catalog, state: GameState, month: number): number {
  const operations = state.operations;
  operations.fitOutDue = 0;
  const later: OperationsState['leases'] = [];
  for (const lease of operations.leases) {
    if (lease.ready <= month) operations.seats += lease.seats;
    else later.push(lease);
  }
  operations.leases = later;
  return crowding(catalog.config.operations, state);
}

/**
 * Once the month's staff are set: the head office's people are counted, and the bank leases its
 * first seats as it opens, with room to grow, or more once its people fill what it has and what
 * is coming, ready some months later and fitted out now. Until the facilities stage gives the
 * player the head office (Phase 7 stage 7), the house leases it as its people call for.
 */
export function planHeadOffice(catalog: Catalog, state: GameState, month: number): void {
  const config = catalog.config.operations.headquarters;
  const operations = state.operations;
  const people = headOfficePeople(catalog, state);
  operations.atHead = people;
  const wanted = Math.max(config.minSeats, Math.ceil(people * (1 + config.room)));
  if (!(operations.seats > 0) && operations.leases.length === 0) {
    // The opening lease is part of what was spent before the bank opened.
    operations.seats = wanted;
    return;
  }
  let coming = operations.seats;
  for (const lease of operations.leases) coming += lease.seats;
  if (people < coming * config.expandAt || wanted <= coming) return;
  const seats = wanted - coming;
  operations.leases.push({ seats, ready: month + config.leadMonths });
  operations.fitOutDue += seats * config.squareFeetPerSeat * config.fitOut * priceLevel(catalog, month) * CENTS;
}

/** A back-office function's sourcing in the month's decisions. */
function sourcingOf(decided: Pick<PlayerDecisions, 'backOffice'>, fn: BackOfficeFunction): Sourcing {
  return SOURCINGS[decided.backOffice[BACK_OFFICE_FUNCTIONS.indexOf(fn)] ?? 0] ?? 'outsourced';
}

/** What the bank's size and books are read as for its back office, in dollars of its opening, and the people it has. */
interface BackOfficeVolumes {
  readonly assets: number;
  readonly loans: number;
  readonly employees: number;
}

/** The people a back-office function run in-house needs. */
export function inHousePeople(config: OperationsConfig, fn: BackOfficeFunction, volumes: BackOfficeVolumes): number {
  const entry = config.backOffice[fn].inHouse;
  return entry.fixed + ((entry.perAssets ?? 0) * volumes.assets) / MILLION + ((entry.perLoans ?? 0) * volumes.loans) / MILLION + ((entry.perHundredEmployees ?? 0) * volumes.employees) / 100;
}

/** What a back-office function bought from a vendor costs a year: dollars at opening prices for its fixed fee and its fee for each employee, and dollars on the bank's balances (`assets`, `loans` nominal). */
export function outsourcedFee(config: OperationsConfig, fn: BackOfficeFunction, assets: number, loans: number, employees: number, prices: number): number {
  const entry = config.backOffice[fn].outsourced;
  return (entry.fixed + (entry.perEmployee ?? 0) * employees) * prices + (entry.perAssets ?? 0) * assets + (entry.perLoans ?? 0) * loans;
}

/** How well a back-office function is done: a vendor's steady quality, or the bank's own, rising with its size and held back where its function is short of people. */
export function backOfficeQuality(config: OperationsConfig, fn: BackOfficeFunction, sourcing: Sourcing, assets: number, staffed = 1): number {
  const entry = config.backOffice[fn];
  if (sourcing === 'outsourced') return entry.outsourced.quality;
  const { lowest, highest, from, to } = entry.inHouse.quality;
  const along = Math.min(1, Math.max(0, log(Math.max(assets, 1) / from) / log(to / from)));
  return (lowest + (highest - lowest) * along) * Math.min(1, Math.max(0, staffed));
}

/** Each back-office function's quality as the month runs: its sourcing in the month's decisions, the bank's size in dollars of its opening, and how well its function is staffed. */
export function backOfficeQualities(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'backOffice'>): Record<BackOfficeFunction, number> {
  const config = catalog.config.operations;
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS / state.staff.prices;
  const out = {} as Record<BackOfficeFunction, number>;
  for (const fn of BACK_OFFICE_FUNCTIONS) {
    const k = STAFFED_FUNCTIONS.indexOf(config.backOffice[fn].inHouse.function);
    const required = state.staff.required[k] as number;
    out[fn] = backOfficeQuality(config, fn, sourcingOf(decided, fn), assets, required > 0 ? (state.staff.headcount[k] as number) / required : 1);
  }
  return out;
}

/**
 * The people the compliance programs, the size thresholds the bank stands over and the
 * back-office functions it runs itself call for, by function of `STAFFED_FUNCTIONS`: a program's
 * and a threshold's people are their staff share of what they cost, over the function's pay at
 * the bank's size (dollars at opening prices). `assets` and `loans` in dollars of the bank's
 * opening; `employees` the people on staff as the month opened.
 */
export function operationsStaff(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'compliancePrograms' | 'backOffice'>, month: number, volumes: BackOfficeVolumes, out: Float64Array = new Float64Array(F)): Float64Array {
  out.fill(0);
  const config = catalog.config;
  const at = (fn: StaffedFunction) => STAFFED_FUNCTIONS.indexOf(fn);
  const pay = (fn: StaffedFunction) => functionPay(config.staffing, fn, volumes.assets);
  const prices = priceLevel(catalog, month);
  const needs = programNeeds(catalog, state, complianceDrivers(catalog, state));
  const risk = at('riskCompliance');
  let programs = 0;
  COMPLIANCE_PROGRAMS.forEach((id, i) => {
    const need = needs[i];
    if (!need) return;
    programs += config.compliance.programs[id].staffShare * decided.compliancePrograms[id] * (need.fixed + need.onBalances / prices);
  });
  out[risk] = (out[risk] as number) + programs / pay('riskCompliance');
  const covered = state.thresholds.covered;
  const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / CENTS;
  catalog.thresholds.forEach((line, i) => {
    if (!hasBit(covered, i) || !line.staff) return;
    const k = at(line.staff.function);
    out[k] = (out[k] as number) + (line.staff.share * stepCost(line.yearly, line, assets)) / pay(line.staff.function);
  });
  for (const fn of BACK_OFFICE_FUNCTIONS) {
    if (sourcingOf(decided, fn) !== 'inHouse') continue;
    const k = at(config.operations.backOffice[fn].inHouse.function);
    out[k] = (out[k] as number) + inHousePeople(config.operations, fn, volumes);
  }
  return out;
}

/** The deposit accounts and the applications of the month the platforms are paid for, and the kinds of loan the bank lends in. */
interface PlatformVolumes {
  readonly accounts: number;
  /** By kind of loan, in the order of `catalog.families`: applications this month, and whether the bank lends in it. */
  readonly applications: Float64Array;
  readonly lendsIn: readonly boolean[];
}

function platformVolumes(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens'>): PlatformVolumes {
  const { applicationSize } = catalog.config.operations.platforms;
  const prices = state.staff.prices;
  const applications = new Float64Array(catalog.families.length);
  const applied = state.bank.loans.applied;
  const T = catalog.tiers;
  for (let row = 0; row < applied.length; row++) {
    const f = catalog.loanFamily[(row / T) | 0] as number;
    const family = catalog.families[f];
    if (family === undefined) continue;
    applications[f] = (applications[f] as number) + (applied[row] as number) / CENTS / prices / applicationSize[family];
  }
  return { accounts: depositAccountCount(catalog, state, prices), applications, lendsIn: familiesLentIn(catalog, decided) };
}

/** A platform's fee for a month at a tier: its fixed fee and its fee for each unit, dollars at opening prices. */
function platformMonth(prices: { monthly: number; perUnit: number }, units: number): number {
  return prices.monthly + prices.perUnit * units;
}

/** The month's costs by part of `COST_PARTS`, cents. */
export function operationsMonth(catalog: Catalog, markets: MarketModel | null, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens' | 'backOffice'>, month: number, out: Float64Array = new Float64Array(COST_PARTS.length)): Float64Array {
  out.fill(0);
  const config = catalog.config.operations;
  const growth = priceLevel(catalog, month);
  const yearly = (dollars: number) => (dollars * CENTS) / MONTHS_PER_YEAR;
  const add = (part: CostPart, cents: number) => (out[PART[part]] = (out[PART[part]] as number) + cents);
  const assetsData = markets?.assets ?? null;
  const balances = state.bank.ledger.balances;
  const assets = totalAssets(catalog, balances) / CENTS;
  const loans = grossLoans(catalog, balances) / CENTS;
  const people = peopleOnStaff(state);
  const { seats } = state.operations;
  const hq = config.headquarters;
  add('headOffice', yearly(seats * hq.squareFeetPerSeat * config.space.officeRent * spaceIndex(config, assetsData, state.setup.homeCounty) * growth));
  add('fitOut', state.operations.fitOutDue);
  for (const office of officesOf(state)) {
    for (const kind of ['branch', 'lpo'] as const) {
      const count = kind === 'branch' ? office.branches : office.loanOffices;
      if (count <= 0) continue;
      const entry = config.offices[kind];
      add('offices', yearly(count * (entry.squareFeet * (kind === 'branch' ? config.space.branchRent : config.space.officeRent) * spaceIndex(config, assetsData, office.county) + entry.operating) * growth));
      add('atms', yearly(count * entry.atms * config.atm * growth));
      add('officeOther', yearly(count * entry.other * growth));
    }
  }
  add('equipment', yearly(people * config.equipment * growth));
  // The platforms, each at its tier, their fees rising as they age (`technology.ts`); the upgrades' fees, and what the month's conversions, refreshes and upgrades ordered cost once.
  const tech = state.technology;
  const aged = (platform: Platform) => agingCost(catalog.config.technology, tech.ages[PLATFORMS.indexOf(platform)] as number);
  const volumes = platformVolumes(catalog, state, decided);
  add('core', platformMonth(config.platforms.core[tierOf(tech, 'core')], volumes.accounts) * aged('core') * growth * CENTS);
  add('digital', platformMonth(config.platforms.digital[tierOf(tech, 'digital')], volumes.accounts * config.platforms.usersPerAccount) * aged('digital') * growth * CENTS);
  catalog.families.forEach((_, f) => {
    if (volumes.lendsIn[f]) add('origination', platformMonth(config.platforms.origination[tierOf(tech, 'origination')], volumes.applications[f] as number) * aged('origination') * growth * CENTS);
  });
  add('upgrades', upgradesMonth(catalog, tech, assets, month));
  add('projects', tech.due);
  for (const fn of BACK_OFFICE_FUNCTIONS) {
    const inHouse = sourcingOf(decided, fn) === 'inHouse';
    add('backOffice', yearly(inHouse ? config.backOffice[fn].inHouse.tools * growth : outsourcedFee(config, fn, assets, loans, people, growth)));
  }
  add('audit', yearly(config.audit.fixed * growth + config.audit.perAssets * assets));
  add('advice', yearly(config.advice.fixed * growth + config.advice.perAssets * assets));
  add('board', yearly(boardFees(config, assets / growth) * growth));
  add('insurance', yearly(config.insurance.fixed * growth + config.insurance.perAssets * assets));
  add('people', yearly(people * config.perEmployee * growth));
  add('accounts', yearly(volumes.accounts * config.perAccount * growth));
  return out;
}

/** The board's fees a year at a bank of `assets` dollars of its opening: its directors, one more for each doubling past the config's size, each paid by the bank's size. Dollars at opening prices. */
export function boardFees(config: OperationsConfig, assets: number): number {
  const { board } = config;
  const more = assets > board.from ? Math.floor(log(assets / board.from) / log(2)) : 0;
  const directors = Math.min(board.most, board.directors + more);
  return directors * board.fee * Math.max(board.lowest, pow(Math.max(assets, 1) / board.reference, board.elasticity));
}

/** The expense line each part is booked to. */
function lineOf(config: OperationsConfig, part: CostPart): string {
  switch (part) {
    case 'headOffice':
    case 'fitOut':
    case 'offices':
    case 'atms':
    case 'equipment':
      return config.lines.premises;
    case 'core':
    case 'digital':
    case 'origination':
    case 'upgrades':
    case 'projects':
      return config.lines.platforms;
    case 'backOffice':
    case 'audit':
    case 'advice':
      return config.lines.professional;
    default:
      return config.lines.other;
  }
}

/** The month's costs, paid in cash, each part to its expense line; and kept for the read model. */
export function payOperations(catalog: Catalog, markets: MarketModel | null, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens' | 'backOffice'>, period: number): void {
  const config = catalog.config.operations;
  const parts = operationsMonth(catalog, markets, state, decided, period, state.operations.month);
  const byAccount = new Map<string, number>();
  COST_PARTS.forEach((part, i) => {
    const amount = Math.max(0, roundHalfAway(parts[i] as number));
    parts[i] = amount;
    const line = lineOf(config, part);
    const account = catalog.config.opex.lines.find((entry) => entry.id === line)?.account;
    if (!account) throw new RangeError(`costs/operations.json: "${line}" is not an expense line`);
    byAccount.set(account, (byAccount.get(account) ?? 0) + amount);
  });
  const lines: PostingLine[] = [];
  let total = 0;
  for (const [account, amount] of [...byAccount.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (amount <= 0) continue;
    lines.push(debit(account, cents(amount)));
    total += amount;
  }
  state.operations.fitOutDue = 0;
  state.technology.due = 0;
  if (total <= 0) return;
  lines.push(credit(catalog.roles.cash, cents(total)));
  post(catalog.chart, state.bank.ledger, { period, phase: 'opex', source: 'operations.paid', lines });
}

/** Read model for Operations > Back office and outsourcing, Vendors and Facilities (19 §3). Dollars at today's prices; a month's costs as a year at its pace. */
export interface OperationsView {
  /** Each part of what the bank runs on: its expense line and last month's cost as a year. */
  readonly parts: readonly { readonly id: CostPart; readonly line: string; readonly annual: number }[];
  readonly annual: number;
  /** Over the bank's assets at the last month end; null before it has any. */
  readonly ofAssets: number | null;
  readonly headOffice: {
    readonly seats: number;
    /** Space leased and not yet ready. */
    readonly coming: readonly { readonly seats: number; readonly ready: number }[];
    readonly people: number;
    /** The share its people stand over its seats as they now stand, and the most that counts. */
    readonly crowding: number;
    readonly squareFeet: number;
    /** The price of space in its county against the nation's, and its rent a square foot a year. */
    readonly spaceIndex: number;
    readonly rent: number;
  };
  readonly platforms: {
    /** By platform (`PLATFORMS`): the tier in force (Operations > Technology and systems has the rest). */
    readonly tiers: readonly PlatformTier[];
    readonly accounts: number;
    readonly users: number;
    /** By kind of loan the bank lends in: last month's applications. */
    readonly origination: readonly { readonly family: string; readonly applications: number }[];
  };
  readonly backOffice: readonly {
    readonly id: BackOfficeFunction;
    readonly name: string;
    /** As the month was decided, and as the player has set it for the coming month. */
    readonly sourcing: Sourcing;
    readonly ownSourcing: Sourcing;
    /** A year of the vendor's fees, or of what is bought beside the bank's own people; the people it needs in-house. */
    readonly annual: number;
    readonly people: number;
    readonly quality: number;
  }[];
  readonly board: { readonly directors: number; readonly annual: number };
}

export function operationsView(catalog: Catalog, markets: MarketModel | null, state: GameState): OperationsView {
  const config = catalog.config.operations;
  const month = state.meta.monthIndex;
  const growth = priceLevel(catalog, month);
  const decided = state.decisions ?? state.settings;
  // What is spent once (a fit-out, a conversion, an upgrade put in) is shown as spent, not as a year at its pace.
  const parts = COST_PARTS.map((id, i) => ({ id, line: lineOf(config, id), annual: id === 'fitOut' || id === 'projects' ? (state.operations.month[i] as number) / CENTS : ((state.operations.month[i] as number) / CENTS) * MONTHS_PER_YEAR }));
  const annual = parts.reduce((sum, part) => sum + part.annual, 0);
  const balances = state.bank.ledger.balances;
  const assets = totalAssets(catalog, balances) / CENTS;
  const loans = grossLoans(catalog, balances) / CENTS;
  const people = peopleOnStaff(state);
  const prices = state.staff.prices;
  const volumes = platformVolumes(catalog, state, decided);
  const index = spaceIndex(config, markets?.assets ?? null, state.setup.homeCounty);
  const staffing = STAFFED_FUNCTIONS.map((_, k) => ((state.staff.required[k] as number) > 0 ? (state.staff.headcount[k] as number) / (state.staff.required[k] as number) : 1));
  const { board } = config;
  const more = assets / growth > board.from ? Math.floor(log(assets / growth / board.from) / log(2)) : 0;
  return {
    parts,
    annual,
    ofAssets: assets > 0 ? annual / assets : null,
    headOffice: {
      seats: state.operations.seats,
      coming: state.operations.leases.map((lease) => ({ ...lease })),
      people: state.operations.atHead,
      crowding: state.operations.seats > 0 ? Math.max(0, state.operations.atHead / state.operations.seats - 1) : 0,
      squareFeet: state.operations.seats * config.headquarters.squareFeetPerSeat,
      spaceIndex: index,
      rent: config.space.officeRent * index * growth,
    },
    platforms: {
      tiers: PLATFORMS.map((platform) => tierOf(state.technology, platform)),
      accounts: volumes.accounts,
      users: volumes.accounts * config.platforms.usersPerAccount,
      origination: catalog.families.flatMap((family, f) => (volumes.lendsIn[f] ? [{ family, applications: volumes.applications[f] as number }] : [])),
    },
    backOffice: BACK_OFFICE_FUNCTIONS.map((id) => {
      const sourcing = sourcingOf(decided, id);
      const entry = config.backOffice[id];
      const inHouse = sourcing === 'inHouse';
      const k = STAFFED_FUNCTIONS.indexOf(entry.inHouse.function);
      return {
        id,
        name: entry.name,
        sourcing,
        ownSourcing: sourcingOf(state.settings, id),
        annual: inHouse ? entry.inHouse.tools * growth : outsourcedFee(config, id, assets, loans, people, growth),
        people: inHouse ? inHousePeople(config, id, { assets: assets / prices, loans: loans / prices, employees: people }) : 0,
        quality: backOfficeQuality(config, id, sourcing, assets / prices, staffing[k] ?? 1),
      };
    }),
    board: { directors: Math.min(board.most, board.directors + more), annual: boardFees(config, assets / growth) * growth },
  };
}
