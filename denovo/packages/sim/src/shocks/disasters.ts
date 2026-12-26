import type { BankConfig, ShocksConfig } from '@denovo/config';
import type { MacroInitialState } from '@denovo/data-schema';
import { drawEvents, eachStrike, nearOf, type Event } from '../businesses/insurer-storms';
import type { Rng } from '../core/rng';
import type { IndustryModel } from '../industry/model';
import { past, type MacroModel, type MacroState } from '../macro/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';

/**
 * The nation's storms, floods and fires (04_macro_economy.md §5; roadmap Phase 9, Stage 33): what
 * strikes in a month, drawn once for every reader, and the record of it. What a storm still does
 * to a county is never kept: it is worked out from the record (`effects.ts`).
 */

/** One county struck by one event. A storm over several counties is a row in each, of one month and one hazard. */
export interface Struck {
  readonly month: number;
  readonly county: number;
  readonly hazard: string;
  /** The share of the value of the county's buildings destroyed, 0 to 1. */
  readonly damage: number;
  /** What the county's buildings were worth then, whole dollars; 0 where the data has no premium to tell it by. */
  readonly value: number;
}

/** An outside company that failed: what it does is stopped from the month after, until `until`, when a successor has taken over. */
export interface Failed {
  readonly name: string;
  readonly month: number;
  readonly until: number;
  /** What it cost the bank, cents. */
  readonly cost: number;
}

/** Absent from a game until something has happened in it. */
export interface Shocks {
  /** Every strike that still does something, oldest first. */
  readonly struck: readonly Struck[];
  /** The months among those the record covers that followed a given economy, where storms would have struck: that economy has none, and the seed’s are set aside. */
  readonly given?: readonly number[];
  /** The months lately on a given economy in which a company would have failed by its own draw: none does there. */
  readonly spared?: readonly number[];
  /** The main office shut by a storm: the month it struck, and the first in which the head office's people are back at work. */
  readonly headOffice?: readonly { readonly month: number; readonly until: number }[];
  /** Outside companies that failed and are not replaced yet (`suppliers.ts`). */
  readonly suppliers?: readonly Failed[];
}

type Config = Pick<BankConfig, 'shocks' | 'insurer'>;

/** What owners bear of a loss to buildings: what insurers do not pay (`insurer.json`, `catastrophe.insured`). The one figure for every owner. */
export const ownersShare = (config: Pick<BankConfig, 'insurer'>) => 1 - config.insurer.catastrophe.insured;

/** The last month after a strike in which it does anything: how long a row is kept. */
export const lastMonth = ({ aid, rebuilding }: ShocksConfig) => Math.max(aid.out[1], rebuilding.months[1]);

/** The ways the nation may be struck in one month of the year, laid flat: `strikesOf` every county, in its order. */
interface Table {
  /** By strike: the rates up to and with it, its hazard, and where its counties start in the two lists below. */
  readonly ends: Float64Array;
  readonly hazard: Uint8Array;
  readonly start: Int32Array;
  readonly county: Int32Array;
  readonly least: Float64Array;
}

export interface ShockModel {
  readonly config: Config;
  readonly counties: number;
  /** By county, what its buildings were worth at the start, dollars; null in a game without the county markets. */
  readonly buildings: Float64Array | null;
  /** By loan market: 1 where the other banks' loans in it are secured by land or buildings. */
  readonly realProperty: Uint8Array;
  /** Whether anything could strike in a month of the year (1 = January). */
  mayStrike(monthOfYear: number): boolean;
  /** What strikes the nation in a month: the one draw every reader takes. */
  draw(monthOfYear: number, rng: Rng): Event[];
  /** What a county's buildings are worth so many months before the last one played: as at the start, grown with the nation's income. */
  valueOf(county: number, macro: MacroState, monthsAgo?: number): number;
}

