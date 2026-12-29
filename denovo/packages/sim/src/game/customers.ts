import { cardDesk, issuingDesk } from '../businesses/card-desks';
import {treasuryEffect} from '../businesses/treasury';
/**
 * Customers (11_customers_satisfaction_marketing.md §1, §1.1; OWNER_DECISIONS.md 7.P3): the
 * player's bank's households and businesses, counted and not kept one by one. What each kind holds
 * is read from the bank's balances every month (each kind of deposit account at its segment's
 * average balance, each loan at a typical loan of its kind); how many products each customer holds
 * follows the month's flows: a new customer comes with its products at opening, one who leaves
 * takes all of them, and a product sold to an existing customer adds one. The counts by county are
 * the bank's, split as its balances are.
 *
 * Its customers matter to the rest of the bank three ways. Relationships slow how fast their money
 * leaves and soften what a rate gap does to it (`customerTerms`), and those for whom the bank is
 * the primary bank spend more on their cards. What the bank sells its customers, and the checking
 * money its business borrowers keep where their terms require it (07 §3.3; 5.7.13), is money its
 * customers bring: drawn from its counties' money in motion by the bank's pull, as every other
 * dollar is (`markets/guest.ts`), so that the markets still tie. A bank outside the county markets
 * counts its customers, and their relationships slow attrition, but nothing is drawn for it.
 */
import { CUSTOMER_KINDS, DEPOSIT_HOLDINGS, HOLDINGS, LOAN_FAMILIES, STAFFED_FUNCTIONS, type CustomerKind, type Holding } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { noTermEffects, termEffects } from '../bank/demand';
import type { DepositBook } from '../bank/deposit-book';
import type { SegmentTerms } from '../bank/deposit-pricing';
import { accountCharges } from '../bank/fees';
import { loanBalances } from '../bank/loan-book';
import { pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Guest } from '../markets/guest';
import type { MarketModel } from '../markets/model';
import type { PlayerDecisions } from './decisions';
import type { FranchiseModel } from './franchise';
import { crossSellEffect, scoreMap, type SegmentSatisfaction } from './satisfaction';
import { tierOf } from './technology';
import type { GameState } from './state';

const CENTS = 100;
const K = CUSTOMER_KINDS.length;
const H = HOLDINGS.length;
const D = DEPOSIT_HOLDINGS.length;
const CHECKING = HOLDINGS.indexOf('checking');
const BRANCHES = STAFFED_FUNCTIONS.indexOf('branches');
/** The kinds of loan business lenders make: their people sell to business customers. */
const BUSINESS_LOANS: readonly (typeof LOAN_FAMILIES)[number][] = ['commercial', 'cre', 'ag', 'specialty'];

export interface CustomersState {
  /** By kind (`CUSTOMER_KINDS`): customers at the last month end; products each holds on average; the share for whom the bank is the primary bank. */
  count: Float64Array;
  products: Float64Array;
  primary: Float64Array;
  /** Kind × holding (`HOLDINGS`): customers holding each kind of product at the last month end. */
  holders: Float64Array;
  /** Kind × holding: sold to existing customers at the last month end, their accounts to open this month. */
  sold: Float64Array;
  /** Kind × holding: holders new to the bank this month, those sold to existing customers left out. */
  fresh: Float64Array;
  /** By deposit segment of the catalog: the money the bank's customers bring this month, dollars; by kind of loan, the loans they ask for. */
  bringDeposits: Float64Array;
  bringLoans: Float64Array;
  /** By kind: how well the bank could sell to them last month, as a multiple of full pace. */
  capacity: Float64Array;
  /** By kind: customers won and lost this month. */
  won: Float64Array;
  lost: Float64Array;
  /** By kind: the highest primary share whose customers have brought their pay and bills to checking (`customers.json`, `relationship.primaryChecking`): from the reference share, at which a kind's average balance already holds them. */
  primaryHeld: Float64Array;
  /** Kind × month: the last twelve months' won and lost; `at` is the month the next record takes, `months` how many are kept. */
  wonYear: Float64Array;
  lostYear: Float64Array;
  at: number;
  months: number;
}

export function createCustomersState(catalog: Catalog): CustomersState {
  return {
    count: new Float64Array(K),
    products: new Float64Array(K),
    primary: new Float64Array(K),
    holders: new Float64Array(K * H),
    sold: new Float64Array(K * H),
    fresh: new Float64Array(K * H),
    bringDeposits: new Float64Array(catalog.depositSegments.length),
    bringLoans: new Float64Array(LOAN_FAMILIES.length),
    capacity: new Float64Array(K).fill(1),
    won: new Float64Array(K),
    lost: new Float64Array(K),
    primaryHeld: new Float64Array(K).fill(catalog.config.customers.relationship.primaryReference),
    wonYear: new Float64Array(K * MONTHS_PER_YEAR),
    lostYear: new Float64Array(K * MONTHS_PER_YEAR),
    at: 0,
    months: 0,
  };
}

export function customersStateProblem(catalog: Catalog, state: CustomersState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s customers';
  const fresh = createCustomersState(catalog);
  const arrays = ['count', 'products', 'primary', 'holders', 'sold', 'fresh', 'bringDeposits', 'bringLoans', 'capacity', 'won', 'lost', 'primaryHeld', 'wonYear', 'lostYear'] as const;
  if (arrays.some((key) => !(state[key] instanceof Float64Array) || state[key].length !== fresh[key].length)) return 'this save was made with customers of another shape';
  if (!Number.isInteger(state.at) || state.at < 0 || state.at >= MONTHS_PER_YEAR || !Number.isInteger(state.months) || state.months < 0 || state.months > MONTHS_PER_YEAR) return 'the bank’s record of its customers is not valid';
  return null;
}

