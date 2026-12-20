/**
 * Read models of failure and resolution (10_capital_and_regulation.md §10; 14 §5; 16 §7): the
 * other banks the FDIC has closed, how each was resolved and what it cost the Deposit Insurance
 * Fund, the systemic risk exception and the special assessment (Industry > Failures, Risk >
 * Regulatory status); and the player's own bank once it has failed, its post-mortem: the months
 * that led to it, where its equity went, what the record shows happened, and what went wrong.
 * Money in dollars.
 */
import { APPLICATION_KINDS, CAMELS_COMPONENTS, ENFORCEMENT_ACTIONS, FINDING_KINDS, RESOLUTION_KINDS, type FailureReason, type PcaCategory, type ResolutionKind } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { IndustryModel } from '../industry/model';
import { FUND_AT, SPECIAL_AT, type IndustryState } from '../industry/state';
import { openBanks } from '../industry/selectors';
import type { GameState } from './state';

const CENTS = 100;
const MONTHS_PER_YEAR = 12;

/** One bank the FDIC closed. Dollars. */
export interface ClosedBankView {
  readonly month: number;
  readonly bank: number;
  readonly name: string;
  readonly reason: FailureReason;
  readonly kind: ResolutionKind;
  /** The bank that took it over; null for a payoff. */
  readonly buyer: { readonly bank: number; readonly name: string } | null;
  readonly lossShare: boolean;
  readonly systemic: boolean;
  readonly assets: number;
  readonly deposits: number;
  readonly uninsured: number;
  readonly cost: number;
  /** What paying off its insured depositors would have cost, which the least-cost test set it against. */
  readonly payoffCost: number;
}

export interface FailuresView {
  /** Banks still open, and those the record holds as closed. */
  readonly open: number;
  readonly closed: number;
  /** By year of the game, the first first: banks closed, their assets and what they cost the fund. */
  readonly byYear: readonly { readonly year: number; readonly banks: number; readonly assets: number; readonly cost: number }[];
  /** How many were resolved each way. */
  readonly byKind: Readonly<Record<ResolutionKind, number>>;
  /** The latest closures, the latest first, as many as asked. */
  readonly latest: readonly ClosedBankView[];
  /** The fund's losses by quarter, the oldest first, and its balance and reserve ratio now. */
  readonly fund: { readonly balance: number; readonly reserveRatio: number; readonly losses: readonly { readonly month: number; readonly losses: number }[] };
  /** Months the systemic risk exception still covers failing banks' uninsured depositors (0: none in force). */
  readonly exceptionMonths: number;
  /** The special assessment: its rate a year on uninsured deposits beyond the exemption, the quarters it has left, what the exception cost and is not yet levied, what has been levied, and what the player's bank pays a year. */
  readonly special: { readonly rate: number; readonly quartersLeft: number; readonly pending: number; readonly levied: number; readonly playerYearly: number };
}

export function failuresView(model: IndustryModel, banks: IndustryState, state: GameState, latest = 20): FailuresView {
  const name = (bank: number) => model.banks[bank]?.name ?? '';
  const byYear = new Map<number, { banks: number; assets: number; cost: number }>();
  const byKind = Object.fromEntries(RESOLUTION_KINDS.map((kind) => [kind, 0])) as Record<ResolutionKind, number>;
  for (const entry of banks.failures) {
    const year = Math.floor(entry.month / MONTHS_PER_YEAR);
    const row = byYear.get(year) ?? { banks: 0, assets: 0, cost: 0 };
    row.banks += 1;
    row.assets += entry.assets;
    row.cost += entry.cost;
    byYear.set(year, row);
    byKind[entry.kind] += 1;
  }
  return {
    open: openBanks(banks),
    closed: banks.failures.length,
    byYear: [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([year, row]) => ({ year, ...row })),
    byKind,
    latest: banks.failures
      .slice(-latest)
      .reverse()
      .map((entry) => ({ month: entry.month, bank: entry.bank, name: name(entry.bank), reason: entry.reason, kind: entry.kind, buyer: entry.buyer >= 0 ? { bank: entry.buyer, name: name(entry.buyer) } : null, lossShare: entry.lossShare, systemic: entry.systemic, assets: entry.assets, deposits: entry.deposits, uninsured: entry.uninsured, cost: entry.cost, payoffCost: entry.payoffCost })),
    fund: { balance: banks.fund[FUND_AT.balance] as number, reserveRatio: banks.fund[FUND_AT.reserveRatio] as number, losses: banks.fundHistory.map((quarter) => ({ month: quarter.month, losses: quarter.losses })) },
    exceptionMonths: state.runs.exceptionMonths,
    special: { rate: banks.special[SPECIAL_AT.rate] as number, quartersLeft: banks.special[SPECIAL_AT.quartersLeft] as number, pending: banks.special[SPECIAL_AT.pending] as number, levied: banks.special[SPECIAL_AT.levied] as number, playerYearly: state.insurance.specialMonths > 0 ? (state.insurance.specialMonthly * MONTHS_PER_YEAR) / CENTS : 0 },
  };
}

