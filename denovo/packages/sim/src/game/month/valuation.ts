import { trimJournal } from '../../accounting/ledger';
import { capture } from '../../businesses/profit';
import { closingMatch } from '../../businesses/transfer';
import { filings } from '../../corporate/comparables';
import { closeValue } from '../../corporate/valuation';
import { monthIndex } from '../../core/ids';
import type { EngineParts, MonthSteps, MonthWork } from './parts';

export function valuationSteps({ catalog, calendar, industry }: EngineParts, work: MonthWork): MonthSteps {
  return {
    lockDecisions: [
      (s, { month }) => {
        if (!industry || !s.industry || !month || !calendar.isQuarterEnd(monthIndex(month - 1))) return;
        const file = filings(industry, s, month - 1, catalog.config.valuation);
        if (file) s.valuation.reports.push(file);
      },
    ],
    reports: [
      (s, { month, mode }) => {
        // Price each loan cohort once. All views observe the same terms,
        // prepayments and closing balances before journal retention runs.
        const live = mode === 'stochastic';
        const match = live || work.profitReport ? closingMatch(catalog, s) : null;
        closeValue(catalog, s, month, work.groupBooks, calendar.isYearEnd(month), match?.observeLoan);
        if (match) {
          const close = capture(catalog, s, month, match, live);
          work.profitReport?.(close);
        }
        trimJournal(s.bank.ledger, month + 1 - (live ? catalog.config.player.journalMonths : 0));
      },
    ],
  };
}
