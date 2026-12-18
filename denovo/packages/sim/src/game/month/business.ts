import type { GameState } from '../state';
import { recheck, step } from '../../businesses/lifecycle';
import { APPLICATION_DRAWS } from '../applications';
import type { EngineParts, MonthSteps } from './parts';

export function businessSteps({ catalog, regional }: EngineParts): MonthSteps {
  const check = (state: GameState) => recheck(catalog, regional, state);
  return {
    lockDecisions: [(state, ctx) => {
      if (!state.businesses.cases.length) return;
      step(catalog, regional, state, ctx.mode === 'stochastic' ? ctx.rngFor('regulation', APPLICATION_DRAWS + 1) : null);
      check(state);
    }],
    regulatoryCalendar: [check],
    reports: [check],
  };
}
