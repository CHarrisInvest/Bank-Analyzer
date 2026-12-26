/**
 * The allowance for credit losses (07_lending_and_credit.md §9): what the loans on the books are
 * expected to lose over the rest of their lives. For each cohort, quarter by quarter until its
 * loans are repaid: the share still owed × the quarter's probability of default × what a
 * default loses. The economy over the first quarters is a forecast; after it the drivers return,
 * in a straight line, to where they stand when losses are the product's figure for the cycle.
 *
 * A loan that is in trouble is expected to lose what a default loses now, times the share of
 * loans at its stage that go on to be charged off. One that has only missed a payment will catch
 * up, and may default later like any other: it is reserved like a loan that pays.
 *
 * For a line of credit, the part of the loss that falls on what the borrower has yet to draw is
 * kept apart: it is the reserve for unfunded commitments, a liability, not part of the
 * allowance against loans.
 */
import { exp, pow } from '../core/dmath';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR } from '../core/time';
import { LATE, LATE_SLOTS, type LoanGrid } from '../kernels/loan-grid';
import { cycleOf, nationalDrivers, type Drivers, type SeriesSource } from './conditions';
import { chargeOffOdds } from './delinquency';
import { undrawnShare, undrawnShareAt, type LossRates } from './losses';
import type { CreditModel } from './model';

/** The furthest ahead a cohort's losses are counted, in quarters. */
const HORIZON = 160;
/** Quarters counted one by one; after them a year at a time, the economy being at its long run by then and a loan's age changing its odds slowly. */
const BY_QUARTER = 20;
const QUARTERS_PER_YEAR = 4;

/** An economic forecast as the allowance reads it. */
export interface AllowanceForecast {
  /** Product × forecast quarter: what the product's default model makes of the economy in that quarter, with whatever the bank's own counties and the shared factors still add. */
  readonly cycle: Float64Array;
  /** How hard lines are drawn on over the forecast: 0 in ordinary times to 1 in a severe recession. */
  stress: number;
}

export function createAllowanceForecast(model: CreditModel): AllowanceForecast {
  return { cycle: new Float64Array(model.products * model.config.allowance.forecastQuarters), stress: 0 };
}

/** A forecast of an economy at rest. */
export function ordinaryForecast(model: CreditModel, out: AllowanceForecast): AllowanceForecast {
  out.cycle.fill(0);
  out.stress = 0;
  return out;
}

/**
 * Reads a forecast from an economy's months ahead (`source(0)` is next month). `local` is what
 * the bank's counties add to the nation's drivers today, by product, and `factor` the shared
 * factors by default model: each fades month by month as the credit state has it fade.
 */
export function readForecast(model: CreditModel, source: (ahead: number) => SeriesSource, local: readonly number[], factor: readonly number[], stress: number, work: Drivers, out: AllowanceForecast): AllowanceForecast {
  const quarters = model.config.allowance.forecastQuarters;
  const localKeep = model.config.drivers.localCarryOver;
  out.cycle.fill(0);
  let localLeft = 1;
  const factorLeft = model.pdModels.map(() => 1);
  for (let q = 0; q < quarters; q++) {
    for (let m = 0; m < MONTHS_PER_QUARTER; m++) {
      const drivers = nationalDrivers(model, source(q * MONTHS_PER_QUARTER + m), work);
      localLeft *= localKeep;
      for (let k = 0; k < factorLeft.length; k++) factorLeft[k] = (factorLeft[k] as number) * (model.factorCarryOver[k] as number);
      // Products of one default model on one kind of property meet the same economy: it is read once for them.
      let lastKind = -1;
      let lastType = -1;
      let economy = 0;
      for (let p = 0; p < model.products; p++) {
        const kind = model.modelOf[p] as number;
        const type = model.propertyType[p] as number;
        if (kind !== lastKind || type !== lastType) {
          economy = cycleOf(model, p, drivers);
          lastKind = kind;
          lastType = type;
        }
        out.cycle[p * quarters + q] = (out.cycle[p * quarters + q] as number) + (economy + (local[p] as number) * localLeft + (factor[kind] as number) * (factorLeft[kind] as number)) / MONTHS_PER_QUARTER;
      }
    }
  }
  out.stress = stress;
  return out;
}

/** Working arrays of the allowance's pass; never part of a state. */
export interface AllowanceWork {
  readonly economy: Float64Array;
  readonly odds: Float64Array;
  /** Bank-relative nonempty cells of just the current product, in grid order. */
  readonly occupied: Int32Array;
}

export function createAllowanceWork(model: CreditModel): AllowanceWork {
  return { economy: new Float64Array(HORIZON), odds: new Float64Array(LATE_SLOTS), occupied: new Int32Array(model.tiers * model.buckets) };
}

/** How a product's loans come to their end on a vintage grid, by product: quarters of interest only at the start of a loan's life, and the quarter a balloon comes due (0 for none). */
export interface LoanLives {
  readonly interestOnlyQuarters: Int32Array;
  readonly balloonQuarter: Int32Array;
  /** Share of the balance left after scheduled principal that prepays in a month. */
  readonly smm: Float64Array;
}

