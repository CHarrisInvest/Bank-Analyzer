/** What the screens of customers' swaps say, and the orders they draw up (`ui/families/swaps.json`; Stage 35, E9). Pure, so that each is tested. */
import { bankConfig, companiesLike, companyKey, swapsUi, tiersConfig, type SwapOrder } from '@denovo/config';
import type { MonthAhead, MonthRef, SwapLoan, SwapMonth, SwapPairRow, SwapsView } from '@denovo/sim';
import { why } from '../../../business-words';
import { asPercent, readPercent } from '../../../components/NumberField';
import type { FamilyFigure } from '../FamilyFigures';
import { nameOf } from '../partnership-words';
import { count, rowsOf, short } from './rows';

const words = swapsUi, { figures } = words, { study, execution } = bankConfig.swaps;
export type SwapPolicy = NonNullable<SwapOrder['policy']>;
export const gradeName = (grade: number): string => tiersConfig.commercial.names[grade] ?? `Grade ${String(grade + 1)}`;
/** What may be asked, as parts of a swap's size: no more than the usual fee, since no customer would turn a higher one down. */
export const FEES = { least: study.fees[0], most: study.fees[1] };

type Ticket = NonNullable<SwapOrder['tickets']>[number];
/** A swap may be no larger than its loan as the month closes, and a balance can come out a cent lower by rounding alone: a dollar is left. */
const LEFT = 100;
/** One swap as it is signed: as long as its loan, at no more than any customer pays and a little over the rate of today. */
export const ticketFor = (view: Pick<SwapsView, 'dealer' | 'most'>, loan: SwapLoan, part: number): Ticket => ({
  loan: loan.loan, borrower: loan.borrower, notional: Math.max(1, Math.min(Math.floor(loan.owed * part), loan.owed - LEFT)), months: loan.left, creditLimit: Math.max(1, view.most), approved: true, ecp: true, confirmed: true, isda: true, special: false,
  maxFee: study.fees[2], maxFixed: loan.fixed + words.give, dealer: view.dealer, firm: true,
});
export interface SignDraft { readonly loans?: readonly number[]; readonly part?: string; readonly alone?: boolean }
export function planSwaps(view: Pick<SwapsView, 'id' | 'dealer' | 'most' | 'loans' | 'policy'>, draft: SignDraft) {
  const value = readPercent(draft.part ?? '100', { min: 1, max: 100 }), loans = view.loans.filter((loan) => draft.loans?.includes(loan.loan)), tickets = value === null ? [] : loans.map((loan) => ticketFor(view, loan, value));
  const alone = view.policy.mode !== 'manual' && (draft.alone ?? false), size = tickets.reduce((sum, ticket) => sum + ticket.notional, 0);
  return {
    problem: value === null ? 'Enter a figure from 1% to 100%.' : null, size,
    /** What carrying them out costs, cents. */
    costs: tickets.reduce((sum, ticket) => sum + Math.round(ticket.notional * execution) + bankConfig.swaps.documents, 0), margin: Math.ceil(size * bankConfig.swaps.initial),
    order: tickets.length === 0 ? null : { id: view.id, tickets, ...(alone ? { policy: { ...view.policy, override: true } } : {}) },
  };
}
export interface TermsDraft { readonly mode?: SwapPolicy['mode']; readonly fee?: string; readonly utilization?: string; readonly review?: boolean }
const typed = (value: number, places = 100): string => String(Math.round(value * 100 * places) / places);
export const shownFee = (fee: number): string => asPercent(fee);
export function planTerms(policy: SwapPolicy, draft: TermsDraft): { readonly policy: SwapPolicy; readonly problems: { readonly fee?: string; readonly utilization?: string } } {
  const fee = draft.fee === undefined ? policy.fee : readPercent(draft.fee, { min: FEES.least * 100, max: FEES.most * 100 }), utilization = draft.utilization === undefined ? policy.utilization : readPercent(draft.utilization, { min: 0, max: 100 });
  return {
    policy: { mode: draft.mode ?? policy.mode, fee: fee ?? policy.fee, utilization: utilization ?? policy.utilization, review: draft.review ?? policy.review, override: false },
    problems: { ...(fee === null ? { fee: `Enter a figure from ${asPercent(FEES.least)}% to ${asPercent(FEES.most)}%, the usual fee.` } : {}), ...(utilization === null ? { utilization: 'Enter a figure from 0% to 100%.' } : {}) },
  };
}
/** The dealers who could take a swap over: any but the desk's own, whether the agreement names it or its key. */
export const otherDealers = (own: string) => companiesLike(companyKey(`${words.dealer} 1`)).filter((one) => one.label !== nameOf(own));
/** A dealer for a swap that has lost its own: on the terms of the agreement, with its rate set anew every month. */
export const replacement = (view: Pick<SwapsView, 'id' | 'mandate' | 'expires'>, loan: number, dealer: string, now: MonthRef) => ({ id: view.id, replace: { loan, dealer: { ...view.mandate, dealer, expires: Math.max(view.expires, now.period + 12), accepted: true, approved: true, isda: true, csa: true, reset: 1 as const } } });

