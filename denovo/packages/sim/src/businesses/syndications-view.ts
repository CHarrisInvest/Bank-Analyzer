/**
 * The syndications desk as its own page shows it (12 §3, §4.6; 07 §§10–11, 15; Stage 35, E9): the credits it leads with the bank's
 * piece and what others hold, its limits, why it leads nothing where it does, and the rule for buying parts of other banks' loans
 * with what it proposes and what the player has signed. Every figure is the desk's own record. Reads alone; money in cents.
 */
import type { BusinessCase, PurchaseRule, SyndicationPolicy } from '@denovo/config';
import { decideMaterial } from '../agents/assemble';
import type { Catalog } from '../bank/catalog';
import { lendingLimits } from '../bank/material';
import { STAGE_OF, type LoanStage } from '../game/material-views';
import { ownLoanFunds } from '../game/month/loans';
import { offeredBorrower } from '../game/programs';
import type { GameState } from '../game/state';
import { KEPT_MONTHS } from './service-view';
import { others } from './syndication-book';
import { governingDesk, policyInForce, purchaseProposals, putOffIn, retainedPieces, standstill, SYNDICATION_MOVES, SYNDICATION_SIGNED, syndicationBar, type Desk } from './syndications';

/** A credit it leads. */
export interface LedCredit {
  readonly loan: number;
  readonly borrower: string;
  readonly product: string;
  /** The grade on its file now, those of a loan in trouble after the tiers. */
  readonly grade: number;
  readonly opened: number;
  /** Asked for by the borrower and placed with other banks, as it was made. */
  readonly asked: number;
  readonly placed: number;
  /** Still owed on the bank's piece and on the parts of others. */
  readonly kept: number;
  readonly held: number;
  /** The banks that took a part. */
  readonly banks: number;
  /** The bank's piece as a part of what it may lend one borrower. */
  readonly use: number;
  /** Where the loan stands; `gone` once only what was written off is still being collected. */
  readonly stage: LoanStage | 'gone';
}
export interface SyndicationMonth {
  readonly month: number;
  readonly led: number;
  readonly placed: number;
  readonly fee: number;
  /** Paid out of the fee to banks that found their parts worth less than face. */
  readonly passed: number;
  /** Earned with the bank's own pieces and not at once, where other banks were paid some of the fee. */
  readonly putOff: number;
  readonly partner: number;
  readonly servicing: number;
  readonly remitted: number;
  /** Lost by the banks that hold parts, and taken by them in property. */
  readonly lost: number;
  readonly people: number;
  readonly running: number;
  readonly count: number;
  readonly held: number;
  readonly kept: number;
}
/** A part of another bank's loan on offer, as the rule would have it. */
export interface RulePart {
  readonly offer: number;
  readonly borrower: string;
  readonly grade: number;
  readonly offered: number;
  /** What the rule would buy of it; nothing where `reason` says why. */
  readonly amount: number;
  readonly reason: string;
}
export interface RuleOrder {
  readonly offer: number;
  readonly borrower: string;
  readonly amount: number;
  /** The limit of the rule it lies outside; empty inside all of them. */
  readonly outside: string;
}
export interface BuyingRule {
  /** Whether this desk's rule is the one that governs buying, where the bank has more than one. */
  readonly governs: boolean;
  /** What the player last set, or the house's own; and what is in force under who decides. */
  readonly own: PurchaseRule;
  readonly inForce: PurchaseRule;
  /** Why the rule proposes nothing at all; empty where it proposes. */
  readonly shut: string;
  readonly parts: readonly RulePart[];
  readonly signed: readonly RuleOrder[];
  /** The most of one part, what the parts held come to and the most they may. */
  readonly each: number;
  readonly outstanding: number;
  readonly most: number;
}
export interface SyndicationsView {
  readonly family: 'syndications';
  readonly id: number;
  readonly winding: boolean;
  /** The player's own terms, and those in force under who decides. */
  readonly policy: SyndicationPolicy;
  readonly inForce: SyndicationPolicy;
  readonly panel: string;
  readonly expires: number;
  /** Why it would lead nothing in the coming month as things stand; empty where it may lead. Whoever decides, a bank below well capitalized leads none. */
  readonly standstill: string;
  readonly wellCapitalized: boolean;
  /** Last month: the loans it could lead, and what the other banks would take of one. */
  readonly slots: number;
  readonly room: number;
  /** What the law lets the bank lend one borrower, its own limit, and what it keeps of a loan it leads. */
  readonly legal: number;
  readonly house: number;
  readonly keeps: number;
  readonly credits: readonly LedCredit[];
  readonly rule: BuyingRule;
  /** What the bank could pay for parts of loans now, and how much of them its capital leaves room for; null before its first month. */
  readonly funds: { readonly cash: number; readonly principal: number } | null;
  readonly closed: string | null;
  readonly termsClosed: string | null;
  readonly ruleClosed: string | null;
  readonly months: readonly SyndicationMonth[];
}

