/**
 * What becomes of loans month by month (07_lending_and_credit.md §8.1-§8.2): they fall behind,
 * catch up or fall further, and are charged off; what is recovered comes in after. One pass over
 * a bank's cohorts on a vintage grid. It moves balances among the stages and takes charge-offs
 * and sales of collateral out of the grid; the caller posts the totals it returns.
 *
 * Two sorts of borrower become 30 days late. Some only miss a payment (`late` of the performing
 * loans each month), and all of those catch up in time. The others are in trouble: enough of
 * them that, as they catch up or fall further stage by stage, the loans finally charged off are
 * the month's probability of default. A month later they are 60 days late; from there and from
 * 90 days each loan catches up, falls further or stays. A loan that falls out of 90 days is
 * charged off:
 *
 * - written down to what its collateral will bring, the rest staying on the books until the
 *   collateral is sold (`liquidationRate` of it each month) or, for real property where the
 *   caller says how its foreclosures run, until the property is taken (07 §8.3), or
 * - charged off whole, with what is expected back coming in over the months of `recoveries`.
 *
 * A loan that is behind pays nothing and earns nothing. When it catches up it pays all the
 * interest it missed (`LoanGrid.arrears`, which moves from stage to stage with its loans), and
 * that is income then. One that is charged off or put on modified terms never pays it.
 */
import { MONTHS_PER_YEAR } from '../core/time';
import { roundHalfAway } from '../core/money';
import { LATE, LATE_SLOTS, lateIn, type LoanGrid } from '../kernels/loan-grid';
import type { LossRates } from './losses';
import type { CreditModel } from './model';
import { easeTerms, type Workout } from './workout';

/** A month's doings by product (one bank's), in the grid's units. */
export interface DelinquencyFlows {
  /** Principal taken off the books by charge-off. */
  readonly chargedOff: Float64Array;
  /** Of that, what is expected back over the coming months (loans charged off whole). */
  readonly recoverable: Float64Array;
  /** Cash from collateral sold, which pays down what was left of written-down loans. */
  readonly liquidated: Float64Array;
  /** Interest paid by loans that caught up, for the months they missed. */
  readonly curedInterest: Float64Array;
  /** Of what loans behind had missed (`LoanGrid.arrears`): what of `curedInterest` was paid out of it, and what will never be paid. */
  readonly arrearsPaid: Float64Array;
  readonly forgone: Float64Array;
  /** Where the caller asks, for the product sold in guaranteed parts: `arrearsPaid` by cell, for the investors to be paid on the same. */
  readonly paidByCell?: Map<number, number>;
  /** Principal that became 30 days late, and that caught up from any stage. */
  readonly entered: Float64Array;
  readonly cured: Float64Array;
}

export function createDelinquencyFlows(products: number): DelinquencyFlows {
  const each = () => new Float64Array(products);
  return { chargedOff: each(), recoverable: each(), liquidated: each(), curedInterest: each(), arrearsPaid: each(), forgone: each(), entered: each(), cured: each() };
}

/**
 * Loans of a bank's cohorts that are kept one by one and move from stage to stage on their own
 * (07 §10), by cell of the bank's grid: what of each cohort's paying loans they are (leaving
 * out any made this month), and what of each stage. The pass leaves them where they are.
 */
export interface LoansApart {
  readonly paying: ArrayLike<number>;
  readonly late: ArrayLike<number>;
  /** What of each stage's missed interest is theirs. */
  readonly arrears?: ArrayLike<number>;
}

/**
 * The month's delinquency pass over one bank's cohorts. `rates` is the month's `lossRates`. With
 * `apart`, the loans it names are left out. With `workout` (07 §8.3, §8.4): what is left of a
 * written-down loan on real property waits for its foreclosure, and leaves the grid when that
 * is done, at what the property is booked at; loans 60 days late are modified on the product's
 * program; and modified loans fail again or are seasoned.
 */
