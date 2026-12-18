import { leafOf, type ChartOfAccounts } from '../accounting/coa';
import { periodRecord, type Ledger } from '../accounting/ledger';
import { cents } from '../core/money';

export interface MortgageAccounts {
  cash: string;
  principal: string;
  right: string;
  gain: string;
  commission: string;
  fee: string;
}

/** The isolated fixture has one loan and no tax. Read posted balances, never re-price the sale. */
export function mortgageClose(chart: ChartOfAccounts, ledger: Ledger, accounts: MortgageAccounts, month: number) {
  const { closing, activity, netIncome } = periodRecord(ledger, month);
  const at = (key: keyof MortgageAccounts) => leafOf(chart, accounts[key]);
  return {
    month,
    cash: cents(closing[at('cash')] as number),
    held: cents(closing[at('principal')] as number),
    right: cents(closing[at('right')] as number),
    commission: cents(activity[at('commission')] as number),
    gain: cents(-(activity[at('gain')] as number)),
    netServicing: cents(-(activity[at('fee')] as number)),
    pretax: netIncome,
  };
}
