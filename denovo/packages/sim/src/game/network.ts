/**
 * The bank's offices (05_markets_and_geography.md §9, 13_costs_staffing_operations.md §7,
 * 10_capital_and_regulation.md §7 and §11): opening an office of any kind, leased, bought or
 * built, the months it takes and what it costs; closing one on notice, selling a branch with its
 * deposits to another bank, moving one to another site in its county, remodelling one, and
 * converting a loan production office to a branch; the first office in a new state; and what each
 * office earns and costs, read for the planner and the branches' table. Every one of these is the
 * player's own decision (26_automation_and_delegation.md §4).
 *
 * What is bought is capitalized as it is committed to (`premises.ts`): a branch once the regulator
 * approves it, any other office as it is started; an office's people are staff's (`staffing.ts`),
 * its running costs premises' (`operations.ts`).
 */
import { BRANCH_KINDS, PCA_CATEGORIES, STAFFED_FUNCTIONS, type Charter, type OfficeAction, type OfficeKind, type PcaCategory, type Tenure } from '@denovo/config';
import { credit, debit, openPeriod, post, type PostingLine } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { paidRate, takeDepositShare } from '../bank/deposit-book';
import { treasuryYield } from '../bank/market-rates';
import type { AddedCosts } from '../bank/opex';
import { pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryState } from '../industry/state';
import { addCounty, DEPOSIT_MARKET, DM, type Guest } from '../markets/guest';
import { BANK, type MarketAssets, type MarketModel } from '../markets/model';
import type { MarketState } from '../markets/state';
import { applicationCost, applicationMonths, applicationOdds, fileApplication, KIND_AT } from './applications';
import { priceLevel } from './compliance';
import type { OfficeActionOrder, OfficeLimits, OfficeOrder, PlayerDecisions } from './decisions';
import { restrictionsOf } from './enforcement';
import { officeRent, officeRunning, platformsPerAccount } from './operations';
import { addOffice, capitalize, conditionOf, constructionIndex, depreciationIn, digitalSteps, netBook, officeOutlay, syncGuest, takesDeposits, tenuresOf, type Office, type PremisesWork } from './premises';
import { depositAccountCount, functionPay, wageIndexes } from './staffing';
import type { ChangeEntry, GameState } from './state';

const CENTS = 100;
const BRANCHES = STAFFED_FUNCTIONS.indexOf('branches');

/** "Larch County, CA", or the county's name alone where the game was given no states. */
export function countyLabel(markets: MarketModel, county: number): string {
  const entry = markets.assets.geo.counties[county];
  if (!entry) throw new RangeError(`there is no county at position ${county}`);
  const abbr = markets.assets.states?.states[entry.state]?.abbr;
  return abbr ? `${entry.name}, ${abbr}` : entry.name;
}

const stateOf = (markets: MarketModel, county: number): number => markets.assets.geo.counties[county]?.state ?? -1;

/** True for a kind of office that needs the regulator's approval as a branch does (10 §7). */
export const needsApproval = (kind: OfficeKind): boolean => BRANCH_KINDS.includes(kind);

/** A branch needs the regulator's approval, and a bank short of capital does not get it. Judged on the last month end; a bank that has not closed a month is as it was chartered. */
export function branchesAllowed(catalog: Catalog, state: GameState): boolean {
  const category: PcaCategory = state.summaries[state.summaries.length - 1]?.category ?? 'wellCapitalized';
  return PCA_CATEGORIES.indexOf(category) <= PCA_CATEGORIES.indexOf(catalog.config.offices.branchApplication.lowestCategory);
}

/** The bank that would buy a branch in a county: the largest bank there still open; -1 where there is none (or no markets to look in). */
export function buyerIn(markets: MarketModel | null, held: MarketState | null, banks: IndustryState | null, county: number): number {
  if (!markets || !held || !banks || county < 0) return -1;
  const S = markets.segments.length;
  let best = -1;
  let most = 0;
  for (let h = markets.countyStart[county] as number; h < (markets.countyStart[county + 1] as number); h++) {
    if ((markets.holderKind[h] as number) !== BANK) continue;
    const owner = held.owner[markets.holderOwner[h] as number] as number;
    if ((banks.closed[owner] as number) >= 0) continue;
    let deposits = 0;
    for (let s = 0; s < S; s++) deposits += held.deposits[h * S + s] as number;
    if (deposits > most) {
      most = deposits;
      best = owner;
    }
  }
  return best;
}

/** Offices being replaced by one under way (moved, or converted), by id. */
function beingReplaced(guest: Guest | null): Set<number> {
  return new Set((guest?.opening ?? []).filter((entry) => entry.replaces >= 0).map((entry) => entry.replaces));
}

/** What a patch that opens or acts on offices is checked against; null for a bank that is not in the county markets. */
export function officeLimits(catalog: Catalog, markets: MarketModel | null, state: GameState): OfficeLimits | null {
  if (!markets || !state.franchise) return null;
  const wait = catalog.config.applications.reapplyMonths;
  const waiting = state.applications.decided.filter((entry) => entry.kind === KIND_AT.branch && entry.granted === 0 && entry.decided > state.meta.monthIndex - wait).map((entry) => Number(entry.target));
  const replaced = beingReplaced(state.franchise);
  return {
    counties: markets.counties,
    underWay: state.franchise.opening.length,
    branchesAllowed: branchesAllowed(catalog, state),
    restricted: restrictionsOf(catalog, state, state.meta.monthIndex).activitiesBarredBy !== null,
    branchesWaiting: waiting,
    offices: state.premises.offices.map((office) => ({ id: office.id, kind: office.kind, main: office.main, busy: office.closes >= 0 || office.remodelDone >= 0 || replaced.has(office.id), buyer: buyerIn(markets, state.markets, state.industry, office.county) >= 0 })),
  };
}

/** The states the bank has an office in. */
export function statesOpen(markets: MarketModel, state: GameState): Set<number> {
  const states = new Set<number>();
  for (const office of state.premises.offices) if (office.county >= 0) states.add(stateOf(markets, office.county));
  return states;
}

/** Posts the lines of something done to the bank's offices, balanced against its cash. */
function postAgainstCash(catalog: Catalog, state: GameState, source: string, lines: PostingLine[], net: number): void {
  if (lines.length === 0) return;
  if (net > 0) lines.push(credit(catalog.roles.cash, cents(net)));
  else if (net < 0) lines.push(debit(catalog.roles.cash, cents(-net)));
  post(catalog.chart, state.bank.ledger, { period: openPeriod(state.bank.ledger), phase: 'lockDecisions', source, lines });
}

