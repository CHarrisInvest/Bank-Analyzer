import type { Platform, ShocksConfig } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { hashString } from '../core/hash';
import { roundHalfAway } from '../core/money';
import type { Rng } from '../core/rng';
import { priceLevel } from '../game/compliance';
import { monthlyOdds } from '../game/incidents';
import { COST_PARTS } from '../game/operations';
import type { GameState } from '../game/state';
import { dealersFailed, platformProvider, register, type Relied } from './companies';
import type { Failed } from './disasters';

/**
 * What happens when an outside company fails (Stage 33; 13 §9; appendix B §13): it fails once, for every
 * line that names it (`companies.ts`), and a line that never did goes on. The company that takes over keeps
 * the contract as it stands: nothing is signed for the player.
 */
const CENTS = 100;
/** A company's own generator hangs on its name alone, so that a new line moves nobody else's draw: above every small number of the stream. */
const FIRST = 0x80000000;
export const supplierEntity = (name: string): number => FIRST + Number(hashString(name) & 0x7fffffffn);

/** What a failure costs the bank, cents: three months of a platform's fees, or a share of what its own lines paid to open with the company; nothing where only affiliates rely on it, whose months the bank does not pay for. */
export function failureCost(catalog: Catalog, state: GameState, relied: Relied, month: number): number {
  const { suppliers } = catalog.config.shocks;
  const least = roundHalfAway(suppliers.least * priceLevel(catalog, month) * CENTS);
  const setups = relied.lines.flatMap((id) => {
    const terms = state.businesses.cases.find((item) => item.id === id)?.terms;
    const profile = catalog.config.authority.profiles.find((entry) => entry.id === terms?.line);
    return terms && profile?.entity === 'bank' ? [terms.route.mode === 'partner' && terms.route.counterparty === relied.name ? terms.route.setupCents : 0] : [];
  });
  if (!relied.platform && !setups.length) return 0;
  const fees = relied.platform ? roundHalfAway(Number(state.operations.month[COST_PARTS.indexOf(relied.platform)] ?? 0) * suppliers.platformMonths) : 0;
  return Math.max(least, fees + roundHalfAway(setups.reduce((sum, setup) => sum + setup, 0) * suppliers.ofSetup));
}

/** What a company's own draw of a month holds: the month it is back if it fails, or null. */
export function fateOf(config: ShocksConfig, month: number, rng: Rng): number | null {
  const [least, most] = config.suppliers.months;
  const [fate, long] = [rng.uniform(), rng.uniform()];
  // It is down from the month after, as an incident stops a line the month after it.
  return fate < monthlyOdds(config.suppliers.annual) ? month + 1 + least + Math.floor(long * (most - least + 1)) : null;
}

/**
 * Who fails this month of those the bank and its lines rely on and who still work, each by its own draw. A swap dealer
 * that failed by its own line's draw is not among them, whoever else names it: a company fails once.
 */
export function failing(catalog: Catalog, state: GameState, month: number, draws: (entity: number) => Rng): Failed[] {
  const gone = dealersFailed(state);
  return register(state, month).flatMap((relied) => {
    if (gone.has(relied.name)) return [];
    const until = fateOf(catalog.config.shocks, month, draws(supplierEntity(relied.name)));
    if (until === null || state.shocks?.suppliers?.some((row) => row.name === relied.name && month < row.until)) return [];
    return [{ name: relied.name, month, until, cost: failureCost(catalog, state, relied, month) }];
  });
}

/** Whether a company that failed took a platform with it that the bank lends to its processor (12 §3, 40). */
export const platformsDown = (failed: readonly Failed[], platforms: readonly Platform[]): boolean => failed.some((row) => platforms.some((platform) => platformProvider(platform) === row.name));
