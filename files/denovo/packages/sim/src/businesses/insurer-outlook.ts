/** What an insurer of the usual size comes to on the rates of the day, for the screens: the slowest thing in the view of the businesses, so it is studied once for what it reads. */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { MarketRates } from '../bank/market-rates';
import type { GameState } from '../game/state';
import type { Desk } from './insurer';
import { studyInsurer } from './insurer-economics';
import { exposure } from './powers';

export interface InsurerOutlook {
  readonly teams: number;
  readonly agencies: number;
  readonly breakEven: number | null;
  readonly premium: number;
  readonly yearly: number;
  readonly capital: number;
  readonly losses: number;
  readonly months: number | null;
}
/** What the study reads beside the config: the rates of the day, the policies that change insurer in a month, and what setting the company up costs. */
export interface OutlookFacts {
  readonly rates: MarketRates;
  readonly changing: number;
  readonly setup: number;
}

/**
 * The size at which a company of the usual size covers its own costs, what its owner puts in, and how long that takes to come back.
 * No storm is drawn, and none of the bank's common costs are in it: those the management accounts show beside it. What its owner
 * can spare changes none of it (it would only say what is lacking, which is not told here).
 */
export function studyOutlook(c: Catalog, { rates, changing, setup }: OutlookFacts, cash = 0): InsurerOutlook {
  const { study, agents } = c.config.insurer;
  const z = studyInsurer(c, { cash, headroom: Infinity, shared: 0, setup, changing: 12 * changing, rates }, { price: 'standard', volume: 1, storms: study.storms[Math.floor(study.storms.length / 2)] as [number, number], teams: study.teams[Math.floor(study.teams.length / 2)] as number, stress: false });
  return { teams: z.x.teams, agencies: z.x.teams * agents.own, breakEven: z.breakEven, premium: z.premium, yearly: z.atOffer, capital: z.capital, losses: -z.trough, months: z.sustained };
}

/** Kept beside the engine's catalog and never in a game: a session looks at one game's rates at a time, and at the month before or after. */
const KEPT = 4;
const studied = new WeakMap<Catalog, Map<string, InsurerOutlook>>();

/** The same for the player's insurer, or the one proposed; null for a company bought or run by a partner, or where nobody knows how many change insurer. Studied again only when something it reads has moved. */
export function insurerOutlook(c: Catalog, s: GameState, b: BusinessCase, d: Desk | undefined): InsurerOutlook | null {
  const changing = d?.book?.rate ?? s.entityBooks?.services?.markets.find((market) => market.pool === 'insurance')?.rate;
  const { route } = b.terms;
  if (changing === undefined || route.mode === 'partner' || route.mode === 'buy') return null;
  const facts = { rates: s.rates, changing, setup: exposure(route) };
  const key = JSON.stringify(facts);
  const kept = studied.get(c) ?? new Map<string, InsurerOutlook>();
  studied.set(c, kept);
  let outlook = kept.get(key);
  if (!outlook) {
    outlook = studyOutlook(c, facts);
    if (kept.size >= KEPT) kept.clear();
    kept.set(key, outlook);
  }
  return outlook;
}
