/**
 * The orders by which the player answers an outside company the bank already deals with (Stage 35, C2): a longer agreement on
 * the same terms, and the answers to a program that asks a sponsor bank to carry it. Each is drawn up without its month, which
 * is stamped as it is signed. The engine tries them and the screen signs them, so both draw them up here.
 */
import type { ServiceEdits, ServicePolicy } from './service';

/** The orders of the families whose agreement can be made longer, by the key a patch holds them under. */
export const RENEWALS = ['syndications', 'underwriting', 'swaps', 'securitization', 'community', 'merchant', 'business'] as const;
type Family = (typeof RENEWALS)[number];
interface Named<By extends Family, Company> {
  readonly by: By;
  /** The business, by its number, and the company as its agreement names it: nobody else can be put in its place. */
  readonly id: number;
  readonly company: Company;
  /** The desk's own terms, which every order of a service desk carries; null for the others. */
  readonly policy: ServicePolicy | null;
}
/** A card program, a trust department or a wealth business makes its agreement longer itself, whether or not an outside company is part of it. */
export type AgreementOrder = Named<Exclude<Family, 'business'>, string> | Named<'business', string | null>;
type Line = ServiceEdits['lines'][number];
/** An order for one service desk, which carries the desk's terms as they stand. */
const forDesk = (id: number, policy: ServicePolicy, order: Omit<Line, 'id' | 'policy'>): { service: Omit<ServiceEdits, 'month'> } => ({ service: { lines: [{ id, policy, ...order }] } });

/** What an agreement of the bank's becomes: the same, to a later month of the game. */
export function renewAgreement(order: AgreementOrder, expires: number) {
  const accepted = true as const, verified = true as const;
  if (order.by === 'business') return { business: { action: 'extend' as const, id: order.id, company: order.company, expires, accepted } };
  const { by, id, company, policy } = order;
  switch (by) {
    case 'syndications': return { syndications: { id, renew: { panel: company, expires, accepted } } };
    case 'underwriting': return { underwriting: { id, renew: { clearing: company, expires, accepted } } };
    case 'swaps': return { swaps: { id, renew: { dealer: company, expires, accepted } } };
    case 'securitization': return { securitization: { id, renew: { trustee: company, expires, accepted } } };
    case 'community': return { community: { id, renew: { source: company, expires, accepted } } };
    case 'merchant':
      if (!policy) throw new Error('A service desk’s order carries its terms');
      return forDesk(id, policy, { merchant: { action: 'renew', processor: company, expires, verified } });
  }
}

/** A program the bank carries, or one that asks to be carried: its desk, its number there, and the desk's own terms. */
export interface ProgramOrder {
  readonly id: number;
  readonly program: number;
  readonly policy: ServicePolicy;
}
/** The fee for each active account a month, cents, and the partner's part of it. */
export interface ProgramTerms {
  readonly fee: number;
  readonly share: number;
}
const programOrder = ({ id, policy }: ProgramOrder, program: NonNullable<Line['program']>) => forDesk(id, policy, { program });
/** A bid states that the bank holds the accounts for their owners, keeps a record of each, and counts what they hold here already: none, until its records say otherwise. */
export const bidFor = (order: ProgramOrder, { fee, share }: ProgramTerms) =>
  programOrder(order, { action: 'bid', id: order.program, reviewed: true, fee, share, agency: true, records: true, linked: 0 });
export const renewProgram = (order: ProgramOrder, { fee, share }: ProgramTerms) => programOrder(order, { action: 'renew', id: order.program, reviewed: true, fee, share });
export const declineProgram = (order: ProgramOrder) => programOrder(order, { action: 'decline', id: order.program });
