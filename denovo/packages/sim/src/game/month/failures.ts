/**
 * Failure and resolution of the other banks (10_capital_and_regulation.md §10; 14 §5; 16 §7), in
 * the month's mergers and acquisitions phase, once every bank's month is done: the banks the rules
 * close are closed and resolved the least costly way, the fund takes the losses, the systemic risk
 * exception may be invoked, and the special assessment that recovers what it cost is levied. A
 * replay of the banks' past closes none unless it asks to (`playAlong`'s `failures`: the severe
 * recession does, the backtests of the years since 2022 do not), and keeps no fund.
 */
import { assumeSyndications } from '../../businesses/syndications';
import { instId } from '../../core/ids';
import { playerUninsured } from '../assessments';
import { MONTHS_PER_QUARTER } from '../../core/time';
import { SPECIAL_AT } from '../../industry/state';
import type { Alert } from '../state';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

const CENTS = 100;
const MONTHS_PER_YEAR = 12;
/** The events stream's draw for whether the systemic risk exception is invoked (the emergency facility's is 0). */
export const SYSTEMIC_EXCEPTION = 1;

export function failureSteps(parts: EngineParts, work: MonthWork): MonthSteps {
  const { catalog, calendar, industryResolution, markets } = parts;
  return {
    mna: [
      (state, ctx) => {
        if (!state.industry || !industryResolution) return;
        if (work.driven && !work.drivenFailures) return;
        // Bids and the exception are drawn in the game; a replay takes each at what is likely.
        const drawn = ctx.mode === 'stochastic' && !work.driven;
        const result = industryResolution.step(state.industry, state.markets, {
          month: ctx.month,
          rng: drawn ? (bank) => ctx.rngFor('mna', bank) : null,
          alarm: state.runs.panic,
          exceptionMonths: state.runs.exceptionMonths,
          exceptionDraw: drawn ? ctx.rngFor('events', SYSTEMIC_EXCEPTION) : null,
          fund: work.driven === null,
          quarterEnd: calendar.isQuarterEnd(ctx.month),
          playerUninsured: playerUninsured(catalog, state),
        });
        // A title the failures left with no bank and no player is the
        // receiver's: where its borrowers are is kept no longer.
        if (result.closed.length > 0 && state.participantPairs) {
          const serviced = new Set(state.industry.matched?.rights.map((right) => right.loan.id));
          const pairs = state.participantPairs.filter((pair) => serviced.has(pair.id));
          if (pairs.length > 0) state.participantPairs = pairs;
          else delete state.participantPairs;
        }
        assumeSyndications(state, result.closed.map((entry) => ({ from: instId(entry.bank), to: entry.kind === 'wholeBank' ? instId(entry.buyer) : 'outside' })));
        // The IDI already closed. A receiver keeps subordinated claims
        // even in a whole-bank transfer. Record the news now so private
        // forecasts also write it off at the next open corporate slot.
        for(const h of state.bank.finance.holdings) if(result.closed.some(e=>e.bank===h.issuer)) {
          h.failed=true;
          state.alerts.push({kind:'organization',severity:'red',month:ctx.month,policy:h.name+' closed. Subordinated debt is in receivership.'});
        }
        state.runs.exceptionMonths = result.exceptionMonths;
        const special = catalog.config.resolution.special;
        const base = state.industry.special[SPECIAL_AT.playerBase] as number;
        if (result.levied !== null && base > 0) {
          state.insurance.specialMonthly = Math.round((result.levied * base * CENTS) / MONTHS_PER_YEAR);
          state.insurance.specialMonths = special.quarters * MONTHS_PER_QUARTER;
        }
        if (ctx.mode !== 'stochastic') return;
        const alert = (a: Omit<Alert, 'month'>) => state.alerts.push({ ...a, month: ctx.month });
        if (result.closed.length > 0) {
          // Those that had offices in the bank's own counties are told apart.
          const own = new Set(state.franchise?.counties ?? []);
          const nearby = markets && own.size > 0 ? result.closed.filter((entry) => {
            for (let at = markets.bankPairStart[entry.bank] as number; at < (markets.bankPairStart[entry.bank + 1] as number); at++) if (own.has(markets.pairCounty[markets.bankPairs[at] as number] as number)) return true;
            return false;
          }).length : 0;
          const kinds = [...new Set(result.closed.map((entry) => entry.kind))];
          alert({ kind: 'banksClosed', severity: 'amber', ratio: result.closed.length, amount: Math.round(result.closed.reduce((total, entry) => total + entry.assets, 0) * CENTS), assumed: nearby, policy: kinds.join(',') });
        }
        if (result.invoked) alert({ kind: 'systemicRiskException', severity: 'amber', ratio: catalog.config.resolution.systemic.months });
        if (result.levied !== null && base > 0) alert({ kind: 'specialAssessment', severity: 'amber', ratio: result.levied, amount: state.insurance.specialMonthly * MONTHS_PER_YEAR });
      },
    ],
  };
}
