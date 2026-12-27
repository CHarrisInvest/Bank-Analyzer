/**
 * Why a desk that lends signed nothing new in its last month, by the condition of its lock (`lockNdfi`, `lockAbl`, `lockWarehouse`,
 * `equipment.ts`) that fails, asked in their order (Stage 35, E). A page tells it; nothing in the month reads it.
 */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { interrupted } from '../shocks/interrupted';
import { heldBecause, STOPS } from './holds';
import type { Desk } from './service';

/**
 * What holds the desk is `holds.ts`'s to say, on every panel of its page alike (`heldBecause`). This is for the conditions of its own that
 * stand before those: null where none is in the way any more.
 */
export function lendingCause(c: Catalog, s: GameState, d: Desk, b: BusinessCase, expires: number): string | null {
  const h = d.history.at(-1);
  if (b.status !== 'effective') return 'It is not at work.';
  if (s.meta.monthIndex >= expires) return 'Its agreement has run out.';
  if (!h) return 'It has not closed a month yet.';
  if (!h.staffing) return 'Its people are not all there yet.';
  if (!h.funding) return 'The bank had too little cash free to run it.';
  if (interrupted(s, d.id)) return 'An incident interrupted its work.';
  if (!h.operational) return 'Its systems or the bank’s compliance programs were not in order.';
  return heldBecause(s, b, c, STOPS);
}