/** The account of an expense line of `costs/opex.json`. */
function lineAccount(catalog: Catalog, line: string): string {
  const account = catalog.config.opex.lines.find((entry) => entry.id === line)?.account;
  if (!account) throw new RangeError(`"${line}" is not an expense line`);
  return account;
}

/** What is bought for an office, capitalized and paid for: the month it is committed to. Returns cents spent. */
function buyFor(catalog: Catalog, state: GameState, owner: number, outlay: { readonly fitOut: number; readonly building: number; readonly land: number }, month: number, from: number, tenure: Tenure): number {
  const spent = capitalize(catalog.config.offices, state.premises, owner, outlay, month, from, tenure === 'lease' ? catalog.config.offices.leaseMonths : 0);
  if (spent > 0) {
    state.premises.month.spent += spent;
    postAgainstCash(catalog, state, 'premises.bought', [debit(catalog.roles.premisesCost, cents(spent))], spent);
  }
  return spent;
}

/** An office's share of what the bank holds in its county: its weight among the offices there that take deposits, as they have aged. */
function depositShareOf(catalog: Catalog, state: GameState, office: Office, month: number): number {
  if (!takesDeposits(office.kind)) return 0;
  const weight = catalog.config.marketDynamics.entrant.limitedOfficeWeight;
  const worth = (other: Office) => (other.kind === 'branch' ? 1 : weight) * conditionOf(catalog.config.offices, other, month);
  let all = 0;
  for (const other of state.premises.offices) if (other.county === office.county && takesDeposits(other.kind)) all += worth(other);
  return all > 0 ? worth(office) / all : 0;
}

/** What the people of a branch let go cost in severance, cents, and how many there were: its share of the branches function's people. */
function branchPeople(catalog: Catalog, markets: MarketModel | null, state: GameState, office: Office): { people: number; severance: number } {
  const shares = catalog.config.offices.kinds;
  let staffed = 0;
  for (const other of state.premises.offices) staffed += shares[other.kind].staffShare;
  const own = shares[office.kind].staffShare;
  if (!(own > 0) || !(staffed > 0)) return { people: 0, severance: 0 };
  const people = ((state.staff.headcount[BRANCHES] as number) * own) / staffed;
  const monthly = (functionPay(catalog.config.staffing, 'branches', state.staff.assets) * wageIndexes(catalog.config.staffing, markets, state).offices * state.staff.payIndex * CENTS) / MONTHS_PER_YEAR;
  return { people, severance: people * monthly * catalog.config.staffing.hiring.severanceMonths };
}

/**
 * An office leaves the bank's books: a lease bought out (unless `keepLease`), a building owned sold,
 * a fit-out written off. `leaving` is the share of its deposits whose customers go with it, to the
 * county's other holders in this month's clearing; `severance` whether its people are let go.
 * Returns what was gained or lost on its premises, cents.
 */
function retire(catalog: Catalog, markets: MarketModel | null, state: GameState, office: Office, month: number, work: PremisesWork, leaving: number, severance: boolean, keepLease: boolean): number {
  const config = catalog.config.offices;
  const premises = state.premises;
  const guest = state.franchise;
  // Its customers who go: what the county's holders take in the clearing.
  const share = depositShareOf(catalog, state, office, month);
  if (guest && markets && leaving > 0 && share > 0) {
    const k = guest.counties.indexOf(office.county);
    const S = markets.segments.length;
    if (k >= 0) {
      const amounts = Float64Array.from({ length: S }, (_, s) => (guest.deposits[k * S + s] as number) * share * leaving);
      work.leaving.push({ county: office.county, amounts });
      for (const amount of amounts) premises.month.lost += amount;
    }
  }
  const lines: PostingLine[] = [];
  let net = 0;
  // Its lease, bought out at a share of the rent still owed.
  if (office.tenure === 'lease' && !keepLease) {
    const left = Math.max(0, office.leaseEnds - month);
    const rent = (officeRent(catalog.config.operations, markets?.assets ?? null, office.county, office.kind) * priceLevel(catalog, month) * CENTS) / MONTHS_PER_YEAR;
    const buyout = Math.max(0, roundHalfAway(left * rent * config.closing.leaseBuyout));
    if (buyout > 0) {
      lines.push(debit(lineAccount(catalog, config.oneTimeLine), cents(buyout)));
      net += buyout;
      premises.month.buyouts += buyout;
    }
  }
  // What it owns: land and building sold at what prices have made of their cost, the fit-out written off.
  let cost = 0;
  let accumulated = 0;
  let proceeds = 0;
  premises.assets = premises.assets.filter((asset) => {
    if (asset.owner !== office.id) return true;
    cost += asset.cost;
    accumulated += asset.accumulated;
    if (asset.kind === 'land' || asset.kind === 'building') proceeds += roundHalfAway(asset.cost * (priceLevel(catalog, month) / priceLevel(catalog, asset.bought)) * config.closing.saleValue);
    return false;
  });
  const gain = proceeds - (cost - accumulated);
  if (cost > 0) {
    if (accumulated > 0) lines.push(debit(catalog.roles.accumulatedDepreciation, cents(accumulated)));
    lines.push(credit(catalog.roles.premisesCost, cents(cost)));
    if (gain > 0) lines.push(credit(catalog.roles.premisesGains, cents(gain)));
    else if (gain < 0) lines.push(debit(catalog.roles.premisesGains, cents(-gain)));
    net -= proceeds;
    premises.month.gains += gain;
  }
  // Its people, let go with severance.
  if (severance) {
    const cut = branchPeople(catalog, markets, state, office);
    if (cut.people > 0) {
      state.staff.headcount[BRANCHES] = Math.max(0, (state.staff.headcount[BRANCHES] as number) - cut.people);
      const paid = Math.max(0, roundHalfAway(cut.severance));
      if (paid > 0) {
        lines.push(debit(lineAccount(catalog, catalog.config.staffing.line), cents(paid)));
        net += paid;
      }
    }
  }
  postAgainstCash(catalog, state, 'premises.closed', lines, net);
  premises.offices = premises.offices.filter((other) => other.id !== office.id);
  return gain;
}

