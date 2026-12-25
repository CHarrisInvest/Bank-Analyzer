import type { ShocksConfig } from '@denovo/config';
import { log1p, pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryModel } from '../industry/model';
import type { IndustryState } from '../industry/state';
import { DEPOSIT_MARKET, DM, type Guest } from '../markets/guest';
import type { MarketModel } from '../markets/model';
import type { MarketState } from '../markets/state';
import { TERM_AT, TERM_VARIABLES, type RegionalModel, type VariableModel } from '../regional/model';
import type { ShockModel, Shocks } from './disasters';

/**
 * What storms do to the counties they struck (04 §5; 05 §3), worked out from the record alone and
 * never kept: the month's dip in jobs and income, money that comes to accounts and leaves them again,
 * loans to rebuild with, and the other banks' loans that fall behind. Nothing here is random.
 */
type Config = ShockModel['config'];

/** What a month's storms did to one county, together: never more than all its buildings. */
export interface Hit {
  readonly month: number;
  readonly county: number;
  readonly damage: number;
  readonly value: number;
}

/** Which of some counties were struck in a month, in order. */
export const struckOf = (state: { readonly shocks?: Shocks | undefined }, month: number, counties: readonly { readonly county: number }[]): number[] =>
  !state.shocks ? [] : hitsOf(state.shocks).flatMap((hit) => (hit.month === month && counties.some((c) => c.county === hit.county) ? [hit.county] : []));

/** The record by county and month. */
export function hitsOf(shocks: Shocks | undefined): Hit[] {
  const hits: Hit[] = [];
  const at = new Map<string, number>();
  for (const { month, county, damage, value } of shocks?.struck ?? []) {
    const key = `${month}:${county}`;
    const known = at.get(key);
    if (known === undefined) at.set(key, hits.push({ month, county, damage, value }) - 1);
    else hits[known] = { month, county, value, damage: Math.min(1, (hits[known] as Hit).damage + damage) };
  }
  return hits;
}

/** The share of each county's buildings destroyed in one month: the one place to ask what struck a county. */
export function damageIn(shocks: Shocks | undefined, month: number): Map<number, number> {
  return new Map(hitsOf(shocks).flatMap((hit) => (hit.month === month ? [[hit.county, hit.damage]] : [])));
}

/** What was destroyed, dollars. */
export const destroyed = (hit: Hit) => hit.damage * hit.value;

/** How far a strike moves a county's own terms: points of its unemployment rate, and its income, in logs. */
export function dipOf({ jobs }: ShocksConfig, damage: number): { readonly unemployment: number; readonly income: number } {
  return { unemployment: Math.min(jobs.unemployment.most, jobs.unemployment.perShare * damage), income: log1p(-Math.min(jobs.income.most, jobs.income.perShare * damage)) };
}

/** By fitted variable, what is added to each county's own term this month; null where nothing strikes. */
export type Jolt = readonly (Float64Array | null)[];
export function joltOf(config: ShocksConfig, counties: number, shocks: Shocks | undefined, month: number): Jolt | null {
  const struck = damageIn(shocks, month);
  if (!struck.size) return null;
  const unemployment = new Float64Array(counties);
  const income = new Float64Array(counties);
  for (const [county, damage] of struck) {
    const dip = dipOf(config, damage);
    unemployment[county] = dip.unemployment;
    income[county] = dip.income;
  }
  return TERM_VARIABLES.map((_, v) => (v === TERM_AT.unemployment ? unemployment : v === TERM_AT.income ? income : null));
}

const persistence = (regional: RegionalModel, variable: 'unemployment' | 'income') => (regional.variables[TERM_AT[variable]] as VariableModel).countyPersistence;

/**
 * What storms did to a county's growth of income in a month, at a yearly rate: the dip in the month of
 * a strike, and in each month after it a part of the way back. Lending grows with income, and neither
 * is a reason to lend more or less than before for good: both are left out of what the loan markets see.
 */
