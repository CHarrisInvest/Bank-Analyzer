/** What the screens of loans led, and of parts of loans bought and sold, say, and the orders they draw up (`ui/families/syndications.json`; Stage 35, E9). Pure, so that each is tested. */
import { bankConfig, syndicationsUi, tiersConfig, type PurchaseRule, type SyndicationPolicy } from '@denovo/config';
import type { LedCredit, LoanMarketView, SyndicationMonth, SyndicationsView } from '@denovo/sim';
import { why } from '../../../business-words';
import { asPercent, readPercent } from '../../../components/NumberField';
import type { FamilyFigure } from '../FamilyFigures';
import { count, rowsOf, short } from './rows';

const words = syndicationsUi, { figures, held } = words, { fees, hold } = bankConfig.syndications;
export const gradeName = (grade: number): string => tiersConfig.commercial.names[grade] ?? `Grade ${String(grade + 1)}`;
/** A borrower as a table's row begins: many loans sold together are "many borrowers". */
export const capital = (text: string): string => text.replace(/^./, (first) => first.toUpperCase());
/** A loan's grade on file: of the grades of commercial loans, then those of a loan in trouble. */
export const ratingName = (rating: number): string => tiersConfig.commercial.names[rating] ?? bankConfig.material.rating.criticized[rating - tiersConfig.commercial.names.length] ?? gradeName(rating);
export const LOOKS = bankConfig.programs.participations.diligence;
export const lookName = (id: string): string => LOOKS.find((level) => level.id === id)?.label ?? id;
/** What may be asked, no more than the usual fee since no borrower would turn a higher one down, and the least the house has the bank keep of its limit. */
export const FEES = { least: fees[0], most: fees[1] };
export const LEAST_HOLD = hold.least;

const typed = (value: number): string => String(Math.round(value * 10_000) / 100);
export interface TermsDraft { readonly mode?: SyndicationPolicy['mode']; readonly lead?: boolean; readonly hold?: string; readonly fee?: string }
export function planTerms(policy: SyndicationPolicy, draft: TermsDraft): { readonly policy: SyndicationPolicy; readonly problems: { readonly hold?: string; readonly fee?: string } } {
  const part = draft.hold === undefined ? policy.hold : readPercent(draft.hold, { min: LEAST_HOLD * 100, max: 100 }), fee = draft.fee === undefined ? policy.fee : readPercent(draft.fee, { min: FEES.least * 100, max: FEES.most * 100 });
  return {
    policy: { mode: draft.mode ?? policy.mode, lead: draft.lead ?? policy.lead, hold: part ?? policy.hold, fee: fee ?? policy.fee },
    problems: { ...(part === null ? { hold: `Enter a figure from ${asPercent(LEAST_HOLD)}% to 100%.` } : {}), ...(fee === null ? { fee: `Enter a figure from ${asPercent(FEES.least)}% to ${asPercent(FEES.most)}%, the usual fee.` } : {}) },
  };
}
export interface RuleDraft { readonly amount?: string; readonly grade?: number; readonly diligence?: string; readonly concentration?: string }
export function planRule(rule: PurchaseRule, draft: RuleDraft): { readonly rule: PurchaseRule; readonly problems: { readonly amount?: string; readonly concentration?: string } } {
  const amount = draft.amount === undefined ? rule.amount : readPercent(draft.amount, { min: 1, max: 100 }), concentration = draft.concentration === undefined ? rule.concentration : readPercent(draft.concentration, { min: 0, max: 100 });
  return {
    rule: { amount: amount ?? rule.amount, grade: draft.grade ?? rule.grade, diligence: draft.diligence ?? rule.diligence, concentration: concentration ?? rule.concentration },
    problems: { ...(amount === null ? { amount: 'Enter a figure from 1% to 100%.' } : {}), ...(concentration === null ? { concentration: 'Enter a figure from 0% to 100%.' } : {}) },
  };
}
/** How far a policy lets the rule go, beside each of its limits. */
export const BOUNDS = bankConfig.syndications.purchase;
export const ruleText = (rule: PurchaseRule): string => `Up to ${asPercent(rule.amount)}% of what the law lets the bank lend one borrower, ${gradeName(rule.grade).toLowerCase()} credit or stronger, ${rule.diligence === 'none' ? 'no look first' : `a ${lookName(rule.diligence).toLowerCase()} look first`}, and ${asPercent(rule.concentration)}% of capital in all.`;
export const shownPercent = (value: number): string => asPercent(value);