/** How the catalog's deposits and loans meet the kinds of customer. Derived once per catalog. */
interface CustomerMap {
  /** By deposit segment: its kind of customer, -1 for one no customer of the markets holds (wholesale money). */
  readonly kindOfSegment: Int32Array;
  /** By deposit segment: the kind of account its money is counted in for its kind (households keep one segment for each), -1 for every kind. */
  readonly holdingOfSegment: Int32Array;
  /** By deposit product: the kind of account it is, -1 for money raised in Treasury. */
  readonly depositHolding: Int32Array;
  /** By loan product: the kind of customer whose loan it is and its holding, -1 for a partner's or a part bought. */
  readonly loanKind: Int32Array;
  readonly loanHolding: Int32Array;
  /** Kind × deposit holding: the segment that kind's money of that kind of account is kept in. */
  readonly segmentOf: Int32Array;
}

const maps = new WeakMap<Catalog, CustomerMap>();

function customerMap(catalog: Catalog): CustomerMap {
  const known = maps.get(catalog);
  if (known) return known;
  const config = catalog.config.customers;
  const segmentIds = catalog.depositSegments.map((segment) => segment.id);
  const kindOfSegment = new Int32Array(segmentIds.length).fill(-1);
  const holdingOfSegment = new Int32Array(segmentIds.length).fill(-1);
  const segmentOf = new Int32Array(K * D).fill(-1);
  CUSTOMER_KINDS.forEach((kind, c) => {
    const segments = config.kinds[kind].segments;
    const distinct = new Set(Object.values(segments)).size > 1;
    DEPOSIT_HOLDINGS.forEach((holding, h) => {
      const s = segmentIds.indexOf(segments[holding]);
      if (s < 0 || s >= catalog.marketSegments) throw new RangeError(`customers/customers.json: ${kind} keeps ${holding} in ${segments[holding]}, which is no segment of the county markets`);
      segmentOf[c * D + h] = s;
      kindOfSegment[s] = c;
      if (distinct) holdingOfSegment[s] = h;
    });
  });
  const depositHolding = Int32Array.from(catalog.deposits, (product) => (product.source === 'customers' && product.id!=='hsa' ? DEPOSIT_HOLDINGS.indexOf(config.depositHoldings[product.type]) : -1));
  const loanKind = new Int32Array(catalog.loans.length).fill(-1);
  const loanHolding = new Int32Array(catalog.loans.length).fill(-1);
  catalog.loans.forEach((product, i) => {
    if(product.id.startsWith('credit_card_'))return;
    if (product.offered.through !== 'lending' && product.offered.through !== 'business') return;
    loanKind[i] = CUSTOMER_KINDS.findIndex((kind) => (config.kinds[kind].loanSegments as readonly string[]).includes(product.segment));
    loanHolding[i] = HOLDINGS.indexOf(product.family);
  });
  const made = { kindOfSegment, holdingOfSegment, depositHolding, loanKind, loanHolding, segmentOf };
  maps.set(catalog, made);
  return made;
}

/** The deposit segment a kind of customer keeps a kind of account in (`DEPOSIT_HOLDINGS`), as `customers.json` names it. */
export function segmentOfHolding(catalog: Catalog, kind: number, holding: number): number {
  return customerMap(catalog).segmentOf[kind * D + holding] as number;
}

/** By deposit segment: the kind of customer whose money it is, -1 for wholesale money. */
export function kindOfSegment(catalog: Catalog): Int32Array {
  return customerMap(catalog).kindOfSegment;
}

/** By deposit segment: the share of its customers for whom the bank is primary. */
export function primaryBySegment(catalog: Catalog, customers: CustomersState, out: Float64Array = new Float64Array(catalog.depositSegments.length)): Float64Array {
  const map = customerMap(catalog);
  for (let s = 0; s < out.length; s++) {
    const c = map.kindOfSegment[s] as number;
    out[s] = c >= 0 ? (customers.primary[c] as number) : 0;
  }
  return out;
}

/** By deposit segment: its average account, dollars of the bank's opening. */
const averageBalance = (catalog: Catalog, s: number): number => catalog.depositSegments[s]?.averageBalance ?? 1;

/**
 * Kind × holding: the customers holding each kind of product, read from the bank's balances in
 * dollars of its opening (`prices` deflates them): a deposit account at its segment's average
 * balance, a loan at a typical loan of its kind, so many to a customer who holds that kind.
 */
export function holdersOf(catalog: Catalog, deposits: DepositBook, loans: Float64Array, prices: number, out: Float64Array = new Float64Array(K * H)): Float64Array {
  const config = catalog.config.customers;
  const map = customerMap(catalog);
  const S = catalog.depositSegments.length;
  out.fill(0);
  catalog.deposits.forEach((_, i) => {
    const h = map.depositHolding[i] as number;
    if (h < 0) return;
    const perHolder = config.accountsPerHolder[HOLDINGS[h] as Holding];
    for (let s = 0; s < catalog.marketSegments; s++) {
      const c = map.kindOfSegment[s] as number;
      if (c < 0) continue;
      const balance = (deposits.segmentBalance[i * S + s] as number) / CENTS / prices;
      out[c * H + h] = (out[c * H + h] as number) + balance / averageBalance(catalog, s) / perHolder;
    }
  });
  catalog.loans.forEach((_, i) => {
    const c = map.loanKind[i] as number;
    const h = map.loanHolding[i] as number;
    if (c < 0 || h < 0) return;
    const family = HOLDINGS[h] as (typeof LOAN_FAMILIES)[number];
    out[c * H + h] = (out[c * H + h] as number) + (loans[i] as number) / CENTS / prices / config.averageLoan[family] / config.accountsPerHolder[family];
  });
  return out;
}

