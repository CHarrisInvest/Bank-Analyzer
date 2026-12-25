import type { GameState } from '../game/state';

/** Whether a business line opens the month interrupted, by what stood when the last one closed: an incident of the bank's own stops them all. `id` is the line's case. */
export const interrupted = (state: Pick<GameState, 'incidents'>, _id: number): boolean => state.incidents.tail > 0;
