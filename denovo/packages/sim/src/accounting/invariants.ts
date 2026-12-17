/**
 * Ledger invariants (CLAUDE.md §5.1, §5.2): exact in cents for player entities.
 */
import type { Invariant } from '../core/invariants';
import { isBalanceSheetClass, naturalSign, type ChartOfAccounts } from './coa';
import { entriesBetween, isClosingEntry, OPENING_PERIOD, type Ledger } from './ledger';

export interface NamedLedger {
  /** For messages, e.g. the entity's name. */
  readonly name: string;
  readonly ledger: Ledger;
}

/** Messages for everything wrong with one ledger; empty when it is sound. */
export function checkLedger(chart: ChartOfAccounts, name: string, ledger: Ledger, projection=false): string[] {
  const failures: string[] = [];

  let sum = 0;
  for (const account of chart.leaves) {
    const balance = ledger.balances[account.leaf] as number;
    if (!Number.isSafeInteger(balance)) failures.push(`${name}: account ${account.code} holds ${balance}, not a whole number of cents`);
    sum += balance;
  }
  if (sum !== 0) failures.push(`${name}: debits and credits differ by ${sum} cents`);

  const last = ledger.periods[ledger.periods.length - 1];
  if (!last) return failures;

  // After a close: income accounts are empty and the balance sheet ties.
  let assets = 0;
  let liabilitiesAndEquity = 0;
  for (const account of chart.leaves) {
    const balance = last.closing[account.leaf] as number;
    if (!isBalanceSheetClass(account.class)) {
      if (balance !== 0) failures.push(`${name}: account ${account.code} was not closed in period ${last.period}`);
    } else if (account.class === 'asset') {
      assets += balance;
    } else {
      liabilitiesAndEquity += naturalSign(account.class) * balance;
    }
  }
  if (assets !== liabilitiesAndEquity) {
    failures.push(`${name}: period ${last.period} assets ${assets} differ from liabilities plus equity ${liabilitiesAndEquity} (cents)`);
  }

  // Income rolls into equity: the change in each closing account is what the close put there
  // plus entries posted to it directly.
  if (last.period > OPENING_PERIOD) {
    const previous = ledger.periods[ledger.periods.length - 2];
    if (previous) {
      let directRetained = 0;
      let directAoci = 0;
      // Forecast transport omits the journal. Reconcile its last close
      // from the retained equity schedule. Full saves use actual entries.
      if(projection && !ledger.journal.length) for(const move of last.equityMoves){
        if(move.account===chart.retainedEarnings) directRetained+=move.amount;
        if(move.account===chart.aoci) directAoci+=move.amount;
      }
      for (const entry of entriesBetween(ledger, last.period, last.period)) {
        if (isClosingEntry(entry)) continue;
        for (const line of entry.lines) {
          if (line.account === chart.retainedEarnings) directRetained -= line.amount;
          else if (line.account === chart.aoci) directAoci -= line.amount;
        }
      }
      const change = (leaf: number) => -((last.closing[leaf] as number) - (previous.closing[leaf] as number));
      const retained = change(chart.retainedEarnings);
      if (retained !== last.netIncome + directRetained) {
        failures.push(`${name}: period ${last.period} retained earnings moved ${retained} cents, but net income ${last.netIncome} plus direct entries ${directRetained} is ${last.netIncome + directRetained}`);
      }
      const aoci = change(chart.aoci);
      if (aoci !== last.otherComprehensiveIncome + directAoci) {
        failures.push(`${name}: period ${last.period} accumulated OCI moved ${aoci} cents, but OCI ${last.otherComprehensiveIncome} plus direct entries ${directAoci} is ${last.otherComprehensiveIncome + directAoci}`);
      }
    }
  }
  return failures;
}

/** The ledger invariants over every ledger a state holds. */
export function ledgerInvariants<S>(chart: ChartOfAccounts, ledgersOf: (state: S) => readonly NamedLedger[]): Invariant<S>[] {
  return [
    {
      id: 'ledger.ties-and-rolls-forward',
      check: (state) => ledgersOf(state).flatMap(({ name, ledger }) => checkLedger(chart, name, ledger)),
    },
  ];
}
