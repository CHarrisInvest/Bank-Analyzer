/**
 * Deposit runs (08_deposits_funding_liquidity.md §8). A bank's run score adds up what its
 * depositors can see of it: how much of their money is over the insurance limit and secured by
 * nothing, how thin its capital is by the books, what the marks the books leave out take from it
 * (as far as its depositors are exposed), what it has been losing, how alarmed depositors
 * everywhere are (as far as it is like the banks they fear), and how large its accounts are; less
 * how much of its money came with a relationship, how much is insured, and published credit confidence. From a threshold a run
 * may begin, more likely the higher the score. A run takes a share of the uninsured balances in
 * its first month and half as much in each month after, with a little of what is insured, until
 * the score is back under the level of unease.
 *
 * The same score and the same run are every bank's: the player's is measured on its books here,
 * the other banks' on their balance sheets (`industry/runs.ts`).
 */
import { RUN_TERMS, type RunsConfig } from '@denovo/config';
import { log } from '../core/dmath';
import { apportion, roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import type { DepositPlan } from './demand';
import type { DepositBook } from './deposit-book';

const CENTS = 100;
const unit = (value: number): number => Math.min(1, Math.max(0, value));

/** What depositors can see of a bank. Shares are of 1. */
export interface RunTraits {
  /** Deposits over the insurance limit that nothing secures, as a share of deposits. */
  readonly uninsuredShare: number;
  /** Equity over assets by the books, and all in: with the marks the books leave out. */
  readonly equityToAssets: number;
  readonly equityAllInToAssets: number;
  /** A year's net loss as a share of equity; nothing for a bank that earned. */
  readonly lossShareOfEquity: number;
  /** The average balance of one of its accounts, dollars; nothing where it is not known. */
  readonly averageAccount: number;
  /** The share of its deposits that came with a relationship: not for a rate, and not through a broker or a rate board. */
  readonly relationshipShare: number;
  /** Its total assets, dollars. */
  readonly assets: number;
  readonly confidence?: number;
}

/** A bank nobody would run on: what a bank with no deposits yet is taken for. */
export const QUIET_TRAITS: RunTraits = { uninsuredShare: 0, equityToAssets: 1, equityAllInToAssets: 1, lossShareOfEquity: 0, averageAccount: 0, relationshipShare: 1, assets: 0 };

/**
 * A bank's run score, with `panic` the alarm among depositors everywhere (0 to 1). With `terms`,
 * what each term of `RUN_TERMS` adds to it (below zero for what steadies depositors) is written
 * from `at` on.
 */
export function runScore(config: RunsConfig, traits: RunTraits, panic: number, terms?: { [index: number]: number }, at = 0): number {
  const { weights, comfortEquityToAssets: comfort, lossesFullAtShareOfEquity, largeAccount } = config.score;
  /** How far `value` stands along a range, by the logarithm: nothing at its foot, 1 at its head. */
  const along = (value: number, range: { readonly from: number; readonly to: number }): number => (value > range.from ? unit(log(value / range.from) / log(range.to / range.from)) : 0);
  const short = (ratio: number): number => unit((comfort - ratio) / comfort);
  const uninsured = unit(traits.uninsuredShare);
  const capital = short(traits.equityToAssets);
  const allIn = short(traits.equityAllInToAssets);
  // What a bank shares with those that were run on is both at once: money that can leave, and equity short of comfort all in. A bank with only one of the two is not alike.
  const alike = Math.sqrt(uninsured * Math.max(capital, allIn));
  const concentration = along(traits.averageAccount, largeAccount);
  const parts = [
    weights.uninsured * uninsured,
    weights.capital * capital,
    // The marks add only what they take beyond what the books already show, and only as far as there is money they frighten: marks are read by depositors with something to lose, and the banks of 2023 that were under water with insured depositors were left alone.
    weights.allIn * Math.max(0, allIn - capital) * uninsured,
    weights.losses * unit(traits.lossShareOfEquity / lossesFullAtShareOfEquity),
    weights.contagion * unit(panic) * alike,
    weights.concentration * concentration,
    -weights.stickiness * unit(traits.relationshipShare),
    -weights.insured * (1 - uninsured),
    // Only uninsured, unpledged balances respond to the rating.
    -weights.rating * uninsured * (traits.confidence ?? 0),
    // Equity well beyond what comforts depositors, all in, steadies them: a new bank with more capital than deposits is not run on.
    -weights.cushion * unit((traits.equityAllInToAssets - comfort) / comfort),
  ];
  let score = 0;
  for (let k = 0; k < RUN_TERMS.length; k++) {
    score += parts[k] as number;
    if (terms) terms[at + k] = parts[k] as number;
  }
  return score;
}

/** The chance that a run begins in a month at a bank with this score. */
export function runChance(config: RunsConfig, score: number): number {
  const { threshold, certain } = config.score;
  return unit((score - threshold) / (certain - threshold));
}

/** The worst a run takes of what is uninsured in its first month at a bank where one has just become possible: what a bank's liquidity is planned against. */
export function worstSeverity(config: RunsConfig): number {
  return unit(config.run.severity.highest * config.run.digitalSpeed);
}

/** The share of what is uninsured that a run of this severity takes in its `month`th month, from 1. */
export function runRate(config: RunsConfig, severity: number, month: number): number {
  let rate = unit(severity);
  for (let m = 1; m < month; m++) rate *= config.run.decayPerMonth;
  return rate;
}

/** Where a bank stands in a run: the months it has lasted, this one included (0 for none), its severity, and the share of what is uninsured that leaves this month. */
export interface RunStep {
  readonly months: number;
  readonly severity: number;
  readonly rate: number;
  readonly began: boolean;
  readonly ended: boolean;
}

/**
 * A month of a bank's run, on its score as last measured. A run in progress goes on, each month
 * taking less, until the score is back under the level of unease or the month would take next to
 * nothing. A new one begins by chance, drawn from `rng`: without a generator (a forecast, a month
 * made to follow a given economy) none begins.
 */
export function stepRun(config: RunsConfig, score: number, months: number, severity: number, rng: Rng | null): RunStep {
  if (months > 0) {
    const next = months + 1;
    const rate = runRate(config, severity, next);
    if (score < config.score.watch || rate < config.run.endsBelowShare) return { months: 0, severity: 0, rate: 0, began: false, ended: true };
    return { months: next, severity, rate, began: false, ended: false };
  }
  const chance = runChance(config, score);
  if (!rng || !(chance > 0) || !rng.chance(chance)) return { months: 0, severity: 0, rate: 0, began: false, ended: false };
  // A run is as hard as the score is high: at a score where one is certain it takes a multiple of what it takes where one has just become possible.
  const drawn = unit(rng.range(config.run.severity.lowest, config.run.severity.highest) * config.run.digitalSpeed * (1 + (config.run.intensityAtCertain - 1) * chance));
  return { months: 1, severity: drawn, rate: drawn, began: true, ended: false };
}

/** True for a product whose balances a run can reach: those no collateral secures. Money raised through brokers and rate boards, which comes in insured pieces, is no county's and is left out with it. */
function exposed(catalog: Catalog, product: number): boolean {
  return !['baas_program','hsa'].includes(catalog.deposits[product]?.id??'')&&!((catalog.depositCollateral[product] as number) > 0);
}

/**
 * By kind of depositor: what it holds over the insurance limit that nothing secures, cents. Money
 * secured by the bank's securities (public funds) has no reason to run, and what is placed
 * through a reciprocal network comes back insured.
 */
export function runnableBySegment(catalog: Catalog, book: DepositBook, out: Float64Array): Float64Array {
  const S = catalog.depositSegments.length;
  out.fill(0);
  for (let s = 0; s < catalog.marketSegments; s++) {
    const share = catalog.uninsuredShare[s] as number;
    let over = 0;
    for (let i = 0; i < catalog.deposits.length; i++) if (exposed(catalog, i)) over += Math.round((book.segmentBalance[i * S + s] as number) * share);
    const placed = catalog.reciprocal >= 0 ? (book.segmentBalance[catalog.reciprocal * S + s] as number) : 0;
    out[s] = Math.max(0, over - placed);
  }
  return out;
}

/** What the bank's own customers hold that no collateral secures, cents; and the part of it over the insurance limit. */
export function runnableDeposits(catalog: Catalog, book: DepositBook): { readonly held: number; readonly uninsured: number } {
  const S = catalog.depositSegments.length;
  let held = 0;
  for (let i = 0; i < catalog.deposits.length; i++) if (exposed(catalog, i)) for (let s = 0; s < catalog.marketSegments; s++) held += book.segmentBalance[i * S + s] as number;
  const bySegment = runnableBySegment(catalog, book, new Float64Array(S));
  let uninsured = 0;
  for (let s = 0; s < catalog.marketSegments; s++) uninsured += bySegment[s] as number;
  const institutions=Number(book.balance[catalog.deposits.findIndex(p=>p.source==='correspondent')]??0);
  if(book.programs)for(const [i,p] of catalog.deposits.entries()){
    const x=book.programs[p.id];
    if(x){held+=Number(book.balance[i]);uninsured+=x.uninsured;}
  }
  held+=institutions;uninsured+=institutions;
  if(book.sweepUninsured!==undefined){
    held+=Number(book.balance[catalog.deposits.findIndex(p=>p.id==='sweep_brokerage')]);
    uninsured+=book.sweepUninsured;
  }
  return { held, uninsured: Math.min(held, uninsured) };
}

/**
 * What depositors can see of the player's bank. `yearIncome` is its net income over the last
 * twelve months, cents (a shorter record brought to a year's pace).
 */
export function playerRunTraits(catalog: Catalog, bank: PlayerBank, yearIncome: number): RunTraits {
  const book = bank.deposits;
  const S = catalog.depositSegments.length;
  let deposits = 0;
  let forRate = 0;
  let accounts = 0;
  for (let i = 0; i < catalog.deposits.length; i++) {
    deposits += book.balance[i] as number;
    const program=book.programs?.[catalog.deposits[i]?.id??''];
    if(program){accounts+=program.accounts;forRate+=Number(book.balance[i]);continue;}
    for (let s = 0; s < S; s++) {
      const held = book.segmentBalance[i * S + s] as number;
      if (held === 0) continue;
      // Money raised through brokers and rate boards came for the rate, all of it.
      forRate += s >= catalog.marketSegments ? held : (book.rateBalance[i * S + s] as number);
      const average = catalog.depositSegments[s]?.averageBalance ?? 0;
      if (average > 0) accounts += held / (average * CENTS);
    }
  }
  if (!(deposits > 0)) return QUIET_TRAITS;
  const capital = bank.capital;
  const equity = capital ? capital.tangibleEquity : 0;
  return {
    uninsuredShare: runnableDeposits(catalog, book).uninsured / deposits,
    // A bank not yet measured has just been capitalized.
    equityToAssets: capital ? capital.tangibleEquityRatio : 1,
    equityAllInToAssets: capital ? capital.tangibleEquityAllInRatio : 1,
    lossShareOfEquity: yearIncome >= 0 ? 0 : equity > 0 ? -yearIncome / equity : 1,
    averageAccount: accounts > 0 ? deposits / CENTS / accounts : 0,
    relationshipShare: 1 - forRate / deposits,
    assets: (capital ? capital.totalAssets : 0) / CENTS,
  };
}

/**
 * Lays a month of a run over the bank's deposit plan, and returns what it takes, cents. Each kind
 * of depositor takes `rate` of what it holds over the insurance limit, and a tenth of that share
 * of the rest, out of its accounts without a term; the money that came for the rate goes first.
 * Fewer certificates renew, by as much as their holders are uninsured, and less new money comes.
 * Call once the month's flows, shifts and what is raised in Treasury are planned: nothing is
 * taken that the plan has already moved.
 */
export function planRun(catalog: Catalog, config: RunsConfig, book: DepositBook, plan: DepositPlan, rate: number): number {
  if (!(rate > 0)) return 0;
  const S = catalog.depositSegments.length;
  const P = catalog.deposits.length;
  const calm = config.run.insuredShare;
  const runnable = runnableBySegment(catalog, book, new Float64Array(S));
  const left = new Array<number>(P);
  const parts = new Array<number>(P);
  let fled = 0;
  for (let s = 0; s < catalog.marketSegments; s++) {
    let held = 0;
    for (let i = 0; i < P; i++) {
      const cell = i * S + s;
      const own = exposed(catalog, i) ? (book.segmentBalance[cell] as number) : 0;
      held += own;
      // Certificates wait until they are due; the rest is what the plan has not already moved.
      left[i] = own > 0 && (catalog.ladderOf[i] as number) < 0 ? Math.max(0, own - (plan.outflow[cell] as number) - (plan.shiftOut[cell] as number)) : 0;
    }
    const uninsured = Math.min(held, runnable[s] as number);
    const wanted = roundHalfAway(rate * uninsured + rate * calm * (held - uninsured));
    if (!(wanted > 0)) continue;
    parts.fill(0);
    const taken = wanted - apportion(wanted, left, 0, P, parts, 0, 1, true);
    for (let i = 0; i < P; i++) {
      const part = parts[i] as number;
      if (part === 0) continue;
      const cell = i * S + s;
      plan.outflow[cell] = (plan.outflow[cell] as number) + part;
      plan.outflowRate[cell] = (plan.outflowRate[cell] as number) + Math.min(part, Math.max(0, (book.rateBalance[cell] as number) - (plan.outflowRate[cell] as number)));
    }
    fled += taken;
  }
  for (let i = 0; i < P; i++) {
    if (!exposed(catalog, i)) continue;
    const balance = book.balance[i] as number;
    if ((catalog.ladderOf[i] as number) >= 0 && balance > 0) {
      let over = 0;
      for (let s = 0; s < catalog.marketSegments; s++) over += (book.segmentBalance[i * S + s] as number) * (catalog.uninsuredShare[s] as number);
      const uninsured = unit(over / balance);
      const staying = 1 - rate * (uninsured + calm * (1 - uninsured));
      plan.renewalShare[i] = (plan.renewalShare[i] as number) * staying;
      plan.rateRenewalShare[i] = (plan.rateRenewalShare[i] as number) * staying;
    }
    // Nobody brings new money to a bank being run on at the pace they did.
    for (let s = 0; s < catalog.marketSegments; s++) {
      const cell = i * S + s;
      const arriving = plan.inflow[cell] as number;
      if (arriving === 0) continue;
      plan.inflow[cell] = roundHalfAway(arriving * (1 - rate));
      plan.inflowRate[cell] = Math.min(plan.inflowRate[cell] as number, plan.inflow[cell] as number);
    }
  }
  return fled;
}