/** What a branch's deposits fetch from a buyer (13 §7.3): a premium on accounts without a term that rises with rates, within its bounds, and a share of it on certificates. */
export function depositPremium(catalog: Catalog, fedFunds: number, certificate: boolean): number {
  const { base, perPolicyRate, lowest, highest, certificateShare } = catalog.config.offices.sale;
  const core = Math.min(highest, Math.max(lowest, base + perPolicyRate * fedFunds));
  return certificate ? core * certificateShare : core;
}

/** Sells a branch with its deposits, people and premises to the largest bank in its county, for a premium on the deposits. */
function sellOffice(catalog: Catalog, markets: MarketModel | null, state: GameState, office: Office, month: number, work: PremisesWork, changes: ChangeEntry[]): void {
  const guest = state.franchise;
  if (!guest || !markets) return;
  const S = markets.segments.length;
  const k = guest.counties.indexOf(office.county);
  const share = depositShareOf(catalog, state, office, month);
  const all = catalog.depositSegments.length;
  const amounts = new Float64Array(S);
  const shares = new Float64Array(all);
  for (let s = 0; s < S; s++) {
    let total = 0;
    for (let j = 0; j < guest.counties.length; j++) total += guest.deposits[j * S + s] as number;
    const amount = k >= 0 ? (guest.deposits[k * S + s] as number) * share : 0;
    amounts[s] = amount;
    shares[s] = total > 0 ? amount / total : 0;
  }
  const book = state.bank.deposits;
  const taken = takeDepositShare(catalog, book, shares);
  const lines: PostingLine[] = [];
  let handed = 0;
  let premium = 0;
  catalog.deposits.forEach((p, i) => {
    const amount = taken[i] as number;
    if (amount <= 0) return;
    lines.push(debit(p.ledger.balance, cents(amount), { product: p.id, kind: 'sold' }));
    handed += amount;
    premium += amount * depositPremium(catalog, state.rates.fedFunds, p.type === 'time');
  });
  premium = Math.max(0, roundHalfAway(premium));
  // What they were, in the county: the bank holds them no more there.
  let sold = 0;
  for (let s = 0; s < S; s++) {
    if (k >= 0) guest.deposits[k * S + s] = Math.max(0, (guest.deposits[k * S + s] as number) - (amounts[s] as number));
    sold += amounts[s] as number;
  }
  // The buyer takes the premises at their value in the books, and the branch's people.
  const premises = state.premises;
  let cost = 0;
  let accumulated = 0;
  premises.assets = premises.assets.filter((asset) => {
    if (asset.owner !== office.id) return true;
    cost += asset.cost;
    accumulated += asset.accumulated;
    return false;
  });
  if (cost > 0) {
    if (accumulated > 0) lines.push(debit(catalog.roles.accumulatedDepreciation, cents(accumulated)));
    lines.push(credit(catalog.roles.premisesCost, cents(cost)));
  }
  if (premium > 0) lines.push(credit(catalog.roles.premisesGains, cents(premium)));
  const people = branchPeople(catalog, markets, state, office).people;
  state.staff.headcount[BRANCHES] = Math.max(0, (state.staff.headcount[BRANCHES] as number) - people);
  postAgainstCash(catalog, state, 'premises.sold', lines, handed - premium - (cost - accumulated));
  premises.month.premiums += premium;
  premises.month.sold += sold;
  const bank = buyerIn(markets, state.markets, state.industry, office.county);
  if (bank >= 0) work.sold.push({ county: office.county, bank, amounts });
  premises.offices = premises.offices.filter((other) => other.id !== office.id);
  premises.past.push({ id: office.id, county: office.county, kind: office.kind, month, how: 'sold', deposits: sold, gain: premium / CENTS });
  changes.push({ month, area: 'branchNetwork', mode: 'manual', kind: 'action', control: `office.sold.${office.kind}`, to: countyLabel(markets, office.county), unit: 'text' });
}

/** What a closed office's customers do: the share of its deposits that leaves the bank, less where another office of the bank that takes deposits stands in the county, and less with better digital banking. */
export function closingLoss(catalog: Catalog, state: GameState, office: Office): number {
  const { depositLoss, nearby, digital } = catalog.config.offices.closing;
  const others = state.premises.offices.some((other) => other.id !== office.id && other.county === office.county && takesDeposits(other.kind) && other.closes < 0);
  return depositLoss * (others ? nearby : 1) * Math.max(0, 1 - digital * digitalSteps(state));
}

/**
 * Start of a month (lock decisions): remodels done and leases renewed; offices whose notice has run
 * close; offices whose day has come open (one moved or converted taking the place of the old); this
 * month's actions are taken and its new offices started. A county the bank is entering is counted
 * among its counties from the day it decides, with no office there yet, so that what it will face
 * there is known by the time it opens. What is committed to this month is bought; the bank's place
 * in its counties follows its offices.
 */
