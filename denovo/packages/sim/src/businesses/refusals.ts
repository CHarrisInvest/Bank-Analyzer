/**
 * Why an order of a business is refused. A check that refuses one says so where it refuses, with `refused`: the control at
 * fault and its reason, a plain sentence the player can read or a word of the engine's that `ui/businesses.json` puts in
 * words (a bar of `powers`, what the board said, what a settlement reports). A check made of many conditions asks them in
 * the order it always did and names the first that fails (`firstOf`), so that telling the reason changes nothing of what is
 * refused. No reason holds an amount in cents, a business's number or a code of the config.
 */
import type { Catalog } from '../bank/catalog';
import type { ValidationResult } from '../game/decisions';
import type { GameState } from '../game/state';

export const refused = (control: string, reason: string): ValidationResult => ({ ok: false, issues: [{ control, code: 'notAllowed', reason }] });

/** The first check that fails, by its reason, each asked only once those before it have passed; null where none does. */
export function firstOf(checks: Iterable<readonly [fails: () => unknown, reason: string]>): string | null {
  for (const [fails, reason] of checks) if (fails()) return reason;
  return null;
}

export const NOT_FILLED_IN = 'Something in the order is left out or outside its bounds.';
export const ANOTHER_MONTH = 'The order was made out for another month. Make it out again.';
export const NOT_YET_OPEN = 'The bank has not closed its first month. It can do this once it has.';

/** The board's one word for a confidence under which it lets no sum go, however small, where its own word would be of a sum too large. */
export const DOUBT = 'Board confidence allows no payment';
/** Why an order for money is refused, as a screen tells it: under the board's bar of confidence it lets no sum go, and its word for one too large would be untrue. */
export const worded = <Why extends string | null>(c: Catalog, s: GameState, why: Why): Why | typeof DOUBT => (why === 'Risk exceeds mandate' && s.governance.sentiment <= c.config.governance.concern ? DOUBT : why);
