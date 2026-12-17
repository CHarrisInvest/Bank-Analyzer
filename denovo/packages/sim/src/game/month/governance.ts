import { periodRecord } from '../../accounting/ledger';
import { incomeTotals } from '../../accounting/selectors';
import { MONTHS_PER_YEAR } from '../../core/time';
import { roundHalfAway } from '../../core/money';
import { releaseBenefit } from '../reporting';
import { approve, assess, breaches, cushion, escalation, evaluate, peers } from '../../governance/performance';
import { emptyPeriod } from '../../governance/model';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

/** The package uses the completed legal and group closes, after the failure
 * decision. Projections evaluate their own plans but never dismiss the CEO. */
export function governanceSteps({ catalog, calendar, industry }: EngineParts, work: MonthWork): MonthSteps {
  return {
    lockDecisions: [
      (state, { month }) => {
        if (month > 0)
          for (const m of state.governance.minutes) {
            if (m.month === month && m.accepted && !m.withdrawn && (m.proposal.common || ['disclosure', 'engagement'].includes(m.proposal.kind) || ['appetite', 'budget', 'dividendPolicy'].includes(m.proposal.kind)))
              state.changes.push({
                month,
                mode: 'manual',
                area: 'corporate',
                kind: 'action',
                control: 'board.' + m.proposal.kind,
                to: m.proposal.terms,
                unit: 'text',
              });
          }
        if (month === 0) approve(catalog, state, -1, MONTHS_PER_YEAR - calendar.monthOfYear(month) + 1);
      },
    ],
    reports: [
      (state, { month, mode }) => {
        const g = state.governance,
          r = catalog.config.governance;
        const last = state.summaries.at(-1);
        if (!last) throw Error('Missing bank close');
        function notify(message: string, red = false) {
          g.events.push({ month, message });
          state.alerts.push({ kind: 'organization', month, policy: message, severity: red ? 'red' : 'amber' });
        }
        const capital = cushion(catalog, state);
        const near = capital.regulatory <= r.near;
        if (near && !g.near) notify('Board warning: capital approaching or below regulatory requirements.', capital.regulatory < 0);
        g.near = near;
        const p = g.period;
        const outside = breaches(catalog, state);
        for (const key of outside)
          if (!p.breaches.includes(key)) {
            p.breaches.push(key);
            if (key === 'credit' || key === 'concentration') notify('Board limit exceeded: ' + key);
          }
        const books = work.groupBooks?.consolidated;
        const net = books?.netIncome ?? last.netIncome;
        const gains = incomeTotals(catalog.chart, periodRecord(state.bank.ledger, month).activity).securitiesGains;
        p.income += net;
        p.recurring += net - releaseBenefit(g.reserved, state.bank.tax) - roundHalfAway(Math.max(0, gains) * (1 - last.taxRate));
        g.reserved = state.bank.tax.valuationAllowanceInPlace;
        p.expenses += books?.noninterestExpense ?? last.noninterestExpense;
        p.surprises ||= state.alerts.some((a) =>
          ['operationalIncident', 'largeLoanChargedOff', 'depositRun', 'civilMoneyPenalty'].includes(a.kind),
        );
        if (!calendar.isQuarterEnd(month)) return;
        g.peer = peers(industry, state, last.totalAssets);
        // Private return follows the common register. New preferred proceeds
        // belong to the senior holders even in the quarter they settle.
        const preferred = state.bank.finance.issues.reduce((total, i) =>
          total + (i.terms.kind === 'preferred' ? i.par - i.adjustment : 0), 0);
        const q = assess(catalog, state, month, (books?.equity ?? last.equity) - preferred, capital);
        g.quarters.push(q);
        g.sentiment = q.sentiment;
        g.period = emptyPeriod();
        const levels = escalation(catalog, g.quarters, q.action === 'consent', q.largeLoss);
        q.review = levels.review;
        const previous = g.quarters.at(-2);
        if (levels.concern && q.prior >= r.concern) notify('Board concern letter. Provide a corrective plan.');
        if (levels.review && !previous?.review) notify('Board opened a formal performance review.', true);
        if (!levels.review && previous?.review) notify('Board closed the performance review.');
        if (levels.remove && state.status === 'active') {
          notify(
            'Board voted to remove the CEO. ' +
              (q.largeLoss && q.action === 'consent' ? 'Consent order and material losses.' : 'Sustained loss of confidence.'),
            true,
          );
          if (mode === 'stochastic') {
            state.status = 'removed';
            g.removed = month;
          }
        }
        if (calendar.isYearEnd(month)) {
          evaluate(catalog, state, month);
          approve(catalog, state, month, MONTHS_PER_YEAR);
        }
      },
    ],
  };
}