/** Kind × holding: the holders the month's new money and loans come to (`inflow` by deposit product × segment, `closed` by loan product, cents), in dollars of the bank's opening. */
function newHolders(catalog: Catalog, inflow: ArrayLike<number>, closed: ArrayLike<number>, prices: number, out: Float64Array): Float64Array {
  const config = catalog.config.customers;
  const map = customerMap(catalog);
  const S = catalog.depositSegments.length;
  out.fill(0);
  catalog.deposits.forEach((_, i) => {
    const h = map.depositHolding[i] as number;
    if (h < 0) return;
    const perHolder = config.accountsPerHolder[HOLDINGS[h] as Holding];
    for (let s = 0; s < catalog.marketSegments; s++) {
      const c = map.kindOfSegment[s] as number;
      if (c >= 0) out[c * H + h] = (out[c * H + h] as number) + (inflow[i * S + s] as number) / CENTS / prices / averageBalance(catalog, s) / perHolder;
    }
  });
  catalog.loans.forEach((_, i) => {
    const c = map.loanKind[i] as number;
    const h = map.loanHolding[i] as number;
    if (c < 0 || h < 0) return;
    const family = HOLDINGS[h] as (typeof LOAN_FAMILIES)[number];
    out[c * H + h] = (out[c * H + h] as number) + (closed[i] as number) / CENTS / prices / config.averageLoan[family] / config.accountsPerHolder[family];
  });
  return out;
}

/** Kind × holding: true where the bank offers the kind of customer that kind of product (a deposit product for its segment, or a loan its own lenders make for it). */
export function offeredHoldings(catalog: Catalog, decided: Pick<PlayerDecisions, 'depositOffered' | 'loanOffered'>): boolean[] {
  const map = customerMap(catalog);
  const S = catalog.depositSegments.length;
  const out = new Array<boolean>(K * H).fill(false);
  catalog.deposits.forEach((_, i) => {
    const h = map.depositHolding[i] as number;
    if (h < 0 || decided.depositOffered[i] === false) return;
    for (let c = 0; c < K; c++) if (catalog.depositServes[i * S + (map.segmentOf[c * D + h] as number)]) out[c * H + h] = true;
  });
  catalog.loans.forEach((_, i) => {
    const c = map.loanKind[i] as number;
    const h = map.loanHolding[i] as number;
    if (c >= 0 && h >= 0 && decided.loanOffered[i] === true) out[c * H + h] = true;
  });
  return out;
}

/** By kind: how well the bank can sell to its customers, as a multiple of full pace: its branch staff against its retail customers, its business lenders against its business customers. */
function sellingCapacity(catalog: Catalog, state: GameState, count: ArrayLike<number>, out: Float64Array): Float64Array {
  const config = catalog.config.customers;
  const { capacity } = config;
  let retail = 0;
  let business = 0;
  CUSTOMER_KINDS.forEach((kind, c) => {
    if (config.kinds[kind].coverage === 'branches') retail += count[c] as number;
    else business += count[c] as number;
  });
  const bankers = state.staff.headcount[BRANCHES] as number;
  let lenders = 0;
  catalog.families.forEach((family, f) => {
    if (BUSINESS_LOANS.includes(family)) lenders += state.staff.lenders[f] as number;
  });
  const pace = (have: number, customers: number, per: number) => (customers > 0 ? Math.min(capacity.highest, Math.max(capacity.lowest, pow(Math.max(have, 1e-9) / (customers / per), capacity.elasticity))) : capacity.highest);
  const forRetail = pace(bankers, retail, capacity.perBanker);
  const forBusiness = pace(lenders, business, capacity.perLender);
  CUSTOMER_KINDS.forEach((kind, c) => (out[c] = config.kinds[kind].coverage === 'branches' ? forRetail : forBusiness));
  return out;
}

/** What the month's customers are counted with: its new money by deposit product × segment and its own loans closed by product, cents; prices since the bank opened. */
export interface CustomerMonth {
  readonly inflow: ArrayLike<number>;
  readonly closed: ArrayLike<number>;
  readonly prices: number;
  /** What the bank's retention marketing multiplies the pace of selling to its customers by (`game/marketing.ts`); 1 when left out. */
  readonly crossSell?: number;
}

/**
 * Month end: the customers holding each kind of product are read from the books; those won came
 * with new accounts that were not sold to existing customers, at the products a new customer
 * opens with; those lost closed their accounts, all their products with them. Products per
 * customer follow; the bank is primary to more of them as they hold more. Then what is sold for
 * the coming month: to each kind of customer, of what the bank offers them and they lack, at the
 * kind's pace and the bank's capacity to sell; with the checking money its business borrowers keep
 * where their terms require it. What they will bring is reckoned in dollars of the month.
 */
