/**
 * Why a desk that lends signed nothing new in its last month, by the condition of its lock (`lockNdfi`, `lockAbl`, `lockWarehouse`,
 * `equipment.ts`) that fails, asked in their order (Stage 35, E). A page tells it; nothing in the month reads it.
 */
import type { BusinessCase } from '@denovo/config';
import type { GameState } from '../game/state';
import { interrupted } from '../shocks/interrupted';
import type { Desk } from './service';

/** The holding company holds the whole group back: the same three conditions every lending desk locks on. */
export function groupHeld(s: GameState): boolean {
  const group = s.organization.parent?.review;
  return !!group && (group.restricted || group.plan.deficient || (!group.size.small && !group.capital.minimumMet));
}
export const GROUP_HELD = 'The holding company cannot carry more: a bill of its is overdue, its cash or capital falls short of its plan, or its supervisor holds it. It is put right under Corporate.';

/** `limit`: a line as its agreement has it; `single`: the most the bank may promise one borrower. Null where nothing is in the way any more. */
export function lendingCause(s: GameState, d: Desk, b: BusinessCase, { limit, single, expires }: { readonly limit: number; readonly single: number; readonly expires: number }): string | null {
  const h = d.history.at(-1), cap = s.bank.capital, prior = h?.ndfi ?? h?.abl ?? h?.warehouse, rule = d.policy.mode !== 'manual';
  const behind = prior && (prior.deficiency || prior.charged || ('late' in prior && prior.late && !h?.warehouse));
  const waits = prior && (('blocked' in prior && prior.blocked) || ('pending' in prior && prior.pending));
  if (b.status !== 'effective') return 'It is not at work.';
  if (s.meta.monthIndex >= expires) return 'Its agreement has run out.';
  if (!h) return 'It has not closed a month yet.';
  if (!h.staffing) return 'Its people are not all there yet.';
  if (!h.funding) return 'The bank had too little cash free to run it.';
  if (interrupted(s, d.id)) return 'An incident interrupted its work.';
  if (!h.operational) return 'Its systems or the bank’s compliance programs were not in order.';
  if (s.runs.player.months) return 'The bank’s depositors are leaving.';
  if (!cap?.wellCapitalized || cap.deNovoLeverageShortfall) return 'The bank is not well capitalized, or holds less capital than a new bank must.';
  if (s.enforcement.held) return 'The bank’s regulator holds its growth.';
  if (groupHeld(s)) return GROUP_HELD;
  if (limit > single) return 'The bank’s capital, or its own limit on one borrower, is too small for a line as large as its agreement has it.';
  if (rule && behind) return 'A borrower is behind, failed or has drawn more than its collateral carries. While that lasts its rule opens no line. Set by hand, it may.';
  if (rule && waits) return 'A draw waits to be paid. While it does its rule opens no line. Set by hand, it may.';
  return null;
}
