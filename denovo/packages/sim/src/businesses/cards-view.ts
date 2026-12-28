/**
 * The two card programs and merchant services as their own pages show them (12 §4.2; Stage 35, E2): cards sold for an outside
 * issuer, cards the bank issues and lends on, and the merchants whose card sales it passes on. What each month brought, what
 * is held and owed, the agreement's dates, and what stands against each order. Every figure is the desk's own record. Reads
 * alone; money in cents.
 */
import { endsIn } from './agreement';
import type { BusinessCase, BusinessTerms, IssuePolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { merchantTerms } from './addon-trees';
import { merchantBar } from './merchant';
import { underwriting } from './issuing';
import type { Desk, ServiceClose } from './service';
import { recent, serviceMonth, type ServiceMonth } from './service-view';
import { clientsBusy, handoverBar } from './treasury';
import { cardsReplaced } from './holds';
import { termsByHand } from './who-decides';

const deskOf = (s: GameState, id: number): Desk | undefined => s.entityBooks?.services?.desks.find((d) => d.id === id);

export interface CardMonth extends ServiceMonth {
  /** Customers who use the card. */
  readonly active: number;
  /** Spent on the cards, less what was returned. */
  readonly spend: number;
  readonly applications: number;
  readonly approved: number;
  /** Spent on winning customers, and those it won that would not have come by themselves. */
  readonly winning: number;
  readonly gained: number;
  /** Of an outside issuer's cards: paid for spending, and for each card opened. */
  readonly share: number;
  readonly bounty: number;
  /** Of the bank's own. */
  readonly own: {
    readonly interchange: number;
    readonly yearly: number;
    readonly interest: number;
    readonly rewards: number;
    readonly network: number;
    readonly fraud: number;
    readonly brand: number;
    readonly collection: number;
    readonly written: number;
    readonly recovered: number;
    readonly provision: number;
    readonly balances: number;
    readonly limits: number;
    readonly late: number;
  } | null;
}
export interface CardTier {
  /** From 1, the strongest. */
  readonly tier: number;
  readonly accepted: boolean;
  /** The part of those who ask in this tier that is accepted. */
  readonly approves: number;
  /** The lines its customers have, in all. */
  readonly limit: number;
}
export interface CardsView {
  readonly family: 'cards';
  readonly id: number;
  readonly own: boolean;
  /** Of an outside issuer's cards: the bank has set up cards of its own, and from then on this program wins nobody new. */
  readonly replaced: boolean;
  readonly winding: boolean;
  /** The company that issues the cards, or runs the accounts; and the bank's partner on the card where it has one. */
  readonly company: string;
  readonly brand: string | null;
  readonly expires: number;
  readonly customers: number;
  /** Owed to the bank by the issuer, paid the month after; or what cardholders and the bank itself still owe. */
  readonly outstanding: number;
  readonly handoverClosed: string | null;
  /** Of the bank's own cards: the agreement with the terms in force in it, those the last month ran on, and why they cannot be set. */
  readonly terms: BusinessTerms;
  readonly ran: IssuePolicy | null;
  readonly termsClosed: string | null;
  readonly tiers: readonly CardTier[];
  readonly months: readonly CardMonth[];
}

function cardMonth(d: Desk, h: ServiceClose): CardMonth {
  const a = h.cards, r = h.issuing, books = r?.books ?? [], sum = (f: (b: (typeof books)[number]) => number) => books.reduce((n, b) => n + f(b), 0);
  const winning = a ? a.media + a.disclosure + a.review + a.commission : r ? r.media + r.disclosure + r.direct : 0;
  return {
    ...serviceMonth(d, h, { running: winning + (r ? r.processing + r.network + r.fraud + r.brand + r.collection : 0) }), active: a?.active ?? r?.active ?? 0, spend: a?.qualifying ?? sum((b) => b.qualifying),
    // What the processor keeps of the bank's own cards is told with the companies' part, and rewards apart.
    ...(r ? { partner: r.partner } : {}), applications: a?.applications ?? r?.applications ?? 0, approved: a?.approvals ?? r?.approvals ?? 0, winning, gained: a?.incremental ?? r?.incremental ?? 0, share: a?.share ?? 0, bounty: a?.bounty ?? 0,
    own: r ? {
      interchange: r.interchange, yearly: r.annual, interest: sum((b) => b.interest), rewards: r.rewards, network: r.network, fraud: r.fraud, brand: r.brand, collection: r.collection, written: sum((b) => b.chargedOff), recovered: sum((b) => b.recovered),
      provision: sum((b) => b.provision), balances: sum((b) => b.balance), limits: sum((b) => b.limit), late: sum((b) => b.late),
    } : null,
  };
}

export function cardsDetail(c: Catalog, s: GameState, b: BusinessCase): CardsView | null {
  const d = deskOf(s, b.id), { cards, issuing } = b.terms;
  if (!d || (!cards && !issuing)) return null;
  const last = d.history.at(-1), policy = termsByHand(s, d).issuing ?? d.issuing ?? issuing?.policy, over = d.exit !== undefined || b.status === 'runoff', company = cards?.issuer ?? issuing?.processor ?? '';
  const accepted = policy ? underwriting(c, policy).weights : [];
  return {
    family: 'cards', id: b.id, own: !!issuing, replaced: cardsReplaced(s, b), winding: over, company, brand: issuing?.coBrand ?? null, expires: endsIn(b) ?? 0, customers: last?.stock ?? 0, outstanding: last?.cards?.receivable ?? last?.issuing?.outstanding ?? 0,
    handoverClosed: clientsBusy(s, b, d) ?? handoverBar(s, b, d, company, null),
    terms: issuing && policy ? { ...b.terms, issuing: { ...issuing, policy } } : b.terms, ran: last?.issuing?.policy ?? null, termsClosed: !issuing ? null : over ? 'It is winding down: its terms stay as they are until the last cardholder has gone.' : null,
    tiers: !policy ? [] : c.config.issuing.approve.map((approves, i) => ({ tier: i + 1, accepted: Number(accepted[i]) > 0, approves, limit: (last?.issuing?.books ?? []).reduce((n, book) => n + (book.tiers[i]?.limit ?? 0), 0) })),
    months: recent(d).map((h) => cardMonth(d, h)),
  };
}

export type MerchantModel = 'referral' | 'iso' | 'own';
export interface MerchantMonth extends ServiceMonth {
  readonly active: number;
  /** Card sales, and what of them is left after refunds and the networks' charges: `kept` in all, of which the bank has `residual`. */
  readonly sales: number;
  readonly refunds: number;
  readonly passed: number;
  readonly kept: number;
  readonly residual: number;
  readonly bounty: number;
  readonly fraud: number;
  readonly loss: number;
  readonly recovered: number;
  readonly checks: number;
  /** Merchants' money the bank holds: sales not paid out yet and what is kept back against disputes. */
  readonly held: number;
}
export interface MerchantView {
  readonly family: 'merchant';
  readonly id: number;
  readonly model: MerchantModel;
  readonly winding: boolean;
  readonly processor: string;
  readonly network: string | null;
  readonly expires: number;
  readonly merchants: number;
  /** The bank's part of what is kept of a sale. */
  readonly share: number;
  /** The processor's last statement does not agree: the business is stopped until it is settled on this sum, by the bank's own records. */
  readonly statement: { readonly held: boolean; readonly sum: number };
  readonly reserve: number;
  readonly settlement: number;
  /** What was kept back, by the month it is given back or used. */
  readonly due: readonly { readonly month: number; readonly withheld: number; readonly disputed: number }[];
  readonly settleClosed: string | null;
  readonly handoverClosed: string | null;
  /** The next step of the agreement on the terms the game proposes, and why it cannot be signed; null at the last step. */
  readonly raise: { readonly model: MerchantModel; readonly terms: BusinessTerms } | null;
  readonly months: readonly MerchantMonth[];
}
const NEXT: Readonly<Record<MerchantModel, 'iso' | 'own' | null>> = { referral: 'iso', iso: 'own', own: null };

export function merchantDetail(c: Catalog, s: GameState, b: BusinessCase): MerchantView | null {
  const d = deskOf(s, b.id), t = b.terms.merchant, month = s.meta.monthIndex;
  if (!d || !t) return null;
  const last = d.history.at(-1), x = last?.merchant, over = d.exit !== undefined || b.status === 'runoff', next = NEXT[t.model], raised = next && !over ? merchantTerms(c, s, b.terms.line, next, b) : null;
  const busy = d.merchant ? 'An order for its agreement with the processor is signed this month already. Withdraw that one to give another.' : b.pending ? 'It is to be closed, raised or started again this month, and takes no other order beside that.' : null;
  return {
    family: 'merchant', id: b.id, model: t.model, winding: over, processor: t.processor, network: t.network ?? null, expires: d.merchant?.action === 'renew' ? d.merchant.expires : (x?.carry.expires ?? t.expires), merchants: last?.stock ?? 0, share: b.terms.route.mode === 'partner' ? b.terms.route.bankShare : 1,
    statement: { held: x?.carry.held ?? false, sum: x?.restricted ?? 0 }, reserve: x?.reserve ?? 0, settlement: x?.carry.settlement ?? 0, due: (x?.carry.lots ?? []).map((lot) => ({ month: lot.due, withheld: lot.withheld, disputed: lot.dispute })),
    settleClosed: busy ?? merchantBar(b, d, { action: 'reconcile', held: x?.restricted ?? 0, processor: t.processor, verified: true }, month), handoverClosed: busy ?? merchantBar(b, d, { action: 'transfer', counterparty: 'another', cost: 1 }, month),
    raise: next && raised ? { model: next, terms: raised } : null,
    months: recent(d).map((h): MerchantMonth => {
      const m = h.merchant;
      return {
        ...serviceMonth(d, h, { running: m?.cost ?? 0 }), active: m?.active ?? 0, sales: m?.volume ?? 0, refunds: m?.refunds ?? 0, passed: (m?.interchange ?? 0) + (m?.network ?? 0) + (m?.processor ?? 0), kept: m?.net ?? 0, residual: m?.residual ?? 0, bounty: m?.bounty ?? 0,
        fraud: m?.fraud ?? 0, loss: m?.loss ?? 0, recovered: m?.recovered ?? 0, checks: m?.monitoring ?? 0, held: m?.restricted ?? 0,
      };
    }),
  };
}