/** What the record shows happened to the player's bank: kinds of event in the post-mortem's timeline. */
export const POST_MORTEM_EVENTS = ['opened', 'examReport', 'finding', 'enforcement', 'penalty', 'application', 'category', 'depositRun', 'failed'] as const;
export type PostMortemEvent = (typeof POST_MORTEM_EVENTS)[number];

/** What went wrong, as the post-mortem reads it. */
export const FAILURE_CAUSES = ['creditLosses', 'operatingCosts', 'interestMargin', 'depositRun', 'growth', 'penalties', 'borrowing'] as const;
export type FailureCause = (typeof FAILURE_CAUSES)[number];

export interface PostMortemView {
  readonly programs?:{id:number;deposits:number;uninsured:number;held:number;interest:number}[];
  readonly ndfi?:{funded:number;unused:number;pending:number;estate:number};
  readonly abl?:{funded:number;unused:number;pending:number;estate:number};
  readonly warehouse?:{funded:number;unused:number;pending:number;estate:number};
  readonly correspondent?: {deposits:number;interest:number;withdrawals:number;estate:number;unused:number;pending:number;shortfall:number};
  /** Separately owned cash and capital at failure, dollars. */
  readonly holding: { readonly cashAvailable: number; readonly unpaid: number; readonly consolidatedCet1: number;
    readonly order: boolean; readonly supportSettled: number } | null;
  readonly month: number;
  readonly reason: FailureReason;
  readonly monthsOpen: number;
  /** Its last months, the oldest first, as far as the record keeps them: what its capital and its liquidity did. Dollars. */
  readonly path: readonly { readonly month: number; readonly totalAssets: number; readonly deposits: number; readonly borrowed: number; readonly cash: number; readonly equity: number; readonly leverageRatio: number; readonly category: PcaCategory; readonly netIncome: number }[];
  /** Over those months: its equity at their start and end, and what its income statement did to it. Dollars. */
  readonly equity: { readonly start: number; readonly end: number; readonly netInterestIncome: number; readonly provision: number; readonly noninterestExpense: number; readonly other: number };
  /** What the record shows happened, the oldest first. `detail` names it (a composite, an action, a kind of application or finding, a category, a reason) and `value` gives its figure where it has one. */
  readonly timeline: readonly { readonly month: number; readonly event: PostMortemEvent; readonly detail: string; readonly value?: number }[];
  /** What went wrong, the largest first, each with what it came to over the months kept, dollars. */
  readonly causes: readonly { readonly cause: FailureCause; readonly amount: number }[];
}