export function advanceOffices(catalog: Catalog, markets: MarketModel, state: GameState, decided: Pick<PlayerDecisions, 'offices' | 'officeActions' | 'modes'>, month: number, changes: ChangeEntry[], work: PremisesWork): void {
  const guest = state.franchise;
  if (!guest) return;
  const config = catalog.config.offices;
  const premises = state.premises;
  const S = markets.segments.length;
  const M = markets.loanMarkets.length;
  const note = (control: string, county: number) => changes.push({ month, area: 'branchNetwork', mode: 'manual', kind: 'action', control, to: countyLabel(markets, county), unit: 'text' });
  // Offices whose notice has run close; their customers go in part, their people with severance.
  for (const office of premises.offices.filter((entry) => entry.closes >= 0 && entry.closes <= month)) {
    const loss = closingLoss(catalog, state, office);
    const share = depositShareOf(catalog, state, office, month);
    let deposits = 0;
    const k = guest.counties.indexOf(office.county);
    if (k >= 0) for (let s = 0; s < S; s++) deposits += (guest.deposits[k * S + s] as number) * share;
    const gain = retire(catalog, markets, state, office, month, work, loss, true, false);
    premises.past.push({ id: office.id, county: office.county, kind: office.kind, month, how: 'closed', deposits, gain: gain / CENTS });
    note(`office.closed.${office.kind}`, office.county);
  }
  const waiting: Guest['opening'] = [];
  for (const entry of guest.opening) {
    // A branch opens once the regulator has approved it.
    if (entry.opens > month || entry.approved < 0) {
      waiting.push(entry);
      continue;
    }
    addCounty(guest, entry.county, S, M);
    const old = entry.replaces >= 0 ? premises.offices.find((office) => office.id === entry.replaces) : undefined;
    if (old) {
      const converted = old.kind === 'lpo' && entry.kind !== 'lpo';
      // A loan production office grows into the branch in the same space, its lease kept; an office moved leaves its old site behind, most of its customers following.
      const gain = retire(catalog, markets, state, old, month, work, converted ? 0 : config.relocation.depositLoss, false, converted);
      premises.past.push({ id: old.id, county: old.county, kind: old.kind, month, how: converted ? 'converted' : 'relocated', deposits: 0, gain: gain / CENTS });
    }
    addOffice(catalog, premises, { id: entry.id, county: entry.county, kind: entry.kind, tenure: entry.tenure === 'lease' ? 'lease' : 'own', opened: month, main: old?.main ?? false }, month);
    note(old ? (old.kind === entry.kind ? `office.relocated.${entry.kind}` : `office.converted.${entry.kind}`) : `office.opened.${entry.kind}`, entry.county);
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
  const existing = statesOpen(markets, state);
  const states = new Set(existing);
  for (const entry of waiting) states.add(stateOf(markets, entry.county));
  const start = (county: number, kind: OfficeKind, tenure: Tenure, replaces: number, lead: number, control: string): void => {
    const id = premises.nextId++;
    const approval = needsApproval(kind);
    waiting.push({ id, county, kind, tenure, started: month, opens: month + lead, approved: approval ? -1 : month, replaces });
    addCounty(guest, county, S, M);
    note(control, county);
    const home = stateOf(markets, county);
    // A branch is an application to the bank's regulator (10 §7), decided within the months its opening takes.
    if (approval) {
      const application = fileApplication(catalog, state, 'branch', String(county), month, changes, { extraMonths: hostStateMonths(catalog, state.setup.charter, states.has(home)) });
      if (!existing.has(home)) application.stateEntry = true;
    }
    states.add(home);
  };
  for (const action of decided.officeActions) {
    const office = premises.offices.find((entry) => entry.id === action.office);
    if (!office) continue;
    switch (action.action) {
      case 'close':
        office.closes = month + config.closing.noticeMonths;
        note(`office.notice.${office.kind}`, office.county);
        break;
      case 'sell':
        sellOffice(catalog, markets, state, office, month, work, changes);
        break;
      case 'relocate': {
        const tenure = action.tenure ?? 'lease';
        const outlay = officeOutlay(catalog, markets.assets, office.county, office.kind, tenure, month);
        if (outlay) start(office.county, office.kind, tenure, office.id, outlay.leadMonths, `office.relocating.${office.kind}`);
        break;
      }
      case 'remodel': {
        const lease = config.kinds[office.kind].tenures.lease;
        const cost = lease.fitOut * config.remodel.costShare * constructionIndex(config, markets.assets, office.county) * priceLevel(catalog, month);
        office.remodelDone = month + config.remodel.months;
        buyFor(catalog, state, office.id, { fitOut: cost, building: 0, land: 0 }, month, office.remodelDone, office.tenure === 'lease' ? 'lease' : 'buy');
        // A remodel the network's rule ordered is its own, with the office's appeal and the level it turned on.
        if (action.ruled) changes.push({ month, area: 'branchNetwork', mode: decided.modes.branchNetwork, kind: 'action', control: `office.remodelling.${office.kind}`, to: countyLabel(markets, office.county), unit: 'text', reason: { code: 'officeWorn', value: action.ruled.condition, limit: action.ruled.limit } });
        else note(`office.remodelling.${office.kind}`, office.county);
        break;
      }
      case 'convert':
        if (office.kind === 'lpo') start(office.county, 'branch', 'lease', office.id, config.conversion.months, 'office.converting.lpo');
        break;
    }
  }
  for (const order of decided.offices) {
    const tenure = order.tenure ?? 'lease';
    const outlay = officeOutlay(catalog, markets.assets, order.county, order.kind, tenure, month);
    if (outlay) start(order.county, order.kind, tenure, -1, outlay.leadMonths, `office.started.${order.kind}`);
  }
  guest.opening = waiting;
  // What is committed to this month is bought: an office as it is started, a branch once approved. A loan production office converted to a branch is a fit-out alone.
  for (const entry of guest.opening) {
    if (entry.approved !== month) continue;
    const old = entry.replaces >= 0 ? premises.offices.find((office) => office.id === entry.replaces) : undefined;
    const converting = old !== undefined && old.kind === 'lpo' && entry.kind !== 'lpo';
    const outlay = converting
      ? { fitOut: config.kinds.branch.tenures.lease.fitOut * config.conversion.costShare * constructionIndex(config, markets.assets, entry.county) * priceLevel(catalog, month), building: 0, land: 0 }
      : officeOutlay(catalog, markets.assets, entry.county, entry.kind, entry.tenure, month);
    if (outlay) buyFor(catalog, state, entry.id, outlay, month, entry.opens, entry.tenure);
  }
  syncGuest(catalog, state, month);
}

/** The months a branch waits for its host state's notice: a state bank's first office in another state (10 §11). */
export function hostStateMonths(catalog: Catalog, charter: Charter, inState: boolean): number {
  return charter === 'national' || inState ? 0 : catalog.config.applications.hostState.months;
}

/**
 * What the bank's offices cost this month beyond running them, their premises bought and their
 * people (`operations.ts`, `premises.ts`, `staffing.ts`): a year of every state beyond its first,
 * and what entering a state costs once, as its first office there is committed to.
 */
export function officeCosts(catalog: Catalog, markets: MarketModel, state: GameState, month: number): AddedCosts | undefined {
  const guest = state.franchise;
  if (!guest) return undefined;
  const { newState } = catalog.config.offices;
  const annual: Record<string, number> = {};
  const oneTime: Record<string, number> = {};
  const add = (into: Record<string, number>, line: string, amount: number) => {
    if (amount > 0) into[line] = (into[line] ?? 0) + amount;
  };
  const states = statesOpen(markets, state);
  add(annual, newState.line, newState.annual * (state.setup.charter === 'national' ? newState.nationalCharterShare : 1) * Math.max(0, states.size - 1));
  // In the order decided: the first office committed to in a state the bank is not in pays for entering it.
  for (const entry of guest.opening) {
    if (entry.approved < 0) continue;
    const home = stateOf(markets, entry.county);
    if (entry.approved === month && !states.has(home)) add(oneTime, newState.line, newState.oneTime);
    states.add(home);
  }
  return { annual, oneTime };
}

/** One way of having an office in the planner: its months, what it costs once, a year of keeping it, and what it all comes to over the comparison's years. Dollars of the month asked about. */
export interface TenureQuote {
  readonly tenure: Tenure;
  readonly leadMonths: number;
  readonly fitOut: number;
  readonly property: number;
  /** A year once open: its rent (leased) or its building's taxes and upkeep (owned), and its depreciation. */
  readonly occupancy: number;
  readonly depreciation: number;
  /** The present value of what it costs over the comparison's years, net of what an owned building is worth at their end. */
  readonly presentCost: number;
}

/** What opening an office in a county would take and cost, for the planner. Dollars of the month asked about. */
export interface OfficeQuote {
  readonly county: number;
  readonly kind: OfficeKind;
  /** False where the bank cannot start this office now, with the reason. */
  readonly allowed: boolean;
  readonly reason: 'notInMarkets' | 'tooManyUnderWay' | 'undercapitalized' | null;
  readonly leadMonths: number;
  /** The month the office would open if decided now, leased. */
  readonly opens: number;
  /** What leasing it costs once (its fit-out). */
  readonly oneTime: number;
  /** A year of running it once open, leased, by expense line: its space, upkeep and ATMs, and what else it spends (its people are staff's). */
  readonly annual: Readonly<Record<string, number>>;
  /** Each way it may be had, compared. */
  readonly tenures: readonly TenureQuote[];
  /** Set when it would be the bank's first office in the county's state. */
  readonly newState: { readonly oneTime: number; readonly annual: number } | null;
  /** A branch's application: the months to its decision (a state bank's first branch in a state waits for the host state's notice), what preparing it costs, and its odds today; null for an office that needs none. */
  readonly application: { readonly months: number; readonly cost: number; readonly odds: number } | null;
  /** A branch's economics: what its people, space and accounts cost a year, and the deposits at which it breaks even at its county's costs, at the bank's own margins and at the middle of a rate cycle; null for an office that takes no deposits. */
  readonly economics: BreakEven | null;
}

/** What an office's space costs to have one way, a year, dollars at opening prices: rent where leased, a building's carrying costs where owned. */
function occupancyYear(catalog: Catalog, assets: MarketAssets | null, county: number, kind: OfficeKind, tenure: Tenure, property: number): number {
  return tenure === 'lease' ? officeRent(catalog.config.operations, assets, county, kind) : property * catalog.config.offices.ownedCarrying;
}

/** Each way of having an office compared over the config's years at its rate: what is spent once, a year of occupancy rising with prices, a fit-out renewed as it is used up, and an owned building's value at the end. Dollars of the month. */
export function compareTenures(catalog: Catalog, assets: MarketAssets | null, county: number, kind: OfficeKind, month: number): TenureQuote[] {
  const { horizonYears, discountRate, priceGrowth } = catalog.config.offices.comparison;
  const lives = catalog.config.offices.lives;
  const prices = priceLevel(catalog, month);
  return tenuresOf(catalog.config.offices, kind).map((tenure) => {
    const outlay = officeOutlay(catalog, assets, county, kind, tenure, month) as NonNullable<ReturnType<typeof officeOutlay>>;
    const property = outlay.building + outlay.land;
    const occupancy = occupancyYear(catalog, assets, county, kind, tenure, property / prices) * prices;
    const fitOutLife = tenure === 'lease' ? Math.min(lives.fitOut, catalog.config.offices.leaseMonths) : lives.fitOut;
    const depreciation = (outlay.fitOut * MONTHS_PER_YEAR) / fitOutLife + (outlay.building * MONTHS_PER_YEAR) / lives.building;
    // Opened later, every cost comes later.
    const lead = outlay.leadMonths / MONTHS_PER_YEAR;
    const discount = (years: number) => 1 / pow(1 + discountRate, years + lead);
    // A building is paid for as it is committed to, its fit-out as the office opens.
    let present = property + outlay.fitOut * discount(0);
    for (let year = 0; year < horizonYears; year++) {
      present += occupancy * pow(1 + priceGrowth, year) * discount(year + 0.5);
      // A fit-out used up is renewed, at the prices then.
      if (year > 0 && (year * MONTHS_PER_YEAR) % fitOutLife === 0) present += outlay.fitOut * pow(1 + priceGrowth, year) * discount(year);
    }
    // An owned building is worth what prices have made of it at the end, net of selling it.
    if (property > 0) present -= property * pow(1 + priceGrowth, horizonYears) * catalog.config.offices.closing.saleValue * discount(horizonYears);
    return { tenure, leadMonths: outlay.leadMonths, fitOut: outlay.fitOut, property, occupancy, depreciation, presentCost: present };
  });
}

/** A branch's economics in the planner and the table: its costs a year, the margin its deposits earn over their transfer price and its fees, and the deposits at which it breaks even. Dollars of the month. */
export interface BreakEven {
  /** What it costs a year whatever it holds: its people at a branch's staffing, its space (rent or carrying, and depreciation), upkeep, ATMs and other running costs. */
  readonly fixed: number;
  /** What each dollar of deposits costs a year: the people, platforms and accounts its customers' accounts call for. */
  readonly perDollar: number;
  /** What each dollar of deposits earns a year over its transfer price, and in fees: at the bank's own margins (null before it has deposits) and at the middle of a rate cycle on a community bank's mix. */
  readonly margin: number | null;
  readonly midCycleMargin: number;
  readonly breakEven: number | null;
  readonly breakEvenMidCycle: number | null;
}

/** The transfer price of a deposit product: the Treasury yield at its kind's term, or a certificate's own. */
export function transferRate(catalog: Catalog, rates: GameState['rates'], product: number): number {
  const p = catalog.deposits[product];
  if (!p) return 0;
  const term = p.type === 'time' && p.termMonths ? p.termMonths : (catalog.config.offices.transferPricing.termMonths[p.type] ?? 12);
  return treasuryYield(rates, term);
}

/** What the bank's deposits in its counties earn over their transfer price, and its fees, a year for each dollar: null before it holds any. */
export function depositMargin(catalog: Catalog, state: GameState): { readonly spread: number; readonly fees: number } | null {
  const book = state.bank.deposits;
  const S = catalog.depositSegments.length;
  let held = 0;
  let earned = 0;
  catalog.deposits.forEach((_, i) => {
    let balance = 0;
    for (let s = 0; s < catalog.marketSegments; s++) balance += book.segmentBalance[i * S + s] as number;
    if (!(balance > 0)) return;
    held += balance;
    earned += balance * (transferRate(catalog, state.rates, i) - paidRate(catalog, book, i));
  });
  if (!(held > 0)) return null;
  const fees = state.bank.fees;
  let charges = fees.interchange - fees.cardCosts;
  for (const charge of fees.serviceCharges) charges += charge;
  return { spread: earned / held, fees: (charges * MONTHS_PER_YEAR) / held };
}

/** A full-service branch's people a year, dollars of the month: the branches function's people for each branch at their pay. */
function branchPay(catalog: Catalog, markets: MarketModel | null, state: GameState): number {
  return functionPay(catalog.config.staffing, 'branches', state.staff.assets) * wageIndexes(catalog.config.staffing, markets, state).offices * state.staff.payIndex;
}

/** What an account costs a year, dollars of the month: the branches' and operations' people it calls for, and the platforms and statements. */
function accountCost(catalog: Catalog, markets: MarketModel | null, state: GameState): number {
  const functions = catalog.config.staffing.functions;
  const people = ((functions.branches.perDepositAccounts ?? 0) / 1000) * branchPay(catalog, markets, state);
  return people + platformsPerAccount(catalog, state) * priceLevel(catalog, state.meta.monthIndex);
}

/** Deposits a dollar of which is one account, at the bank's mix of kinds of depositor (their average balances), dollars of the month. */
function balancePerAccount(catalog: Catalog, state: GameState): number {
  const accounts = depositAccountCount(catalog, state, state.staff.prices);
  let held = 0;
  const S = catalog.depositSegments.length;
  catalog.deposits.forEach((_, i) => {
    for (let s = 0; s < catalog.marketSegments; s++) held += state.bank.deposits.segmentBalance[i * S + s] as number;
  });
  if (accounts > 0 && held > 0) return held / CENTS / accounts;
  // Before it holds any: a household's average balance.
  const household = catalog.depositSegments.find((segment) => segment.market);
  return (household?.averageBalance ?? 15_000) * state.staff.prices;
}

/** A kind of office's economics in a county, had one way. */
export function branchEconomics(catalog: Catalog, markets: MarketModel | null, state: GameState, county: number, kind: OfficeKind, tenure: Tenure): BreakEven | null {
  if (!takesDeposits(kind)) return null;
  const month = state.meta.monthIndex;
  const assets = markets?.assets ?? null;
  const prices = priceLevel(catalog, month);
  const outlay = officeOutlay(catalog, assets, county, kind, tenure, month);
  if (!outlay) return null;
  const lives = catalog.config.offices.lives;
  const running = officeRunning(catalog.config.operations, kind);
  const people = (catalog.config.staffing.functions.branches.perBranch ?? 0) * catalog.config.offices.kinds[kind].staffShare * branchPay(catalog, markets, state);
  const fitOutLife = tenure === 'lease' ? Math.min(lives.fitOut, catalog.config.offices.leaseMonths) : lives.fitOut;
  const space = occupancyYear(catalog, assets, county, kind, tenure, (outlay.building + outlay.land) / prices) * prices + (outlay.fitOut * MONTHS_PER_YEAR) / fitOutLife + (outlay.building * MONTHS_PER_YEAR) / lives.building;
  const fixed = people + space + running * prices;
  const perDollar = accountCost(catalog, markets, state) / balancePerAccount(catalog, state);
  const tp = catalog.config.offices.transferPricing;
  let midCycle = tp.feeYield;
  for (const [type, share] of Object.entries(tp.referenceMix)) midCycle += share * (tp.midCycle[type] ?? 0);
  const own = depositMargin(catalog, state);
  const margin = own ? own.spread + own.fees : null;
  const breakEven = (earns: number) => (earns - perDollar > 0 ? fixed / (earns - perDollar) : null);
  return { fixed, perDollar, margin, midCycleMargin: midCycle, breakEven: margin === null ? null : breakEven(margin), breakEvenMidCycle: breakEven(midCycle) };
}

export function officeQuote(catalog: Catalog, markets: MarketModel, state: GameState, county: number, kind: OfficeKind): OfficeQuote {
  const { newState, maxUnderWay } = catalog.config.offices;
  const guest = state.franchise;
  const month = state.meta.monthIndex;
  const growth = priceLevel(catalog, month);
  const states = statesOpen(markets, state);
  for (const office of guest?.opening ?? []) states.add(stateOf(markets, office.county));
  for (const order of state.settings.offices) states.add(stateOf(markets, order.county));
  const entering = guest !== null && !states.has(stateOf(markets, county));
  const reason = !guest ? 'notInMarkets' : guest.opening.length + state.settings.offices.length >= maxUnderWay ? 'tooManyUnderWay' : needsApproval(kind) && !branchesAllowed(catalog, state) ? 'undercapitalized' : null;
  const tenures = compareTenures(catalog, markets.assets, county, kind, month);
  const lease = tenures.find((entry) => entry.tenure === 'lease') as TenureQuote;
  const running = officeRunning(catalog.config.operations, kind);
  const rent = officeRent(catalog.config.operations, markets.assets, county, kind);
  const operations = catalog.config.operations;
  return {
    county,
    kind,
    allowed: reason === null,
    reason,
    leadMonths: lease.leadMonths,
    opens: month + lease.leadMonths,
    oneTime: lease.fitOut,
    annual: { [operations.lines.premises]: (rent + running - operations.offices[kind].other) * growth, [operations.lines.other]: operations.offices[kind].other * growth },
    tenures,
    newState: entering ? { oneTime: newState.oneTime * growth, annual: newState.annual * (state.setup.charter === 'national' ? newState.nationalCharterShare : 1) * growth } : null,
    application: needsApproval(kind) ? { months: applicationMonths(catalog, state, 'branch', String(county)) + hostStateMonths(catalog, state.setup.charter, !entering), cost: applicationCost(catalog, 'branch', String(county)) * growth, odds: applicationOdds(catalog, state, 'branch').odds } : null,
    economics: branchEconomics(catalog, markets, state, county, kind, 'lease'),
  };
}

/** One of the bank's offices in the branches' table (05 §9, 13 §7.2): what it is, how it is had, and what it earns and costs a year at last month's pace. Dollars of the month. */
export interface OfficeRow {
  readonly id: number;
  readonly county: number;
  readonly label: string;
  readonly kind: OfficeKind;
  readonly tenure: 'lease' | 'own';
  readonly main: boolean;
  readonly opened: number;
  /** Years since it opened or was last remodelled, and what that leaves it worth to customers against new. */
  readonly age: number;
  readonly condition: number;
  /** The month its lease is next renewed; null where owned. */
  readonly leaseEnds: number | null;
  /** In the books: what is capitalized for it, less depreciation. */
  readonly bookValue: number;
  /** What is under way: a notice given (the month it closes), a remodel (the month it is done), a move or a conversion. */
  readonly closes: number | null;
  readonly remodelDone: number | null;
  readonly replacing: boolean;
  /** Its share of what the bank holds and has lent in its county, and of the county's deposits. */
  readonly deposits: number;
  readonly accounts: number;
  readonly loans: number;
  readonly depositShare: number | null;
  /** A year: its deposits over their transfer price, its fees, its people, its space (rent or carrying, depreciation, upkeep, ATMs and the rest), its accounts' platforms; and what is left. */
  readonly margin: number;
  readonly fees: number;
  readonly staff: number;
  readonly occupancy: number;
  readonly accountCosts: number;
  readonly contribution: number;
  /** The deposits at which it breaks even at the bank's margins; null where it takes none, or earns nothing on them. */
  readonly breakEven: number | null;
  /** What may be done with it now. */
  readonly actions: readonly OfficeAction[];
}

/** The bank's place in one of its counties, for the Network screen. Dollars. */
export interface NetworkCounty {
  readonly county: number;
  readonly label: string;
  readonly branches: number;
  readonly limited: number;
  readonly loanOffices: number;
  readonly deposits: number;
  readonly loans: number;
}

export interface NetworkView {
  readonly counties: readonly NetworkCounty[];
  /** Each office, by id. */
  readonly offices: readonly OfficeRow[];
  /** Offices decided and not yet open, in the order decided. */
  readonly opening: readonly { readonly id: number; readonly county: number; readonly label: string; readonly kind: OfficeKind; readonly tenure: Tenure; readonly started: number; readonly opens: number; readonly approved: number; readonly replaces: number | null }[];
  /** Offices queued to start when the month is advanced. */
  readonly queued: readonly { readonly county: number; readonly label: string; readonly kind: OfficeKind; readonly tenure: Tenure }[];
  /** Offices closed, sold, moved or converted. */
  readonly past: readonly { readonly id: number; readonly label: string; readonly kind: OfficeKind; readonly month: number; readonly how: string; readonly deposits: number; readonly gain: number }[];
  readonly branches: number;
  readonly limited: number;
  readonly loanOffices: number;
  readonly atms: number;
  /** States the bank has an office in. */
  readonly states: number;
  /** A year of what its offices' space and upkeep, and its states beyond the first, cost to run, by expense line (their people are staff's). */
  readonly annualCost: Readonly<Record<string, number>>;
  /** The books of its premises: land, buildings and fit-outs at cost and depreciated, software capitalized and amortized; depreciation and amortization at last month's pace, a year. */
  readonly books: { readonly premises: number; readonly premisesNet: number; readonly software: number; readonly softwareNet: number; readonly depreciation: number; readonly amortization: number };
  /** The margin the bank's deposits earn over their transfer price, and its fees, a year for each dollar; null before it holds any. */
  readonly margin: { readonly spread: number; readonly fees: number } | null;
}

/** Null for a bank that is not in the county markets. */
export function networkView(catalog: Catalog, markets: MarketModel | null, state: GameState): NetworkView | null {
  const guest = state.franchise;
  if (!markets || !guest) return null;
  const month = state.meta.monthIndex;
  const S = markets.segments.length;
  const M = markets.loanMarkets.length;
  const sum = (list: readonly number[], from: number, count: number) => {
    let total = 0;
    for (let i = from; i < from + count; i++) total += list[i] as number;
    return total;
  };
  const growth = priceLevel(catalog, month);
  const premises = state.premises;
  const costs = officeCosts(catalog, markets, state, -1);
  const annual: Record<string, number> = { ...(costs?.annual ?? {}) };
  const operations = catalog.config.operations;
  for (const office of premises.offices) {
    const rent = office.tenure === 'lease' ? officeRent(operations, markets.assets, office.county, office.kind) : 0;
    annual[operations.lines.premises] = (annual[operations.lines.premises] ?? 0) + rent + officeRunning(operations, office.kind) - operations.offices[office.kind].other;
    annual[operations.lines.other] = (annual[operations.lines.other] ?? 0) + operations.offices[office.kind].other;
  }
  const margin = depositMargin(catalog, state);
  const perAccount = accountCost(catalog, markets, state);
  const perBalance = balancePerAccount(catalog, state);
  const pay = branchPay(catalog, markets, state);
  let staffed = 0;
  for (const office of premises.offices) staffed += catalog.config.offices.kinds[office.kind].staffShare;
  const branchStaffPay = (state.staff.headcount[BRANCHES] as number) * pay;
  const replaced = beingReplaced(guest);
  const limits = officeLimits(catalog, markets, state);
  const rows: OfficeRow[] = premises.offices.map((office) => {
    const k = guest.counties.indexOf(office.county);
    const share = depositShareOf(catalog, state, office, month);
    const deposits = k >= 0 ? sum(guest.deposits, k * S, S) * share : 0;
    const lent = k >= 0 ? sum(guest.loans, k * M, M) : 0;
    const lending = officeLendingShare(catalog, state, office);
    let book = 0;
    let depreciation = 0;
    for (const asset of premises.assets) {
      if (asset.owner !== office.id) continue;
      book += netBook(asset);
      depreciation += depreciationIn(asset, month) * MONTHS_PER_YEAR;
    }
    const occupancy = (office.tenure === 'lease' ? officeRent(operations, markets.assets, office.county, office.kind) : 0) * growth + officeRunning(operations, office.kind) * growth + carryingOf(catalog, state, office.id, month) + depreciation / CENTS + (office.modularUntil >= 0 ? catalog.config.offices.modular.monthly * MONTHS_PER_YEAR * growth : 0);
    const staff = staffed > 0 ? (branchStaffPay * catalog.config.offices.kinds[office.kind].staffShare) / staffed : 0;
    const accounts = perBalance > 0 ? deposits / perBalance : 0;
    const earned = margin ? deposits * margin.spread : 0;
    // Hold occupancy fixed when solving for break-even deposits.
    const boxes = state.entityBooks?.boxes?.find(b => b.terms.office === office.id)?.history.at(-1);
    const rental = (boxes?.income ?? 0) * MONTHS_PER_YEAR / CENTS;
    const vault = (boxes?.cost ?? 0) * MONTHS_PER_YEAR / CENTS;
    const fees = (margin ? deposits * margin.fees : 0) + rental;
    const depositCosts = accounts * perAccount;
    const accountCosts = depositCosts + vault;
    const fixed = Math.max(0, staff + occupancy + vault - rental);
    const variable = deposits > 0 ? depositCosts / deposits : perAccount / Math.max(1, perBalance);
    const rate = margin ? margin.spread + margin.fees - variable : 0;
    const allowed = limits?.offices?.find((entry) => entry.id === office.id);
    const actions: OfficeAction[] = [];
    const busy = office.closes >= 0 || office.remodelDone >= 0 || replaced.has(office.id);
    if (!busy) {
      if (!office.main) actions.push('close');
      if (!office.main && takesDeposits(office.kind) && allowed?.buyer) actions.push('sell');
      if (office.kind !== 'atm') actions.push('relocate', 'remodel');
      if (office.kind === 'lpo') actions.push('convert');
    }
    return {
      id: office.id,
      county: office.county,
      label: countyLabel(markets, office.county),
      kind: office.kind,
      tenure: office.tenure,
      main: office.main,
      opened: office.opened,
      age: (month - office.freshened) / MONTHS_PER_YEAR,
      condition: conditionOf(catalog.config.offices, office, month),
      leaseEnds: office.tenure === 'lease' ? office.leaseEnds : null,
      bookValue: book / CENTS,
      closes: office.closes >= 0 ? office.closes : null,
      remodelDone: office.remodelDone >= 0 ? office.remodelDone : null,
      replacing: replaced.has(office.id),
      deposits,
      accounts,
      loans: lent * lending,
      depositShare: k >= 0 ? countyShare(guest, k, S) * share : null,
      margin: earned,
      fees,
      staff,
      occupancy,
      accountCosts,
      contribution: earned + fees - staff - occupancy - accountCosts,
      breakEven: takesDeposits(office.kind) && rate > 0 ? fixed / rate : null,
      actions,
    };
  });
  let premisesCost = 0;
  let premisesNet = 0;
  let software = 0;
  let softwareNet = 0;
  let depreciation = 0;
  let amortization = 0;
  for (const asset of premises.assets) {
    const yearly = (depreciationIn(asset, month) * MONTHS_PER_YEAR) / CENTS;
    if (asset.kind === 'software') {
      software += asset.cost / CENTS;
      softwareNet += netBook(asset) / CENTS;
      amortization += yearly;
    } else {
      premisesCost += asset.cost / CENTS;
      premisesNet += netBook(asset) / CENTS;
      depreciation += yearly;
    }
  }
  let atms = 0;
  for (const office of premises.offices) if (office.kind === 'atm') atms += 1;
  return {
    counties: guest.counties.map((county, k) => ({ county, label: countyLabel(markets, county), branches: guest.branches[k] as number, limited: guest.limited[k] as number, loanOffices: guest.loanOffices[k] as number, deposits: sum(guest.deposits, k * S, S), loans: sum(guest.loans, k * M, M) })),
    offices: rows,
    opening: guest.opening.map((entry) => ({ id: entry.id, county: entry.county, label: countyLabel(markets, entry.county), kind: entry.kind, tenure: entry.tenure, started: entry.started, opens: entry.opens, approved: entry.approved, replaces: entry.replaces >= 0 ? entry.replaces : null })),
    queued: state.settings.offices.map((order) => ({ county: order.county, label: countyLabel(markets, order.county), kind: order.kind, tenure: order.tenure ?? 'lease' })),
    past: premises.past.map((entry) => ({ id: entry.id, label: entry.county >= 0 ? countyLabel(markets, entry.county) : '', kind: entry.kind, month: entry.month, how: entry.how, deposits: entry.deposits, gain: entry.gain })),
    branches: guest.branches.reduce((total, count) => total + count, 0),
    limited: guest.limited.reduce((total, count) => total + count, 0),
    loanOffices: guest.loanOffices.reduce((total, count) => total + count, 0),
    atms,
    states: statesOpen(markets, state).size,
    annualCost: Object.fromEntries(Object.keys(annual).map((line) => [line, (annual[line] as number) * growth])),
    books: { premises: premisesCost, premisesNet, software, softwareNet, depreciation, amortization },
    margin,
  };
}

/** An office's share of the bank's loans in its county: its weight among the offices there that lend. */
function officeLendingShare(catalog: Catalog, state: GameState, office: Office): number {
  const entrant = catalog.config.marketDynamics.entrant;
  const weight = (kind: OfficeKind) => (kind === 'branch' ? 1 : kind === 'lpo' ? entrant.loanOfficeWeight : kind === 'atm' ? 0 : entrant.limitedOfficeWeight);
  let all = 0;
  for (const other of state.premises.offices) if (other.county === office.county) all += weight(other.kind);
  return all > 0 ? weight(office.kind) / all : 0;
}

/** The bank's share of a county's deposits, from what it faced there when the markets last cleared. */
function countyShare(guest: Guest, k: number, S: number): number {
  let own = 0;
  let all = 0;
  for (let s = 0; s < S; s++) {
    own += guest.deposits[k * S + s] as number;
    all += guest.depositMarket[(k * S + s) * DEPOSIT_MARKET.length + DM.total] as number;
  }
  return all + own > 0 ? own / (all + own) : 0;
}

/** A building's taxes, insurance and upkeep a year, dollars of the month: a share of what its land and building cost, moved by prices since. */
export function carryingOf(catalog: Catalog, state: Pick<GameState, 'premises'>, owner: number, month: number): number {
  let value = 0;
  for (const asset of state.premises.assets) {
    if (asset.owner !== owner || (asset.kind !== 'land' && asset.kind !== 'building')) continue;
    value += (asset.cost / CENTS) * (priceLevel(catalog, month) / priceLevel(catalog, asset.bought));
  }
  return value * catalog.config.offices.ownedCarrying;
}

export type { OfficeActionOrder, OfficeOrder };
