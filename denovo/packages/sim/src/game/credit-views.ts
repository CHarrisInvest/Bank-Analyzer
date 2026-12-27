/**
 * Read models of Lending > Credit quality and Lending > Portfolio and vintages
 * (19_ui_ux_spec.md §3; 07_lending_and_credit.md §6-§9): what the bank's loans are losing, how
 * many are behind and how far, what the allowance holds against them and how it moved, what the
 * credit model expects as things stand and why; and each product's loans by tier and by the
 * quarter they were made, with each vintage's losses through its life.
 */
import { climateAt, drawnByFunds, lossesExpected } from '../businesses/community';
import { heldApart } from '../businesses/held-apart';
import { annualized, ratio } from '../accounting/period';
import { CREDIT_DRIVERS, LOAN_FAMILIES, type CreditDriver, type LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { titledLoans } from '../bank/loan-book';
import { benchmarkRate } from '../bank/market-rates';
import { cprOf, prepaySpeeds } from '../bank/prepayment';
import { exp, pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { balanceLeft, DRIVER_AT, probabilityAt } from '../credit/model';
import { undrawnByProduct } from '../credit/draws';
import { createLossRates, exposureMultiple, lossRates } from '../credit/losses';
import { LATE, LATE_SLOTS, lateIn } from '../kernels/loan-grid';
import type { RegionalModel } from '../regional/model';
import { bankConcentration, createConditionsWork, playerConditions } from './credit';
import type { AllowanceSettings } from './decisions';
import type { FranchiseModel } from './franchise';
import type { GameState } from './state';

const CENTS = 100;

export interface CreditDriverView {
  readonly id: CreditDriver;
  /** The nation's figure, and the same where the bank's loans are (null where the game has no counties, or the figure is the nation's everywhere). */
  readonly nation: number;
  readonly bank: number | null;
}

/** Loans that are behind, in dollars: 30 to 59 and 60 to 89 days past due, 90 days or more and still accruing, and no longer accruing (with what is left of written-down loans while their collateral is sold). */
export interface PastDueView {
  readonly days30: number;
  readonly days60: number;
  readonly days90: number;
  readonly nonaccrual: number;
}

export interface CreditProductView extends PastDueView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  /** Dollars. `chargedOff` is principal taken off the books this month; `recovered` what came back on loans charged off earlier. */
  readonly balance: number;
  readonly chargedOff: number;
  readonly recovered: number;
  readonly allowance: number;
  readonly unfunded: number;
  /** Dollars borrowers may still draw on their lines and on loans drawn over months, and what they drew this month (below zero where lines were paid down). */
  readonly undrawn: number;
  readonly drawn: number;
  /** Yearly rates: what the credit model expects the performing loans to lose as things stand, and the product's figures for the whole cycle and for the worst of a severe recession. */
  readonly expectedRate: number | null;
  readonly overCycle: number;
  readonly severe: number;
  /** The yearly probability of default and the loss on a default, averaged over what is owed. */
  readonly probability: number | null;
  readonly lossGivenDefault: number | null;
  /** What a default loses in ordinary times. */
  readonly ordinaryLoss: number;
  /** What each of these multiplies the odds of default by, averaged over what is owed: the economy, the age of the loans, and the terms they were made on. */
  readonly economy: number;
  readonly age: number | null;
  readonly terms: number | null;
  /** What a line is drawn to before default, against ordinary times; 1 for a loan that is not a line. */
  readonly exposure: number;
}

/** Loans to community development funds, in the shape of a product's row, so that a table by product adds up to the view's totals. What the credit model keeps of a product alone is null. */
export interface CreditCommunityView extends Omit<CreditProductView, 'id' | 'name' | 'family' | 'severe' | 'exposure'> {
  readonly id: 'community';
  readonly severe: null;
  readonly exposure: null;
}

export interface CreditQualityView extends PastDueView {
  /** Dollars. */
  readonly loans: number;
  /** The same by kind of lending, dollars, adding up to them: loans to community development funds are no product's and a kind of their own. A kind the bank holds none of is left out. */
  readonly byKind: readonly { readonly kind: LoanFamily | 'community'; readonly balance: number }[];
  readonly chargedOff: number;
  readonly recovered: number;
  readonly netChargeOffs: number;
  /** Annualized monthly net charge-offs and modeled losses over the loan book at its close. */
  readonly chargeOffRate: number | null;
  readonly expectedRate: number | null;
  readonly overCycle: number;
  /** The allowance against loans through the month, dollars: what it was, the provision for loans, charge-offs, recoveries, and what it is. */
  readonly allowance: { readonly begin: number; readonly provision: number; readonly chargedOff: number; readonly recovered: number; readonly end: number };
  /** The reserve for unfunded commitments, and the month's provision for it, dollars. */
  readonly unfunded: { readonly reserve: number; readonly provision: number; readonly commitments: number; readonly drawn: number };
  /** How the allowance is reckoned, as the coming month will have it, with the limits of the overlay and the quarters of forecast and of return to the long run. */
  readonly settings: AllowanceSettings;
  readonly limits: { readonly lowestOverlay: number; readonly highestOverlay: number; readonly forecastQuarters: number; readonly reversionQuarters: number };
  /** True where the economy of the bank's own counties is in the figures. */
  readonly local: boolean;
  /** Null in a game without a simulated economy. */
  readonly drivers: readonly CreditDriverView[] | null;
  /** Months the rise in rates and the change in farm prices are measured over. */
  readonly rateRiseMonths: number;
  readonly farmMonths: number;
  /** The supervisors' two measures of commercial real estate lending, as multiples of total capital, with the guidance for each and what the bank's standing multiplies its answer to the cycle by. */
  readonly concentration: {
    readonly construction: number;
    readonly commercialRealEstate: number;
    readonly constructionGuidance: number;
    readonly commercialRealEstateGuidance: number;
    readonly multiple: number;
  };
  /** Products the bank has loans of, in catalog order. */
  readonly products: readonly CreditProductView[];
  /** The bank's own loans to community development funds, which are no product's and stand in every total here; null where it holds none, has none promised, and lost and recovered nothing on them in the month. */
  readonly community: CreditCommunityView | null;
}

export function creditQualityView(catalog: Catalog, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState): CreditQualityView {
  const model = catalog.credit;
  const book = state.bank.loans;
  const { grid } = book;
  const work = createConditionsWork(catalog);
  const conditions = playerConditions(catalog, regional, franchise, state, work, false);
  const rates = createLossRates(grid);
  lossRates(model, grid, 0, conditions, rates);
  const undrawn = undrawnByProduct(grid, 0, new Float64Array(catalog.loans.length));

  const { tiers, buckets, late } = grid;
  const apart = heldApart(catalog, state, state.meta.monthIndex - 1);
  const products: CreditProductView[] = [];
  let loans = 0;
  let expected = 0;
  let cycle = 0;
  const behind = { days30: 0, days60: 0, days90: 0, nonaccrual: 0 };
  catalog.loans.forEach((p, i) => {
    let owed = 0;
    let lost = 0;
    let probability = 0;
    let lossGivenDefault = 0;
    let age = 0;
    let terms = 0;
    const stage = new Float64Array(LATE_SLOTS);
    for (let t = 0; t < tiers; t++) {
      for (let k = 0; k < buckets; k++) {
        const cell = (i * tiers + t) * buckets + k;
        const held = grid.balance[cell] as number;
        if (held === 0) continue;
        owed += held;
        lost += (held - (late ? lateIn(late, cell) : 0)) * (rates.month[cell] as number);
        probability += held * (rates.probability[cell] as number);
        lossGivenDefault += held * (rates.lossGivenDefault[cell] as number);
        age += held * exp(model.seasoning[i * buckets + k] as number);
        terms += held * exp(grid.risk ? (grid.risk[cell] as number) : 0);
        if (late) for (let s = 0; s < LATE_SLOTS; s++) stage[s] = (stage[s] as number) + (late[cell * LATE_SLOTS + s] as number);
      }
    }
    const x=grid.ndfi?.product===i?grid.ndfi:grid.abl?.product===i?grid.abl:grid.warehouse?.product===i?grid.warehouse:grid.interbank;
    if(x?.product===i){
      owed=x.balance;
      lost=x.acl/MONTHS_PER_YEAR;
      lossGivenDefault=owed*p.credit.lgd;
      probability=lost*MONTHS_PER_YEAR/p.credit.lgd;
      for(const r of x.positions){
        const k=r.nonaccrual?LATE.liquidation:r.late>=3?LATE.days90:r.late===2?LATE.days60:r.late?LATE.missed:-1;
        if(k>=0)stage[k]=Number(stage[k])+r.amount;
      }
    }
    // Age and terms are known of the bank's own cohorts alone.
    const own = owed;
    // Held by title: what pays is read off its share of the reserve, as the desks' lines are above.
    const titled = titledLoans(book, i);
    if (titled.owed > 0) {
      owed += titled.owed;
      stage[LATE.days90] = (stage[LATE.days90] as number) + titled.late;
      const year = (book.matched?.products[i]?.acl ?? 0) * (1 - titled.late / titled.owed);
      lost += year / MONTHS_PER_YEAR;
      probability += year / p.credit.lgd;
      lossGivenDefault += titled.owed * p.credit.lgd;
    }
    // Leases, and loans behind a securitization kept on the books: what they are expected to lose is their allowance, as for the desks' lines.
    const others = apart.filter((row) => row.product === i);
    const also = (key: 'chargedOff' | 'recovered' | 'allowance') => others.reduce((n, row) => n + row[key], 0);
    for (const row of others) {
      owed += row.balance;
      stage[LATE.missed] = (stage[LATE.missed] as number) + row.days30;
      stage[LATE.days60] = (stage[LATE.days60] as number) + row.days60;
      stage[LATE.liquidation] = (stage[LATE.liquidation] as number) + row.nonaccrual;
      lost += row.allowance / MONTHS_PER_YEAR;
      probability += row.allowance / p.credit.lgd;
      lossGivenDefault += row.balance * p.credit.lgd;
    }
    const chargedOff = (book.chargedOff[i] as number) + also('chargedOff'), recovered = (book.recovered[i] as number) + also('recovered');
    if (!(owed > 0) && !(x?.product===i&&x.unused) && !chargedOff && !recovered) return;
    // A loan 90 days late is carried as accruing or not by its kind; what is left of a written-down loan never accrues.
    const stops = model.nonaccrualAt90[i] === 1;
    const pastDue = {
      days30: ((stage[LATE.missed] as number) + (stage[LATE.troubled] as number)) / CENTS,
      days60: (stage[LATE.days60] as number) / CENTS,
      days90: stops ? 0 : (stage[LATE.days90] as number) / CENTS,
      nonaccrual: ((stops ? (stage[LATE.days90] as number) : 0) + (stage[LATE.liquidation] as number)) / CENTS,
    };
    behind.days30 += pastDue.days30;
    behind.days60 += pastDue.days60;
    behind.days90 += pastDue.days90;
    behind.nonaccrual += pastDue.nonaccrual;
    loans += owed;
    expected += lost * MONTHS_PER_YEAR;
    cycle += owed * p.credit.ttcNco;
    products.push({
      id: p.id,
      name: p.name,
      family: p.family,
      balance: owed / CENTS,
      chargedOff: chargedOff / CENTS,
      recovered: recovered / CENTS,
      allowance: ((book.allowance[i] as number) + also('allowance')) / CENTS,
      unfunded: (book.unfunded[i] as number) / CENTS,
      undrawn: (undrawn[i] as number) / CENTS,
      drawn: (book.drawn[i] as number) / CENTS,
      ...pastDue,
      expectedRate: ratio(lost * MONTHS_PER_YEAR, owed),
      overCycle: p.credit.ttcNco,
      severe: p.credit.severeNco,
      probability: ratio(probability, owed),
      lossGivenDefault: ratio(lossGivenDefault, owed),
      ordinaryLoss: p.credit.lgd,
      economy: exp((model.scale[i] as number) * (conditions.amplify[i] as number) * (conditions.cycle[i] as number)),
      age: ratio(age, own),
      terms: ratio(terms, own),
      exposure: exposureMultiple(model, i, conditions.stress),
    });
  });

  // The drivers: the nation's, and where the bank's loans are, each county weighed by what the bank has lent there.
  let drivers: CreditDriverView[] | null = null;
  let local = false;
  if (state.macro) {
    const guest = state.franchise;
    const types = model.propertyTypes.length;
    const K = guest && work.counties.length >= guest.counties.length && state.regional && regional ? guest.counties.length : 0;
    const weights = new Array<number>(K).fill(0);
    if (guest && franchise && K > 0) {
      const M = franchise.loanMarkets;
      for (let k = 0; k < K; k++) for (let m = 0; m < M; m++) weights[k] = (weights[k] as number) + Math.max(0, guest.loans[k * M + m] as number);
      if (!weights.some((weight) => weight > 0)) for (let k = 0; k < K; k++) weights[k] = (guest.branches[k] as number) + (guest.loanOffices[k] as number);
    }
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    local = total > 0;
    drivers = CREDIT_DRIVERS.map((id) => {
      const read = (set: (typeof work.counties)[number]) => (id === 'commercialRealEstate' ? (set.property[types] as number) : (set.values[DRIVER_AT[id]] as number));
      const nation = read(work.national);
      // The prime rate, used vehicle prices and farm prices are the nation's everywhere.
      const everywhere = id === 'rateRise' || id === 'vehiclePrices' || id === 'farmPrices';
      const bank = local && !everywhere ? weights.reduce((sum, weight, k) => sum + weight * read(work.counties[k] as (typeof work.counties)[number]), 0) / total : null;
      return { id, nation, bank };
    });
  }
  // Loans to community development funds are no product's: they join the totals here.
  const community = state.bank.community;
  const lending = drawnByFunds(state);
  let funds: CreditCommunityView | null = null;
  if (community) {
    loans += community.loans;
    behind.days30 += community.days30 / CENTS;
    behind.days60 += community.days60 / CENTS;
    behind.nonaccrual += community.late / CENTS;
    const losses = lossesExpected(catalog, state);
    expected += losses.now;
    cycle += losses.plain;
    const { failure, severity } = catalog.config.community.loan;
    if (community.loans || community.chargedOff || community.recovered || community.allowance || lending.undrawn || lending.drawn) funds = {
      id: 'community',
      balance: community.loans / CENTS, days30: community.days30 / CENTS, days60: community.days60 / CENTS, days90: 0, nonaccrual: community.late / CENTS,
      chargedOff: community.chargedOff / CENTS, recovered: community.recovered / CENTS, allowance: community.allowance / CENTS,
      // What is promised to them carries no reserve of its own.
      unfunded: 0, undrawn: lending.undrawn / CENTS, drawn: lending.drawn / CENTS,
      expectedRate: ratio(losses.now, community.loans), overCycle: failure * severity, severe: null,
      probability: ratio(losses.now, community.loans * severity), lossGivenDefault: community.loans > 0 ? severity : null, ordinaryLoss: severity,
      economy: climateAt(catalog, state, state.meta.monthIndex - 1)?.cycle ?? 1, age: null, terms: null, exposure: null,
    };
  }
  const concentration = bankConcentration(catalog, state);
  const guidance = model.config.concentration;
  const sum = (values: Float64Array) => values.reduce((total, amount) => total + amount, 0);
  const also = (key: 'chargedOff' | 'recovered' | 'allowance' | 'provision') => apart.reduce((n, row) => n + row[key], 0) + (community?.[key] ?? 0);
  const chargedOff = sum(book.chargedOff) + also('chargedOff');
  const recovered = sum(book.recovered) + also('recovered');
  const forUnfunded = sum(book.provisionUnfunded);
  const limits = catalog.config.player.allowance;
  const kinds = LOAN_FAMILIES.map((kind) => ({ kind, balance: products.reduce((total, product) => total + (product.family === kind ? product.balance : 0), 0) }));
  return {
    loans: loans / CENTS,
    byKind: [...kinds, { kind: 'community' as const, balance: (community?.loans ?? 0) / CENTS }].filter((row) => row.balance > 0),
    chargedOff: chargedOff / CENTS,
    recovered: recovered / CENTS,
    ...behind,
    netChargeOffs: (chargedOff - recovered) / CENTS,
    chargeOffRate: ratio(annualized(chargedOff - recovered, 1), loans),
    expectedRate: ratio(expected, loans),
    overCycle: loans > 0 ? cycle / loans : 0,
    allowance: { begin: (sum(book.allowanceBegin) + also('allowance') - also('provision') + also('chargedOff') - also('recovered')) / CENTS, provision: (sum(book.provision) - forUnfunded + also('provision')) / CENTS, chargedOff: chargedOff / CENTS, recovered: recovered / CENTS, end: (sum(book.allowance) + also('allowance')) / CENTS },
    unfunded: { reserve: sum(book.unfunded) / CENTS, provision: forUnfunded / CENTS, commitments: (sum(undrawn) + lending.undrawn) / CENTS, drawn: (sum(book.drawn) + lending.drawn) / CENTS },
    settings: { ...state.settings.allowance },
    limits: { lowestOverlay: limits.lowestOverlay, highestOverlay: limits.highestOverlay, forecastQuarters: model.config.allowance.forecastQuarters, reversionQuarters: model.config.allowance.reversionQuarters },
    local,
    drivers,
    rateRiseMonths: model.config.drivers.rateRiseMonths,
    farmMonths: model.config.drivers.farmMonths,
    concentration: {
      construction: concentration.construction,
      commercialRealEstate: concentration.commercialRealEstate,
      constructionGuidance: guidance.construction.ofCapital,
      commercialRealEstateGuidance: guidance.commercialRealEstate.ofCapital,
      multiple: concentration.multiple,
    },
    products,
    community: funds,
  };
}

export interface TierView {
  readonly label: string;
  readonly name: string;
  /** Dollars. */
  readonly balance: number;
  /** Share of the product's loans, their average rate, and the share that is behind. */
  readonly share: number;
  readonly rate: number;
  readonly pastDue: number;
}

export interface VintageView {
  /** The quarter the loans were made in. */
  readonly year: number;
  readonly quarter: number;
  /** Quarters since, 0 for the quarter in hand. */
  readonly age: number;
  /** Dollars: everything lent in the quarter, and what is still owed. */
  readonly made: number;
  readonly balance: number;
  readonly rate: number;
  /** Shares: of what is owed, what is behind; of what was lent, what has been lost. */
  readonly pastDue: number;
  readonly lost: number;
  /** What had been lost of what was lent by the end of each quarter of the vintage's life so far, oldest first. */
  readonly path: readonly number[];
  /** The yearly pace at which the vintage is prepaying, as rates stand. */
  readonly prepaying: number;
}

export interface VintageProductView {
  readonly id: string;
  readonly name: string;
  readonly family: LoanFamily;
  /** Dollars. */
  readonly balance: number;
  /** The average rate the loans pay, and their average age in months. */
  readonly rate: number;
  readonly ageMonths: number;
  /** The rate the market would give a borrower of middling credit today. */
  readonly marketRate: number;
  /** The yearly pace at which the loans are prepaying as rates stand, the product's pace at rest, and whether the pace answers to rates at all. */
  readonly prepaying: number;
  readonly prepayingAtRest: number;
  readonly answersToRates: boolean;
  readonly tiers: readonly TierView[];
  /** Vintages with anything lent in them, newest first. */
  readonly vintages: readonly VintageView[];
  /** Dollars owed on loans older than the vintages kept apart, and what they have lost of what they were lent. */
  readonly older: { readonly balance: number; readonly made: number; readonly lost: number } | null;
  /** What a vintage of ordinary standards is expected to have lost of what was lent by the end of each quarter of its life, in ordinary times. */
  readonly expected: readonly number[];
}

export interface VintagesView {
  /** Products the bank has ever lent, in catalog order. */
  readonly products: readonly VintageProductView[];
}

/** What a vintage made on ordinary standards, in an economy that runs as it does over the cycle, has lost of what was lent by the end of each quarter of its life. */
function expectedPath(catalog: Catalog, product: number, quarters: number): number[] {
  const model = catalog.credit;
  const p = catalog.loans[product];
  if (!p) return [];
  const { tiers } = catalog.config;
  const standards = tiers.standards[tiers.defaultStandardsLevel - 1];
  const mix = tiers[p.credit.tiers].applicantMix;
  const smm = catalog.loanSmm[product] as number;
  const stay = pow(1 - smm, MONTHS_PER_QUARTER);
  const interestOnly = catalog.loanInterestOnlyQuarters[product] as number;
  const balloon = catalog.loanRules.balloonQuarter[product] as number;
  const coupon = model.config.referenceCoupon;
  const amortMonths = p.term.amortMonths;
  const path = new Array<number>(quarters).fill(0);
  let booked = 0;
  for (let t = 0; t < catalog.tiers; t++) booked += (mix[t] as number) * (standards?.approval[t] ?? 1);
  for (let t = 0; t < catalog.tiers; t++) {
    const weight = ((mix[t] as number) * (standards?.approval[t] ?? 1)) / booked;
    const level = (model.intercept[product * catalog.tiers + t] as number) + (model.scale[product] as number) * (model.longRun[product] as number);
    let share = 1;
    let lost = 0;
    for (let q = 0; q < quarters; q++) {
      if (balloon > 0 && q >= balloon) share = 0;
      const yearly = probabilityAt(level + (model.seasoning[product * model.buckets + Math.min(q, model.buckets - 1)] as number));
      const defaults = share * yearly * 0.25 * (1 + 0.375 * yearly);
      lost += defaults * (model.ordinaryLoss[product * model.buckets + Math.min(q, model.buckets - 1)] as number);
      path[q] = (path[q] as number) + weight * lost;
      const paying = Math.max(0, q - interestOnly) * MONTHS_PER_QUARTER;
      const before = balanceLeft(coupon, amortMonths - paying, amortMonths);
      const after = q >= interestOnly ? balanceLeft(coupon, amortMonths - paying - MONTHS_PER_QUARTER, amortMonths) : before;
      share = (share - defaults) * (before > 0 ? after / before : 0) * stay;
    }
  }
  return path;
}

export function vintagesView(catalog: Catalog, calendar: Calendar, state: GameState): VintagesView {
  const book = state.bank.loans;
  const { grid } = book;
  const { tiers, buckets, late, made, lost } = grid;
  const quarters = buckets - 1;
  const month = state.meta.monthIndex;
  // The quarter in hand: the last month played, or the opening month before any is.
  const latest = Math.max(0, month - 1);
  const quarterOf = (age: number) => {
    const at = monthIndex(latest - age * MONTHS_PER_QUARTER);
    return { year: calendar.year(at), quarter: Math.floor((calendar.monthOfYear(at) - 1) / MONTHS_PER_QUARTER) + 1 };
  };
  const tierSet = catalog.config.tiers;
  // The share of each cohort that prepays in the coming month, as rates stand.
  const speeds = prepaySpeeds(catalog, grid, state.rates, state.macro?.values ?? null, calendar.monthOfYear(month), new Float64Array(grid.balance.length));
  const middle = Math.floor(tiers / 2);
  const products: VintageProductView[] = [];
  catalog.loans.forEach((p, i) => {
    let everMade = 0;
    let owed = 0;
    let weighted = 0;
    let aged = 0;
    let leaving = 0;
    const byTier: TierView[] = [];
    const tierOwed = new Float64Array(tiers);
    const tierWeighted = new Float64Array(tiers);
    const tierLate = new Float64Array(tiers);
    const vintages: VintageView[] = [];
    let older: VintageProductView['older'] = null;
    for (let k = 0; k < buckets; k++) {
      let lent = 0;
      let gone = 0;
      let held = 0;
      let paid = 0;
      let behind = 0;
      let going = 0;
      for (let t = 0; t < tiers; t++) {
        const cell = (i * tiers + t) * buckets + k;
        const balance = grid.balance[cell] as number;
        going += balance * (speeds[cell] as number);
        const lateHere = late ? lateIn(late, cell) : 0;
        lent += made ? (made[cell] as number) : 0;
        gone += lost ? (lost[cell] as number) : 0;
        held += balance;
        paid += balance * (grid.coupon[cell] as number);
        behind += lateHere;
        tierOwed[t] = (tierOwed[t] as number) + balance;
        tierWeighted[t] = (tierWeighted[t] as number) + balance * (grid.coupon[cell] as number);
        tierLate[t] = (tierLate[t] as number) + lateHere;
      }
      everMade += lent;
      owed += held;
      weighted += paid;
      aged += held * (k * MONTHS_PER_QUARTER + 1);
      leaving += going;
      if (!(lent > 0)) continue;
      if (k === quarters) {
        older = { balance: held / CENTS, made: lent / CENTS, lost: gone / lent };
        continue;
      }
      const path: number[] = [];
      for (let a = 0; a < k; a++) path.push(book.vintages[(i * quarters + k) * quarters + a] as number);
      path.push(gone / lent);
      vintages.push({ ...quarterOf(k), age: k, made: lent / CENTS, balance: held / CENTS, rate: held > 0 ? paid / held : 0, pastDue: held > 0 ? behind / held : 0, lost: gone / lent, path, prepaying: held > 0 ? cprOf(going / held) : 0 });
    }
    if (!(everMade > 0)) return;
    for (let t = 0; t < tiers; t++) {
      const held = tierOwed[t] as number;
      byTier.push({ label: tierSet.labels[t] ?? '', name: tierSet[p.credit.tiers].names[t] ?? '', balance: held / CENTS, share: owed > 0 ? held / owed : 0, rate: held > 0 ? (tierWeighted[t] as number) / held : 0, pastDue: held > 0 ? (tierLate[t] as number) / held : 0 });
    }
    products.push({ id: p.id, name: p.name, family: p.family, balance: owed / CENTS, rate: owed > 0 ? weighted / owed : 0, ageMonths: owed > 0 ? aged / owed : 0,
      marketRate: Math.max(p.rate.floor ?? 0, benchmarkRate(state.rates, p.rate.benchmark) + p.rate.spread + (tierSet[p.credit.tiers].rateAdd[middle] ?? 0)),
      prepaying: owed > 0 ? cprOf(leaving / owed) : 0,
      prepayingAtRest: cprOf(catalog.loanSmm[i] as number),
      answersToRates: catalog.loanPrepayResponse[i] !== null,
      tiers: byTier, vintages, older, expected: expectedPath(catalog, i, quarters) });
  });
  return { products };
}
