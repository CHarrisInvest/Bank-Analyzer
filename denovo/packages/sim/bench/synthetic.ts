/**
 * A synthetic banking industry for the scale benchmark (23_roadmap.md, Phase 1): thousands of
 * made-up banks pushed through a month loop built from the engine's real kernels and tick
 * runner. It proves the state layout and the month budget before the real modules depend on
 * them. Nothing here ships; every number below is a fixture, not game tuning.
 *
 * The loop is a stand-in for the real one: banks lend and gather deposits at made-up rates of
 * growth, hold maturing securities, borrow when short, and earn interest on average balances.
 * What is real is the work per month: every loan cell amortizes, prepays, reprices and ages,
 * every ladder shifts, every balance accrues, and every bank's balance sheet must still tie.
 */
import {
  accrueOnAverage,
  ageSeasoning,
  beginMonth,
  createLadderGrid,
  createLoanFlows,
  createLoanGrid,
  createLoanProductParams,
  createTickRunner,
  fnv1a64,
  hex64,
  initialStreamStates,
  ladderTotals,
  loanTotals,
  matureLadders,
  monthIndex,
  originate,
  parseSeed,
  placeOnLadder,
  reprice,
  Rng,
  runoff,
  smmFromCpr,
  type Calendar,
  type Invariant,
  type LadderGrid,
  type LoanGrid,
  type MetaState,
  type PhaseId,
  type PhaseStep,
  type TickRunner,
} from '../src/index';

export interface SyntheticSpec {
  readonly banks: number;
  readonly loanProducts: number;
  readonly tiers: number;
  /** Months a loan spends in each seasoning bucket; one open-ended bucket follows. */
  readonly seasoningWidths: readonly number[];
  /** One certificate-of-deposit product per term, in months. */
  readonly cdTerms: readonly number[];
  /** One securities ladder per entry, by longest maturity in months. */
  readonly securityLadders: readonly number[];
  readonly nonMaturityProducts: number;
}

export interface IndustryState {
  meta: MetaState;
  policyRate: number;
  loans: LoanGrid;
  cds: LadderGrid;
  securities: LadderGrid;
  /** banks × nonMaturityProducts. */
  nmdBalance: Float64Array;
  nmdRate: Float64Array;
  cash: Float64Array;
  borrowed: Float64Array;
  equity: Float64Array;
  /** Loan balance by bank × product as the general ledger would carry it, kept from flows. */
  loanControl: Float64Array;
}

const TIER_MIX = [0.12, 0.28, 0.32, 0.18, 0.1];
const TIER_RATE_ADD = [-0.005, -0.0025, 0, 0.0075, 0.0175];
const PRODUCT_TERMS = [60, 360, 84, 120, 240, 36, 180, 12];
const PRODUCT_CPR = [0.2, 0.07, 0.1, 0.08, 0.06, 0.25, 0.09, 0.3];
const PRODUCT_SPREAD = [0.02, 0.0225, 0.0275, 0.025, 0.02, 0.07, 0.0225, 0.005];
const CASH_TARGET = 0.05;
const CD_ROLLOVER = 0.9;
const DAY_COUNT_BASIS = 365;
/** Invariant tolerance for AI banks, in dollars (CLAUDE.md §5.1). */
export const TIE_TOLERANCE = 1;

function cycle<T>(values: readonly T[], i: number): T {
  return values[i % values.length] as T;
}

export interface SyntheticIndustry {
  readonly state: IndustryState;
  readonly runner: TickRunner<IndustryState>;
  /** Largest balance-sheet gap and largest cohort-to-ledger gap across all banks, in dollars. */
  gaps(): { balanceSheet: number; cohorts: number };
}

export interface SyntheticOptions {
  readonly calendar: Calendar;
  readonly seed: string;
  readonly checkInvariants: boolean;
  readonly clock?: () => number;
}