export function recordCustomers(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'depositOffered' | 'loanOffered' | 'loanTerms' | 'features'>, month: CustomerMonth): void {
  const config = catalog.config.customers;
  const customers = state.customers;
  const map = customerMap(catalog);
  // Features that make the bank the primary bank of more of a kind (direct deposit, 11 §1).
  const primaryAdd = new Float64Array(K);
  const capability=treasuryEffect(state);
  primaryAdd[CUSTOMER_KINDS.indexOf("commercial")]=capability*catalog.config.treasury.primary;
  catalog.config.fees.features.forEach((feature, i) => {
    const effect = feature.effects.primary;
    if (!decided.features[i] || !effect) return;
    for (const kind of effect.kinds) primaryAdd[CUSTOMER_KINDS.indexOf(kind)] = (primaryAdd[CUSTOMER_KINDS.indexOf(kind)] as number) + effect.add;
  });
  const loans = new Float64Array(catalog.loans.length);
  loanBalances(state.bank.loans, loans);
  const now = holdersOf(catalog, state.bank.deposits, loans, month.prices);
  const opened = newHolders(catalog, month.inflow, month.closed, month.prices, new Float64Array(K * H));
  for(const d of state.entityBooks?.leases??[]){
    const p=catalog.loans.findIndex(x=>x.id==='equipment_lease');
    const at=Number(map.loanKind[p])*H+Number(map.loanHolding[p]);
    const t=state.businesses.cases.find(x=>x.id===d.id)?.terms.lease;
    const h=d.history.at(-1);
    if(t&&h&&at>=0){
      now[at]=Number(now[at])+h.files/config.accountsPerHolder.specialty;
      opened[at]=Number(opened[at])+h.opened/t.ticket/config.accountsPerHolder.specialty;
    }
  }
  const desks=state.entityBooks?.services?.desks,card=desks?.findLast(d=>d.pool==='cards'&&!d.issuing)?.history.at(-1);
  const newest=cardDesk(desks),issued=newest?.issuing?newest.history.at(-1):undefined;
  const cardAt=CUSTOMER_KINDS.indexOf('households')*H+HOLDINGS.indexOf('agentCard');
  if(card?.cards){
    now[cardAt]=card.stock;
    opened[cardAt]=card.won;
    customers.sold[cardAt]=card.cross;
  }
  const businessAt=CUSTOMER_KINDS.indexOf('smallBusinesses')*H+HOLDINGS.indexOf('agentCard');
  const share=issued?.stock?(issued.issuing?.books[1]?.accounts??0)/issued.stock:0;
  if(issued?.issuing){
    for(const [at,f] of [[cardAt,1-share],[businessAt,share]] as const){
      now[at]=(at===cardAt?(card?.cards?card.stock:0):0)+issued.stock*f;
      opened[at]=(issued.won-issued.issuing.converted)*f;
      customers.sold[at]=(issued.cross-issued.issuing.converted)*f;
    }
  }
  const slot = customers.at;
  CUSTOMER_KINDS.forEach((kind, c) => {
    const entry = config.kinds[kind];
    let held = 0;
    let most = 0;
    let fresh = 0;
    let closed = 0;
    let sold = 0;
    for (let h = 0; h < H; h++) {
      const at = c * H + h;
      held += now[at] as number;
      most = Math.max(most, now[at] as number);
      fresh += opened[at] as number;
      sold += customers.sold[at] as number;
      customers.fresh[at] = Math.max(0, (opened[at] as number) - (customers.sold[at] as number));
      closed += Math.max(0, (customers.holders[at] as number) + (opened[at] as number) - (now[at] as number));
    }
    // Fiduciary-only clients have no synthetic savings account. Keep their
    // product in the subledger, with one sponsor per plan, never one per participant.
    const trust=kind==='wealth'?trustRelationships(state,'combined'):null;
    const before = customers.count[c] as number;
    const products = (customers.products[c] as number) > 0 ? (customers.products[c] as number) : entry.atOpening;
    const crossed = Math.min(fresh, sold);
    const newCards=issued?(issued.won-issued.cross)*(kind==='households'?1-share:kind==='smallBusinesses'?share:0):kind==='households'&&card?card.won-card.cross:0;
    const won = Math.max(0, fresh - crossed-newCards) / entry.atOpening+newCards;
    const lost = Math.min(before, closed / products);
    const kept = before - lost;
    const after = kept + won;
    const each = after > 0 ? Math.min(config.mostProducts, Math.max(1, (products * kept + entry.atOpening * (won-newCards)+newCards + crossed) / after)) : entry.atOpening;
    const count = held > 0 ? Math.max(most, held / each) : 0;
    const standalone=trust?trust.accounts-trust.linked:0;
    customers.count[c] = count+standalone;
    customers.products[c] = trust&&count+standalone>0?Math.min(config.mostProducts,(count*each+trust.accounts)/(count+standalone)):each;
    const checking = now[c * H + CHECKING] as number;
    customers.primary[c] = count > 0 ? Math.min(config.relationship.mostPrimary, checking / count, entry.primary.base + entry.primary.perProduct * (each - 1) + (primaryAdd[c] as number)) : 0;
    const gained=won+(trust?Math.max(0,trust.newClients-trust.cross):0);
    const gone=lost+(trust?.lost??0);
    customers.won[c] = gained;
    customers.lost[c] = gone;
    customers.wonYear[c * MONTHS_PER_YEAR + slot] = gained;
    customers.lostYear[c * MONTHS_PER_YEAR + slot] = gone;
  });
  customers.holders.set(now);
  customers.at = (slot + 1) % MONTHS_PER_YEAR;
  customers.months = Math.min(MONTHS_PER_YEAR, customers.months + 1);

  // What is sold for the coming month, and what it will bring: at the kind's pace, the bank's capacity to sell, and as satisfied as its customers are.
  const capacity = sellingCapacity(catalog, state, customers.count, customers.capacity);
  const offered = offeredHoldings(catalog, decided);
  const scores = scoreMap(catalog).ofKind;
  customers.sold.fill(0);
  if(issued?.issuing){
    customers.sold[cardAt]=(issued.cross-issued.issuing.converted)*(1-share);
    customers.sold[businessAt]=(issued.cross-issued.issuing.converted)*share;
  }else if(card)customers.sold[cardAt]=card.cross;
  customers.bringDeposits.fill(0);
  customers.bringLoans.fill(0);
  CUSTOMER_KINDS.forEach((kind, c) => {
    const entry = config.kinds[kind];
    // Customers who have newly made the bank their primary bank bring their pay and bills to checking.
    const primary = customers.primary[c] as number;
    const held = customers.primaryHeld[c] as number;
    if (primary > held) {
      const s = map.segmentOf[c * D + CHECKING] as number;
      customers.bringDeposits[s] = (customers.bringDeposits[s] as number) + (customers.count[c] as number) * (primary - held) * config.relationship.primaryChecking * averageBalance(catalog, s) * month.prices;
      customers.primaryHeld[c] = primary;
    }
    if ((customers.products[c] as number) >= config.mostProducts) return;
    const satisfied = crossSellEffect(catalog.config.satisfaction, state.satisfaction.score[scores[c] as number] as number);
    HOLDINGS.forEach((holding, h) => {
      if (!offered[c * H + h]) return;
      const lacking = Math.max(0, (customers.count[c] as number) - (now[c * H + h] as number));
      const sold = lacking * entry.crossSell[holding]*(kind==="commercial"?1+catalog.config.treasury.appeal*capability:1) * (capacity[c] as number) * satisfied * (month.crossSell ?? 1);
      customers.sold[c * H + h] = sold;
      const accounts = sold * config.accountsPerHolder[holding];
      if (h < D) {
        const s = map.segmentOf[c * D + h] as number;
        customers.bringDeposits[s] = (customers.bringDeposits[s] as number) + accounts * averageBalance(catalog, s) * month.prices;
      } else {
        const f = h - D;
        customers.bringLoans[f] = (customers.bringLoans[f] as number) + accounts * config.averageLoan[holding as (typeof LOAN_FAMILIES)[number]] * month.prices;
      }
    });
  });
  // A business borrower whose terms require a deposit relationship brings its checking money with its loan.
  const effects = noTermEffects();
  catalog.loans.forEach((_, i) => {
    const c = map.loanKind[i] as number;
    const amount = month.closed[i] as number;
    if (c < 0 || !(amount > 0)) return;
    termEffects(catalog, i, decided.loanTerms, effects);
    if (!(effects.depositShare > 0)) return;
    const s = map.segmentOf[c * D + CHECKING] as number;
    const kept = (amount / CENTS) * effects.depositShare;
    customers.bringDeposits[s] = (customers.bringDeposits[s] as number) + kept;
    // Its accounts, counted as every account is, are sold to a customer the bank has: it borrowed here.
    customers.sold[c * H + CHECKING] = (customers.sold[c * H + CHECKING] as number) + kept / month.prices / averageBalance(catalog, s) / config.accountsPerHolder.checking;
  });
}

