/**
 * The credit model's fixed parts (07_lending_and_credit.md §7): each loan product's models of
 * `credit/pd-lgd.json` resolved into arrays the month's pass reads. Built once per engine from
 * config; never part of a save.
 *
 * A loan's yearly probability of default is a logit: the product's own level, what its model
 * makes of the economy times how sharply the product answers, what the loan's age adds, and
 * what the terms it was made on add. What a default loses follows what the collateral has come
 * to be worth against what is still owed.
 */
import { COLLATERAL_INDEXES, CREDIT_DRIVERS, LINE_KINDS, type CreditConfig, type LoanProduct, type TiersConfig } from '@denovo/config';
import { exp, log, pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { smmFromCpr } from '../kernels/loan-kernels';

/** Where each driver's coefficient sits in a model's row. */
export const DRIVER_AT = Object.fromEntries(CREDIT_DRIVERS.map((id, i) => [id, i])) as Readonly<Record<(typeof CREDIT_DRIVERS)[number], number>>;
export const DRIVERS = CREDIT_DRIVERS.length;
export const COLLATERAL_AT = Object.fromEntries(COLLATERAL_INDEXES.map((id, i) => [id, i])) as Readonly<Record<(typeof COLLATERAL_INDEXES)[number], number>>;

/** The furthest a loan's life is followed when a product's ordinary book is reckoned. */
const BOOK_MONTHS = 480;
/** The logit is held inside these: beyond them the probability is 0 or 1 to every digit kept. */
const LOGIT_LIMIT = 30;

export interface CreditModel {
  readonly config: CreditConfig;
  readonly products: number;
  readonly tiers: number;
  /** Cohorts of each product × tier the model was built for, and the age in months each stands for. */
  readonly buckets: number;
  /** The default models, in config order, and each product's. */
  readonly pdModels: readonly string[];
  readonly modelOf: Int32Array;
  /** Model × driver, drivers in `CREDIT_DRIVERS` order. */
  readonly coefficients: Float64Array;
  /** Per model: the most its drivers together add to the logit. */
  readonly limit: Float64Array;
  /** Per model: its factor's standing deviation and monthly carry-over. */
  readonly factorSd: Float64Array;
  readonly factorCarryOver: Float64Array;
  /** Product × tier: the logit of the yearly probability of default with the economy's drivers at nothing. */
  readonly intercept: Float64Array;
  /** Per product: how sharply it answers to its model's drivers. */
  readonly scale: Float64Array;
  /** Product × bucket: what a loan's age adds to the logit. Over a product's ordinary book the odds it multiplies average one. */
  readonly seasoning: Float64Array;
  /** Same buckets in odds space for lifetime losses. Preserve the log/exp round trip. */
  readonly seasoningOdds: Float64Array;
  /** Per product: the index its collateral is valued by (position in `COLLATERAL_INDEXES`, -1 for none), and for commercial real estate the property type (the number of types for their average). */
  readonly collateral: Int8Array;
  readonly propertyType: Int8Array;
  /** The national economy's property types, in its order. */
  readonly propertyTypes: readonly string[];
  /** Per product: the loss on a default in ordinary times, the least it can be, and how what is recovered answers to cover. */
  readonly lgd: Float64Array;
  readonly floor: Float64Array;
  readonly elasticity: Float64Array;
  /** Per product: the share recovered where the collateral covers the loan as on the day it was made. */
  readonly recovery: Float64Array;
  /** Product × bucket: what a default of a cohort of that age loses in ordinary times, its collateral having kept its ordinary pace, and how well that collateral then covers what is owed (1 on the day a loan is made). */
  readonly ordinaryLoss: Float64Array;
  readonly ordinaryCover: Float64Array;
  /** Per product: what a cohort short of its ordinary cover adds to the logit of its default probability, per unit of the log of the shortfall. */
  readonly shortfall: Float64Array;
  /** Per product: the monthly growth of its collateral's value in ordinary times. */
  readonly trend: Float64Array;
  /** Per product: months of amortization of a new loan. */
  readonly amortMonths: Float64Array;
  /** Per product: undrawn commitment per dollar drawn (0 for a product that is not a line), and the share of it drawn before default in ordinary times and under stress. */
  readonly spare: Float64Array;
  /**
   * Commitments, per product (07 §5). `use`: the share of a line that is drawn in ordinary
   * times, 0 for a loan that is not a line. `useStressAdd`: how much more of it is drawn in a
   * severe recession. `drawMonths`: the months over which a commitment is drawn in equal parts,
   * 0 for a loan lent whole. `useAtClosing`: the share of a new commitment that is drawn the day
   * it closes, 0 for a loan lent whole.
   */
  readonly use: Float64Array;
  readonly useStressAdd: Float64Array;
  readonly drawMonths: Float64Array;
  readonly useAtClosing: Float64Array;
  readonly conversionBase: Float64Array;
  readonly conversionStress: Float64Array;
  /** Per product: 1 where a bank past the guidance on commercial real estate answers more sharply. */
  readonly concentrated: Uint8Array;
  /** Per product: 1 where its loans count toward the supervisors' measure of construction lending, and of commercial real estate lending. */
  readonly inConstruction: Uint8Array;
  readonly inCommercialRealEstate: Uint8Array;
  /** Per product: how much of an area's factor it takes. */
  readonly areaLoading: Float64Array;
  /**
   * Per product, how its loans fall behind (07 §8.1): the share of performing loans that only
   * miss a payment in a month and the share of those that catch up; the shares of loans 60 and
   * 90 days late that catch up and that fall further; and the share of loans in trouble that go
   * on to be charged off, which is what the last four come to.
   */
  readonly late: Float64Array;
  readonly lateCure: Float64Array;
  readonly cure60: Float64Array;
  readonly roll60: Float64Array;
  readonly cure90: Float64Array;
  readonly roll90: Float64Array;
  readonly reaches: Float64Array;
  /** Per product: 1 where a loan stops accruing interest at 90 days late, and 1 where a loan is charged off whole and recovered on over time (0: written down to its collateral). */
  readonly nonaccrualAt90: Uint8Array;
  readonly collections: Uint8Array;
  /** Per product: the share of collateral awaiting sale that is sold in a month; 1 where it is sold at once. */
  readonly liquidationRate: Float64Array;
  /** Per product: the value of its model's drivers at which a book of ordinary standards loses the product's figure for the cycle. What the allowance's forecast returns to. */
  readonly longRun: Float64Array;
}

/** What the model needs to know of how a book keeps its cohorts: how many, and the months of age each covers. */
export interface CohortAges {
  readonly buckets: number;
  /** First and last month of age of bucket `k`; the last bucket runs to the end of a loan's life. */
  range(k: number): readonly [number, number];
}

/** Quarterly vintages: bucket k holds the loans made k quarters ago, the last everything older. */
export function vintageAges(quarters: number): CohortAges {
  return {
    buckets: quarters + 1,
    range: (k) => (k < quarters ? [k * MONTHS_PER_QUARTER, k * MONTHS_PER_QUARTER + MONTHS_PER_QUARTER - 1] : [quarters * MONTHS_PER_QUARTER, BOOK_MONTHS - 1]),
  };
}

/** Seasoning buckets of the given widths, with an open one after. */
export function seasoningAges(widthsMonths: readonly number[]): CohortAges {
  const starts: number[] = [0];
  for (const width of widthsMonths) starts.push((starts.at(-1) as number) + width);
  return {
    buckets: widthsMonths.length + 1,
    range: (k) => [starts[k] as number, k < widthsMonths.length ? (starts[k + 1] as number) - 1 : BOOK_MONTHS - 1],
  };
}

/** The value of a level payment of 1 a month for `months`, at a monthly rate. */
function annuity(monthlyRate: number, months: number): number {
  if (!(months > 0)) return 0;
  return Math.abs(monthlyRate) < 1e-9 ? months : (1 - pow(1 + monthlyRate, -months)) / monthlyRate;
}

/**
 * The share of a loan still owed when `left` of its `amortMonths` of level payments remain, at
 * `annualRate`. 1 before amortization has begun.
 */
export function balanceLeft(annualRate: number, left: number, amortMonths: number): number {
  if (!(amortMonths > 0) || left >= amortMonths) return 1;
  if (!(left > 0)) return 0;
  const i = annualRate / MONTHS_PER_YEAR;
  // Two annuities use the same log. Keep the original division order and
  // deterministic exp, including the near-zero and negative-base fallbacks.
  if (Math.abs(i) < 1e-9 || 1 + i <= 0) return annuity(i, left) / annuity(i, amortMonths);
  const growth = log(1 + i);
  return ((1 - exp(-left * growth)) / i) / ((1 - exp(-amortMonths * growth)) / i);
}

/**
 * `balanceLeft` for one schedule, its whole annuity reckoned once: the same figure for every `left`,
 * bit for bit, for a loop over the schedule's months.
 */
export function scheduleLeft(annualRate: number, amortMonths: number): (left: number) => number {
  const i = annualRate / MONTHS_PER_YEAR;
  const whole = amortMonths > 0 ? annuity(i, amortMonths) : 0;
  return (left) => (!(amortMonths > 0) || left >= amortMonths ? 1 : !(left > 0) ? 0 : annuity(i, left) / whole);
}

/** A seasoning curve's multiple of the odds at an age: straight lines between its points, flat after the last. */
export function seasoningMultiple(curve: { readonly months: readonly number[]; readonly multiple: readonly number[] }, age: number): number {
  const { months, multiple } = curve;
  const last = months.length - 1;
  if (age >= (months[last] as number)) return multiple[last] as number;
  let k = 0;
  while (age >= (months[k + 1] as number)) k++;
  const from = months[k] as number;
  const share = (age - from) / ((months[k + 1] as number) - from);
  return (multiple[k] as number) + ((multiple[k + 1] as number) - (multiple[k] as number)) * share;
}

/** What a default loses where the collateral covers the loan `cover` times as well as on the day it was made. */
export function lossGivenCover(recovery: number, elasticity: number, floor: number, cover: number): number {
  const recovered = elasticity === 1 ? recovery * cover : recovery * exp(elasticity * log(cover));
  return Math.max(floor, 1 - recovered);
}

/**
 * A product's ordinary book, by months since a loan was first made: the share of a month's
 * lending still owed, what is still owed of each loan that is left, and the age its cohort
 * shows. A balloon refinanced with the bank is a loan of the quarter it is refinanced in, as the
 * bank's vintages keep it: its age starts again, and so does any interest-only period.
 */
function ordinaryBook(product: LoanProduct, coupon: number): { readonly owed: Float64Array; readonly left: Float64Array; readonly cohortAge: Int32Array } {
  const owed = new Float64Array(BOOK_MONTHS);
  const left = new Float64Array(BOOK_MONTHS);
  const cohortAge = new Int32Array(BOOK_MONTHS);
  const smm = product.prepayment.model === 'constantSmm' ? product.prepayment.smm : smmFromCpr(product.prepayment.cpr);
  const interestOnly = product.term.ioMonths ?? 0;
  const { months, amortMonths, balloon } = product.term;
  let staying = 1;
  for (let age = 0; age < BOOK_MONTHS; age++) {
    // A balloon that comes due is paid off but for the share refinanced, which carries on down its schedule.
    if (balloon && age > 0 && age % months === 0) staying *= product.term.refinancedShare ?? 0;
    cohortAge[age] = balloon ? age % months : age;
    const paying = balloon ? Math.floor(age / months) * Math.max(0, months - interestOnly) + Math.max(0, (age % months) - interestOnly) : Math.max(0, age - interestOnly);
    left[age] = balanceLeft(coupon, amortMonths - paying, amortMonths);
    owed[age] = staying * (left[age] as number);
    staying *= 1 - smm;
  }
  return { owed, left, cohortAge };
}

export function buildCreditModel(config: CreditConfig, loans: readonly LoanProduct[], tiers: TiersConfig, ages: CohortAges, propertyTypes: readonly string[]): CreditModel {
  const pdModels = Object.keys(config.pd);
  const products = loans.length;
  const tierCount = tiers.labels.length;
  const { buckets } = ages;
  const coefficients = new Float64Array(pdModels.length * DRIVERS);
  pdModels.forEach((id, m) => CREDIT_DRIVERS.forEach((driver, d) => (coefficients[m * DRIVERS + d] = config.pd[id]?.[driver] ?? 0)));

  const model: CreditModel = {
    config,
    products,
    tiers: tierCount,
    buckets,
    pdModels,
    modelOf: new Int32Array(products),
    coefficients,
    limit: Float64Array.from(pdModels, (id) => config.pd[id]?.limit ?? 1),
    factorSd: Float64Array.from(pdModels, (id) => config.pd[id]?.factor.sd ?? 0),
    factorCarryOver: Float64Array.from(pdModels, (id) => config.pd[id]?.factor.carryOver ?? 0),
    intercept: new Float64Array(products * tierCount),
    scale: new Float64Array(products),
    seasoning: new Float64Array(products * buckets),
    seasoningOdds: new Float64Array(products * buckets),
    collateral: new Int8Array(products).fill(-1),
    propertyType: new Int8Array(products).fill(propertyTypes.length),
    propertyTypes,
    lgd: new Float64Array(products),
    floor: new Float64Array(products),
    elasticity: new Float64Array(products),
    recovery: new Float64Array(products),
    ordinaryLoss: new Float64Array(products * buckets),
    ordinaryCover: new Float64Array(products * buckets).fill(1),
    shortfall: new Float64Array(products),
    trend: new Float64Array(products),
    amortMonths: new Float64Array(products),
    spare: new Float64Array(products),
    use: new Float64Array(products),
    useStressAdd: new Float64Array(products),
    drawMonths: new Float64Array(products),
    useAtClosing: new Float64Array(products),
    conversionBase: new Float64Array(products),
    conversionStress: new Float64Array(products),
    late: new Float64Array(products),
    lateCure: new Float64Array(products),
    cure60: new Float64Array(products),
    roll60: new Float64Array(products),
    cure90: new Float64Array(products),
    roll90: new Float64Array(products),
    reaches: new Float64Array(products),
    nonaccrualAt90: new Uint8Array(products),
    collections: new Uint8Array(products),
    liquidationRate: new Float64Array(products),
    longRun: new Float64Array(products),
    concentrated: new Uint8Array(products),
    inConstruction: Uint8Array.from(loans, (p) => (config.concentration.construction.callReportLines.includes(p.callReport.rcLine) ? 1 : 0)),
    inCommercialRealEstate: Uint8Array.from(loans, (p) => (config.concentration.commercialRealEstate.callReportLines.includes(p.callReport.rcLine) ? 1 : 0)),
    areaLoading: new Float64Array(products),
  };

  loans.forEach((p, i) => {
    const pd = config.pd[p.credit.pdModel];
    const lgd = config.lgd[p.credit.lgdModel];
    if (!pd) throw new RangeError(`loan product ${p.id}: credit/pd-lgd.json has no default model "${p.credit.pdModel}"`);
    if (!lgd) throw new RangeError(`loan product ${p.id}: credit/pd-lgd.json has no loss model "${p.credit.lgdModel}"`);
    if (lgd.floor > p.credit.lgd) throw new RangeError(`loan product ${p.id}: its loss on a default (${p.credit.lgd}) is under the least its loss model allows (${lgd.floor})`);
    const behind = config.delinquency[p.credit.delinquencyModel];
    if (!behind) throw new RangeError(`loan product ${p.id}: credit/pd-lgd.json has no delinquency model "${p.credit.delinquencyModel}"`);
    model.late[i] = behind.late;
    model.lateCure[i] = behind.lateCure;
    model.cure60[i] = behind.days60.cure;
    model.roll60[i] = behind.days60.roll;
    model.cure90[i] = behind.days90.cure;
    model.roll90[i] = behind.days90.roll;
    model.reaches[i] = (behind.days60.roll / (behind.days60.roll + behind.days60.cure)) * (behind.days90.roll / (behind.days90.roll + behind.days90.cure));
    model.nonaccrualAt90[i] = behind.nonaccrualAt90 ? 1 : 0;
    model.collections[i] = behind.recovery === 'collections' ? 1 : 0;
    model.liquidationRate[i] = behind.liquidationMonths > 1 ? 1 / behind.liquidationMonths : 1;
    const curve = config.seasoning[pd.seasoning] as CreditConfig['seasoning'][string];
    model.modelOf[i] = pdModels.indexOf(p.credit.pdModel);
    model.scale[i] = p.credit.cycle.scale;
    model.lgd[i] = p.credit.lgd;
    model.floor[i] = lgd.floor;
    model.elasticity[i] = lgd.elasticity;
    model.shortfall[i] = lgd.shortfall;
    model.trend[i] = pow(1 + lgd.trend, 1 / MONTHS_PER_YEAR) - 1;
    model.amortMonths[i] = p.term.amortMonths;
    model.concentrated[i] = pd.concentration ? 1 : 0;
    model.areaLoading[i] = pd.areaLoading;
    if (lgd.index !== null) model.collateral[i] = COLLATERAL_AT[lgd.index];
    if (lgd.propertyType !== undefined) {
      const type = propertyTypes.indexOf(lgd.propertyType);
      if (type < 0) throw new RangeError(`credit/pd-lgd.json: loss model "${p.credit.lgdModel}" names property type "${lgd.propertyType}", which the national economy does not have`);
      model.propertyType[i] = type;
    }
    if (p.credit.line) {
      const conversion = config.exposure.conversion[p.credit.line.kind];
      if (!conversion) throw new RangeError(`loan product ${p.id}: credit/pd-lgd.json has no conversion for a ${p.credit.line.kind} line`);
      model.spare[i] = (1 - p.credit.line.utilization) / p.credit.line.utilization;
      // A line wholly drawn in ordinary times has nothing to carry.
      if (p.credit.line.utilization < 1) {
        model.use[i] = p.credit.line.utilization;
        model.useStressAdd[i] = config.exposure.utilization.stressAdd[p.credit.line.kind] ?? 0;
        model.useAtClosing[i] = p.credit.line.utilization;
      }
      model.conversionBase[i] = conversion.base;
      model.conversionStress[i] = conversion.stress;
    }

    if (p.credit.draw) {
      if (p.credit.line) throw new RangeError(`loan product ${p.id}: a line of credit is not drawn over a set number of months`);
      model.drawMonths[i] = p.credit.draw.months;
      model.useAtClosing[i] = 1 / p.credit.draw.months;
    }

    // The product's ordinary book: what each month of age holds of it, and how its loans default by age.
    const book = ordinaryBook(p, config.referenceCoupon);
    let held = 0;
    let defaults = 0;
    const multiple = new Float64Array(BOOK_MONTHS);
    for (let age = 0; age < BOOK_MONTHS; age++) {
      multiple[age] = seasoningMultiple(curve, book.cohortAge[age] as number);
      held += book.owed[age] as number;
      defaults += (book.owed[age] as number) * (multiple[age] as number);
    }
    const average = held > 0 ? defaults / held : 1;
    for (let k = 0; k < buckets; k++) {
      const [from, to] = ages.range(k);
      let weight = 0;
      let sum = 0;
      for (let age = 0; age < BOOK_MONTHS; age++) {
        const shown = book.cohortAge[age] as number;
        if (shown < from || shown > to) continue;
        weight += book.owed[age] as number;
        sum += (book.owed[age] as number) * (multiple[age] as number);
      }
      // A bucket the ordinary book has nothing in takes the curve at its first month.
      const here = weight > 0 ? sum / weight : seasoningMultiple(curve, from);
      const adjustment = log(here / average);
      model.seasoning[i * buckets + k] = adjustment;
      model.seasoningOdds[i * buckets + k] = exp(adjustment);
    }

    // What is recovered at a cover of one, set so that the ordinary book's defaults lose the product's loss in ordinary times.
    if (lgd.index === null) {
      model.recovery[i] = 1 - p.credit.lgd;
      model.ordinaryLoss.fill(p.credit.lgd, i * buckets, (i + 1) * buckets);
    } else {
      const cover = new Float64Array(BOOK_MONTHS);
      for (let age = 0; age < BOOK_MONTHS; age++) cover[age] = (book.left[age] as number) > 0 ? pow(1 + (model.trend[i] as number), age) / (book.left[age] as number) : Number.POSITIVE_INFINITY;
      const lost = (recovery: number) => {
        let sum = 0;
        for (let age = 0; age < BOOK_MONTHS; age++) {
          const weight = (book.owed[age] as number) * (multiple[age] as number);
          if (weight > 0) sum += weight * lossGivenCover(recovery, lgd.elasticity, lgd.floor, cover[age] as number);
        }
        return defaults > 0 ? sum / defaults : p.credit.lgd;
      };
      let low = 0;
      let high = 1;
      for (let step = 0; step < 50; step++) {
        const mid = (low + high) / 2;
        if (lost(mid) > p.credit.lgd) low = mid;
        else high = mid;
      }
      model.recovery[i] = (low + high) / 2;
      // And what a cohort of each age loses on a default in those times.
      for (let k = 0; k < buckets; k++) {
        const [from, to] = ages.range(k);
        let weight = 0;
        let sum = 0;
        let covered = 0;
        for (let age = 0; age < BOOK_MONTHS; age++) {
          const shown = book.cohortAge[age] as number;
          if (shown < from || shown > to || !((book.owed[age] as number) > 0)) continue;
          weight += book.owed[age] as number;
          sum += (book.owed[age] as number) * lossGivenCover(model.recovery[i] as number, lgd.elasticity, lgd.floor, cover[age] as number);
          covered += (book.owed[age] as number) * log(cover[age] as number);
        }
        model.ordinaryLoss[i * buckets + k] = weight > 0 ? sum / weight : lossGivenCover(model.recovery[i] as number, lgd.elasticity, lgd.floor, 1);
        model.ordinaryCover[i * buckets + k] = weight > 0 ? exp(covered / weight) : 1;
      }
    }

    // The middle tier's probability in ordinary times, from the loss rate the spec gives the product, with the calibration's correction; the other tiers by their multiples of its odds.
    const middle = Math.min(0.5, p.credit.lgd > 0 ? p.credit.ttcNco / p.credit.lgd : 0);
    const base = middle > 0 ? log(middle / (1 - middle)) : -LOGIT_LIMIT;
    const multiples = tiers[p.credit.tiers].pdMultiplier;
    for (let t = 0; t < tierCount; t++) model.intercept[i * tierCount + t] = base + p.credit.cycle.offset + log(multiples[t] as number);

    // Where the drivers stand when a book of ordinary standards loses the product's figure for the cycle: a little over nothing, since the cycle has its recessions in it.
    const standards = tiers.standards[tiers.defaultStandardsLevel - 1];
    const mix = tiers[p.credit.tiers].applicantMix;
    let booked = 0;
    for (let t = 0; t < tierCount; t++) booked += (mix[t] as number) * (standards?.approval[t] ?? 1);
    const yearly = (drivers: number) => {
      let rate = 0;
      for (let t = 0; t < tierCount; t++) rate += (((mix[t] as number) * (standards?.approval[t] ?? 1)) / booked) * probabilityAt((model.intercept[i * tierCount + t] as number) + p.credit.cycle.scale * drivers);
      return rate * p.credit.lgd;
    };
    if (p.credit.cycle.scale > 0 && p.credit.ttcNco > 0 && booked > 0) {
      let low = -pd.limit;
      let high = pd.limit;
      for (let step = 0; step < 50; step++) {
        const mid = (low + high) / 2;
        if (yearly(mid) < p.credit.ttcNco) low = mid;
        else high = mid;
      }
      model.longRun[i] = (low + high) / 2;
    }
  });
  for (const kind of LINE_KINDS) if (!config.exposure.conversion[kind]) throw new RangeError(`credit/pd-lgd.json has no conversion for ${kind} lines`);
  return model;
}

/** The yearly probability of default at a logit. */
export function probabilityAt(logit: number): number {
  const bounded = Math.max(-LOGIT_LIMIT, Math.min(LOGIT_LIMIT, logit));
  return 1 / (1 + exp(-bounded));
}