export function createSyntheticIndustry(spec: SyntheticSpec, options: SyntheticOptions): SyntheticIndustry {
  const { banks, loanProducts: P, tiers: T, nonMaturityProducts: N } = spec;
  const init = new Rng(initialStreamStates(parseSeed(`${options.seed}:init`)).agents);

  const loans = createLoanGrid({ banks, products: P, tiers: T, scheme: { kind: 'seasoning', widthsMonths: spec.seasoningWidths }, quantized: false });
  const cds = createLadderGrid(banks, spec.cdTerms, false);
  const securities = createLadderGrid(banks, spec.securityLadders, false);
  const C = spec.cdTerms.length;
  const S = spec.securityLadders.length;
  const K = loans.buckets;

  const state: IndustryState = {
    meta: { seed: options.seed, monthIndex: monthIndex(0), rng: initialStreamStates(parseSeed(options.seed)) },
    policyRate: 0.0363,
    loans,
    cds,
    securities,
    nmdBalance: new Float64Array(banks * N),
    nmdRate: new Float64Array(banks * N),
    cash: new Float64Array(banks),
    borrowed: new Float64Array(banks),
    equity: new Float64Array(banks),
    loanControl: new Float64Array(banks * P),
  };

  // Per-product fixtures.
  const params = createLoanProductParams(P);
  const termMonths = new Float64Array(P);
  const productSpread = new Float64Array(P);
  const originationRate = new Float64Array(P);
  for (let p = 0; p < P; p++) {
    params.floating[p] = p % 3 === 2 ? 1 : 0;
    params.smm[p] = smmFromCpr(cycle(PRODUCT_CPR, p));
    termMonths[p] = cycle(PRODUCT_TERMS, p);
    productSpread[p] = cycle(PRODUCT_SPREAD, p);
    // Roughly replaces what runs off, plus a little growth.
    originationRate[p] = 1.6 / (termMonths[p] as number) + (params.smm[p] as number) + 0.003;
    params.indexRate[p] = state.policyRate;
  }
  const nmdBeta = Float64Array.from({ length: N }, (_, n) => 0.1 + (0.6 * n) / Math.max(1, N - 1));

  // Mean age of each seasoning bucket, for the starting remaining terms.
  const bucketAge: number[] = [];
  let age = 0;
  for (const width of spec.seasoningWidths) {
    bucketAge.push(age + width / 2);
    age += width;
  }
  bucketAge.push(age + 24);
  const bucketShare = bucketAge.map((_, k) => (k === K - 1 ? 0.2 : 0.8 / (K - 1)));

  // Banks: log-normal sizes around a few hundred million dollars, with a handful of giants.
  for (let b = 0; b < banks; b++) {
    const assets = b < 4 ? 3.5e12 / (b + 1) : Math.min(4e11, 3.5e8 * Math.exp(1.5 * init.normal()));
    const weights = Array.from({ length: P }, (_, p) => (P > 3 && p >= 3 && init.chance(0.4) ? 0 : init.range(0.2, 1)));
    const weightSum = weights.reduce((a, w) => a + w, 0);
    for (let p = 0; p < P; p++) {
      const productBalance = (assets * 0.65 * (weights[p] as number)) / weightSum;
      if (productBalance === 0) continue;
      const rate = state.policyRate + (productSpread[p] as number);
      for (let t = 0; t < T; t++) {
        for (let k = 0; k < K; k++) {
          const i = ((b * P + p) * T + t) * K + k;
          loans.balance[i] = productBalance * cycle(TIER_MIX, t) * (bucketShare[k] as number);
          loans.spread[i] = (productSpread[p] as number) + cycle(TIER_RATE_ADD, t);
          loans.coupon[i] = rate + cycle(TIER_RATE_ADD, t);
          loans.remTerm[i] = Math.max(6, (termMonths[p] as number) - (bucketAge[k] as number));
        }
      }
    }
    for (let s = 0; s < S; s++) {
      const length = spec.securityLadders[s] as number;
      for (let k = 1; k <= length; k++) placeOnLadder(securities, b, s, k, (assets * 0.2) / S / length, state.policyRate + 0.00005 * k);
    }
    for (let c = 0; c < C; c++) {
      const length = spec.cdTerms[c] as number;
      for (let k = 1; k <= length; k++) placeOnLadder(cds, b, c, k, (assets * 0.88 * 0.3) / C / length, state.policyRate + 0.0001 * length);
    }
    for (let n = 0; n < N; n++) {
      state.nmdBalance[b * N + n] = (assets * 0.88 * 0.7) / N;
      state.nmdRate[b * N + n] = (nmdBeta[n] as number) * state.policyRate;
    }
  }

  // Work arrays, reused every month.
  const flows = createLoanFlows(loans);
  const volume = new Float64Array(loans.rows);
  const newCoupon = new Float64Array(loans.rows);
  const newSpread = new Float64Array(loans.rows);
  const appetite = new Float64Array(banks);
  const loanBal = new Float64Array(banks * P);
  const loanW0 = new Float64Array(banks * P);
  const loanW1 = new Float64Array(banks * P);
  const loanInterest = new Float64Array(banks * P);
  const cdBal = new Float64Array(banks * C);
  const cdW0 = new Float64Array(banks * C);
  const cdW1 = new Float64Array(banks * C);
  const cdInterest = new Float64Array(banks * C);
  const cdDue = new Float64Array(banks * C);
  const secBal = new Float64Array(banks * S);
  const secW0 = new Float64Array(banks * S);
  const secW1 = new Float64Array(banks * S);
  const secInterest = new Float64Array(banks * S);
  const secDue = new Float64Array(banks * S);
  const dueWeighted = new Float64Array(banks * Math.max(C, S));
  const otherW0 = new Float64Array(banks);

  // Starting control totals and equity (the residual, so every bank ties at month 0).
  loanTotals(loans, loanBal, loanW0);
  state.loanControl.set(loanBal);
  ladderTotals(cds, cdBal, cdW0);
  ladderTotals(securities, secBal, secW0);
  for (let b = 0; b < banks; b++) {
    let loanSum = 0;
    for (let p = 0; p < P; p++) loanSum += loanBal[b * P + p] as number;
    let secSum = 0;
    for (let s = 0; s < S; s++) secSum += secBal[b * S + s] as number;
    let deposits = 0;
    for (let c = 0; c < C; c++) deposits += cdBal[b * C + c] as number;
    for (let n = 0; n < N; n++) deposits += state.nmdBalance[b * N + n] as number;
    state.cash[b] = deposits * CASH_TARGET * 2;
    state.equity[b] = (state.cash[b] as number) + loanSum + secSum - deposits;
  }

  /** Net interest on non-maturity deposits and borrowings: Σ balance × rate per bank. */
  function otherWeighted(out: Float64Array): void {
    for (let b = 0; b < banks; b++) {
      let w = (state.borrowed[b] as number) * state.policyRate;
      for (let n = 0; n < N; n++) w += (state.nmdBalance[b * N + n] as number) * (state.nmdRate[b * N + n] as number);
      out[b] = w;
    }
  }

  type Step = PhaseStep<IndustryState, null>;

  const lock: Step = (_, ctx) => {
    beginMonth(loans, flows);
    loanTotals(loans, loanBal, loanW0);
    ladderTotals(cds, cdBal, cdW0);
    ladderTotals(securities, secBal, secW0);
    otherWeighted(otherW0);
    for (let b = 0; b < banks; b++) appetite[b] = Math.max(0, 1 + 0.25 * ctx.rngFor('agents', b).normal());
  };

  const macro: Step = (s, ctx) => {
    s.policyRate = Math.min(0.09, Math.max(0.005, s.policyRate + 0.0015 * ctx.rng('macro').normal()));
    for (let p = 0; p < P; p++) params.indexRate[p] = s.policyRate;
    for (let b = 0; b < banks; b++) {
      for (let n = 0; n < N; n++) {
        const i = b * N + n;
        s.nmdRate[i] = (s.nmdRate[i] as number) + 0.3 * ((nmdBeta[n] as number) * s.policyRate - (s.nmdRate[i] as number));
      }
    }
  };

  const originations: Step = (s) => {
    let row = 0;
    for (let b = 0; b < banks; b++) {
      for (let p = 0; p < P; p++) {
        const base = (s.loanControl[b * P + p] as number) * (originationRate[p] as number) * (appetite[b] as number);
        const spread = productSpread[p] as number;
        const index = params.indexRate[p] as number;
        for (let t = 0; t < T; t++, row++) {
          volume[row] = base * cycle(TIER_MIX, t);
          newSpread[row] = spread + cycle(TIER_RATE_ADD, t);
          newCoupon[row] = index + (newSpread[row] as number);
        }
      }
    }
    originate(loans, volume, newCoupon, newSpread, termMonths, flows);
    for (let b = 0; b < banks; b++) {
      let lent = 0;
      for (let p = 0; p < P; p++) {
        const bp = b * P + p;
        lent += flows.originated[bp] as number;
        s.loanControl[bp] = (s.loanControl[bp] as number) + (flows.originated[bp] as number);
      }
      let gathered = 0;
      for (let n = 0; n < N; n++) {
        const i = b * N + n;
        const inflow = (s.nmdBalance[i] as number) * 0.004 * (appetite[b] as number);
        s.nmdBalance[i] = (s.nmdBalance[i] as number) + inflow;
        gathered += inflow;
      }
      s.cash[b] = (s.cash[b] as number) - lent + gathered;
    }
  };

  const runoffStep: Step = (s) => {
    reprice(loans, params);
    runoff(loans, params, flows);
    for (let b = 0; b < banks; b++) {
      let repaid = 0;
      for (let p = 0; p < P; p++) {
        const bp = b * P + p;
        const paid = (flows.scheduled[bp] as number) + (flows.prepaid[bp] as number);
        s.loanControl[bp] = (s.loanControl[bp] as number) - paid;
        repaid += paid;
      }
      s.cash[b] = (s.cash[b] as number) + repaid;
    }
    ageSeasoning(loans);
  };

  const treasury: Step = (s) => {
    matureLadders(securities, secDue, dueWeighted);
    matureLadders(cds, cdDue, dueWeighted);
    for (let b = 0; b < banks; b++) {
      let cash = s.cash[b] as number;
      for (let sec = 0; sec < S; sec++) cash += secDue[b * S + sec] as number;
      let deposits = 0;
      for (let c = 0; c < C; c++) {
        const due = cdDue[b * C + c] as number;
        const term = spec.cdTerms[c] as number;
        const renewed = due * CD_ROLLOVER * (0.9 + 0.2 * (appetite[b] as number));
        placeOnLadder(cds, b, c, term, renewed, s.policyRate + 0.0001 * term);
        cash += renewed - due;
        deposits += cdBal[b * C + c] as number;
      }
      for (let n = 0; n < N; n++) deposits += s.nmdBalance[b * N + n] as number;

      // Funding: repay borrowings with spare cash, invest the rest, borrow to cover a shortfall.
      const target = deposits * CASH_TARGET;
      let borrowed = s.borrowed[b] as number;
      if (cash > target) {
        const repay = Math.min(borrowed, cash - target);
        borrowed -= repay;
        cash -= repay;
        const invest = cash - target;
        if (invest > 0) {
          for (let sec = 0; sec < S; sec++) {
            const length = spec.securityLadders[sec] as number;
            placeOnLadder(securities, b, sec, length, invest / S, s.policyRate + 0.00005 * length);
          }
          cash = target;
        }
      } else if (cash < 0) {
        borrowed -= cash;
        cash = 0;
      }
      s.cash[b] = cash;
      s.borrowed[b] = borrowed;
    }
  };

  const accrual: Step = (s, ctx) => {
    const days = ctx.calendar.daysInMonth(ctx.month);
    loanTotals(loans, loanBal, loanW1);
    ladderTotals(cds, cdBal, cdW1);
    ladderTotals(securities, secBal, secW1);
    accrueOnAverage(loanW0, loanW1, days, DAY_COUNT_BASIS, false, loanInterest);
    accrueOnAverage(cdW0, cdW1, days, DAY_COUNT_BASIS, false, cdInterest);
    accrueOnAverage(secW0, secW1, days, DAY_COUNT_BASIS, false, secInterest);
    const other = ctx.scratch.f64(banks);
    otherWeighted(other);
    const half = days / DAY_COUNT_BASIS / 2;
    for (let b = 0; b < banks; b++) {
      let net = -((otherW0[b] as number) + (other[b] as number)) * half;
      for (let p = 0; p < P; p++) net += loanInterest[b * P + p] as number;
      for (let sec = 0; sec < S; sec++) net += secInterest[b * S + sec] as number;
      for (let c = 0; c < C; c++) net -= cdInterest[b * C + c] as number;
      s.cash[b] = (s.cash[b] as number) + net;
      s.equity[b] = (s.equity[b] as number) + net;
    }
  };

  // Invariants recompute everything from the cells, as the real ones will.
  const checkBal = new Float64Array(banks * P);
  const checkW = new Float64Array(banks * Math.max(P, C, S));
  const checkCd = new Float64Array(banks * C);
  const checkSec = new Float64Array(banks * S);

  function measure(): { balanceSheet: number; cohorts: number; worstBank: number } {
    loanTotals(loans, checkBal, checkW);
    ladderTotals(cds, checkCd, checkW);
    ladderTotals(securities, checkSec, checkW);
    let balanceSheet = 0;
    let cohorts = 0;
    let worstBank = -1;
    for (let b = 0; b < banks; b++) {
      let assets = state.cash[b] as number;
      for (let p = 0; p < P; p++) {
        assets += checkBal[b * P + p] as number;
        cohorts = Math.max(cohorts, Math.abs((checkBal[b * P + p] as number) - (state.loanControl[b * P + p] as number)));
      }
      for (let sec = 0; sec < S; sec++) assets += checkSec[b * S + sec] as number;
      let liabilities = state.borrowed[b] as number;
      for (let c = 0; c < C; c++) liabilities += checkCd[b * C + c] as number;
      for (let n = 0; n < N; n++) liabilities += state.nmdBalance[b * N + n] as number;
      const gap = Math.abs(assets - liabilities - (state.equity[b] as number));
      if (gap > balanceSheet) {
        balanceSheet = gap;
        worstBank = b;
      }
    }
    return { balanceSheet, cohorts, worstBank };
  }

  const invariants: Invariant<IndustryState>[] = [
    {
      id: 'synthetic.balance-sheet-ties',
      check: () => {
        const m = measure();
        const failures: string[] = [];
        if (!(m.balanceSheet < TIE_TOLERANCE)) failures.push(`bank ${m.worstBank}: assets differ from liabilities plus equity by $${m.balanceSheet}`);
        if (!(m.cohorts < TIE_TOLERANCE)) failures.push(`loan cohorts differ from the product balance by $${m.cohorts}`);
        return failures;
      },
    },
    {
      id: 'synthetic.no-negative-balances',
      check: (s) => {
        for (let b = 0; b < banks; b++) {
          if ((s.cash[b] as number) < 0 || (s.borrowed[b] as number) < 0) return [`bank ${b}: cash ${s.cash[b]}, borrowed ${s.borrowed[b]}`];
        }
        for (let i = 0; i < loans.cells; i++) if ((loans.balance[i] as number) < 0) return [`loan cell ${i} is ${loans.balance[i]}`];
        return [];
      },
    },
  ];

  const steps: Partial<Record<PhaseId, Step[]>> = {
    lockDecisions: [lock],
    macro: [macro],
    originations: [originations],
    runoff: [runoffStep],
    securities: [treasury],
    accrual: [accrual],
  };

  const runner = createTickRunner<IndustryState, null>({
    calendar: options.calendar,
    config: null,
    steps,
    invariants,
    checkInvariants: options.checkInvariants,
    ...(options.clock ? { clock: options.clock } : {}),
  });

  return { state, runner, gaps: () => measure() };
}

/** Fingerprint of everything that makes up the state. */
export function hashIndustry(state: IndustryState): string {
  const arrays: (Float64Array | Float32Array)[] = [
    state.loans.balance,
    state.loans.coupon,
    state.loans.spread,
    state.loans.remTerm,
    state.cds.balance,
    state.cds.rate,
    state.securities.balance,
    state.securities.rate,
    state.nmdBalance,
    state.nmdRate,
    state.cash,
    state.borrowed,
    state.equity,
    state.loanControl,
  ];
  let h = fnv1a64(new Uint8Array(Float64Array.of(state.policyRate, state.meta.monthIndex).buffer));
  for (const a of arrays) h = fnv1a64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), h);
  return hex64(h);
}