export function stepDelinquency(model: CreditModel, grid: LoanGrid, bank: number, rates: LossRates, flows: DelinquencyFlows, apart?: LoansApart, workout?: Workout, guaranteed = -1): void {
  const { products, tiers, buckets, quantized, balance, coupon, fresh, late, arrears, lost, modified } = grid;
  if (!late) throw new TypeError('stepDelinquency needs a grid that keeps what is behind');
  const whole = (amount: number) => (quantized ? roundHalfAway(amount) : amount);
  const first = bank * products * tiers * buckets;
  let at = 0;
  /** Takes out of a stage the interest missed by `amount` of the `held` cents of the rest of the cohort in it, in proportion; the last of them takes all that is left. */
  const missed = (slot: number, kept: number, amount: number, held: number): number => {
    if (!arrears || !(amount > 0)) return 0;
    const owed = (arrears[slot] as number) - (apart?.arrears ? (apart.arrears[kept] as number) : 0);
    if (!(owed > 0)) return 0;
    const interest = amount >= held ? owed : Math.min(owed, whole((owed * amount) / held));
    arrears[slot] = (arrears[slot] as number) - interest;
    return interest;
  };
  for (let p = 0; p < products; p++) {
    const card=grid.issuing?.[p];
    const line = grid.securedLine?.product === p ? grid.securedLine : undefined;
    const claims = line?.deficiencies;
    if (line) line.deficiencies = [];
    const lateShare = model.late[p] as number;
    const lateCure = model.lateCure[p] as number;
    const cure60 = model.cure60[p] as number;
    const roll60 = model.roll60[p] as number;
    const cure90 = model.cure90[p] as number;
    const roll90 = model.roll90[p] as number;
    const reaches = model.reaches[p] as number;
    const collections = model.collections[p] === 1;
    const sellRate = model.liquidationRate[p] as number;
    const forecloses = workout !== undefined && workout.forecloses[p] === 1;
    const completes = forecloses ? (workout.completes[p] as number) : 0;
    const worth = forecloses ? Math.min(1, Math.max(0, workout.worth[p] as number)) : 1;
    const takeUp = !card && workout && modified ? (workout.terms.takeUp[p] as number) : 0;
    const induced = takeUp > 0 && workout ? (workout.terms.induced[p] as number) : 0;
    const failAgain = workout ? (workout.failAgain[p] as number) : 0;
    const struck = workout?.struck?.late[p] ?? 0;
    let chargedOff = 0;
    let recoverable = 0;
    let liquidated = 0;
    let curedInterest = 0;
    let arrearsPaid = 0;
    let forgone = 0;
    let entered = 0;
    let cured = 0;
    let awaiting = 0;
    let completed = 0;
    let taken = 0;
    let changed = 0;
    let forgiven = 0;
    let failed = 0;
    for (let t = 0; t < tiers; t++) {
      const row = (bank * products + p) * tiers + t;
      for (let k = 0; k < buckets; k++, at++) {
        const cell = first + at;
        const held = balance[cell] as number;
        if (held === 0) continue;
        const slot = cell * LATE_SLOTS;
        // Loans kept one by one move from stage to stage on their own: what moves here is the rest of the cohort.
        const kept = apart ? at * LATE_SLOTS : 0;
        const behind = lateIn(late, cell), paidBefore = arrearsPaid;
        // A card pays its months missed at the month's rate: nothing is kept against it, and what stood from before it had a statement of its own is given up.
        if (card && arrears && behind > 0) for (let s = 0; s < LATE_SLOTS; s++) {
          forgone += arrears[slot + s] as number;
          arrears[slot + s] = 0;
        }
        // Loans on modified terms have their own odds: they fail again, or pay until they are loans like any other.
        const eased = modified ? (modified[cell] as number) : 0;
        // A loan made this month has had no time to miss a payment.
        // A failed collateral call is identified arrears. Isolate it
        // from pooled cures, workouts and the ordinary LGD assumption.
        const local = t * buckets + k;
        const called = line ? Math.min(line.called, Math.max(0, held - behind - eased)) : 0;
        if (line) line.called -= called;
        if (claims?.length) for (const call of claims) {
          if (call.cell !== local) continue;
          late[slot + call.stage] = Number(late[slot + call.stage]) - call.amount;
        }
        const performing = (k === 0 ? held - (fresh[row] as number) : held) - behind - (apart ? (apart.paying[at] as number) : 0) - eased - called;
        const monthly = (coupon[cell] as number) / MONTHS_PER_YEAR;
        let left = held;
        /** What is charged off this month: loans that fall out of 90 days, and modified loans that fail again. */
        let off = 0;

        if (behind > 0) {
          const waiting = (late[slot + LATE.liquidation] as number) - (apart ? (apart.late[kept + LATE.liquidation] as number) : 0);
          if (waiting > 0) {
            if (forecloses) {
              // Foreclosures completed: the property is taken at what it will bring, and what the loan was carried at beyond that is charged off.
              const done = completes >= 1 ? waiting : whole(waiting * completes);
              if (done > 0) {
                const booked = worth >= 1 ? done : whole(done * worth);
                late[slot + LATE.liquidation] = (late[slot + LATE.liquidation] as number) - done;
                left -= done;
                completed += done;
                taken += booked;
                if (done > booked) {
                  chargedOff += done - booked;
                  if (lost) lost[cell] = (lost[cell] as number) + (done - booked);
                }
              }
            } else {
              // Collateral awaiting sale: some is sold, and pays down what was left of its loans.
              // As for material collateral, settle the last indivisible
              // installment rather than keeping a zero-cent payment forever.
              const due = whole(waiting * sellRate);
              const sold = line ? Math.min(waiting, line.availableSale) :
                sellRate >= 1 || (p===guaranteed && !due) ? waiting : due;
              if (line) {
                line.availableSale -= sold;
                const unsecured = waiting - sold;
                chargedOff += unsecured;
                left -= unsecured;
                late[slot + LATE.liquidation] = Number(late[slot + LATE.liquidation]) - unsecured;
                if (lost) lost[cell] = Number(lost[cell]) + unsecured;
              }
              late[slot + LATE.liquidation] = (late[slot + LATE.liquidation] as number) - sold;
              left -= sold;
              liquidated += sold;
            }
          }
          // 90 days late: caught up, charged off, or still there.
          const at90 = (late[slot + LATE.days90] as number) - (apart ? (apart.late[kept + LATE.days90] as number) : 0);
          if (at90 > 0) {
            const j=t*buckets+k;
            // Only the 150 DPD cohort can reach 180 this month. Resolve
            // cure versus eventual charge-off once on entry to 120.
            const first90=card?at90-Number(card.d120[j])-Number(card.d150[j]):at90;
            off = card?Number(card.d150[j]):whole(at90 * roll90);
            const back = card?whole(first90*cure90/(roll90+cure90)):Math.min(at90 - off, whole(at90 * cure90));
            if(card){
              card.d150[j]=Number(card.d120[j]);
              card.d120[j]=first90-back;
            }
            late[slot + LATE.days90] = (late[slot + LATE.days90] as number) - off - back;
            cured += back;
            if (card) curedInterest += back * monthly * 3;
            else {
              forgone += missed(slot + LATE.days90, kept + LATE.days90, off, at90);
              arrearsPaid += missed(slot + LATE.days90, kept + LATE.days90, back, at90 - off);
            }
          }
        }
        if (eased > 0 && workout && modified) {
          const again = Math.min(eased, whole(eased * failAgain));
          const through = Math.min(eased - again, whole(eased * workout.seasoned));
          modified[cell] = eased - again - through;
          off += again;
          failed += again;
        }
        if (off > 0) {
          const expectedLoss = whole(off * (rates.loss[at] as number));
          // Limit proceeds before the ledger or recovery queue sees them.
          const loss = line ? Math.max(expectedLoss, off - line.availableSale) : expectedLoss;
          if (line) line.availableSale -= off - loss;
          if (collections) {
            left -= off;
            chargedOff += off;
            recoverable += off - loss;
          } else {
            left -= loss;
            chargedOff += loss;
            if (forecloses) {
              // What the property will bring stays on the books until the foreclosure is done.
              late[slot + LATE.liquidation] = (late[slot + LATE.liquidation] as number) + (off - loss);
              awaiting += off - loss;
            } else if (sellRate >= 1 || grid.securedLine?.product===p) {
              // Where the collateral is sold at once, it is sold now.
              left -= off - loss;
              liquidated += off - loss;
            } else {
              // What the collateral will bring stays on the books until it is sold.
              late[slot + LATE.liquidation] = (late[slot + LATE.liquidation] as number) + (off - loss);
            }
          }
          if (lost) lost[cell] = (lost[cell] as number) + loss;
        }
        if (behind > 0) {
          // 60 days late: put on modified terms, caught up, 90 days late, or still there.
          let at60 = (late[slot + LATE.days60] as number) - (apart ? (apart.late[kept + LATE.days60] as number) : 0);
          if (at60 > 0 && takeUp > 0 && workout && modified) {
            const eases = whole(at60 * takeUp);
            if (eases > 0) {
              const terms = workout.terms;
              const written = whole(eases * (terms.forgiven[p] as number));
              const goesOn = eases - written;
              late[slot + LATE.days60] = (late[slot + LATE.days60] as number) - eases;
              forgone += missed(slot + LATE.days60, kept + LATE.days60, eases, at60);
              at60 -= eases;
              if (written > 0) {
                const back = collections ? 0 : whole(written * (terms.recovered[p] as number));
                left -= written;
                chargedOff += written;
                recoverable += back;
                forgiven += written;
                if (lost) lost[cell] = (lost[cell] as number) + (written - back);
              }
              if (goesOn > 0) {
                modified[cell] = (modified[cell] as number) + goesOn;
                changed += goesOn;
                easeTerms(grid, cell, goesOn / left, terms.rateCut[p] as number, terms.extendMonths[p] as number);
              }
            }
          }
          if (at60 > 0) {
            const on = whole(at60 * (card?roll60/(roll60+cure60):roll60));
            const back = card?at60-on:Math.min(at60 - on, whole(at60 * cure60));
            late[slot + LATE.days60] = (late[slot + LATE.days60] as number) - on - back;
            late[slot + LATE.days90] = (late[slot + LATE.days90] as number) + on;
            cured += back;
            if (card) curedInterest += back * monthly * 2;
            else {
              const further = missed(slot + LATE.days60, kept + LATE.days60, on, at60);
              if (arrears) arrears[slot + LATE.days90] = (arrears[slot + LATE.days90] as number) + further;
              arrearsPaid += missed(slot + LATE.days60, kept + LATE.days60, back, at60 - on);
            }
          }
          // 30 days late and in trouble: 60 days late now.
          const troubled = (late[slot + LATE.troubled] as number) - (apart ? (apart.late[kept + LATE.troubled] as number) : 0);
          if (troubled > 0) {
            late[slot + LATE.days60] = (late[slot + LATE.days60] as number) + troubled;
            late[slot + LATE.troubled] = (late[slot + LATE.troubled] as number) - troubled;
            if (arrears && !card) arrears[slot + LATE.days60] = (arrears[slot + LATE.days60] as number) + missed(slot + LATE.troubled, kept + LATE.troubled, troubled, troubled);
          }
          // 30 days late for a missed payment: some catch up.
          const missedNow = (late[slot + LATE.missed] as number) - (apart ? (apart.late[kept + LATE.missed] as number) : 0);
          if (missedNow > 0) {
            // Where a program is on offer, some who would have caught up stay behind to be offered it (07 §8.4): they are 60 days late now.
            const stays = induced > 0 ? whole(missedNow * induced) : 0;
            if (stays > 0) late[slot + LATE.days60] = (late[slot + LATE.days60] as number) + stays;
            const back = card?missedNow:whole((missedNow - stays) * lateCure);
            late[slot + LATE.missed] = (late[slot + LATE.missed] as number) - back - stays;
            cured += back;
            if (card) curedInterest += back * monthly;
            else {
              const waits = missed(slot + LATE.missed, kept + LATE.missed, stays, missedNow);
              if (arrears) arrears[slot + LATE.days60] = (arrears[slot + LATE.days60] as number) + waits;
              arrearsPaid += missed(slot + LATE.missed, kept + LATE.missed, back, missedNow - stays);
            }
          }
        }
        // Performing loans that fall behind this month: those in trouble, and of the rest those who only miss a payment.
        if (performing > 0) {
          const trouble = Math.min(performing, whole((performing * (rates.hazard[at] as number)) / reaches));
          const miss = whole((performing - trouble) * lateShare);
          // Of the loans still paying, those a storm struck: most miss a payment and catch up, some are in trouble. A loan that is behind already is not struck again.
          const hit = struck > 0 ? Math.min(performing - trouble - miss, whole((performing - trouble - miss) * struck)) : 0;
          const deep = hit > 0 && workout?.struck ? whole(hit * workout.struck.troubled) : 0;
          if (trouble + deep > 0) late[slot + LATE.troubled] = (late[slot + LATE.troubled] as number) + trouble + deep;
          if (miss + hit - deep > 0) late[slot + LATE.missed] = (late[slot + LATE.missed] as number) + miss + hit - deep;
          entered += trouble + miss + hit;
        }
        if (line) {
          const carry = (stage: number, amount: number) => {
            late[slot + stage] = Number(late[slot + stage]) + amount;
            line.deficiencies.push({ cell: local, stage, amount });
          };
          if (called) {
            carry(LATE.troubled, called);
            entered += called;
          }
          if (claims?.length) for (const call of claims) {
            if (call.cell !== local) continue;
            if (call.stage === LATE.days90) {
              // No additional recovery without a remaining pledge.
              chargedOff += call.amount;
              left -= call.amount;
              if (lost) lost[cell] = Number(lost[cell]) + call.amount;
            } else carry(call.stage === LATE.troubled ? LATE.days60 : LATE.days90, call.amount);
          }
        }
        balance[cell] = left;
        if (p === guaranteed && arrearsPaid > paidBefore) flows.paidByCell?.set(cell, arrearsPaid - paidBefore);
      }
    }
    if (line?.called) throw Error('Unassigned collateral call');
    flows.chargedOff[p] = chargedOff;
    flows.recoverable[p] = recoverable;
    flows.liquidated[p] = liquidated;
    flows.curedInterest[p] = whole(curedInterest) + arrearsPaid;
    flows.arrearsPaid[p] = arrearsPaid;
    flows.forgone[p] = forgone;
    flows.entered[p] = entered;
    flows.cured[p] = cured;
    if (workout) {
      const { done } = workout;
      done.entered[p] = awaiting;
      done.completed[p] = completed;
      done.taken[p] = taken;
      done.modified[p] = changed;
      done.forgiven[p] = forgiven;
      done.failedAgain[p] = failed;
    }
  }
}