type Close = NonNullable<NonNullable<MonthAhead['month']>['swaps']>;
export const swapsAhead = (ahead: MonthAhead | null | undefined): Close | null => (ahead?.why === null ? (ahead.month?.swaps ?? null) : null);
const refusedText = (reason: string): string => words.refused[reason] ?? why(reason);
/** What the month would make of the swap on one loan. */
export function verdictOf(loan: number, ahead: Close): { readonly signed: boolean; readonly says: string } {
  const refused = ahead.refusals.find((one) => one.loan === loan);
  return refused ? { signed: false, says: `It would not be signed. ${refusedText(refused.reason)}` } : { signed: true, says: 'It would be signed' };
}
/** Who would owe whom if the swap ended today. */
export function owedText({ customer, hedge, dealer }: Pick<SwapPairRow, 'customer' | 'hedge' | 'dealer'>): string {
  const side = (value: number, who: string) => (Math.round(value / 100) === 0 ? `${who} and the bank are even` : value > 0 ? `${who} would owe the bank ${short(value)}` : `the bank would owe ${who.replace(/^The/, 'the')} ${short(-value)}`);
  const text = dealer === null ? side(customer, 'The customer') : `${side(customer, 'The customer')}, and ${side(hedge, 'the dealer')}`;
  return `${text.replace(/^./, (first) => first.toUpperCase())}.`;
}
export const heldText = ({ reason }: Pick<SwapsView, 'reason'>): string | null => (reason === '' ? null : refusedText(reason));

/** The most of its room a department head uses. */
export const HEAD = bankConfig.swaps.policy;
/** What is to come back of claims on those that failed: one sum for each of them and month, however many swaps they were on. */
export function claimsOf(claims: SwapsView['claims']): SwapsView['claims'] {
  const sums = new Map<string, SwapsView['claims'][number]>();
  for (const claim of claims) { const key = `${claim.party} ${String(claim.due)}`; sums.set(key, { ...claim, amount: claim.amount + (sums.get(key)?.amount ?? 0) }); }
  return [...sums.values()];
}
/** A customer whose swap the last month turned down, by name. */
export const turnedDownText = ({ borrower, reason }: SwapsView['turnedDown'][number]): string => `Last month the swap for ${borrower} was not signed. ${refusedText(reason)}`;

export const swapIncome = (m: SwapMonth): number => m.fees - m.partner + m.marks + m.settled;
export const swapCosts = (m: SwapMonth): number => m.execution + m.people + m.running;
export function swapRows(months: readonly SwapMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { money, standing } = rowsOf(figures, months);
  return [
    standing('stock', (m) => m.stock, short, `${count(now.count)} ${now.count === 1 ? 'swap' : 'swaps'}.`), money('signed', (m) => m.signed), money('refused', (m) => m.refused), money('fees', (m) => m.fees, now.signed > 0 ? `${typed(now.fees / now.signed)}% of what was signed.` : undefined),
    ...(months.some((m) => m.partner > 0) ? [money('partner', (m) => -m.partner)] : []), money('execution', (m) => -m.execution), money('moves', (m) => m.marks + m.settled), money('losses', (m) => -m.lost, now.recovered > 0 ? `${short(now.recovered)} came back on earlier ones.` : undefined), money('people', (m) => -m.people), money('running', (m) => -m.running),
    money('result', (m) => swapIncome(m) - swapCosts(m), undefined, true), standing('posted', (m) => m.posted, short),
  ];
}