export function incomeSwings(config: ShocksConfig, regional: RegionalModel, shocks: Shocks | undefined, month: number): Map<number, number> {
  const swings = new Map<number, number>();
  const kept = persistence(regional, 'income');
  for (const hit of hitsOf(shocks)) {
    const k = month - hit.month;
    if (k < 0) continue;
    const moved = MONTHS_PER_YEAR * dipOf(config, hit.damage).income * (pow(kept, k) - (k > 0 ? pow(kept, k - 1) : 0));
    swings.set(hit.county, (swings.get(hit.county) ?? 0) + moved);
  }
  return swings;
}

/** What people leaving for want of jobs after a storm take off a county's yearly growth of deposits in a month, as the regional economy has it (`regional/step.ts`): it fades with the jobs, and a projection, which holds a county's growth, leaves it out. */
export function leavingSwings(config: ShocksConfig, regional: RegionalModel, shocks: Shocks | undefined, month: number): Map<number, number> {
  const swings = new Map<number, number>();
  const kept = persistence(regional, 'unemployment');
  const { population, deposits } = regional.config;
  for (const hit of hitsOf(shocks)) {
    const k = month - hit.month;
    if (k < 0) continue;
    const moved = -deposits.populationElasticity * population.perPointOfExcessUnemployment * dipOf(config, hit.damage).unemployment * pow(kept, k);
    swings.set(hit.county, (swings.get(hit.county) ?? 0) + moved);
  }
  return swings;
}

/** All the money a strike brings to accounts in the county, dollars: the part of insurers' payments that passes through them, and federal aid. */
export function aidOf({ shocks, insurer }: Config, hit: Hit): number {
  return destroyed(hit) * (insurer.catastrophe.insured * shocks.aid.throughAccounts + shocks.aid.federal);
}

/** What comes to the county's accounts in a month for one strike (below zero: leaves them), dollars: equal parts in, then equal parts out, to nothing. */
export function aidIn(config: Config, hit: Hit, month: number): number {
  const { aid } = config.shocks;
  const k = month - hit.month;
  const part = ([first, last]: readonly [number, number]) => (k >= first && k <= last ? 1 / (last - first + 1) : 0);
  const share = part(aid.in) - part(aid.out);
  return share === 0 ? 0 : aidOf(config, hit) * share;
}

/** What is borrowed to rebuild after one strike in a month, dollars, over every loan market. */
export function rebuildingIn({ shocks }: Config, hit: Hit, month: number): number {
  const { borrowed, months } = shocks.rebuilding;
  const k = month - hit.month;
  return k >= months[0] && k <= months[1] ? (destroyed(hit) * borrowed) / (months[1] - months[0] + 1) : 0;
}

/** By county, a month's sum over the strikes. */
function byCounty(shocks: Shocks | undefined, amount: (hit: Hit) => number): Map<number, number> {
  const sums = new Map<number, number>();
  for (const hit of hitsOf(shocks)) {
    const dollars = amount(hit);
    if (dollars !== 0) sums.set(hit.county, (sums.get(hit.county) ?? 0) + dollars);
  }
  return sums;
}

/** Shares a county's month of money among the kinds of depositor it is for, by what each holds there. No more leaves than they hold. */
function share(dollars: number, segments: readonly string[], among: readonly string[], held: (segment: number) => number, put: (segment: number, dollars: number) => void): void {
  let total = 0;
  segments.forEach((id, s) => {
    if (among.includes(id)) total += Math.max(0, held(s));
  });
  if (!(total > 0)) return;
  const each = Math.max(-1, dollars / total);
  segments.forEach((id, s) => {
    const holds = among.includes(id) ? Math.max(0, held(s)) : 0;
    if (holds > 0) put(s, each * holds);
  });
}

/** County × segment: the month's money from storms, dollars, for every holder's clearing; null where there is none. */
export function depositAid(config: Config, shocks: Shocks | undefined, month: number, model: MarketModel, state: MarketState): Float64Array | null {
  const sums = byCounty(shocks, (hit) => aidIn(config, hit, month));
  if (!sums.size) return null;
  const S = model.segments.length;
  const out = new Float64Array(model.counties * S);
  for (const [county, dollars] of sums) share(dollars, model.segments, config.shocks.aid.segments, (s) => state.segments[county * S + s] as number, (s, amount) => (out[county * S + s] = amount));
  return out;
}