/** By kind: what relationships do to how fast the kind's money leaves, and to how hard a rate gap speeds it; 1 where the bank has none of them yet. */
export function relationshipEffects(catalog: Catalog, customers: CustomersState, c: number): { readonly attrition: number; readonly sensitivity: number } {
  const r = catalog.config.customers.relationship;
  if (!((customers.count[c] as number) > 0)) return { attrition: 1, sensitivity: 1 };
  const ratio = (customers.products[c] as number) / r.reference;
  const bound = (value: number) => Math.min(r.highest, Math.max(r.lowest, value));
  const primary = Math.max(0, 1 - r.primaryAttrition * ((customers.primary[c] as number) - r.primaryReference));
  return { attrition: bound(pow(ratio, -r.attrition) * primary), sensitivity: bound(pow(ratio, -r.sensitivity)) };
}

/**
 * The bank's customers in what the clearing reads of each segment (`GuestTerms`): their
 * relationships slow how fast its money leaves and soften what a rate gap does, and the money they
 * bring this month is drawn by its pull, in each county as its balances there stand to the rest
 * (`guest`, where the bank is in the county markets). No one brings money to a bank being run on
 * (`running`). How satisfied they are (`satisfied`, by segment) multiplies how fast they leave, how
 * hard a rate gap speeds it and the bank's pull on the money that comes for the bank; its retention
 * marketing (`retained`) how fast they leave.
 */
export function customerTerms(catalog: Catalog, customers: CustomersState, terms: SegmentTerms[], guest: Guest | null, running = false, satisfied?: SegmentSatisfaction, retained = 1): SegmentTerms[] {
  const map = customerMap(catalog);
  const S = catalog.marketSegments;
  for (let s = 0; s < S; s++) {
    const entry = terms[s];
    if (!entry) continue;
    const c = map.kindOfSegment[s] as number;
    const effects = c >= 0 ? relationshipEffects(catalog, customers, c) : { attrition: 1, sensitivity: 1 };
    entry.attrition *= effects.attrition * (satisfied ? (satisfied.attrition[s] as number) : 1) * (c >= 0 ? retained : 1);
    entry.sensitivity = effects.sensitivity * (satisfied ? (satisfied.sensitivity[s] as number) : 1);
    entry.satisfied = satisfied ? (satisfied.appeal[s] as number) : 1;
    entry.bring = guest && !running ? (customers.bringDeposits[s] as number) : 0;
    let base = 0;
    if (guest) for (let k = 0; k < guest.counties.length; k++) base += guest.deposits[k * S + s] as number;
    entry.bringBase = base;
  }
  return terms;
}

/** By deposit segment: what relationships, how satisfied customers are and retention marketing multiply attrition by, for a bank priced outside the county markets. */
export function attritionByCustomers(catalog: Catalog, customers: CustomersState, satisfied?: SegmentSatisfaction, retained = 1): Float64Array {
  const map = customerMap(catalog);
  return Float64Array.from(catalog.depositSegments, (_, s) => {
    const c = map.kindOfSegment[s] as number;
    return (c >= 0 ? relationshipEffects(catalog, customers, c).attrition * retained : 1) * (satisfied ? (satisfied.attrition[s] as number) : 1);
  });
}