/** Why the desk would lead nothing in the coming month; nothing where it may. */
export const standstillText = (view: Pick<SyndicationsView, 'standstill'>): string | null => (view.standstill === '' ? null : `It leads no new loans as things stand. ${why(view.standstill)}${view.standstill === 'Capital' ? ` ${words.capital}` : ''}`);
/** The limit of the rule an offer or an order lies outside. Where the rule is stopped altogether, why, and not that the order is outside it. */
export const outsideText = (reason: string): string => (Object.hasOwn(words.outside, reason) ? words.outside[reason as keyof typeof words.outside] : `The rule proposes nothing now. ${why(reason)}`);

const STAGES: Readonly<Record<LedCredit['stage'], string>> = { paying: 'Paying', missed: 'Missed a payment', troubled: '30 days late', days60: '60 days late', days90: '90 days late', liquidation: 'Written down, collateral being sold', gone: 'Repaid or sold. What was written off is still being collected' };
export const stageText = (stage: LedCredit['stage']): string => STAGES[stage];
const percentOf = (value: number) => `${typed(value)}%`;
/** What a projection makes of the loans it leads that are behind: it holds them, and by how much that was off when it was tested. A loan 30 days late goes on to 60 there, and stays. */
export function heldText(credits: readonly Pick<LedCredit, 'borrower' | 'stage'>[]): readonly string[] {
  return credits.flatMap(({ borrower, stage }) => {
    const as = stage === 'troubled' ? 'days60' : stage;
    if (as !== 'missed' && as !== 'days60' && as !== 'days90') return [];
    const off = held[as];
    return [`Projections keep the loan of ${borrower} ${as === 'missed' ? 'at one missed payment' : as === 'days60' ? '60 days late' : '90 days late'} for all of their months. It neither recovers nor is lost there. In a test over 24 months, that left net interest income ${percentOf(off.income)} too low, and loan losses too low by ${percentOf(off.losses)} of the bank’s piece.${as === 'days90' ? ' In the game a loan this late soon moves on. While it stands, late loans may hold back the bank’s lending in the projection.' : ''}`];
  });
}

type Result = LoanMarketView['results'][number];
/** What became of an order in the loan market: how much of it was filled, and why no more. */
export function resultText(row: Pick<Result, 'side' | 'reason' | 'filled'>): string {
  const says: Readonly<Record<string, string>> = words.results[row.side];
  if (row.side === 'buy' && row.filled <= 0 && (row.reason === 'outbid' || row.reason === 'withdrawn')) return words.results.buy.none;
  return `${row.filled > 0 && row.reason !== 'filled' ? 'Filled in part. ' : ''}${says[row.reason] ?? ''}`;
}

export const syndicationIncome = (m: SyndicationMonth): number => m.fee - m.passed - m.partner - m.putOff + m.servicing;
export const syndicationCosts = (m: SyndicationMonth): number => m.people + m.running;
export function syndicationRows(months: readonly SyndicationMonth[]): FamilyFigure[] {
  const now = months.at(-1);
  if (!now) return [];
  const { money, standing } = rowsOf(figures, months), loans = (value: number) => `${count(value)} ${value === 1 ? 'loan' : 'loans'}.`;
  return [
    standing('kept', (m) => m.kept, short, loans(now.count)), standing('held', (m) => m.held, short), money('placed', (m) => m.placed, now.led > 0 ? loans(now.led) : undefined), money('fees', (m) => m.fee, now.placed > 0 ? `${typed(now.fee / now.placed)}% of what was placed.` : undefined),
    ...(months.some((m) => m.passed > 0) ? [money('passed', (m) => -m.passed)] : []),
    ...(months.some((m) => m.partner > 0) ? [money('partner', (m) => -m.partner)] : []),
    ...(months.some((m) => m.putOff > 0) ? [money('putOff', (m) => -m.putOff)] : []), money('servicing', (m) => m.servicing), money('people', (m) => -m.people), money('running', (m) => -m.running), money('result', (m) => syndicationIncome(m) - syndicationCosts(m), undefined, true),
    money('remitted', (m) => m.remitted), money('lost', (m) => m.lost),
  ];
}