/**
 * Adds to `funded` and `unfunded`, by product, `weight` times what one bank's loans are expected
 * to lose over the rest of their lives on a forecast. `rates` is the month's `lossRates`, and
 * `amplify` what the bank's concentration multiplies its answer to the economy by, by product.
 */
export function addLifetimeLosses(model: CreditModel, grid: LoanGrid, bank: number, rates: LossRates, lives: LoanLives, forecast: AllowanceForecast, amplify: Float64Array, weight: number, work: AllowanceWork, funded: Float64Array, unfunded: Float64Array): void {
  const { products, tiers, buckets, balance, coupon, remTerm, severity, used, late, amort } = grid;
  const { forecastQuarters, reversionQuarters } = model.config.allowance;
  const last = buckets - 1;
  const perProduct = tiers * buckets;
  const first = bank * products * perProduct;
  for (let p = 0; p < products; p++) {
    // Record the live cohorts as we determine the horizon. Never carry an
    // occupancy decision into another product, scenario or month.
    let count = 0;
    // The longest any of the product's loans has left to run: a bank may write a loan over more months than the product's own.
    let longest = model.amortMonths[p] as number;
    for (let cell = first + p * perProduct, end = cell + perProduct; cell < end; cell++) {
      if (balance[cell] === 0) continue;
      work.occupied[count++] = cell - first;
      if ((remTerm[cell] as number) > longest) longest = remTerm[cell] as number;
    }
    if (count === 0) continue;

    // What the economy multiplies the odds of default by, quarter by quarter: the forecast, the way back, and the long run.
    const scale = model.scale[p] as number;
    const sharp = scale * (amplify[p] as number);
    const longRun = scale * (model.longRun[p] as number);
    const lastForecast = sharp * (forecast.cycle[p * forecastQuarters + forecastQuarters - 1] as number);
    // No further than the product's loans can last.
    const balloonAt = lives.balloonQuarter[p] as number;
    const furthest = Math.min(HORIZON, balloonAt > 0 ? balloonAt + 1 : (lives.interestOnlyQuarters[p] as number) + Math.ceil((longest + 1) / MONTHS_PER_QUARTER) + 1);
    const varying = Math.min(furthest, forecastQuarters + reversionQuarters);
    for (let j = 0; j < varying; j++) {
      const answer = j < forecastQuarters
        ? sharp * (forecast.cycle[p * forecastQuarters + j] as number)
        : lastForecast + ((longRun - lastForecast) * (j - forecastQuarters + 1)) / (reversionQuarters + 1);
      work.economy[j] = exp(answer);
    }
    if (varying < furthest) work.economy.fill(exp(longRun), varying, furthest);
    const ageOffset = p * buckets;

    const smm = lives.smm[p] as number;
    const stay = (1 - smm) * (1 - smm) * (1 - smm);
    const interestOnly = lives.interestOnlyQuarters[p] as number;
    const balloon = lives.balloonQuarter[p] as number;
    const amortMonths = model.amortMonths[p] as number;
    const followed = (model.collateral[p] as number) >= 0;
    // Unconditionally cancellable lines have no contractual future draws.
    const statement=grid.issuing?.[p];
    const productUndrawnNow = statement?0:undrawnShare(model, p, forecast.stress);
    const productUndrawnLater = statement?0:undrawnShare(model, p, 0);
    const line = used !== undefined && (model.use[p] as number) > 0;
    const drawnOverMonths = used !== undefined && (model.drawMonths[p] as number) > 0;
    chargeOffOdds(model, p, work.odds);
    let lossFunded = 0;
    let lossUnfunded = 0;
    const stayYear = stay * stay * stay * stay;
    const ordinaryLoss = model.lgd[p] as number;
    for (let i = 0; i < count; i++) {
      const at = work.occupied[i] as number;
      const k = at % buckets;
      const cell = first + at;
      const owed = balance[cell] as number;
      const lossNow = Number(statement?rates.lossGivenDefault[at]:rates.loss[at]);
      // Of what the cohort is expected to lose, the part on what its borrowers have yet to draw: from what is drawn of its own commitment, where that is kept.
      const drawnShare = used ? (used[cell] as number) : 0;
      const undrawnNow = !statement && line && drawnShare > 0 ? undrawnShareAt(model, p, forecast.stress, drawnShare) : productUndrawnNow;
      const undrawnLater = !statement && line && drawnShare > 0 ? undrawnShareAt(model, p, 0, drawnShare) : productUndrawnLater;
      let behind = 0;
      if (late) {
        // Loans in trouble: what a default loses now, for the share of each stage that goes on to be charged off. A missed payment stays with the loans that pay, for the rest of its life.
        for (let s = LATE.missed + 1; s < LATE_SLOTS; s++) {
          const amount = late[cell * LATE_SLOTS + s] as number;
          if (amount === 0) continue;
          behind += amount;
          // Exhausted collateral is reserved at face once, outside
          // pooled forecasts and the management overlay.
          let pooled = amount;
          if (grid.securedLine?.product === p)
            for (const call of grid.securedLine.deficiencies)
              if (call.cell === at - p * tiers * buckets && call.stage === s) pooled -= call.amount;
          lossFunded += pooled * (work.odds[s] as number) * lossNow * (1 - undrawnNow);
          lossUnfunded += pooled * (work.odds[s] as number) * lossNow * undrawnNow;
        }
      }
      const performing = owed - behind;
      if (!(performing > 0)) continue;

      // The life left: to the balloon, or to the end of the schedule after any interest-only quarters.
      const months = remTerm[cell] as number;
      const quietQuarters = Math.max(0, interestOnly - k);
      let life = quietQuarters + Math.ceil(Math.max(1, months) / MONTHS_PER_QUARTER);
      if (balloon > 0) life = Math.min(life, Math.max(1, balloon - k));
      if (k === last && balloon === 0) life = Math.ceil(Math.max(1, months) / MONTHS_PER_QUARTER);
      life = Math.min(life, HORIZON);

      const base = exp(rates.standing[at] as number);
      const terms = severity ? (severity[cell] as number) : 1;
      const rate = (coupon[cell] as number) / MONTHS_PER_YEAR;
      // (1 + rate)^months, taken down three months a quarter: what a quarter's payments repay of the balance is ((1 + rate)^3 - 1) / ((1 + rate)^months - 1).
      const cube = (1 + rate) * (1 + rate) * (1 + rate);
      const cubeYear = cube * cube * cube * cube;
      let grown = rate > 1e-9 ? pow(1 + rate, Math.min(months, amort ? (amort[cell] as number) : amortMonths)) : 0;
      let left = months;
      let share = 1;
      let lost = 0;
      let lostUndrawn = 0;
      for (let j = 0; j < life && share > 1e-9; ) {
        // A whole year at a time once the forecast and the way back are behind, where a year is left.
        const year = j >= BY_QUARTER && life - j >= QUARTERS_PER_YEAR;
        const span = year ? QUARTERS_PER_YEAR : 1;
        const age = ageOffset + Math.min(k + j, last);
        const odds = base * (work.economy[j] as number) * (model.seasoningOdds[age] as number);
        const yearly = odds / (1 + odds);
        // A quarter's probability from a year's: 1 - (1 - p)^(1/4), to the second order.
        const quarterly = year ? yearly : Math.min(1, yearly * 0.25 * (1 + 0.375 * yearly));
        let loss = lossNow;
        let undrawn = undrawnNow;
        if (j >= forecastQuarters) {
          const ordinary = Math.min(1, (followed ? (model.ordinaryLoss[age] as number) : ordinaryLoss) * terms);
          const back = j < forecastQuarters + reversionQuarters ? (j - forecastQuarters + 1) / (reversionQuarters + 1) : 1;
          loss = lossNow + (ordinary - lossNow) * back;
          undrawn = undrawnNow + (undrawnLater - undrawnNow) * back;
        }
        // Run down only the statement in hand. Monthly payments reduce
        // exposure within each quarter and through forecast reversion.
        if(statement){
          const periods=span*MONTHS_PER_QUARTER;
          const monthly=1-pow(1-quarterly,1/periods);
          for(let m=0;m<periods;m++){
            lost+=share*monthly*loss;
            share*=(1-monthly)*(1-statement.payment);
          }
          j+=span;
          continue;
        }
        const defaults = share * quarterly;
        lost += defaults * loss * (1 - undrawn);
        lostUndrawn += defaults * loss * undrawn;
        let repaid = 0;
        if (j >= quietQuarters) {
          const paid = span * MONTHS_PER_QUARTER;
          const over = year ? cubeYear : cube;
          if (left <= paid) repaid = 1;
          else if (rate > 1e-9) {
            repaid = Math.min(1, (over - 1) / (grown - 1));
            grown /= over;
          } else repaid = paid / left;
          left -= paid;
        }
        share = (share - defaults) * (1 - repaid) * (year ? stayYear : stay);
        j += span;
      }
      lossFunded += performing * lost;
      // A commitment drawn over months will be drawn in full. What is yet to be lent loses as what has been, for the part of the loan's life it is out: drawn evenly, it is out for all but half the months of drawing left.
      let toCome = 0;
      if (drawnOverMonths && drawnShare > 0) {
        const drawing = (model.drawMonths[p] as number) * (1 - drawnShare);
        toCome = ((1 - drawnShare) / drawnShare) * Math.max(0, 1 - drawing / (2 * life * MONTHS_PER_QUARTER));
      }
      lossUnfunded += performing * (lostUndrawn + lost * toCome);
    }
    funded[p] = (funded[p] as number) + weight * lossFunded;
    unfunded[p] = (unfunded[p] as number) + weight * lossUnfunded;
  }
}
