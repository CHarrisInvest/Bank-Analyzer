import type { ServiceConfig, ServicePool } from '@denovo/config';
import type { ColumnTable } from '@denovo/data-schema';
import type { IndustryModel } from '../industry/model';
import type { IndustryState } from '../industry/state';
import { BANK, type MarketModel } from '../markets/model';
import { MONTHS_PER_YEAR } from '../core/time';

// Missing RC-T detail is encoded as zero in the shipped sheet. Never
// reverse-engineer an AUM balance from income, including for competitors.
export function fiduciary(table: ColumnTable, b: number) {
  const balance = Number(table.columns.fiduciaryAssets?.[b]);
  const income = Number(table.columns.incFiduciary?.[b]);
  return { balance: balance > 0 ? balance : null, income: Number.isFinite(income) ? income : null };
}
export function filingEvidence(table: ColumnTable) {
  let known = 0,
    assets = 0,
    missing = 0,
    unmatched = 0,
    identified = 0,
    positive = 0;
  for (let b = 0; b < table.count; b++) {
    const f = fiduciary(table, b);
    if (f.balance) {
      known++;
      assets += f.balance;
      identified += f.income ?? 0;
    }
    if ((f.income ?? 0) > 0) {
      positive++;
      if (!f.balance) {
        missing++;
        unmatched += Number(f.income);
      }
    }
  }
  return {
    filers: table.count,
    positive,
    known,
    assets,
    identified,
    positiveWithoutBalance: missing,
    unmatchedIncome: unmatched,
    missingBalance: null,
  };
}

export interface Bid {
  id: number;
  stock: number;
  churn: number;
  weight: number;
  room: number;
  cross: number;
  referrals: number;
  portable: number;
}
export interface Contest {
  tam: number;
  ai: number;
  outside: number;
  unserved: number;
  rate: number;
  aiWeight: number;
  outsideWeight: number;
}
// Clients are expected counts, as in game/customers. Reconcile stock in
// native units by multiplying by the pool ticket. No second customer draw.
export function clearPool(c: Contest, bids: Bid[], growth: number) {
  const tam = c.tam * (1 + growth);
  const scale = Math.min(1, 1 + growth);
  const keep = (stock: number, rate: number) => stock * scale * (1 - Math.min(1, rate));
  const retainedAI = keep(c.ai, c.rate),
    retainedOutside = keep(c.outside, c.rate);
  const rows = bids.map((b) => {
    const retained = keep(b.stock, b.churn);
    return { ...b, retained, lost: b.stock - retained };
  });
  const motion = Math.max(0, tam - retainedAI - retainedOutside - rows.reduce((a, b) => a + b.retained, 0));
  // All channels compete for the SAME switches. Requested referrals
  // and cross-sales are ceilings, not an additive source of business.
  const leads = rows.reduce((a, b) => a + b.cross + b.referrals + b.portable, 0);
  const conversion = leads ? Math.min(1, motion / leads) : 0;
  const open = Math.max(0, motion - leads * conversion);
  const total = c.outsideWeight + c.aiWeight + rows.reduce((a, b) => a + b.weight, 0);
  const share = total ? open / total : 0;
  const awards = rows.map((b) => {
    const asked = share * b.weight + conversion * (b.cross + b.referrals + b.portable);
    const won = Math.min(b.room, asked);
    const ratio = asked ? (conversion * won) / asked : 0;
    const cross = b.cross * ratio,
      referrals = b.referrals * ratio,
      portable = b.portable * ratio;
    return {
      id: b.id,
      opening: b.stock,
      lost: b.lost,
      asked,
      won,
      refused: asked - won,
      cross,
      referrals,
      portable,
      competitive: Math.max(0, won - cross - referrals - portable),
      stock: b.retained + won,
    };
  });
  const ai = retainedAI + c.aiWeight * share,
    outside = retainedOutside + c.outsideWeight * share;
  const unserved = Math.max(0, tam - ai - outside - awards.reduce((a, b) => a + b.stock, 0));
  return { tam, ai, outside, unserved, motion, awards, aiWon: c.aiWeight * share };
}
export interface Provider {
  bank: number;
  stock: number;
  weight: number;
}
// Retained relationships follow incumbent shares, switches follow appeal.
// A failed provider leaves the contest. Continuing banks assume its book.
export function distribute(prior: Provider[], eligible: Provider[], held: number, won: number) {
  const stocks = new Map(prior.map((x) => [x.bank, x.stock]));
  let base = 0,
    weight = 0;
  for (const x of eligible) {
    base += stocks.get(x.bank) ?? 0;
    weight += x.weight;
  }
  return eligible.map((x) => ({
    ...x,
    stock:
      held * (base ? (stocks.get(x.bank) ?? 0) / base : weight ? x.weight / weight : 1 / eligible.length) +
      (weight ? (won * x.weight) / weight : 0),
  }));
}
export type CountyPool = ReturnType<typeof clearPool> & {
  county: number;
  pool: ServicePool;
  rate: number;
  base: number;
  national: number;
  initialAI: number;
  aiWeight: number;
  reach: number;
  providers: Provider[];
};

