/**
 * Read model for Bank > Liquidity (run risk) and the Industry screens (08_deposits_funding_liquidity.md
 * §8; 19_ui_ux_spec.md §3): where the bank stands with its depositors and why, what a run could
 * reach, the alarm among depositors everywhere and the emergency facility, and the other banks
 * being run on. Dollars.
 */
import { RUN_STEADYING, RUN_TERMS, type RunTerm } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { playerRunTraits, runChance, runnableDeposits, worstSeverity, type RunTraits } from '../bank/runs';
import type { IndustryModel } from '../industry/model';
import { industryRuns, type IndustryRunsView } from '../industry/selectors';
import { alarm, yearIncome } from './runs';
import type { GameState } from './state';

const CENTS = 100;

export interface RunTermView {
  readonly id: RunTerm;
  /** True for what steadies depositors: it is taken off the score. */
  readonly steadies: boolean;
  /** What the term adds to the score (below zero where it steadies), and the share, 0 to 1, it is the weight of. */
  readonly adds: number;
  readonly measure: number;
  readonly weight: number;
}

export interface RunsView {
  /** The bank's run score at the last month end, and the levels it is read against: unease, where a run may begin, and where one is certain. */
  readonly score: number;
  readonly watch: number;
  readonly threshold: number;
  readonly certain: number;
  readonly standing: 'calm' | 'uneasy' | 'atRisk' | 'running';
  /** The chance that a run begins in the coming month. */
  readonly chance: number;
  readonly terms: readonly RunTermView[];
  /** What depositors can see of the bank today. */
  readonly traits: RunTraits;
  /** What a run could reach: the bank's deposits over the insurance limit that nothing secures, and what the worst run would take of them in its first month. */
  readonly exposed: number;
  readonly worstFirstMonth: number;
  /** The run under way: the months it has lasted, the share of what is uninsured it takes this month, and what it took last month and in all. Null while there is none. */
  readonly run: { readonly months: number; readonly severity: number; readonly rate: number; readonly fledLastMonth: number; readonly fledInRun: number } | null;
  /** The alarm among depositors everywhere, 0 to 1, as it bears on scores; and as it would without the emergency facility. */
  readonly alarm: number;
  readonly alarmUnchecked: number;
  readonly facility: { readonly open: boolean; readonly monthsLeft: number };
  /** The other banks; null in a game without them. */
  readonly otherBanks: IndustryRunsView | null;
}

export function runsView(catalog: Catalog, industry: IndustryModel | null, state: Pick<GameState, 'bank' | 'runs' | 'summaries' | 'industry'>): RunsView {
  const rules = catalog.config.runs;
  const { runs } = state;
  const own = runs.player;
  const { weights } = rules.score;
  const exposed = runnableDeposits(catalog, state.bank.deposits).uninsured;
  return {
    score: own.score,
    watch: rules.score.watch,
    threshold: rules.score.threshold,
    certain: rules.score.certain,
    standing: own.months > 0 ? 'running' : own.score >= rules.score.threshold ? 'atRisk' : own.score >= rules.score.watch ? 'uneasy' : 'calm',
    chance: own.months > 0 ? 0 : runChance(rules, own.score),
    terms: RUN_TERMS.map((id, k) => {
      const adds = own.terms[k] as number;
      const weight = weights[id];
      return { id, steadies: id==='rating' ? adds<=0 : RUN_STEADYING.includes(id), adds, weight, measure: weight > 0 ? Math.abs(adds) / weight : 0 };
    }),
    traits: playerRunTraits(catalog, state.bank, yearIncome(state.summaries)),
    exposed: exposed / CENTS,
    worstFirstMonth: (exposed * worstSeverity(rules)) / CENTS,
    run: own.months > 0 ? { months: own.months, severity: own.severity, rate: own.rate, fledLastMonth: own.fled / CENTS, fledInRun: own.fledInRun / CENTS } : null,
    alarm: alarm(runs),
    alarmUnchecked: runs.panic,
    facility: { open: runs.facilityMonths > 0, monthsLeft: runs.facilityMonths },
    otherBanks: industry && state.industry ? industryRuns(industry, state.industry, undefined, rules.score.watch) : null,
  };
}