/** The buying rule of a desk, what it proposes today and how the player's orders lie beside it. */
export function buyingRule(c: Catalog, s: GameState, d: Desk): BuyingRule {
  const { rule, facts, proposed, judged } = purchaseProposals(c, s, d), offers = new Map(s.programs.participations.offers.map((x) => [x.id, x]));
  const levels = c.config.programs.participations.diligence, named = (r: typeof rule): PurchaseRule => ({ amount: r.amount, grade: r.grade, concentration: r.concentration, diligence: levels[r.diligence]?.id ?? '' });
  const { purchase } = c.config.syndications, house: PurchaseRule = { amount: purchase.amount.standard, grade: purchase.grade.standard, diligence: purchase.diligence.standard, concentration: purchase.concentration.standard };
  const borrowerOf = (id: number) => offeredBorrower(c, offers.get(id)?.borrower ?? '');
  return {
    governs: governingDesk(s)?.id === d.id, own: { ...(d.pending?.rule ?? d.rule ?? house) }, inForce: named(rule), shut: facts.open,
    parts: proposed.map((x): RulePart => ({ offer: x.offer, borrower: borrowerOf(x.offer), grade: x.tier, offered: x.offered, amount: x.amount, reason: x.reason })),
    signed: judged.map((x): RuleOrder => ({ offer: x.offer, borrower: borrowerOf(x.offer), amount: x.amount, outside: x.outside })),
    each: Math.max(0, Math.min(Math.floor(facts.legal * rule.amount), facts.house)), outstanding: facts.outstanding, most: Math.max(0, Math.floor(facts.capital * rule.concentration)),
  };
}
/** What the bank could pay for parts of other banks' loans if the month were played now. */
export const loanFunds = (c: Catalog, s: GameState): SyndicationsView['funds'] => {
  if (!s.decisions) return null;
  const { cash, principal } = ownLoanFunds(c, s, s.decisions);
  return { cash, principal };
};

export function syndicationsDetail(c: Catalog, s: GameState, b: BusinessCase): SyndicationsView | null {
  const d = s.entityBooks?.syndications?.find((x) => x.id === b.id), t = b.terms.syndication, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const last = d.history.at(-1), policy = d.pending?.policy ?? d.policy, inForce = policyInForce(c, s, policy), over = d.completed !== undefined;
  const { legal, house } = lendingLimits(c.config.material, s.bank.capital?.totalCapital ?? 0, decideMaterial(c, s.settings.modes.materialLoans, s.settings));
  const closed = over ? 'It has wound down for good.' : d.pending ? SYNDICATION_SIGNED : b.pending ? SYNDICATION_MOVES : null;
  const pieces = new Map(retainedPieces(c, s, d.id).map((x) => [x.loan, x])), rule = buyingRule(c, s, d);
  return {
    family: 'syndications', id: b.id, winding: d.exit !== undefined || b.status === 'runoff', policy: { ...policy }, inForce, panel: t.panel, expires: d.expires,
    standstill: over ? '' : standstill(c, s, d), wellCapitalized: !!s.bank.capital?.wellCapitalized, slots: last?.slots ?? 0, room: last?.room ?? 0, legal, house, keeps: Math.min(house, Math.floor(legal * inForce.hold)),
    credits: d.book.credits.map((x): LedCredit => {
      const piece = pieces.get(x.loan);
      return {
        loan: x.loan, borrower: x.borrower, product: c.loans[x.product]?.name ?? '', grade: s.bank.loans.material.loans.find((file) => file.id === x.loan)?.rating ?? x.tier, opened: x.opened, asked: x.asked, placed: (x.placements ?? []).reduce((sum, y) => sum + y.placed, x.placed), kept: x.balance, held: others(x, x.balance),
        banks: new Set([x.parts, ...(x.placements ?? []).map((y) => y.parts)].flatMap((parts) => parts.map((part) => part.member))).size, use: piece?.use ?? 0, stage: piece ? (STAGE_OF[piece.stage] ?? 'paying') : 'gone',
      };
    }),
    rule, funds: over ? null : loanFunds(c, s), closed,
    termsClosed: closed ?? (d.exit !== undefined ? 'It is winding down: it leads no new loans, and has no terms left to set.' : null) ?? syndicationBar(c, s, d, { id: d.id, month, policy: d.policy }), ruleClosed: closed ?? syndicationBar(c, s, d, { id: d.id, month, rule: rule.own }),
    months: d.history.slice(-KEPT_MONTHS).map((h): SyndicationMonth => ({
      month: h.month, led: h.opened.length, placed: h.placed, fee: h.fee, passed: h.passed ?? 0, putOff: putOffIn(h), partner: h.partner, servicing: h.skim, remitted: h.remitted, lost: h.loss, people: h.payroll, running: h.cost - h.payroll, count: h.book.credits.length, held: h.stock, kept: h.retained,
    })),
  };
}