/** Null where no storm is drawn for the nation: no regional data, or the proof switch off (`shocks.json`, `storms.drawn`). */
export function buildShockModel(config: BankConfig, regional: RegionalModel | null, markets: MarketModel | null, industry: IndustryModel | null, macro: MacroModel, start: MacroInitialState | undefined): ShockModel | null {
  if (!regional || !config.shocks.storms.drawn) return null;
  const placed = markets?.counties === regional.count ? markets : null;
  const every = Array.from({ length: regional.count }, (_, c) => c);
  const near = nearOf(placed);
  const { catastrophe, policies } = config.insurer;
  const fee = placed?.assets.loanTam.meta.fees.find((entry) => entry.id === 'insurance');
  const premium = fee && placed?.assets.loanTam.table.columns[fee.poolColumn];
  const buildings = premium ? Float64Array.from(premium, (dollars) => Math.max(0, dollars) * policies.mix.property * catastrophe.values) : null;
  const income = regional.at.income;
  const opening = start?.values.disposableIncome?.value ?? 0;
  const collateral = new Map(config.loanProducts.map((product) => [product.id, product.collateral]));
  const secured = new Set(config.shocks.late.realProperty);
  const realProperty = Uint8Array.from(placed?.loanMarkets ?? [], (market) => {
    const book = industry?.books[market.book];
    return book && secured.has(collateral.get(config.industry.books[book.id]?.product ?? '') ?? '') ? 1 : 0;
  });

  const tables: (Table | undefined)[] = [];
  const START = 1024;
  let ends = new Float64Array(START);
  let hazard = new Uint8Array(START);
  let from = new Int32Array(START + 1);
  let county = new Int32Array(START);
  let least = new Float64Array(START);
  function grow<T extends Float64Array | Int32Array | Uint8Array>(list: T): T {
    const next = new (list.constructor as new (length: number) => T)(2 * list.length);
    next.set(list);
    return next;
  }
  function table(monthOfYear: number): Table {
    const known = tables[monthOfYear];
    if (known) return known;
    const ids = regional?.hazards.map((hazard) => hazard.id as string) ?? [];
    // Written into lists that grow and are kept for the next month's table: the nation has some hundred thousand ways to be struck.
    let strikes = 0;
    let size = 0;
    let rate = 0;
    let id = '';
    let at = 0;
    from[0] = 0;
    eachStrike(config, regional, every, near, monthOfYear, (name, often, _shape, hits, low, first, last) => {
      if (name !== id) at = ids.indexOf((id = name));
      if (strikes === ends.length) {
        ends = grow(ends);
        hazard = grow(hazard);
        from = grow(from);
      }
      while (size + last - first > county.length) {
        county = grow(county);
        least = grow(least);
      }
      ends[strikes] = rate += often;
      hazard[strikes++] = at;
      for (let i = first; i < last; i++) {
        county[size] = hits[i] as number;
        least[size++] = low[i] as number;
      }
      from[strikes] = size;
    });
    const built: Table = { ends: ends.slice(0, strikes), hazard: hazard.slice(0, strikes), start: from.slice(0, strikes + 1), county: county.slice(0, size), least: least.slice(0, size) };
    return (tables[monthOfYear] = built);
  }
  return {
    config,
    counties: regional.count,
    buildings,
    realProperty,
    mayStrike: (monthOfYear) =>
      regional.hazards.some((hazard) => hazard.damagingPerYear.some((rate, c) => rate > 0 && (hazard.seasons[hazard.season[c] as number]?.months[monthOfYear - 1] ?? 0) > 0)),
    draw(monthOfYear, rng) {
      const { ends, hazard, start: from, county, least } = table(monthOfYear);
      return drawEvents(ends, rng, (k) => {
        const id = regional.hazards[hazard[k] as number]?.id ?? '';
        const hits: { county: number; least: number }[] = [];
        for (let i = from[k] as number; i < (from[k + 1] as number); i++) hits.push({ county: county[i] as number, least: least[i] as number });
        return { hazard: id, shape: Number(regional.config.hazards.tailShape[id]), hits };
      });
    },
    valueOf(county, state, monthsAgo = 0) {
      const then = past(macro.layout, state, income, monthsAgo);
      return buildings && opening > 0 ? Math.round((buildings[county] as number) * (then / opening)) : 0;
    },
  };
}

/** The record with what is empty left out; nothing where all of it is. */
export function kept({ struck, given = [], spared = [], headOffice = [], suppliers = [] }: Shocks): Shocks | undefined {
  if (!struck.length && !given.length && !spared.length && !headOffice.length && !suppliers.length) return undefined;
  return { struck, ...(given.length ? { given } : {}), ...(spared.length ? { spared } : {}), ...(headOffice.length ? { headOffice } : {}), ...(suppliers.length ? { suppliers } : {}) };
}

/** The month's rows, in the order the events were drawn. */
export function rowsOf(model: ShockModel, events: readonly Event[], month: number, macro: MacroState, monthsAgo = 0): Struck[] {
  return events.flatMap(({ hazard, damage }) => damage.map(([county, share]) => ({ month, county, hazard, damage: share, value: model.valueOf(county, macro, monthsAgo) })));
}

/** The record as a month opens: what no longer does anything dropped, what has just struck added. A new record each time, since a month may be played on a copy that shares the old one. */
export function recordShocks(config: ShocksConfig, before: Shocks | undefined, month: number, rows: readonly Struck[] = [], given = false, shut = 0): Shocks | undefined {
  if (!before && !rows.length && !given) return undefined;
  const from = month - lastMonth(config);
  const struck = [...(before?.struck ?? []).filter((row) => row.month >= from), ...rows];
  const marks = [...(before?.given ?? []).filter((at) => at >= from), ...(given ? [month] : [])];
  const headOffice = [...(before?.headOffice ?? []).filter((row) => row.until > month), ...(shut > 0 ? [{ month, until: month + 1 + shut }] : [])];
  return kept({ struck, given: marks, spared: (before?.spared ?? []).filter((at) => at + config.suppliers.months[1] + 1 > month), headOffice, suppliers: (before?.suppliers ?? []).filter((row) => row.until > month) });
}

/** The part of the record a projection needs: the counties it plays, and what is stopped. It draws nothing, and is not asked which months did. */
export function shocksIn(shocks: Shocks | undefined, counties: ReadonlySet<number>): Shocks | undefined {
  return shocks && kept({ struck: shocks.struck.filter((row) => counties.has(row.county)), headOffice: shocks.headOffice ?? [], suppliers: shocks.suppliers ?? [] });
}