/**
 * What is expected back on loans charged off whole, by product and month due: `months` slots
 * for each product, the first due this month. Kept by the caller between months.
 */
export function scheduleRecoveries(model: CreditModel, ring: Float64Array, flows: Pick<DelinquencyFlows, 'recoverable'>, quantized: boolean): void {
  const { fromMonth, toMonth } = model.config.recoveries;
  const span = toMonth - fromMonth + 1;
  for (let p = 0; p < flows.recoverable.length; p++) {
    const amount = flows.recoverable[p] as number;
    if (!(amount > 0)) continue;
    const each = quantized ? Math.floor(amount / span) : amount / span;
    const base = p * toMonth;
    // A month's due slot is collected before the next charge-offs are scheduled, so month `fromMonth` from now is slot `fromMonth - 1`.
    for (let m = fromMonth - 1; m < toMonth; m++) ring[base + m] = (ring[base + m] as number) + each;
    ring[base + toMonth - 1] = (ring[base + toMonth - 1] as number) + (amount - each * span);
  }
}

/**
 * What comes in, `age` months after its write-off, of an `amount` expected back on one loan (the
 * write-off month is age 0; 07 §9): the equal parts `scheduleRecoveries` puts in the ring for a
 * whole number of cents, the odd cents with the last. Whoever shares such a collection with
 * others (a credit the bank leads, 12 §3) reckons each month's share from this.
 */
