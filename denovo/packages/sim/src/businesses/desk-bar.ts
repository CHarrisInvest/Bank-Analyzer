/**
 * Why the desk of a lending line (mortgage banking, servicing, guaranteed lending) takes no order of its own now (Stage 35, E4). The
 * checks are those each desk always made, asked one by one: what is refused is what was, and now it says why (`refusals.ts`).
 */
import type { BusinessCase } from '@denovo/config';

export const NO_DESK = 'The bank has no such business set up.';
/** As the add-ons and the list of businesses say it (`SIGNED` of `desk-terms.ts`, which reads these desks). */
export const DESK_SIGNED = 'An order of its own is signed this month, and it takes one a month. Change its terms next month.';
export const DESK_CLOSING = 'It is to be closed, handed over or started again this month, and takes no order of its own beside that.';
/** A desk whose terms are changed has to be at work. */
export const atWorkBar = (b: BusinessCase): string | null =>
  b.status === 'effective' ? null : b.status === 'runoff' ? 'It is winding down, and its terms change nothing any more.' : b.status === 'suspended' ? 'It is stopped. Its terms can be changed once it is started again.' : 'It is not at work, and takes no order of its own until it is.';
/** One is taken over by a successor only while it winds down. */
export const windingBar = (b: BusinessCase): string | null => (b.status === 'runoff' ? null : 'It is handed over only while it winds down. Close it first.');
