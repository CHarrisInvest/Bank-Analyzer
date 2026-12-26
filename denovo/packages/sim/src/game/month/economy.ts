/** The economy's month: the nation, what strikes its counties, the survey of forecasters, the counties, and what lenders share beyond the economy. */
import { stepCredit } from '../../credit/conditions';
import { stepNational } from '../../macro/national';
import { updateOutlook } from '../../macro/outlook';
import { followPath } from '../../macro/path';
import { marketRatesOf } from '../../macro/rates';
import { stepRegional } from '../../regional/step';
import { syncGuest } from '../premises';
import { recordShocks, rowsOf } from '../../shocks/disasters';
import { failing } from '../../shocks/suppliers';
import { damageOf, shutFor } from '../../shocks/offices';
import { joltOf } from '../../shocks/effects';
import { shocksAlert } from '../../shocks/selectors';
import { CREDIT_AREAS, CREDIT_NATION, DISASTERS, SURVEY, type EngineParts, type MonthSteps, type MonthWork } from './parts';

export function economySteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, regional, shocks } = parts;
  const config = catalog.config.shocks;
  return {
    macro: [
      (state, ctx) => {
        // A frozen economy has nothing to advance: its rates stay as the game was given them.
        work.policyMove = 0;
        work.storms = null;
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
        // What strikes the nation, drawn once in the game alone: a month on a given economy sets aside what the seed holds for it and says so, and a projection only goes on with what has struck.
        const live = ctx.mode === 'stochastic' && shocks && state.regional;
        const monthOfYear = calendar.monthOfYear(ctx.month);
        const strikes = live && shocks.mayStrike(monthOfYear) ? shocks.draw(monthOfYear, ctx.rngFor('disasters', DISASTERS)) : [];
        if (live && !work.driven) work.storms = strikes;
        const record = recordShocks(config, state.shocks, ctx.month, work.storms && shocks ? rowsOf(shocks, work.storms, ctx.month, state.macro) : [], !!work.driven && strikes.length > 0,
          work.storms ? shutFor(config, damageOf(work.storms, state.premises.offices.find((office) => office.main)?.county ?? -1)) : 0);
        if (record) state.shocks = record;
        else delete state.shocks;
        const alert = work.storms && shocksAlert(state, ctx.month);
        if (alert) {
          state.alerts.push(alert);
          // Offices in a county struck hard are shut before the month's markets are sized.
          syncGuest(catalog, state, ctx.month);
        }
        // The counties follow the nation's month. A projection carries no counties (see `along`).
        if (state.regional && regional) stepRegional(regional, catalog.macro, state.regional, state.macro, ctx.mode === 'stochastic' ? ctx.rng('regional') : null, work.storms && joltOf(config, regional.count, record, ctx.month));
        // What lenders share beyond the economy's drivers of default; in a projection it only fades.
        stepCredit(catalog.credit, state.credit, ctx.mode === 'stochastic' && !work.driven ? { nation: ctx.rngFor('credit', CREDIT_NATION), areas: ctx.rngFor('credit', CREDIT_AREAS) } : null, ctx.mode !== 'stochastic');
      },
      // An outside company the bank or a line relies on may fail, each by its own draw, in the game alone: with no economy of its own to run a game has its suppliers all the same.
      (state, ctx) => {
        work.suppliers = [];
        // What a successor has taken over by now is forgotten; without an economy the step above has not run.
        const record = recordShocks(config, state.shocks, ctx.month);
        if (record) state.shocks = record;
        else delete state.shocks;
        if (ctx.mode !== 'stochastic' || !config.suppliers.drawn) return;
        const failed = failing(catalog, state, ctx.month, (entity) => ctx.rngFor('events', entity));
        if (!failed.length) return;
        // A given economy has none, and says so, as it does of the nation's storms.
        if (work.driven) {
          state.shocks = { struck: [], ...state.shocks, spared: [...(state.shocks?.spared ?? []), ctx.month] };
          return;
        }
        work.suppliers = failed;
        state.shocks = { struck: [], ...state.shocks, suppliers: [...(state.shocks?.suppliers ?? []), ...failed] };
        for (const row of failed) state.alerts.push({ kind: 'supplierFailed', severity: 'red', month: ctx.month, policy: row.name, amount: row.cost, ratio: row.until - row.month - 1 });
      },
    ],
  };
}
