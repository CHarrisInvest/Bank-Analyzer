import { closeEntities } from '../../businesses/books';
import { settleEntities } from '../../businesses/settle';
import type { GameState } from '../state';
import { recheck, step } from '../../businesses/lifecycle';
import { APPLICATION_DRAWS } from '../applications';
import type { EngineParts, MonthSteps } from './parts';

export function businessSteps({ catalog, regional, calendar }: EngineParts): MonthSteps {
  const check = (state: GameState) => recheck(catalog, regional, state);
  return {
    lockDecisions: [(state, ctx) => {
      if (!state.businesses.cases.length) return;
      step(catalog, regional, state, ctx.mode === 'stochastic' ? ctx.rngFor('regulation', APPLICATION_DRAWS + 1) : null);
      check(state);
    }],
    corporate: [(s,ctx) => settleEntities(catalog,regional,s,ctx)],
    tax: [(s,ctx) => closeEntities(catalog,s,calendar,ctx.month)],
    regulatoryCalendar: [check],
    reports: [check],
  };
}
