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
    reports: [(s, { month }) => closeValue(catalog, s, month, work.groupBooks, calendar.isYearEnd(month))],
  };
}
