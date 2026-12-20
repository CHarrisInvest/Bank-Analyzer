/**
 * What a bank's depositors do with their money as rates move, beyond leaving for another bank
 * (08_deposits_funding_liquidity.md §3.4; appendix B §4): they move it between kinds of account
 * at the same bank (out of checking that pays nothing when rates are high, and back, more
 * slowly, when they fall), and out of the banks altogether when a money market fund pays enough
 * more. Both are planned here on the month's opening balances and carried out on the book.
 */
import type { DepositProduct } from '@denovo/config';
import { apportion, roundHalfAway } from '../core/money';
import type { Catalog } from './catalog';
import type { DepositPlan } from './demand';
import type { DepositBook } from './deposit-book';
import { tierAdd, type DepositTerms } from './deposit-pricing';
import { benchmarkRate, type MarketRates } from './market-rates';

const POINT = 0.01;

/**
 * Segment × kind of account: the share of a segment's new money that goes to each kind, given
 * how far each shift has gone at this bank. At the reference rate, the segments' own lines.
 */
export function shiftedLines(catalog: Catalog, book: DepositBook, out: Float64Array): Float64Array {
  const K = catalog.depositKinds.length;
  const { shifts, mostShifted } = catalog.config.depositBehavior.mixShift;
  out.set(catalog.segmentLines);
  shifts.forEach((shift, j) => {
    const gone = Math.max(-mostShifted, Math.min(mostShifted, book.shifted[j] as number));
    if (gone === 0) return;
    const from = shift.from.map((kind) => catalog.depositKinds.indexOf(kind));
    for (let s = 0; s < catalog.marketSegments; s++) {
      let held = 0;
      for (const k of from) held += out[s * K + k] as number;
      if (!(held > 0)) continue;
      if (gone > 0) {
        for (const k of from) out[s * K + k] = (out[s * K + k] as number) * (1 - gone);
        for (const [kind, share] of Object.entries(shift.to)) out[s * K + catalog.depositKinds.indexOf(kind as DepositProduct['type'])] = (out[s * K + catalog.depositKinds.indexOf(kind as DepositProduct['type'])] as number) + held * gone * share;
      } else {
        // Rates below the reference: more is kept in the accounts money left, at the expense of every other kind.
        let total = 0;
        for (let k = 0; k < K; k++) total += out[s * K + k] as number;
        const more = Math.min(held * -gone, total - held);
        if (!(total - held > 0)) continue;
        for (let k = 0; k < K; k++) out[s * K + k] = from.includes(k) ? (out[s * K + k] as number) * (1 + more / held) : (out[s * K + k] as number) * (1 - more / (total - held));
      }
    }
  });
  return out;
}

/**
 * Plans the month's moves between the bank's kinds of account, on the balances that the month's
 * withdrawals (already in `plan.outflow`) leave. `weights` is how strongly each product on offer
 * draws the money of its kind; a kind of depositor with no product of the kind to move to takes
 * the money out of the bank instead.
 */
