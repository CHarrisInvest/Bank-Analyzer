/**
 * The agreement of a card program, a trust department or a wealth business, and how it is made longer (piece 1 before Stage 36).
 * The signed terms are what the board approved, and stay as they were: a longer agreement is a dated entry of the business's own
 * (`renewals`), as an agency's new license is. The end is asked here and nowhere else, so that the lock, the close, the views, a
 * forecast and the check of a save read one date. A renewal counts from the month it is signed for.
 */
import { partnershipsUi, type BusinessCase, type BusinessCommand } from '@denovo/config';
import type { GameState } from '../game/state';
import { downFor } from '../shocks/interrupted';

type Extension = Extract<BusinessCommand, { action: 'extend' }>;
type Held = Pick<BusinessCase, 'terms' | 'renewals'>;

/** The part of the terms that holds the agreement; a business has one at the most. */
const signedOf = ({ cards, issuing, trust, wealth }: BusinessCase['terms']) => cards ?? issuing ?? trust ?? wealth;
/** The month of the game its agreement ends in, by what was signed up to a month; nothing for a line that has none of this kind. */
export function endsIn(b: Held, month = Infinity): number | undefined {
  return b.renewals?.findLast((one) => one.month <= month)?.expires ?? signedOf(b.terms)?.expires;
}
/** The agreement as it stood in a month: the signed terms, with the end they had then. */
export const asOf = <T extends { readonly expires: number }>(terms: T, b: Held, month?: number): T => {
  const expires = endsIn(b, month);
  return expires === undefined || expires === terms.expires ? terms : { ...terms, expires };
};
/** The outside company it is with; null where the bank or the group works on its own. */
export const agreedWith = ({ terms: { cards, issuing, wealth, route } }: Pick<BusinessCase, 'terms'>): string | null =>
  cards?.issuer ?? issuing?.processor ?? wealth?.dealer?.clearing ?? (route.mode === 'partner' ? route.counterparty : null);
/** The month a renewal signed for the month to be played makes it run to; null where none is. */
export const extendedNow = (b: Pick<BusinessCase, 'renewals'>, month: number): number | null => {
  const last = b.renewals?.at(-1);
  return last?.month === month ? last.expires : null;
};

/**
 * A renewal given for a month counts from its lock, and no order that ends the business or starts it again stands beside it,
 * whichever was signed first and however long the agreement had left. Asked by the submission (and so by the screens, which
 * try each order on a copy), by the lock and by the check of a save.
 */
export const renewedBeside = (b: Pick<BusinessCase, 'renewals' | 'pending'>, month: number): boolean => !!b.pending && extendedNow(b, month) !== null;
/** Why this order is not taken beside the month's renewal; null where there is none. A price asked for the business ends nothing. */
export const besideRenewal = (b: Pick<BusinessCase, 'renewals'>, pending: NonNullable<BusinessCase['pending']>, month: number): string | null =>
  !renewedBeside({ ...b, pending }, month) ? null : pending === 'restart' ? 'Its agreement is renewed as the month is played. Start it the month after.' : 'Its agreement is being renewed this month. Close it or hand it over another month.';

const CLOSED = 'It is winding down, and its agreement is not made longer.';
/** Why its agreement cannot be made longer by this order; null where it can. `leaves`: whether the outside company would then leave as the month is played. */
export function extensionBar(s: GameState, b: BusinessCase, o: Extension, leaves: (b: BusinessCase) => boolean): string | null {
  const { month } = o, desk = s.entityBooks?.services?.desks.find((d) => d.id === b.id), company = agreedWith(b), ends = endsIn(b), { longest } = partnershipsUi;
  if (ends === undefined) return 'Its agreement is not one that is made longer by this order.';
  if (b.status === 'runoff' || desk?.exit !== undefined) return CLOSED;
  if (!desk || !['effective', 'suspended'].includes(b.status)) return 'The bank has no such business set up.';
  if (extendedNow(b, month) !== null) return 'Its renewal is signed for this month already. Withdraw that one to give another.';
  if (renewedBeside(extended(b, o), month)) return 'It is to be closed, handed over or started again this month, and takes no other order beside that.';
  if (!desk.history.length) return 'It can be renewed once the business has closed its first month.';
  if (o.company !== company) return 'The agreement is renewed with the company that signed it, and with no other.';
  if (company !== null && downFor(s, b.id).includes(company)) return 'The company is down, and signs nothing. It can be renewed once another has taken the agreement over.';
  if (o.expires <= Math.max(month, ends)) return 'The agreement has to run longer than it does now.';
  if (o.expires > month + longest) return `An agreement runs ${String(longest)} months from now at the most.`;
  return leaves(extended(b, o)) ? 'The outside company leaves it this month.' : null;
}
/** The business with the renewal in its place: before a price asked for it, which is written anew each time. */
export function extended(b: BusinessCase, { month, expires }: Extension): BusinessCase {
  const { offer, ...rest } = b;
  return { ...rest, renewals: [...(b.renewals ?? []), { month, expires }], ...(offer ? { offer } : {}) };
}
/** Whether the renewals a save holds are ones the game could have signed and told of. `next`: the month to be played. */
export function invalidRenewals(s: GameState, b: BusinessCase, next: number, packet: boolean): boolean {
  if (!b.renewals) return false;
  const desk = s.entityBooks?.services?.desks.find((d) => d.id === b.id);
  let ends = signedOf(b.terms)?.expires, last = desk ? desk.paid + 1 : Infinity;
  for (const { month, expires } of b.renewals) {
    if (ends === undefined || month <= last || month > next || expires <= Math.max(month, ends) || expires > month + partnershipsUi.longest || month >= (desk?.exit ?? Infinity) ||
      (month === next ? !['effective', 'suspended'].includes(b.status) || renewedBeside(b, next)
        : !packet && !s.businesses.events.some((e) => e.id === b.id && e.month === month && e.message === told(b, expires)))) return true;
    last = month;
    ends = expires;
  }
  return false;
}
/** What the log says of it as its month is played. */
export const told = ({ id, terms }: Pick<BusinessCase, 'id' | 'terms'>, expires: number): string => `${terms.line} #${String(id)} agreement renewed to month ${String(expires)}`;
