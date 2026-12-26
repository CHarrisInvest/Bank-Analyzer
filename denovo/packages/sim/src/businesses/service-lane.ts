/**
 * What a service added to a treasury desk at work does to the desk (Stage 35, B2). All of a desk's services go through the same
 * hands: one the bank builds itself serves as many customers as the people named for it can, fewer while they learn, and the
 * desk no more than its slowest service. And one that lacks what it stands on holds the whole desk back until it has it.
 * Asked before a launch is signed: the month reckons with the same functions of `treasury.ts`.
 */
import { launchForm, type AuthorityProfile, type BusinessTerms, type TreasuryModule } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { commercialCards } from './powers';
import { blockedModule, laneCapacity, weightOf } from './treasury';

export interface ServiceLane {
  /** The desk's customers today, with those who wait to be served. */
  readonly customers: number;
  /** Those it is to be ready for as the service opens, some months on: the same, or while the desk still gains customers what its own people have room for, if that is more. */
  readonly ready: number;
  /** How many of them one person serves in the first month and at full pace; null where an outside company does it, which serves them all. */
  readonly each: { readonly first: number; readonly full: number } | null;
  /** The people those customers need, by the first month's pace: the one that keeps them all. */
  readonly needed: number;
  /** The people proposed: as many, or the most the form of a launch lets anyone name. */
  readonly team: number;
  /** What it stands on and the bank does not have: until it does, the desk takes no new customer and serves half as many. */
  readonly waits: 'remoteDeposit' | 'domesticWire' | 'businessCards' | null;
}

/** Null for a line that is no service of the treasury desk, or while the bank has no such desk at work. */
export function serviceLane(c: Catalog, s: GameState, p: AuthorityProfile, terms: BusinessTerms): ServiceLane | null {
  const { route, line } = terms;
  if (p.addonOf !== 'treasury') return null;
  const host = s.businesses.cases.find((b) => b.terms.line === p.addonOf && b.status === 'effective'), desk = s.entityBooks?.services?.desks.find((d) => d.id === host?.id), last = desk?.history.at(-1);
  if (!host || !desk || !last) return null;
  const one = c.config.service.pools.treasury.capacity / weightOf(c, desk.terms), customers = last.stock + last.queue;
  const people = Math.max(last.team.producers, 'producers' in host.terms.route ? host.terms.route.producers : 0), gaining = last.stock > last.opening || !last.stock;
  const ready = gaining ? Math.max(customers, people * one * last.policy.utilization) : customers;
  const scanner = s.settings.features[c.config.fees.features.findIndex((x) => x.id === 'remoteDeposit')] === true, domestic = s.businesses.cases.some((b) => b.terms.line === 'domesticWire' && b.status === 'effective');
  const waits = !blockedModule(line as TreasuryModule, scanner, domestic, commercialCards(s)) ? null : line === 'remoteCapture' ? 'remoteDeposit' as const : line === 'internationalWire' ? 'domesticWire' as const : 'businessCards' as const;
  if (route.mode !== 'build') return { customers, ready, each: null, needed: 0, team: 0, waits };
  const serves = (worked: number) => laneCapacity(c, { producers: 1, rampMonths: route.rampMonths }, worked) / weightOf(c, desk.terms);
  const needed = peopleFor(ready, one, route.rampMonths), most = launchForm.fields.find((field) => field.path === 'route.producers' && field.lines?.includes(line))?.max ?? needed;
  return { customers, ready, each: { first: serves(1), full: serves(route.rampMonths) }, needed, team: Math.min(needed, most), waits };
}

/** How many people serve so many customers in the first of `ramp` months, each `one` of them at full pace. Reckoned on whole numbers: a third of a hundred is not one, and three of those come short of the hundred they serve. */
export const peopleFor = (customers: number, one: number, ramp: number): number => Math.max(1, Math.ceil((customers * ramp) / one));
