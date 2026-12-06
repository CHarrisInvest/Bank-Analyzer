/**
 * The forecast worker (01_architecture.md §6): forecasts, the fan and impact previews run here,
 * on a copy of the game, so a long projection never holds up the game's own worker or the page.
 */
import { expose } from 'comlink';
import { createForecastHost } from '../engine/host';

expose(createForecastHost());
