/** The economy's month: the nation, the survey of forecasters, the counties, and what lenders share beyond the economy. */
import { stepCredit } from '../../credit/conditions';
import { stepNational } from '../../macro/national';
import { updateOutlook } from '../../macro/outlook';
import { followPath } from '../../macro/path';
import { marketRatesOf } from '../../macro/rates';
import { stepRegional } from '../../regional/step';
import { CREDIT_AREAS, CREDIT_NATION, SURVEY, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function economySteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, regional } = parts;
  return {
    macro: [
      (state, ctx) => {
        // A frozen economy has nothing to advance: its rates stay as the game was given them.
        work.policyMove = 0;
        if (!state.macro) return;
        const policyBefore = state.rates.fedFunds;
        if (work.driven) {
          followPath(catalog.macro, state.macro, work.driven, ctx.month);
        } else {
          const monthOfYear = calendar.monthOfYear(ctx.month);
          stepNational(catalog.macro, state.macro, { month: ctx.month, monthOfYear, rng: ctx.mode === 'stochastic' ? ctx.rng('macro') : null });
          // The survey is taken on the month just played. A projection runs on a survey already taken.
          if (ctx.mode === 'stochastic') updateOutlook(catalog.macro, state.macro, { month: ctx.month, monthOfYear, year: calendar.year(ctx.month), rng: ctx.rngFor('macro', SURVEY) });
        }
        state.rates = marketRatesOf(catalog.macro, state.macro);
        work.policyMove = state.rates.fedFunds - policyBefore;
        // The counties follow the nation's month. A projection carries no counties (see `along`).
        if (state.regional && regional) stepRegional(regional, catalog.macro, state.regional, state.macro, ctx.mode === 'stochastic' ? ctx.rng('regional') : null);
        // What lenders share beyond the economy's drivers of default; in a projection it only fades.
        stepCredit(catalog.credit, state.credit, ctx.mode === 'stochastic' && !work.driven ? { nation: ctx.rngFor('credit', CREDIT_NATION), areas: ctx.rngFor('credit', CREDIT_AREAS) } : null, ctx.mode !== 'stochastic');
      },
    ],
  };
}