/** The same in a projection, by the bank's own counties: what every other holder has there as last cleared, and what it holds itself. */
export function guestAid(config: Config, shocks: Shocks | undefined, month: number, segments: readonly string[], guest: Guest): Float64Array | null {
  const sums = byCounty(shocks, (hit) => aidIn(config, hit, month));
  if (!sums.size) return null;
  const S = segments.length;
  const out = new Float64Array(guest.counties.length * S);
  guest.counties.forEach((county, k) => {
    const dollars = sums.get(county);
    if (dollars === undefined) return;
    share(dollars, segments, config.shocks.aid.segments, (s) => (guest.depositMarket[(k * S + s) * DEPOSIT_MARKET.length + DM.total] as number) + (guest.deposits[k * S + s] as number), (s, amount) => (out[k * S + s] = amount));
  });
  return out;
}

/** County × loan market: what the month's rebuilding asks of lenders, dollars; null where there is none. `counties` lists them by position: every county, or a projection's. */
export function rebuilding(config: Config, shocks: Shocks | undefined, month: number, markets: readonly string[], counties: number | readonly number[]): Float64Array | null {
  const sums = byCounty(shocks, (hit) => rebuildingIn(config, hit, month));
  if (!sums.size) return null;
  const M = markets.length;
  const out = new Float64Array((typeof counties === 'number' ? counties : counties.length) * M);
  for (const [county, dollars] of sums) {
    const k = typeof counties === 'number' ? county : counties.indexOf(county);
    if (k >= 0) markets.forEach((id, m) => (out[k * M + m] = dollars * (config.shocks.rebuilding.markets[id] ?? 0)));
  }
  return out;
}

/** The share of a county's paying loans that miss a payment in the month its buildings are struck: on real property, or other. */
export const fallBehind = ({ late }: ShocksConfig, damage: number, realProperty: boolean) => Math.min(late.most, damage * (realProperty ? late.property : late.other));

/** Other banks' loans struck in a month. */
export interface StruckLoans {
  /** Bank × book: the share of its paying loans that fall behind. */
  readonly share: Float64Array;
  /** Of those, the share in real trouble; the rest catch up. */
  readonly troubled: number;
}

/** What the month's strikes do to the other banks' loans, by what each lends in the struck counties, from its offices there or from elsewhere; null where nothing struck. A bank's titles to loans it bought are not in the counties' markets, and are left out. */
export function industryStruck(shocks: ShockModel, record: Shocks | undefined, month: number, model: MarketModel, industry: IndustryModel, state: MarketState, banks: IndustryState): StruckLoans | null {
  const struck = damageIn(record, month);
  if (!struck.size) return null;
  const { count: n, books, sheet } = industry;
  const B = books.length;
  const M = model.loanMarkets.length;
  const out = new Float64Array(n * B);
  const away = new Float64Array(M);
  const shareOf = (damage: number, m: number) => fallBehind(shocks.config.shocks, damage, shocks.realProperty[m] === 1);
  for (const [county, damage] of struck) {
    for (let m = 0; m < M; m++) away[m] = (away[m] as number) + (state.loanRemote[county * M + m] as number) * shareOf(damage, m);
    for (let h = model.countyStart[county] as number; h < (model.countyStart[county + 1] as number); h++) {
      const pair = model.holderPair[h] as number;
      if (pair < 0) continue;
      const bank = state.owner[model.pairBank[pair] as number] as number;
      model.loanMarkets.forEach(({ book }, m) => (out[bank * B + book] = (out[bank * B + book] as number) + (state.loanLocal[pair * M + m] as number) * shareOf(damage, m)));
    }
  }
  for (let b = 0; b < n; b++) {
    model.loanMarkets.forEach(({ book }, m) => {
      const dollars = (out[b * B + book] as number) + (state.remoteShare[b * M + m] as number) * (away[m] as number);
      const held = banks.sheet[b * sheet.count + (books[book]?.line ?? 0)] as number;
      out[b * B + book] = held > 0 ? Math.min(shocks.config.shocks.late.most, dollars / held) : 0;
    });
  }
  return { share: out, troubled: shocks.config.shocks.late.troubled };
}