export function countyPools(cfg: ServiceConfig, m: MarketModel, i: IndustryModel, s: IndustryState, county: number, cards?:{households:number; penetration:number; attrition:number}): CountyPool[] {
  const { meta, table } = m.assets.loanTam;
  const local: Provider[] = [];
  let reach = 0;
  for (let h = Number(m.countyStart[county]); h < Number(m.countyStart[county + 1]); h++) {
    if (m.holderKind[h] !== BANK) continue;
    const b = Number(m.holderOwner[h]);
    if (Number(s.closed[b]) >= 0) continue;
    const weight = Number(s.category[b]) > 0 ? 0 : Number(m.fullService[h]) * appeal(s, b);
    local.push({ bank: b, stock: 0, weight });
    reach += weight;
  }
  const pools:CountyPool[]=meta.fees.map((f) => {
    const pool = f.id,
      t = cfg.pools[pool];
    const base = Number(table.columns[f.poolColumn]?.[county]);
    if (!Number.isFinite(base) || base < 0 || !(f.national > 0) || (pool === 'treasury') !== (f.unit === 'count'))
      throw Error('Invalid county service market');
    const tam = base / t.unit;
    const ai = (local.length || pool === 'wealth' ? tam : 0) * (t.bankShare ?? (f.nationalBanks ?? 0) / f.national);
    return {
      county,
      pool,
      base,
      national: f.national,
      tam,
      ai,
      initialAI: ai,
      outside: tam - ai,
      rate: f.switchRate / MONTHS_PER_YEAR,
      unserved: 0,
      motion: 0,
      awards: [],
      aiWon: 0,
      aiWeight: reach,
      reach,
      providers: pool === 'wealth' ? [] : distribute([], local, ai, 0),
    };
  });
  if(cards){
    const tam=cards.households*cards.penetration;
    const ai=local.length?tam*Number(cfg.pools.cards.bankShare):0;
    pools.push({county,pool:'cards',base:tam,national:0,tam,ai,initialAI:ai,outside:tam-ai,
      rate:cards.attrition,unserved:0,motion:0,awards:[],aiWon:0,aiWeight:reach,reach,
      providers:distribute([],local,ai,0)});
  }
  return pools;
}

/** What the player's desks won in a month over what they lost: client assets in dollars, and commissions a year by county, dollars. */
export interface ServiceWins {
  clients: number;
  readonly commissions: Map<number, number>;
}
export const noWins = (): ServiceWins => ({ clients: 0, commissions: new Map() });
/** Adds what a county's pool gave the player's desks this month. Its own clients' growth is won from nobody. */
export function recordWins(into: ServiceWins, cfg: ServiceConfig, p: CountyPool, growth: number) {
  if (p.pool !== 'wealth' && p.pool !== 'insurance') return;
  const won = p.awards.reduce((sum, row) => sum + row.stock - row.opening * Math.max(0, 1 + growth), 0);
  if (!won) return;
  const t = cfg.pools[p.pool];
  if (p.pool === 'wealth') into.clients += won * t.unit;
  else into.commissions.set(p.county, (into.commissions.get(p.county) ?? 0) + (won * t.fee * MONTHS_PER_YEAR) / 100);
}

function appeal(s: IndustryState, b: number) {
  return Math.max(0, 1 + Number(s.satisfaction[b]) / 100 + Number(s.brand[b]));
}

// Only the identified fiduciary slice of the carried filing rate has a
// volume denominator. Keep the rest, including combined categories, intact.
export function replaceYield(annual: number, assets: number, rate: number, volumeIncome: number) {
  return annual - rate * assets + volumeIncome;
}
export interface Replacement {
  rate: number;
  income: number;
}
export function nationalAdvisers(i: IndustryModel, s: IndustryState) {
  const providers = [];
  let book = 0,
    weight = 0;
  for (let b = 0; b < i.count; b++) {
    if (Number(s.closed[b]) >= 0) continue;
    const { balance, income } = fiduciary(i.seeds, b);
    if (!balance) continue;
    const draw = Number(s.category[b]) === 0 ? balance * appeal(s, b) : 0;
    const average = Number(i.seeds.columns[i.config.income.averageAssets]?.[b]);
    const filed = i.established[b] && average > 0 && income !== null ? income : null;
    providers.push({ b, balance, draw, rate: filed === null ? 0 : filed / average, income: filed ?? 0 });
    book += balance;
    weight += draw;
  }
  return { providers, book, weight };
}
export type Advisers = ReturnType<typeof nationalAdvisers>;
export function replacements(a: Advisers, pools: CountyPool[], unit: number, prior: Provider[]) {
  let volume = 0,
    won = 0,
    fraction = 0;
  for (const p of pools)
    if (p.pool === 'wealth') {
      volume += p.ai * unit;
      won += p.aiWon * unit;
      fraction += p.base / p.national;
    }
  const map = new Map<number, Replacement>();
  const providers = distribute(
    prior.length ? prior : a.providers.map((f) => ({ bank: f.b, stock: f.balance, weight: 0 })),
    a.providers.map((f) => ({ bank: f.b, stock: 0, weight: f.draw })),
    Math.max(0, volume - won),
    won,
  );
  if (a.book && fraction)
    a.providers.forEach((f, k) => {
      const held = providers[k]?.stock ?? 0;
      map.set(f.b, { rate: f.rate * fraction, income: (f.income * held) / f.balance });
    });
  return { map, providers };
}