/** By loan market: the loans the bank's customers ask of it this month, dollars, spread over the markets of each kind it lends in by what it holds in each (evenly where it holds none). */
export function loanBring(customers: CustomersState, franchise: FranchiseModel, guest: Guest, postures: readonly (number | null)[]): Float64Array {
  const M = franchise.loanMarkets;
  const out = new Float64Array(M);
  const held = new Float64Array(M);
  for (let k = 0; k < guest.counties.length; k++) for (let m = 0; m < M; m++) held[m] = (held[m] as number) + (guest.loans[k * M + m] as number);
  LOAN_FAMILIES.forEach((_, f) => {
    const amount = customers.bringLoans[f] as number;
    if (!(amount > 0)) return;
    let total = 0;
    let markets = 0;
    for (let m = 0; m < M; m++) {
      if (franchise.familyOf[m] !== f || postures[m] === null || postures[m] === undefined) continue;
      total += held[m] as number;
      markets += 1;
    }
    if (markets === 0) return;
    for (let m = 0; m < M; m++) {
      if (franchise.familyOf[m] !== f || postures[m] === null || postures[m] === undefined) continue;
      out[m] = (out[m] as number) + (total > 0 ? (amount * (held[m] as number)) / total : amount / markets);
    }
  });
  return out;
}

/** What multiplies purchases on the bank's debit cards: its retail customers for whom it is primary spend more on them. */
export function primaryCardSpending(catalog: Catalog, customers: CustomersState): number {
  const config = catalog.config.customers;
  let checking = 0;
  let primary = 0;
  CUSTOMER_KINDS.forEach((kind, c) => {
    if (config.kinds[kind].coverage !== 'branches') return;
    checking += customers.count[c] as number;
    primary += (customers.count[c] as number) * (customers.primary[c] as number);
  });
  if (!(checking > 0)) return 1;
  return Math.max(0, 1 + config.relationship.primaryInterchange * (primary / checking - config.relationship.primaryReference));
}

/** Read model for Customers > Segments and households and Cross-sell (19 §3). Counts of customers; money in dollars of today. */
function trustRelationships(state:GameState,scope:'trust'|'wealth'|'combined'='trust'){
 let accounts=0,linked=0,newClients=0,cross=0,lost=0,offered=false;
 for(const desk of state.entityBooks?.services?.desks??[]){
   if(scope!=='combined'&&(scope==='trust')!==!!desk.fiduciary)continue;
   const h=desk.history.at(-1),t=h?.trust??h?.wealth;
   if(h?.wealth&&state.businesses.cases.some(b=>b.id===desk.id&&b.terms.wealth?.network))continue;
   if(!t)continue;
   accounts+=t.accounts; linked+=t.linked; newClients+=t.newClients; cross+=t.cross;
   const prior=desk.history.at(-2)?.trust??desk.history.at(-2)?.wealth;
   lost+=t.lost*(prior?.accounts?1-prior.linked/prior.accounts:0);
   offered||=!!h?.room;
 }
 return accounts||lost||offered?{accounts,linked,newClients,cross,lost,offered}:null;
}
export interface CustomersView {
  readonly kinds: readonly {
    readonly id: CustomerKind;
    readonly name: string;
    readonly customers: number;
    readonly productsEach: number;
    readonly primaryShare: number;
    /** By holding: customers holding it, and how many were sold it at the last month end; whether the bank offers it to them. */
    readonly wealth?:ReturnType<typeof trustRelationships>;
    readonly trust?:ReturnType<typeof trustRelationships>;
    readonly holdings: readonly { readonly id: Holding; readonly holders: number; readonly sold: number; readonly offered: boolean }[];
    readonly wonMonth: number;
    readonly lostMonth: number;
    readonly wonYear: number;
    readonly lostYear: number;
    /** Customers lost over the last year, as a share of the customers there were. */
    readonly attrition: number | null;
    /** How well the bank can sell to them, as a multiple of full pace. */
    readonly capacity: number;
    /** What relationships multiply how fast their money leaves and how hard a rate gap speeds it. */
    readonly attritionEffect: number;
    readonly sensitivityEffect: number;
    /** A customer's margin a year (its deposits' spread to the overnight rate, its loans' over it, what its checking accounts are charged, less what its accounts cost to keep), and what one is worth over the years it stays. */
    readonly marginEach: number | null;
    readonly valueEach: number | null;
  }[];
  readonly total: { readonly customers: number; readonly productsEach: number | null };
  /** The bank's counties: its customers there by kind, split as its balances are, and the other banks' there, read from their balances at each segment's average balance (7.P3); null outside the county markets. */
  readonly counties: readonly { readonly county: number; readonly customers: readonly number[]; readonly others: readonly number[] }[] | null;
  /** This month's money its customers bring, by kind, and the loans they ask for. */
  readonly bring: { readonly deposits: readonly number[]; readonly loans: number };
  readonly cardSpending: number;
}

/**
 * By kind of customer (`CUSTOMER_KINDS`): a customer's margin a year (its deposits' spread to the overnight
 * rate, its loans' over it, what its checking accounts are charged on the schedule in force, less what its
 * accounts cost to keep) and what one is worth over the years it stays; null where the bank has none of them.
 * Dollars of the month. Read by the customers' screen and by the marketing rule (`agents/marketing-policy.ts`).
 */
