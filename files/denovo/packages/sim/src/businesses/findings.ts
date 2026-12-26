/**
 * What stops a business from taking anything on at a lock, by name (Stage 35, corrections of parts A to D). Each line asks its
 * own questions and stops at any of them; here they have names, so that the player is told which one stands. A line that asks
 * a question says so by its name in the list it hands to `found`; nothing else about its rule is here.
 */
export const FINDINGS = {
  /** Its work goes without the review it must have. */
  review: 'Its work goes without review',
  compliance: 'Compliance programs too weak for it',
  /** An incident of the bank's own, a company it relies on that is down, or the head office shut. */
  interrupted: 'Its work is interrupted',
  /** Bills, tax or calls it had not paid at its last close. */
  unpaid: 'Bills unpaid at its last close',
  /** A closing of an issue that failed in its last month. */
  failed: 'A closing failed in its last month',
  /** Money it had promised and did not pay in its last month. */
  missed: 'Money it promised was not paid',
  /** The other side of its swaps, or what its customers owe on them. */
  gap: 'A dealer’s call was not met',
  arrears: 'Customers owe on their swaps',
  expired: 'Its agreement has run out',
} as const;
export type Finding = keyof typeof FINDINGS;
/** The questions that found something. */
export const found = (asked: Partial<Record<Finding, unknown>>): Finding[] => (Object.keys(asked) as Finding[]).filter((name) => asked[name]);
/** Whether every compliance program carries a business. */
export const carried = (strength: ArrayLike<number> & { every(f: (x: number) => boolean): boolean }, least: number): boolean => strength.every((x) => x >= least);