export function recoveryDue(model: CreditModel, amount: number, age: number): number {
  const { fromMonth, toMonth } = model.config.recoveries;
  if (age < fromMonth || age > toMonth || !(amount > 0)) return 0;
  const span = toMonth - fromMonth + 1;
  const each = Math.floor(amount / span);
  return age === toMonth ? amount - each * (span - 1) : each;
}

/** Takes this month's recoveries out of the schedule, by product, and moves every later month one nearer. */
export function collectRecoveries(model: CreditModel, ring: Float64Array, out: Float64Array): void {
  const { toMonth } = model.config.recoveries;
  for (let p = 0; p < out.length; p++) {
    const base = p * toMonth;
    out[p] = ring[base] as number;
    ring.copyWithin(base, base + 1, base + toMonth);
    ring[base + toMonth - 1] = 0;
  }
}

/** The share of a loan in each stage that goes on to be charged off from there, by slot of `LATE`: nothing for a missed payment (it catches up, and is reserved with the loans that pay: `credit/allowance.ts`) or for collateral awaiting sale. */
export function chargeOffOdds(model: CreditModel, product: number, out: Float64Array): Float64Array {
  const from90 = (model.roll90[product] as number) / ((model.roll90[product] as number) + (model.cure90[product] as number));
  out[LATE.missed] = 0;
  out[LATE.troubled] = model.reaches[product] as number;
  out[LATE.days60] = model.reaches[product] as number;
  out[LATE.days90] = from90;
  out[LATE.liquidation] = 0;
  return out;
}

/** One bank's loans by stage, by product: `LATE_SLOTS` figures for each, in the grid's units. */
export function lateByProduct(grid: LoanGrid, bank: number, out: Float64Array): Float64Array {
  const { products, tiers, buckets, late } = grid;
  out.fill(0);
  if (!late) return out;
  const perProduct = tiers * buckets;
  for (let p = 0; p < products; p++) {
    const start = (bank * products + p) * perProduct;
    for (let cell = start, end = start + perProduct; cell < end; cell++) {
      for (let s = 0; s < LATE_SLOTS; s++) out[p * LATE_SLOTS + s] = (out[p * LATE_SLOTS + s] as number) + (late[cell * LATE_SLOTS + s] as number);
    }
  }
  return out;
}