export function customerValues(catalog: Catalog, state: GameState): { readonly marginEach: (number | null)[]; readonly valueEach: (number | null)[] } {
  const config = catalog.config.customers;
  const customers = state.customers;
  const map = customerMap(catalog);
  const S = catalog.depositSegments.length;
  const decided = state.decisions ?? state.settings;
  const book = state.bank.deposits;
  const loans = new Float64Array(catalog.loans.length);
  loanBalances(state.bank.loans, loans);
  const fedFunds = state.rates.fedFunds;
  // What each kind's balances earn the bank a year beside the overnight rate, dollars.
  const margin = new Float64Array(K);
  const accounts = new Float64Array(K);
  catalog.deposits.forEach((_, i) => {
    if ((map.depositHolding[i] as number) < 0) return;
    const paid = (book.rate[i] as number) + (book.paidAdd[i] as number);
    for (let s = 0; s < catalog.marketSegments; s++) {
      const c = map.kindOfSegment[s] as number;
      if (c < 0) continue;
      const balance = (book.segmentBalance[i * S + s] as number) / CENTS;
      margin[c] = (margin[c] as number) + balance * (fedFunds - paid);
      accounts[c] = (accounts[c] as number) + balance / averageBalance(catalog, s) / state.staff.prices;
    }
  });
  // What its checking accounts are charged a year on the schedule in force (11 §3).
  const primary = primaryBySegment(catalog, customers);
  const schedules = decided.feeSchedules;
  for (let s = 0; s < catalog.marketSegments; s++) {
    const c = map.kindOfSegment[s] as number;
    const family = catalog.feeFamilyOf[s] as number;
    const schedule = schedules[family];
    if (c < 0 || family < 0 || !schedule) continue;
    let checking = 0;
    catalog.deposits.forEach((_, i) => {
      if (catalog.depositChecking[i]) checking += (book.segmentBalance[i * S + s] as number) - (book.rateBalance[i * S + s] as number);
    });
    const count = checking / CENTS / (averageBalance(catalog, s) * state.staff.prices);
    margin[c] = (margin[c] as number) + count * accountCharges(catalog, s, family, schedule, { policyRate: fedFunds, primary: primary[s] as number, prices: state.staff.prices }).total;
  }
  const grid = state.bank.loans.grid;
  const perProduct = grid.tiers * grid.buckets;
  catalog.loans.forEach((_, i) => {
    const c = map.loanKind[i] as number;
    if (c < 0) return;
    let balance = 0;
    let earned = 0;
    for (let cell = i * perProduct; cell < (i + 1) * perProduct; cell++) {
      balance += grid.balance[cell] as number;
      earned += (grid.balance[cell] as number) * (grid.coupon[cell] as number);
    }
    margin[c] = (margin[c] as number) + (earned - balance * fedFunds) / CENTS;
  });
  for(const d of state.entityBooks?.leases??[]){
    const kind=Number(map.loanKind[catalog.loans.findIndex(p=>p.id==='equipment_lease')]);
    if(kind<0)continue;
    for(const x of d.cohorts){
      const paying=x.investment-x.late.reduce((v,n)=>v+n,0);
      margin[kind]=Number(margin[kind])+(paying*x.rate-x.investment*fedFunds)/CENTS;
    }
  }
  // Recurring compensation only. Acquisition bounty is not a perpetual margin.
  const card=state.entityBooks?.services?.desks.findLast(d=>d.pool==='cards'&&!d.issuing)?.history.at(-1);
  const own=issuingDesk(state.entityBooks?.services?.desks)?.history.at(-1);
  if(own?.issuing){
    const r=own.issuing;
    r.books.forEach((b,i)=>{
      const k=CUSTOMER_KINDS.indexOf(i?'smallBusinesses':'households');
      const weight=own.stock?b.accounts/own.stock:0;
      margin[k]=Number(margin[k])+((own.revenue-r.cost+r.direct-r.rewards-own.unitCost)*weight+b.interest-b.balance*fedFunds/MONTHS_PER_YEAR-b.provision)*MONTHS_PER_YEAR/CENTS;
    });
  }
  if(card?.cards){
    const k=CUSTOMER_KINDS.indexOf('households');
    margin[k]=Number(margin[k])+(card.cards.share*(1-catalog.config.service.pools.cards.payout)-card.unitCost)*MONTHS_PER_YEAR/CENTS;
  }
  for(const d of state.entityBooks?.services?.desks??[]){
    const h=d.history.at(-1);
    if(h?.agency?.accounts&&d.bank){
      const x=h.agency;
      const net=(x.income-x.annuityIncome-h.payout-h.unitCost-x.administration-x.claim*fedFunds/MONTHS_PER_YEAR)*MONTHS_PER_YEAR/CENTS;
      for(const kind of ['households','commercial'] as const){
        const k=CUSTOMER_KINDS.indexOf(kind);
        margin[k]=Number(margin[k])+net*(kind==='households'?x.households:x.business)/x.accounts;
      }
    }
    if(!h?.trust&&!h?.wealth)continue;
    if(h.wealth?.providerAssets)continue;
    const k=CUSTOMER_KINDS.indexOf('wealth');
    margin[k]=Number(margin[k])+(h.revenue-h.payout-h.unitCost-(d.bank?(h.trust?.claim??h.wealth?.claim??0):0)*fedFunds/MONTHS_PER_YEAR)*MONTHS_PER_YEAR/CENTS;
  }
  // What an account costs to keep a year: the core's fee for it, its share of digital banking, its statements and postage.
  const ops = catalog.config.operations;
  const growth = pow(1 + catalog.config.opex.annualGrowth, state.meta.monthIndex / MONTHS_PER_YEAR);
  const perAccount = (ops.platforms.core[tierOf(state.technology, 'core')].perUnit * MONTHS_PER_YEAR + ops.platforms.digital[tierOf(state.technology, 'digital')].perUnit * ops.platforms.usersPerAccount * MONTHS_PER_YEAR + ops.perAccount) * growth;
  const marginEach: (number | null)[] = [];
  const valueEach: (number | null)[] = [];
  CUSTOMER_KINDS.forEach((_, c) => {
    const count = customers.count[c] as number;
    const each = count > 0 ? ((margin[c] as number) - (accounts[c] as number) * perAccount) / count : null;
    const attrition = kindAttrition(customers, c);
    marginEach.push(each);
    valueEach.push(each === null ? null : each / (Math.max(config.value.leastAttrition, attrition ?? config.value.leastAttrition) + config.value.discount));
  });
  return { marginEach, valueEach };
}

