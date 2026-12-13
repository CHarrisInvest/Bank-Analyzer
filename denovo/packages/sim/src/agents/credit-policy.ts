/**
 * The policies of credit administration, the loans kept one by one, mortgage sales and the
 * allowance's forecast (26_automation_and_delegation.md §2). Each is a rule a player can read:
 * what it turns on is a figure of last month's bank, and what it does is a setting the player
 * could have made by hand.
 */
import type { PoliciesConfig } from '@denovo/config';
import type { MaterialRule } from '../bank/catalog';
import type { LoanAction, MaterialLoan } from '../bank/material';
import { LATE } from '../kernels/loan-grid';
import type { Band } from './funding-rule';

/** Why the mortgages a bank could sell are all being made to be sold: nothing, those it holds are over its cap, or its loans have outgrown its funding. */
export const MORTGAGE_TRIGGER = { none: 0, overCap: 1, fundingShort: 2 } as const;

/** The rule for selling mortgages: hold no more than `holdCap` of assets in those that could be sold, and (where it says so) sell while loans have outgrown funding. */
export interface MortgageRule {
  readonly holdCap: number;
  readonly sellWhenFundingShort: boolean;
}

export function mortgageTrigger(rule: MortgageRule, held: number, ratio: number | null, band: Band): number {
  if (held > rule.holdCap) return MORTGAGE_TRIGGER.overCap;
  if (rule.sellWhenFundingShort && ratio !== null && ratio > band.high) return MORTGAGE_TRIGGER.fundingShort;
  return MORTGAGE_TRIGGER.none;
}

const POINT = 0.01;

/** What a rule for the allowance adds to the model's figure while `delinquency` of the bank's loans is 30 days late or more. */
export function allowanceOverlay(config: PoliciesConfig['allowance'], rule: PoliciesConfig['allowance']['rules'][number], delinquency: number): number {
  const wanted = Math.min(rule.mostOverlay, Math.max(0, (rule.overlayPerDelinquencyPoint * (delinquency - config.delinquencyReference)) / POINT));
  return Math.round(wanted / config.overlayStep) * config.overlayStep;
}

/** What of a loan kept one by one a rule reads. */
export type RuledLoan = Pick<MaterialLoan, 'id' | 'rating' | 'watch' | 'secured' | 'exit' | 'stage' | 'lead' | 'balance'>;

/**
 * What a rule does about the loans kept one by one this month (07 §10): a loan whose file
 * carries a grade at or past the rule's is put on the watch list, asked for more collateral,
 * or marked not to be renewed, once each. A part of another bank's loan can only be watched:
 * the bank that made it deals with the borrower. Loans the player has queued something for are
 * left to the player.
 */
export function materialRuleActions(rule: MaterialRule, loans: readonly RuledLoan[], queued: readonly LoanAction[]): LoanAction[] {
  const own = new Set(queued.map((action) => action.loan));
  const out: LoanAction[] = [];
  const reached = (at: number, loan: RuledLoan) => at >= 0 && loan.rating >= at;
  for (const loan of loans) {
    if (own.has(loan.id) || !(loan.balance > 0)) continue;
    if (reached(rule.watchAt, loan) && !loan.watch) out.push({ loan: loan.id, action: 'watch' });
    if (loan.lead !== '') continue;
    if (reached(rule.secureAt, loan) && !loan.secured && loan.stage !== LATE.liquidation) out.push({ loan: loan.id, action: 'secure' });
    if (reached(rule.exitAt, loan) && !loan.exit) out.push({ loan: loan.id, action: 'exitAtMaturity' });
  }
  return out;
}
