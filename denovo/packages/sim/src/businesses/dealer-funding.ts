import type { BankConfig } from '@denovo/config';
import { dealerCapital } from './dealer';

export interface DealerOpening {
  equity: number;
  liquid: number;
  debit: number;
  claim: number;
}
export interface DealerQuote {
  // Only the dealer's own earnings service the child. Group profit also
  // contains the bank sweep, FTP and signed allocations.
  profit: number;
  standalone: number;
  obligations: number;
  debit: number;
  pending: number;
  claim: number;
}

// A counterfactual capital call is never an order or revenue. After the
// first shortfall only the conditional projection continues. No same-month
// receipts fund a new debit. Existing principal stays tied up until paid.
export function fundedRamp(
  c: BankConfig,
  start: DealerOpening,
  setup: number,
  months: number,
  monthAt: (month: number) => DealerQuote,
) {
  let { equity, liquid, debit, claim } = start;
  let extra = 0,
    earnings = -setup;
  let liquidityMonth: number | null = null,
    capitalMonth: number | null = null,
    first: number | null = null;
  let lastLoss = 0;
  let shortfall: { month: number; liquidity: number; capital: number } | null = null;
  for (let m = 1; m <= months; m++) {
    const step = monthAt(m);
    const draw = Math.max(0, step.debit - debit);
    debit += draw;
    const before = liquid - draw - step.obligations;
    const opening = equity - step.obligations;
    liquid += step.standalone - draw + claim - step.claim;
    equity += step.standalone;
    claim = step.claim;
    const liquidity = Math.max(0, (draw ? c.dealer.minimum : 0) - before, -liquid);
    const capital = Math.max(
      0,
      -dealerCapital(c, Math.min(opening, equity), debit, claim, step.pending).excess,
    );
    // Track the original, unaided path too. Earlier hypothetical
    // funding for liquidity must not mask subsequent capital exhaustion.
    if (Math.min(before - (draw ? c.dealer.minimum : 0), liquid) < extra) liquidityMonth ??= m;
    if (dealerCapital(c, Math.min(opening, equity) - extra, debit, claim, step.pending).excess < 0)
      capitalMonth ??= m;
    const call = Math.max(liquidity, capital);
    if (call) {
      shortfall ??= { month: m, liquidity, capital };
      extra += call;
      liquid += call;
      equity += call;
    }
    earnings += step.profit;
    if (earnings < 0) lastLoss = m;
    else first ??= m;
  }
  const conditionalPayback = lastLoss === months ? null : lastLoss + 1;
  return {
    shortfall,
    liquidityMonth,
    capitalMonth,
    additionalEquity: extra,
    firstRecovery: first,
    conditionalPayback,
    payback: shortfall ? null : conditionalPayback,
  };
}