export function planMixShift(catalog: Catalog, book: DepositBook, policyRate: number, weights: ArrayLike<number>, plan: DepositPlan): void {
  const S = catalog.depositSegments.length;
  const P = catalog.deposits.length;
  const { mixShift } = catalog.config.depositBehavior;
  plan.shiftOut.fill(0);
  plan.shiftInto.fill(0);
  const left = (i: number, s: number) => book.programs?.[catalog.deposits[i]?.id??'']?0:Math.max(0, (book.segmentBalance[i * S + s] as number) - (plan.outflow[i * S + s] as number) - (plan.shiftOut[i * S + s] as number));
  const share = new Array<number>(P);
  mixShift.shifts.forEach((shift, j) => {
    const target = (shift.perPoint * (policyRate - book.shiftReference)) / POINT;
    const gap = target - (book.shifted[j] as number);
    const step = (gap > 0 ? gap : gap * mixShift.reverseSpeed) / mixShift.adjustmentMonths;
    plan.shiftSteps[j] = step;
    if (step === 0) return;
    const isFrom = (i: number) => shift.from.includes(catalog.deposits[i]?.type as DepositProduct['type']) && (catalog.ladderOf[i] as number) < 0;
    const toShare = (i: number) => (isFrom(i) ? 0 : (shift.to[catalog.deposits[i]?.type as DepositProduct['type']] ?? 0));
    for (let s = 0; s < catalog.marketSegments; s++) {
      if (step > 0) {
        // Where this kind of depositor can move it: the products on offer for it, of the kinds the money goes to.
        const drawn = new Map<string, number>();
        for (let i = 0; i < P; i++) {
          const weight = catalog.depositServes[i * S + s] && toShare(i) > 0 ? (weights[i] as number) : 0;
          if (weight > 0) drawn.set(catalog.deposits[i]?.type ?? '', (drawn.get(catalog.deposits[i]?.type ?? '') ?? 0) + weight);
        }
        let any = false;
        for (let i = 0; i < P; i++) {
          const among = drawn.get(catalog.deposits[i]?.type ?? '') ?? 0;
          share[i] = catalog.depositServes[i * S + s] && toShare(i) > 0 && among > 0 ? (toShare(i) * (weights[i] as number)) / among : 0;
          any ||= (share[i] as number) > 0;
        }
        for (let i = 0; i < P; i++) {
          if (!isFrom(i)) continue;
          const amount = roundHalfAway(left(i, s) * Math.min(1, step));
          if (amount === 0) continue;
          if (!any) {
            plan.outflow[i * S + s] = (plan.outflow[i * S + s] as number) + amount;
            continue;
          }
          const into = new Array<number>(P).fill(0);
          apportion(amount, share, 0, P, into, 0);
          for (let to = 0; to < P; to++) plan.shiftInto[to * S + s] = (plan.shiftInto[to * S + s] as number) + (into[to] as number);
          plan.shiftOut[i * S + s] = (plan.shiftOut[i * S + s] as number) + amount;
        }
      } else {
        // The way back: out of the accounts the money went to (not certificates, which wait until they are due), into those it left.
        let base = 0;
        let any = false;
        for (let i = 0; i < P; i++) {
          share[i] = isFrom(i) && catalog.depositServes[i * S + s] ? (weights[i] as number) : 0;
          any ||= (share[i] as number) > 0;
          if (isFrom(i)) base += left(i, s);
        }
        if (!any) continue;
        const sources = new Array<number>(P);
        for (let i = 0; i < P; i++) sources[i] = toShare(i) > 0 && (catalog.ladderOf[i] as number) < 0 ? left(i, s) : 0;
        const wanted = roundHalfAway(base * Math.min(1, -step));
        const taken = new Array<number>(P).fill(0);
        const moved = wanted - apportion(wanted, sources, 0, P, taken, 0, 1, true);
        if (moved === 0) continue;
        const into = new Array<number>(P).fill(0);
        apportion(moved, share, 0, P, into, 0);
        for (let i = 0; i < P; i++) {
          plan.shiftOut[i * S + s] = (plan.shiftOut[i * S + s] as number) + (taken[i] as number);
          plan.shiftInto[i * S + s] = (plan.shiftInto[i * S + s] as number) + (into[i] as number);
        }
      }
    }
  });
}

/**
 * Adds to the month's withdrawals what leaves for money market funds: from savings and money
 * market accounts whose rate, as each kind of depositor is paid it, stands further below a
 * fund's yield than the threshold (appendix B §4). What is to leave is kept by product in
 * `book.toMoneyFunds`, for the player to be told of it.
 */
export function planMoneyFunds(catalog: Catalog, book: DepositBook, rates: MarketRates, terms: DepositTerms, plan: DepositPlan): void {
  const S = catalog.depositSegments.length;
  const funds = catalog.config.depositBehavior.moneyFunds;
  const fundYield = benchmarkRate(rates, funds.benchmark) - funds.fee;
  book.toMoneyFunds.fill(0);
  catalog.deposits.forEach((p, i) => {
    if (p.id==='hsa'||!funds.kinds.includes(p.type) || p.source !== 'customers') return;
    for (let s = 0; s < catalog.marketSegments; s++) {
      const held = book.segmentBalance[i * S + s] as number;
      if (held === 0) continue;
      const short = fundYield - (book.rate[i] as number) - tierAdd(catalog, book, terms, i, s) - funds.threshold;
      if (!(short > 0)) continue;
      const leaving = roundHalfAway(held * Math.min(funds.mostPerMonth, (funds.outflowPerPointPerMonth * short) / POINT));
      const already = plan.outflow[i * S + s] as number;
      const more = Math.min(leaving, held - Math.min(held, already));
      plan.outflow[i * S + s] = already + more;
      book.toMoneyFunds[i] = (book.toMoneyFunds[i] as number) + more;
      // The money that came for the rate goes with the rest, in proportion.
      plan.outflowRate[i * S + s] = (plan.outflowRate[i * S + s] as number) + roundHalfAway(more * ((book.rateBalance[i * S + s] as number) / held));
    }
  });
}
