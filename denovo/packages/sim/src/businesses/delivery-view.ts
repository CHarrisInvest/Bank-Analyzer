/**
 * Bringing accounts over from the bank's investment program with an outside broker to the group's own broker-dealer, as the screen
 * tells it before it is signed (12 §4.4; Stage 35, E8): why it cannot be ordered (`editServices`), and why the month would carry
 * none over though the order is taken (`transferPositions`). By the same conditions, on the two desks as their last months left
 * them; a test holds both to what the game then does. Reads alone.
 */
import type { BusinessCase } from '@denovo/config';
import type { GameState } from '../game/state';
import { endsIn } from './agreement';
import { transferable } from './dealer';
import type { Desk } from './service';

/** `none`: no program with services of its own is at work. `signed`, `busy`: another order stands in the way. */
export type DeliveryBar = 'none' | 'signed' | 'busy';
/** What keeps the month from it: nobody at work at either, something of the clients' still open, a run, services that do not move, unsettled trades (which the order then settles first), or clients on other terms. */
export type DeliveryStop = 'work' | 'open' | 'run' | 'services' | 'trades' | 'terms';
export interface DeliveryView {
  readonly source: { readonly id: number; readonly provider: string; readonly clients: number; readonly assets: number } | null;
  readonly bar: DeliveryBar | null;
  readonly stop: DeliveryStop | null;
}
export function deliveryOf(s: GameState, b: BusinessCase, d: Desk): DeliveryView {
  const desks = s.entityBooks?.services?.desks ?? [], from = s.businesses.cases.find((x) => x.terms.wealth?.network?.brokerage && x.terms.route.mode === 'partner' && desks.some((one) => one.id === x.id) && ['effective', 'suspended'].includes(x.status));
  const desk = desks.find((x) => x.id === from?.id), h = desk?.history.at(-1), w = h?.wealth, k = w?.broker, target = d.history.at(-1), route = from?.terms.route;
  const source = from && route?.mode === 'partner' ? { id: from.id, provider: route.counterparty, clients: w?.accounts ?? 0, assets: w?.total ?? 0 } : null;
  if (!from || !source || !h?.stock || from.status !== 'effective') return { source, bar: 'none', stop: null };
  if (d.delivery || d.recovery) return { source, bar: 'signed', stop: null };
  if (b.status !== 'effective' || b.pending || from.pending) return { source, bar: 'busy', stop: null };
  const month = s.meta.monthIndex, mine = from.terms.wealth, own = b.terms.wealth, program = mine?.network?.brokerage, sweeps = (one: typeof w) => !!one?.broker?.live.some((x) => x.product === 'sweep');
  const stop = (): DeliveryStop | null => {
    if (!w || !k || !target || !target.authority || !target.operational || !target.staffing || !h.operational || !h.staffing || (endsIn(from) ?? 0) <= month || (endsIn(b) ?? 0) <= month) return 'work';
    if (h.queue || h.unpaid || h.custody?.debt || k.margin || k.bankPledge || k.dealerPledge || k.annuity || k.crypto || k.robo || k.dealerLoss || h.custody?.pending) return 'open';
    if (s.runs.player.months || s.runs.player.rate) return 'run';
    if (!transferable(program, own?.dealer?.brokerage) || (program?.sweep && (!sweeps(w) || !sweeps(target.wealth)))) return 'services';
    if (k.pending) return 'trades';
    return mine?.large !== own?.large || w.rows.some((r) => r.units && r.price !== d.policy.pricing) ? 'terms' : null;
  };
  return { source, bar: null, stop: stop() };
}
