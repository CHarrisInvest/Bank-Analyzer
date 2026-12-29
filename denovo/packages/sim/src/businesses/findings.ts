/**
 * What stops a business from taking anything on at a lock, by name (Stage 35, corrections of parts A to D). Each line asks its
 * own questions and stops at any of them; here they have names, so that the player is told which one stands. A line that asks
 * a question says so by its name in the list it hands to `found`; nothing else about its rule is here.
 */
export const FINDINGS = {
  /** Its work goes without the review it must have. */
  review: 'Its work goes without the review it must have.',
  compliance: 'The bank’s compliance programs are too weak for it.',
  /** An incident of the bank's own, a company it relies on that is down, or the head office shut. */
  interrupted: 'A company it relies on is down, or an incident at the bank interrupted its work.',
  /** Bills, tax or calls it had not paid at its last close. */
  unpaid: 'It has not paid all that it owes.',
  /** A closing of an issue that failed in its last month. */
  failed: 'A closing of an issue failed in its last month for want of cash.',
  /** Money it had promised and did not pay in its last month. */
  missed: 'It did not pay all the money it had promised.',
  /** The cash its swap dealer asked it to keep there, and what it owes on its swaps and could not pay. */
  gap: 'It did not meet its swap dealer’s call for cash.',
  arrears: 'It owes on its swaps what it could not pay.',
  expired: 'Its agreement has run out.',
} as const;
export type Finding = keyof typeof FINDINGS;
/** The questions that found something. */
export const found = (asked: Partial<Record<Finding, unknown>>): Finding[] => (Object.keys(asked) as Finding[]).filter((name) => asked[name]);
/** Whether every compliance program is strong enough for a business. */
export const upheld = (strength: ArrayLike<number> & { every(f: (x: number) => boolean): boolean }, least: number): boolean => strength.every((x) => x >= least);
