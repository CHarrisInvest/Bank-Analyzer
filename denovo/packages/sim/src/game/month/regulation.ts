/**
 * The regulatory calendar (03_time_and_turn_loop.md §2, phase 2; 10_capital_and_regulation.md
 * §6.2): the player's first-day letters, exams and reports, and the other banks' exams. At the
 * month's end, whether the bank stood outside a limit the board set, which its examiners read.
 */
import { CAMELS_COMPONENTS } from '@denovo/config';
import { recordBreaches, stepPlayerExams } from '../supervision';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

/** Entities of the regulation stream: the player's examiners, and each other bank's after it. */
const PLAYER_EXAMINERS = 0;
const BANK_EXAMINERS = 1;

export function regulationSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, supervision } = parts;
  void work;
  return {
    regulatoryCalendar: [
      (state, ctx) => {
        const drawn = ctx.mode === 'stochastic';
        const examined = state.supervision.nextExam === ctx.month && drawn;
        const peer = examined && state.industry && supervision ? supervision.peerLosses(state.industry) : 1;
        const month = stepPlayerExams(catalog, state, ctx.month, drawn ? ctx.rngFor('regulation', PLAYER_EXAMINERS) : null, !drawn, peer);
        if (drawn) {
          const { exams } = catalog.config;
          if (month.letter) state.alerts.push({ kind: 'examScheduled', severity: 'amber', month: ctx.month, amount: Math.round((exams.cost.fixed + exams.cost.perAssets * ((state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / 100)) * 100) });
          const rated = month.reported;
          if (rated) state.alerts.push({ kind: 'examReport', severity: rated.composite >= 3 ? 'red' : 'amber', month: ctx.month, ratio: rated.composite, policy: CAMELS_COMPONENTS.map((id) => String(rated[id])).join('') });
        }
        // The other banks: rated from their filings as the game opens, then each examined in its month.
        if (state.industry && supervision) supervision.step(state.industry, ctx.month, drawn ? (bank) => ctx.rngFor('regulation', BANK_EXAMINERS + bank) : null);
      },
    ],
    reports: [(state) => recordBreaches(state)],
  };
}