/** The player's bank's post-mortem (10 §10); null while it is open. */
export function postMortemView(catalog: Catalog, state: GameState): PostMortemView | null {
  if (state.status !== 'failed' || !state.failure) return null;
  const { failure } = state;
  const months = state.summaries;
  const dollars = (cents: number) => cents / CENTS;
  const path = months.map((summary) => ({ month: summary.month, totalAssets: dollars(summary.totalAssets), deposits: dollars(summary.deposits), borrowed: dollars(summary.borrowed), cash: dollars(summary.cash), equity: dollars(summary.equity), leverageRatio: summary.leverageRatio, category: summary.category, netIncome: dollars(summary.netIncome) }));
  const first = months[0];
  const last = months[months.length - 1];
  let netInterestIncome = 0;
  let provision = 0;
  let expense = 0;
  let pretax = 0;
  for (const summary of months) {
    netInterestIncome += summary.netInterestIncome;
    provision += summary.provision;
    expense += summary.noninterestExpense;
    pretax += summary.pretaxIncome;
  }
  // What came in beside interest (fees, gains) is what is left of pretax income once the rest is put back; taxes and the rest are `other`.
  const fees = pretax - netInterestIncome + provision + expense;
  const start = first ? first.equity - first.netIncome : 0;
  const end = last ? last.equity : 0;
  const equity = { start: dollars(start), end: dollars(end), netInterestIncome: dollars(netInterestIncome), provision: dollars(-provision), noninterestExpense: dollars(-expense), other: dollars(end - start - netInterestIncome + provision + expense) };

  const timeline: { month: number; event: PostMortemEvent; detail: string; value?: number }[] = [{ month: 0, event: 'opened', detail: state.setup.businessModel ?? 'every product' }];
  const composite = CAMELS_COMPONENTS.length;
  for (const report of state.supervision.history) timeline.push({ month: report.month, event: 'examReport', detail: String(report.ratings[composite] ?? 0), value: report.ratings[composite] ?? 0 });
  for (const finding of [...state.supervision.findings, ...state.supervision.findingsMet]) if (finding.opened >= 0) timeline.push({ month: finding.opened, event: 'finding', detail: FINDING_KINDS[finding.kind] ?? 'finding' });
  for (const move of state.enforcement.history) timeline.push({ month: move.month, event: 'enforcement', detail: ENFORCEMENT_ACTIONS[move.action] ?? 'none' });
  for (const penalty of state.enforcement.penalties) timeline.push({ month: penalty.month, event: 'penalty', detail: 'consentOrder', value: dollars(penalty.amount) });
  for (const decided of state.applications.decided) timeline.push({ month: decided.decided, event: 'application', detail: `${APPLICATION_KINDS[decided.kind] ?? 'application'}:${decided.granted ? 'granted' : 'refused'}` });
  // Each month its capital category moved, as far as the months kept go back.
  months.forEach((summary, i) => {
    const before = months[i - 1];
    if (before && before.category !== summary.category) timeline.push({ month: summary.month, event: 'category', detail: summary.category, value: summary.leverageRatio });
  });
  const run = state.runs.player;
  if (run.fledInRun > 0) timeline.push({ month: failure.month, event: 'depositRun', detail: run.months > 0 ? 'underWay' : 'ended', value: dollars(run.fledInRun) });
  timeline.push({ month: failure.month, event: 'failed', detail: failure.reason });
  timeline.sort((a, b) => a.month - b.month || POST_MORTEM_EVENTS.indexOf(a.event) - POST_MORTEM_EVENTS.indexOf(b.event));

  const growth = first && last && first.totalAssets > 0 && last.totalAssets > first.totalAssets * (1 + catalog.config.enforcement.deNovoPlan.assetBand) ? dollars(last.totalAssets - first.totalAssets) : 0;
  const causes: { cause: FailureCause; amount: number }[] = [
    { cause: 'creditLosses', amount: dollars(provision) },
    { cause: 'operatingCosts', amount: dollars(Math.max(0, expense - Math.max(0, netInterestIncome) - Math.max(0, fees))) },
    { cause: 'interestMargin', amount: dollars(Math.max(0, -netInterestIncome)) },
    { cause: 'depositRun', amount: dollars(run.fledInRun) },
    { cause: 'growth', amount: growth },
    { cause: 'penalties', amount: dollars(state.enforcement.penalties.reduce((total, penalty) => total + penalty.amount, 0)) },
    { cause: 'borrowing', amount: failure.reason === 'liquidity' && last ? dollars(last.borrowed) : 0 },
  ];
  const review = state.organization.parent?.review;
  return {
    ...(state.bank.deposits.programs?{programs:state.entityBooks?.services?.desks.flatMap(d=>{
      const x=d.history.at(-1)?.program;
      return x?[{id:d.id,deposits:dollars(x.balance),uninsured:dollars(x.uninsured),interest:dollars(x.due),
        held:dollars(x.book.programs.reduce((v,p)=>v+(p.held?p.balance:0),0))}]:[];
    })??[]}:{}),
    ...(()=>{const x=state.entityBooks?.services?.desks.findLast(d=>d.pool==='ndfi'&&!d.completed)?.history.at(-1)?.ndfi;
      return x?{ndfi:{funded:dollars(x.balance),unused:dollars(x.unused),pending:dollars(x.pending),estate:dollars(x.estate)}}:{};
    })(),
    ...(()=>{const x=state.entityBooks?.services?.desks.findLast(d=>d.pool==='abl'&&!d.completed)?.history.at(-1)?.abl;
      return x?{abl:{funded:dollars(x.balance),unused:dollars(x.unused),pending:dollars(x.pending),estate:dollars(x.estate)}}:{};
    })(),
    ...(()=>{const x=state.entityBooks?.services?.desks.findLast(d=>d.pool==='warehouse'&&!d.completed)?.history.at(-1)?.warehouse;
      return x?{warehouse:{funded:dollars(x.balance),unused:dollars(x.unused),pending:dollars(x.pending),estate:dollars(x.estate)}}:{};
    })(),
    ...(()=>{const x=state.entityBooks?.services?.desks.findLast(d=>d.pool==='correspondent'&&!d.completed)?.history.at(-1)?.interbank;
      return x?{correspondent:{deposits:dollars(x.dueTo),interest:dollars(x.accrued),withdrawals:dollars(x.payable),estate:dollars(x.estate),unused:dollars(x.unused),pending:dollars(x.pending),shortfall:dollars(x.shortfall)}}:{};
    })(),
    holding: review ? { cashAvailable: dollars(review.capacity), unpaid: dollars(review.input.unpaid),
      consolidatedCet1: dollars(review.capital.cet1), order: review.order, supportSettled: dollars(review.settled) } : null,
    month: failure.month,
    reason: failure.reason,
    monthsOpen: failure.month + 1,
    path,
    equity,
    timeline,
    causes: causes.filter((entry) => entry.amount > 0).sort((a, b) => b.amount - a.amount || FAILURE_CAUSES.indexOf(a.cause) - FAILURE_CAUSES.indexOf(b.cause)),
  };
}
