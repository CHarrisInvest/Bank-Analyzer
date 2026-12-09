/**
 * The bank's offices (05_markets_and_geography.md §9, 13_costs_staffing_operations.md §7,
 * 10_capital_and_regulation.md §7 and §11): deciding to open a leased branch or a loan
 * production office, the months it takes, what it costs to open and to run, and the first
 * office in a new state. Opening an office is always the player's own decision
 * (26_automation_and_delegation.md §4).
 */
import { PCA_CATEGORIES, type Charter, type OfficeKind, type PcaCategory } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { AddedCosts } from '../bank/opex';
import { pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { addCounty, type Guest } from '../markets/guest';
import type { MarketModel } from '../markets/model';
import type { OfficeLimits, OfficeOrder } from './decisions';
import { applicationCost, applicationMonths, applicationOdds, fileApplication, KIND_AT } from './applications';
import { restrictionsOf } from './enforcement';
import type { ChangeEntry, GameState } from './state';

/** "Larch County, CA", or the county's name alone where the game was given no states. */
export function countyLabel(markets: MarketModel, county: number): string {
  const entry = markets.assets.geo.counties[county];
  if (!entry) throw new RangeError(`there is no county at position ${county}`);
  const abbr = markets.assets.states?.states[entry.state]?.abbr;
  return abbr ? `${entry.name}, ${abbr}` : entry.name;
}

const stateOf = (markets: MarketModel, county: number): number => markets.assets.geo.counties[county]?.state ?? -1;

/** A branch needs the regulator's approval, and a bank short of capital does not get it. Judged on the last month end; a bank that has not closed a month is as it was chartered. */
export function branchesAllowed(catalog: Catalog, state: GameState): boolean {
  const category: PcaCategory = state.summaries[state.summaries.length - 1]?.category ?? 'wellCapitalized';
  return PCA_CATEGORIES.indexOf(category) <= PCA_CATEGORIES.indexOf(catalog.config.offices.branchApplication.lowestCategory);
}

/** What a patch that opens offices is checked against; null for a bank that is not in the county markets. */
/**
 * What the bank's lenders can close in a month by kind of loan, cents, in the order of
 * `catalog.families` (07_lending_and_credit.md §4; a figure for each office until staffing sets
 * it). A bank that is not in the county markets has its one office.
 */
export function lendingCapacityOf(catalog: Catalog, guest: Guest | null): Float64Array {
  const { capacity } = catalog.config.funnel;
  const branches = guest ? guest.branches.reduce((sum, count) => sum + count, 0) : 1;
  const loanOffices = guest ? guest.loanOffices.reduce((sum, count) => sum + count, 0) : 0;
  return Float64Array.from(catalog.families, (family) => (branches * capacity.branch[family] + loanOffices * capacity.lpo[family]) * 100);
}

export function officeLimits(catalog: Catalog, markets: MarketModel | null, state: GameState): OfficeLimits | null {
  if (!markets || !state.franchise) return null;
  const wait = catalog.config.applications.reapplyMonths;
  const waiting = state.applications.decided.filter((entry) => entry.kind === KIND_AT.branch && entry.granted === 0 && entry.decided > state.meta.monthIndex - wait).map((entry) => Number(entry.target));
  return { counties: markets.counties, underWay: state.franchise.opening.length, branchesAllowed: branchesAllowed(catalog, state), restricted: restrictionsOf(catalog, state, state.meta.monthIndex).activitiesBarredBy !== null, branchesWaiting: waiting };
}

/** The states the bank has an office in. */
function statesOpen(markets: MarketModel, guest: Guest): Set<number> {
  const states = new Set<number>();
  guest.counties.forEach((county, k) => {
    if ((guest.branches[k] as number) + (guest.loanOffices[k] as number) > 0) states.add(stateOf(markets, county));
  });
  return states;
}

/**
 * Start of a month: offices whose day has come open, and the offices decided for this month are
 * started. A county the bank is entering is counted among its counties from the day it decides,
 * with no office there yet, so that what it will face there is known by the time it opens.
 */
export function advanceOffices(catalog: Catalog, markets: MarketModel, state: GameState, orders: readonly OfficeOrder[], month: number, changes: ChangeEntry[]): void {
  const guest = state.franchise;
  if (!guest) return;
  const S = markets.segments.length;
  const M = markets.loanMarkets.length;
  const note = (control: string, county: number) => changes.push({ month, area: 'corporate', mode: 'manual', kind: 'action', control, to: countyLabel(markets, county), unit: 'text' });
  const waiting: Guest['opening'] = [];
  for (const office of guest.opening) {
    // A branch opens once the regulator has approved it.
    if (office.opens > month || office.approved < 0) {
      waiting.push(office);
      continue;
    }
    const k = addCounty(guest, office.county, S, M);
    if (office.kind === 'branch') guest.branches[k] = (guest.branches[k] as number) + 1;
    else guest.loanOffices[k] = (guest.loanOffices[k] as number) + 1;
    note(`office.opened.${office.kind}`, office.county);
  }
  // A projection carries no markets to survey: as a branch opens, its survey moves by what that opening was reckoned to do to it.
  if (guest.surveyAhead.length > 0) {
    const later: Guest['surveyAhead'] = [];
    for (const entry of guest.surveyAhead) {
      if (entry.opens > month) {
        later.push(entry);
        continue;
      }
      for (const [kind, by] of Object.entries(entry.survey)) if (guest.survey[kind] !== undefined) guest.survey[kind] = Math.max(0, (guest.survey[kind] as number) + by);
      for (const [kind, by] of Object.entries(entry.range)) {
        const range = guest.surveyRange[kind];
        if (range) guest.surveyRange[kind] = { p10: Math.max(0, range.p10 + by.p10), median: Math.max(0, range.median + by.median), p90: Math.max(0, range.p90 + by.p90) };
      }
    }
    guest.surveyAhead = later;
  }
  // The states the bank has an office in or under way, before this month's: a state bank's first branch in another state waits for the host state's notice.
  const states = statesOpen(markets, guest);
  for (const office of waiting) states.add(stateOf(markets, office.county));
  for (const order of orders) {
    const lead = catalog.config.offices.kinds[order.kind].leadMonths;
    waiting.push({ county: order.county, kind: order.kind, started: month, opens: month + lead, approved: order.kind === 'lpo' ? month : -1 });
    addCounty(guest, order.county, S, M);
    note(`office.started.${order.kind}`, order.county);
    const home = stateOf(markets, order.county);
    // A branch is an application to the bank's regulator (10 §7), decided within the months its opening takes.
    if (order.kind === 'branch') fileApplication(catalog, state, 'branch', String(order.county), month, changes, { extraMonths: hostStateMonths(catalog, state.setup.charter, states.has(home)) });
    states.add(home);
  }
  guest.opening = waiting;
}

/** The months a branch waits for its host state's notice: a state bank's first office in another state (10 §11). */
export function hostStateMonths(catalog: Catalog, charter: Charter, inState: boolean): number {
  return charter === 'national' || inState ? 0 : catalog.config.applications.hostState.months;
}

/**
 * What the bank's offices cost this month beyond the fixed expense lines, which already carry
 * its first branch and its home state: a year's running cost of every other open office and of
 * every other state, and what is spent once on the offices started this month.
 */
export function officeCosts(catalog: Catalog, markets: MarketModel, state: GameState, month: number): AddedCosts | undefined {
  const guest = state.franchise;
  if (!guest) return undefined;
  const { kinds, oneTimeLine, newState } = catalog.config.offices;
  const annual: Record<string, number> = {};
  const oneTime: Record<string, number> = {};
  const add = (into: Record<string, number>, line: string, amount: number) => {
    if (amount > 0) into[line] = (into[line] ?? 0) + amount;
  };
  const branches = guest.branches.reduce((sum, count) => sum + count, 0);
  const loanOffices = guest.loanOffices.reduce((sum, count) => sum + count, 0);
  for (const line of Object.keys(kinds.branch.annual)) add(annual, line, (kinds.branch.annual[line] as number) * Math.max(0, branches - 1));
  for (const line of Object.keys(kinds.lpo.annual)) add(annual, line, (kinds.lpo.annual[line] as number) * loanOffices);
  const states = statesOpen(markets, guest);
  add(annual, newState.line, newState.annual * (state.setup.charter === 'national' ? newState.nationalCharterShare : 1) * Math.max(0, states.size - 1));
  // In the order decided: an office is paid for once it is committed to (a loan production office as it is started, a branch once approved), and the first office committed to in a state the bank is not in pays for entering it.
  for (const office of guest.opening) {
    if (office.approved < 0) continue;
    const home = stateOf(markets, office.county);
    if (office.approved === month) {
      add(oneTime, oneTimeLine, kinds[office.kind].oneTime);
      if (!states.has(home)) add(oneTime, newState.line, newState.oneTime);
    }
    states.add(home);
  }
  return { annual, oneTime };
}

/** What opening an office in a county would take and cost, for the planner. Dollars of the month asked about. */
export interface OfficeQuote {
  readonly county: number;
  readonly kind: OfficeKind;
  /** False where the bank cannot start this office now, with the reason. */
  readonly allowed: boolean;
  readonly reason: 'notInMarkets' | 'tooManyUnderWay' | 'undercapitalized' | null;
  readonly leadMonths: number;
  /** The month the office would open if decided now. */
  readonly opens: number;
  readonly oneTime: number;
  /** A year of running it once open, by expense line. */
  readonly annual: Readonly<Record<string, number>>;
  /** Set when it would be the bank's first office in the county's state. */
  readonly newState: { readonly oneTime: number; readonly annual: number } | null;
  /** A branch's application: the months to its decision (a state bank's first branch in a state waits for the host state's notice), what preparing it costs, and its odds today; null for a loan production office, which needs none. */
  readonly application: { readonly months: number; readonly cost: number; readonly odds: number } | null;
}

export function officeQuote(catalog: Catalog, markets: MarketModel, state: GameState, county: number, kind: OfficeKind): OfficeQuote {
  const { kinds, newState, maxUnderWay } = catalog.config.offices;
  const guest = state.franchise;
  const growth = pow(1 + catalog.config.opex.annualGrowth, state.meta.monthIndex / MONTHS_PER_YEAR);
  const setting = kinds[kind];
  const states = guest ? statesOpen(markets, guest) : new Set<number>();
  for (const office of guest?.opening ?? []) states.add(stateOf(markets, office.county));
  for (const order of state.settings.offices) states.add(stateOf(markets, order.county));
  const entering = guest !== null && !states.has(stateOf(markets, county));
  const reason = !guest ? 'notInMarkets' : guest.opening.length + state.settings.offices.length >= maxUnderWay ? 'tooManyUnderWay' : kind === 'branch' && !branchesAllowed(catalog, state) ? 'undercapitalized' : null;
  return {
    county,
    kind,
    allowed: reason === null,
    reason,
    leadMonths: setting.leadMonths,
    opens: state.meta.monthIndex + setting.leadMonths,
    oneTime: setting.oneTime * growth,
    annual: Object.fromEntries(Object.keys(setting.annual).map((line) => [line, (setting.annual[line] as number) * growth])),
    newState: entering ? { oneTime: newState.oneTime * growth, annual: newState.annual * (state.setup.charter === 'national' ? newState.nationalCharterShare : 1) * growth } : null,
    application: kind === 'branch' ? { months: applicationMonths(catalog, state, 'branch', String(county)) + hostStateMonths(catalog, state.setup.charter, !entering), cost: applicationCost(catalog, 'branch', String(county)) * growth, odds: applicationOdds(catalog, state, 'branch').odds } : null,
  };
}

/** The bank's place in one of its counties, for the Network screen. Dollars. */
export interface NetworkCounty {
  readonly county: number;
  readonly label: string;
  readonly branches: number;
  readonly loanOffices: number;
  readonly deposits: number;
  readonly loans: number;
}

export interface NetworkView {
  readonly counties: readonly NetworkCounty[];
  /** Offices decided and not yet open, in the order decided. */
  readonly opening: readonly { readonly county: number; readonly label: string; readonly kind: OfficeKind; readonly started: number; readonly opens: number }[];
  /** Offices queued to start when the month is advanced. */
  readonly queued: readonly { readonly county: number; readonly label: string; readonly kind: OfficeKind }[];
  readonly branches: number;
  readonly loanOffices: number;
  /** States the bank has an office in. */
  readonly states: number;
  /** A year of what its offices beyond the first branch, and its states beyond the first, cost to run, by expense line. */
  readonly annualCost: Readonly<Record<string, number>>;
}

/** Null for a bank that is not in the county markets. */
export function networkView(catalog: Catalog, markets: MarketModel | null, state: GameState): NetworkView | null {
  const guest = state.franchise;
  if (!markets || !guest) return null;
  const S = markets.segments.length;
  const M = markets.loanMarkets.length;
  const sum = (list: readonly number[], from: number, count: number) => {
    let total = 0;
    for (let i = from; i < from + count; i++) total += list[i] as number;
    return total;
  };
  const growth = pow(1 + catalog.config.opex.annualGrowth, state.meta.monthIndex / MONTHS_PER_YEAR);
  const costs = officeCosts(catalog, markets, state, -1);
  return {
    counties: guest.counties.map((county, k) => ({ county, label: countyLabel(markets, county), branches: guest.branches[k] as number, loanOffices: guest.loanOffices[k] as number, deposits: sum(guest.deposits, k * S, S), loans: sum(guest.loans, k * M, M) })),
    opening: guest.opening.map((office) => ({ ...office, label: countyLabel(markets, office.county) })),
    queued: state.settings.offices.map((order) => ({ ...order, label: countyLabel(markets, order.county) })),
    branches: guest.branches.reduce((total, count) => total + count, 0),
    loanOffices: guest.loanOffices.reduce((total, count) => total + count, 0),
    states: statesOpen(markets, guest).size,
    annualCost: Object.fromEntries(Object.keys(costs?.annual ?? {}).map((line) => [line, ((costs?.annual[line] as number) ?? 0) * growth])),
  };
}
