/**
 * What keeps a business that is open from taking on anything new, though nothing is wrong with the business itself (12 §1;
 * Stage 35, corrections of part E): the bank's own standing, its owner's, its regulator's, its depositors', and what the
 * player or the department head has set. Each line's lock asks some of these questions and not others, and the table below
 * says which. `business-frame.test.tsx` of the app plays the month under each and holds the table to what the locks then did.
 * A read model for the screens alone: nothing in the month reads it.
 */
import { businessesUi, type BusinessCase } from '@denovo/config';
import type { GameState } from '../game/state';
import { isStressed } from './service';

export const HOLDS = ['dealer', 'ownCards', 'run', 'capital', 'newBank', 'regulator', 'ownerBills', 'ownerRestricted', 'ownerCapital', 'head', 'closed', 'program', 'limit', 'behind', 'draw', 'nobody', 'cleared', 'full'] as const;
export type Hold = (typeof HOLDS)[number];
/** The questions of the bank a lock asks: `owner` is the holding company's standing at its last review. */
type Question = 'run' | 'capital' | 'newBank' | 'regulator' | 'owner';
const LENDS = ['run', 'capital', 'newBank', 'regulator', 'owner'] as const, SERVES = ['run', 'capital', 'newBank', 'owner'] as const;
const ASKED: readonly (readonly [keyof BusinessCase['terms'], readonly Question[]])[] = [
  ['ndfi', LENDS], ['abl', LENDS], ['warehouse', LENDS], ['correspondent', LENDS], ['lease', SERVES], ['servicing', SERVES],
  ['syndication', ['run', 'capital']], ['swap', ['run', 'capital']], ['arranger', ['run', 'capital']],
  ['underwriter', ['run', 'regulator']], ['community', ['run', 'regulator']], ['dataServices', ['regulator']], ['merchant', ['run']],
];

function ownerHolds(s: GameState): Hold[] {
  const review = s.organization.parent?.review;
  if (!review) return [];
  return [
    ...(review.restricted ? [review.input.overdue ? ('ownerBills' as const) : ('ownerRestricted' as const)] : []),
    ...(review.plan.deficient || (!review.size.small && !review.capital.minimumMet) ? ['ownerCapital' as const] : []),
  ];
}

/** Whether the swap dealer its agreement names has failed: it can name no other, so nothing new is ever signed under it, started again or not. */
export function dealerGone(s: GameState, b: BusinessCase): boolean {
  const { swap } = b.terms;
  return !!swap && !!s.entityBooks?.swaps?.find((d) => d.id === b.id)?.history.at(-1)?.tape.failed.includes(swap.dealer);
}
/** Whether the bank has cards of its own, to which its customers are sent: an agent's program then wins nobody (`clearing.ts`). */
export const cardsReplaced = (s: GameState, b: BusinessCase): boolean => !!b.terms.cards && !!s.entityBooks?.services?.desks.some((d) => d.issuing);
/** The holds that stop a lending desk altogether, its renewals with its new lines; under the others it still renews. */
export const STOPS: ReadonlySet<Hold> = new Set<Hold>(['run', 'capital', 'newBank', 'regulator', 'ownerBills', 'ownerRestricted', 'ownerCapital', 'limit', 'behind', 'draw']);
/** What a page says of a hold, wherever it says it: the first panel, and the panel of its family. */
export function holdText(hold: Exclude<Hold, 'nobody' | 'cleared'>): string {
  const { says, mend } = businessesUi.holds[hold];
  return `${says} ${mend}`;
}
/** The first thing that holds it, in words; null where nothing does. */
export function heldBecause(s: GameState, b: BusinessCase, only?: ReadonlySet<Hold>): string | null {
  const first = holdsOf(s, b).find((hold): hold is Exclude<Hold, 'nobody' | 'cleared'> => hold !== 'nobody' && hold !== 'cleared' && (!only || only.has(hold)));
  return first ? holdText(first) : null;
}

/** Everything of the kind that holds it for the coming month, the cause that lies deepest first; nothing for one that is not open. */
export function holdsOf(s: GameState, b: BusinessCase): Hold[] {
  if (b.pending) return [];
  // Two hold it for good. A stopped business is told of the one before it is started again for nothing.
  if (['effective', 'suspended'].includes(b.status) && dealerGone(s, b)) return ['dealer'];
  if (b.status !== 'effective') return [];
  if (cardsReplaced(s, b)) return ['ownCards'];
  const { terms: t } = b, capital = s.bank.capital, desk = s.entityBooks?.services?.desks.find((d) => d.id === b.id), mortgage = s.mortgages?.find((d) => d.id === b.id);
  // A mortgage office by hand goes on whatever the bank's standing; a policy or a head does not.
  const asked = new Set<Question>(t.line === 'sba' ? SERVES : mortgage ? (s.settings.modes.mortgageSales === 'manual' ? [] : ['run', 'capital']) : (ASKED.find(([part]) => t[part])?.[1] ?? []));
  const policy = desk?.policy, led = policy?.mode === 'delegated';
  if (led) for (const one of ['capital', 'regulator'] as const) asked.add(one);
  const found: Hold[] = [
    ...(asked.has('run') && s.runs.player.months > 0 ? ['run' as const] : []),
    ...(asked.has('capital') && capital && !capital.wellCapitalized ? ['capital' as const] : []),
    ...(asked.has('newBank') && capital?.deNovoLeverageShortfall ? ['newBank' as const] : []),
    ...(asked.has('regulator') && s.enforcement.held ? ['regulator' as const] : []),
    ...(asked.has('owner') ? ownerHolds(s) : []),
  ];
  if (policy && policy.growth === 0) found.push('closed');
  else if (led && !found.length && desk && isStressed(s, b, desk.history.at(-1))) found.push('head');
  const last = desk?.history.at(-1);
  if (found.length || !last) return found;
  // Nothing of the bank's holds it: what its own last month lacked, where the desk's record says. With room and nobody asking it is open as it should be, and that alone is told.
  const asks = last.ndfi?.input ?? last.abl?.input ?? last.warehouse?.input;
  if (t.platform && !last.program?.book.programs.some((one) => !one.held && !one.leaving)) return ['program'];
  // A lending desk's lock also asks whether a line fits the bank, and under a rule whether last month's borrowers and draws are in order.
  if (asks) {
    const line = (t.ndfi ?? t.abl ?? t.warehouse)?.limit ?? 0, prior = last.ndfi ?? last.abl ?? last.warehouse, rule = policy?.mode !== 'manual';
    if (line > asks.single) return ['limit'];
    if (rule && prior && (prior.deficiency || prior.charged || ('late' in prior && prior.late && !last.warehouse))) return ['behind'];
    if (rule && (last.warehouse ? last.warehouse.pending : (last.ndfi?.blocked ?? last.abl?.blocked))) return ['draw'];
    if (!asks.eligible && last.staffing && last.funding && last.operational) return ['cleared'];
  }
  if (asks?.eligible && last.room > 0 && asks.flow <= 0) return ['nobody'];
  // Lines are signed whole: a part of one is no room.
  const left = last.limit * last.policy.utilization - last.stock - last.queue;
  if (last.staffing && last.funding && (asks ? Math.floor(left + 1e-9) : left) <= 0) return ['full'];
  return found;
}
