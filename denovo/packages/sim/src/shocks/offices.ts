import type { ShocksConfig } from '@denovo/config';
import type { Event } from '../businesses/insurer-storms';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway } from '../core/money';
import { priceLevel } from '../game/compliance';
import type { GameState } from '../game/state';
import { ownersShare } from './disasters';
import { damageIn, hitsOf } from './effects';

/**
 * What storms do to the bank's own offices (04 §5; 13 §7): those in a county struck hard shut for some
 * months, what was destroyed of the bank's buildings and fit-outs is repaired as far as no insurer
 * pays, and customers mind once. All of it is worked out from the record of storms and the offices.
 */
const CENTS = 100;
/** An asset of the head office's space, as `game/premises.ts` numbers it. */
const HEAD_OFFICE = -1;

/** For how many months, the strike's own among them, the offices of a county so struck are shut. */
export const shutFor = ({ offices }: ShocksConfig, damage: number): number => offices.closed.reduce((months, step) => (damage >= step.from ? step.months : months), 0);

/** The share of a county's buildings a month's events destroy together. */
export const damageOf = (events: readonly Event[], county: number): number => Math.min(1, events.reduce((sum, event) => sum + event.damage.reduce((n, [at, share]) => n + (at === county ? share : 0), 0), 0));

/** The offices shut in a month, and the month each opens again. One that opened after the storm is not among them. */
export function shutOffices(config: ShocksConfig, state: Pick<GameState, 'premises' | 'shocks'>, month: number): Map<number, number> {
  const shut = new Map<number, number>();
  if (!state.shocks) return shut;
  for (const hit of hitsOf(state.shocks)) {
    const until = hit.month + shutFor(config, hit.damage);
    if (month < hit.month || month >= until) continue;
    for (const office of state.premises.offices) if (office.county === hit.county && office.opened <= hit.month) shut.set(office.id, Math.max(until, shut.get(office.id) ?? 0));
  }
  return shut;
}

/** Whether the main office is shut in a month, and the head office's people with it. What that stops is in the record, `headOffice`, since the main office may be moved meanwhile. */
export function headOfficeShut(config: ShocksConfig, state: Pick<GameState, 'premises' | 'shocks'>, month: number): boolean {
  const main = state.premises.offices.find((office) => office.main);
  return main !== undefined && shutOffices(config, state, month).has(main.id);
}

export interface OfficeDamage {
  /** Offices the month's storms shut, and the most months any is shut for. */
  readonly shut: number;
  readonly months: number;
  /** Cents: repairs the bank bears, and clearing up. */
  readonly repairs: number;
  readonly cleanUp: number;
  /** The part of the bank's deposits in the counties whose offices shut: how much of an outage it is to customers. */
  readonly customers: number;
}

/** What the storms of a month cost the bank's offices; null where they cost nothing. */
export function officeDamage(catalog: Catalog, state: GameState, month: number): OfficeDamage | null {
  const struck = damageIn(state.shocks, month);
  if (!struck.size) return null;
  const config = catalog.config.shocks;
  const { offices, assets } = state.premises;
  const uninsured = ownersShare(catalog.config);
  const home = offices.find((office) => office.main);
  const placed = new Map(offices.map((office) => [office.id, office.county]));
  let repairs = 0;
  for (const asset of assets) {
    // Land is not destroyed, software is nowhere, and what is still being built is its builder's.
    if ((asset.kind !== 'building' && asset.kind !== 'fitOut') || asset.from > month) continue;
    const damage = struck.get((asset.owner === HEAD_OFFICE ? home?.county : placed.get(asset.owner)) ?? -1);
    if (damage) repairs += roundHalfAway(asset.cost * (priceLevel(catalog, month) / priceLevel(catalog, asset.bought)) * damage * uninsured);
  }
  let shut = 0;
  let months = 0;
  let cleared = 0;
  const closed = new Set<number>();
  for (const office of offices) {
    const lasts = shutFor(config, struck.get(office.county) ?? 0);
    if (!lasts || office.opened > month) continue;
    shut += 1;
    months = Math.max(months, lasts);
    if (office.kind === 'atm') continue;
    cleared += 1;
    closed.add(office.county);
  }
  const cleanUp = cleared * roundHalfAway(config.offices.cleanUp * priceLevel(catalog, month) * CENTS);
  const guest = state.franchise;
  let customers = 0;
  if (guest && closed.size) {
    const S = guest.deposits.length / guest.counties.length;
    const held = guest.counties.map((_, k) => guest.deposits.slice(k * S, (k + 1) * S).reduce((sum, amount) => sum + Math.max(0, amount), 0));
    const all = held.reduce((sum, amount) => sum + amount, 0);
    if (all > 0) customers = guest.counties.reduce((sum, county, k) => sum + (closed.has(county) ? (held[k] as number) : 0), 0) / all;
  }
  return shut || repairs ? { shut, months, repairs, cleanUp, customers } : null;
}
