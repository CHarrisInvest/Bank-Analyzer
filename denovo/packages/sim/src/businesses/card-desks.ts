/**
 * Which card business is the bank's now, where it has had several (12 §§1, 8; before Stage 36, item 123). The desk of one that is over stays
 * in the books and closes its months with nothing in them; the counties, the loan book and the campaigns know one at a time, the last.
 */
import type { BusinessCase } from '@denovo/config';
import type { Desk } from './service';

type Desks = readonly Desk[] | undefined;
/** The card business the bank set up last, another company's cards or its own: the one its customers are sent to. */
export const cardDesk = (desks: Desks): Desk | undefined => desks?.findLast((d) => d.pool === 'cards');
/** The cards of its own that closed a month last: those whose statements are on the bank's loan book. Until new ones close their first, that is the desk before them. */
export const issuingDesk = (desks: Desks): Desk | undefined => desks?.findLast((d) => d.issuing && d.history.length > 0);
/** Whether a program that sells another company's cards wins nobody, since the bank opened cards of its own beside it. One set up once those were over is a new one, and wins its own; one not set up yet waits until they are. */
export function replacedByOwn(desks: Desks, b: Pick<BusinessCase, 'id' | 'terms'>): boolean {
  const own = desks?.find((d) => d.id === b.id);
  return !!b.terms.cards && !!desks?.some((d) => d.issuing && (own ? d.paid >= own.paid : d.completed === undefined));
}