const yearOf = (list: Float64Array, c: number): number => {
  let total = 0;
  for (let m = 0; m < MONTHS_PER_YEAR; m++) total += list[c * MONTHS_PER_YEAR + m] as number;
  return total;
};

/** The customers of a kind lost over the last year, as a share of those there were; null before there are any. */
function kindAttrition(customers: GameState['customers'], c: number): number | null {
  const count = customers.count[c] as number;
  const lostYear = yearOf(customers.lostYear, c);
  return count > 0 && customers.months > 0 ? (lostYear * (MONTHS_PER_YEAR / customers.months)) / (count + lostYear / 2) : null;
}

export function customersView(catalog: Catalog, markets: MarketModel | null, state: GameState): CustomersView {
  const config = catalog.config.customers;
  const customers = state.customers;
  const map = customerMap(catalog);
  const decided = state.decisions ?? state.settings;
  const offered = offeredHoldings(catalog, decided);
  const values = customerValues(catalog, state);
  const kinds = CUSTOMER_KINDS.map((id, c) => {
    const count = customers.count[c] as number;
    const lostYear = yearOf(customers.lostYear, c);
    const attrition = kindAttrition(customers, c);
    const marginEach = values.marginEach[c] ?? null;
    const effects = relationshipEffects(catalog, customers, c);
    return {
      id,
      name: config.kinds[id].name,
      customers: count,
      productsEach: customers.products[c] as number,
      primaryShare: customers.primary[c] as number,
      ...(id==='wealth'?{trust:trustRelationships(state),wealth:trustRelationships(state,'wealth')}:{}),
      holdings: HOLDINGS.map((holding, h) => ({ id: holding, holders: customers.holders[c * H + h] as number, sold: customers.sold[c * H + h] as number, offered: holding==='agentCard'?!!state.entityBooks?.services?.desks.some(d=>d.pool==='cards'&&d.history.at(-1)?.authority&&(id==='households'||(id==='smallBusinesses'&&d.issuing))):offered[c * H + h] === true })),
      wonMonth: customers.won[c] as number,
      lostMonth: customers.lost[c] as number,
      wonYear: yearOf(customers.wonYear, c),
      lostYear,
      attrition,
      capacity: customers.capacity[c] as number,
      attritionEffect: effects.attrition,
      sensitivityEffect: effects.sensitivity,
      marginEach,
      valueEach: values.valueEach[c] ?? null,
    };
  });
  const total = kinds.reduce((sumOf, entry) => sumOf + entry.customers, 0);
  const products = kinds.reduce((sumOf, entry) => sumOf + entry.customers * entry.productsEach, 0);
  return {
    kinds,
    total: { customers: total, productsEach: total > 0 ? products / total : null },
    counties: countyCustomers(catalog, markets, state, kinds.map((entry) => entry.customers)),
    bring: { deposits: CUSTOMER_KINDS.map((_, c) => catalog.depositSegments.reduce((sumOf, _segment, s) => sumOf + ((map.kindOfSegment[s] as number) === c ? (customers.bringDeposits[s] as number) : 0), 0)), loans: customers.bringLoans.reduce((sumOf, value) => sumOf + value, 0) },
    cardSpending: primaryCardSpending(catalog, customers),
  };
}

/** The bank's customers in each of its counties, split as its deposits are, and the other holders' there at each segment's average balance and the products a customer holds by reference. */
export function countyCustomers(catalog: Catalog, markets: MarketModel | null, state: GameState, totals: readonly number[]): CustomersView['counties'] {
  const guest = state.franchise;
  if (!guest || !markets) return null;
  const map = customerMap(catalog);
  const S = markets.segments.length;
  const reference = catalog.config.customers.relationship.reference;
  const bankByKind = new Float64Array(K);
  for (let k = 0; k < guest.counties.length; k++) for (let s = 0; s < S; s++) {
    const c = map.kindOfSegment[s] as number;
    if (c >= 0) bankByKind[c] = (bankByKind[c] as number) + (guest.deposits[k * S + s] as number);
  }
  return guest.counties.map((county, k) => {
    const mine = new Float64Array(K);
    const others = new Float64Array(K);
    for (let s = 0; s < S; s++) {
      const c = map.kindOfSegment[s] as number;
      if (c < 0) continue;
      const own = guest.deposits[k * S + s] as number;
      mine[c] = (mine[c] as number) + own;
      const everyone = state.markets ? (state.markets.segments[county * S + s] as number) : 0;
      others[c] = (others[c] as number) + Math.max(0, everyone - own) / averageBalance(catalog, s) / state.staff.prices / reference;
    }
    return { county, customers: Array.from(mine, (held, c) => ((bankByKind[c] as number) > 0 ? ((totals[c] as number) * held) / (bankByKind[c] as number) : 0)), others: Array.from(others) };
  });
}

