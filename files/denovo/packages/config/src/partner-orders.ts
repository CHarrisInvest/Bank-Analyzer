/**
 * The orders by which the player answers an outside company the bank already deals with (Stage 35, C2): a longer agreement on
 * the same terms, and the answers to a program that asks a sponsor bank to carry it. Each is drawn up without its month, which
 * is stamped as it is signed. The engine tries them and the screen signs them, so both draw them up here.
 */
import type { ServicePolicy } from './service';

/** The orders of the families whose agreement can be made longer, by the key a patch holds them under. */
export const RENEWALS = ['syndications', 'underwriting', 'swaps', 'securitization', 'community', 'merchant'] as const;
export interface AgreementOrder {
  readonly by: (typeof RENEWALS)[number];
  /** The business, by its number, and the company as its agreement names it: nobody else can be put in its place. */
  readonly id: number;
  readonly company: string;
  /** The desk's own terms, which every order of a service desk carries; null for the others. */
  readonly policy: ServicePolicy | null;
}
/** What an agreement of the bank's becomes: the same, to a later month of the game. */
export function renewAgreement({ by, id, company, policy }: AgreementOrder, expires: number) {
  const accepted = true as const, verified = true as const;
  switch (by) {
    case 'syndications': return { syndications: { id, renew: { panel: company, expires, accepted } } };
    case 'underwriting': return { underwriting: { id, renew: { clearing: company, expires, accepted } } };
    case 'swaps': return { swaps: { id, renew: { dealer: company, expires, accepted } } };
    case 'securitization': return { securitization: { id, renew: { trustee: company, expires, accepted } } };
    case 'community': return { community: { id, renew: { source: company, expires, accepted } } };
    case 'merchant':
      if (!policy) throw new Error('A service desk’s order carries its terms');
      return { service: { lines: [{ id, policy, merchant: { action: 'renew' as const, processor: company, expires, verified } }] as const } };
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
const programOrder = <A extends object>({ id, policy }: ProgramOrder, program: A) => ({ service: { lines: [{ id, policy, program }] as const } });
/** A bid states that the bank holds the accounts for their owners, keeps a record of each, and counts what they hold here already: none, until its records say otherwise. */
export const bidFor = (order: ProgramOrder, { fee, share }: ProgramTerms) =>
  programOrder(order, { action: 'bid' as const, id: order.program, reviewed: true as const, fee, share, agency: true, records: true, linked: 0 });
export const renewProgram = (order: ProgramOrder, { fee, share }: ProgramTerms) => programOrder(order, { action: 'renew' as const, id: order.program, reviewed: true as const, fee, share });
export const declineProgram = (order: ProgramOrder) => programOrder(order, { action: 'decline' as const, id: order.program });
