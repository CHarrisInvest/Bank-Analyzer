import { bankConfig, serviceConfig, servicePools } from '@denovo/config';
import type { EngineAssets } from '../src/game/state';
import { clearPool, filingEvidence, countyPools, nationalAdvisers } from '../src/businesses/demand';
import { serviceCosts } from '../src/businesses/service';
import { createEngine } from '../src/game/loop';
import { createIndustryState } from '../src/industry/state';
import { marketRatesFromMacro } from '../src/bank/market-rates';

export function serviceExample(assets: EngineAssets) {
  const engine = createEngine(bankConfig, { assets, checkInvariants: true });
  const { markets, industry } = engine;
  if (!markets || !industry) throw Error('County markets required');
  const rates = marketRatesFromMacro({
    fedFundsEffective: 0.0363,
    interestOnReserves: 0.0365,
    sofr: 0.0363,
    primeRate: 0.0675,
    mortgage30y: 0.0649,
    treasury3m: 0.0381,
    treasury6m: 0.0391,
    treasury1y: 0.0391,
    treasury2y: 0.0411,
    treasury5y: 0.0421,
    treasury10y: 0.0447,
    treasury30y: 0.0495,
  });
  const rivals = createIndustryState(industry, rates);
  const totals = servicePools.map((pool) => ({
    pool,
    national: 0,
    county: 0,
    ai: 0,
    outside: 0,
    player: 0,
    unserved: 0,
    motion: 0,
    refused: 0,
  }));
  const advisers = nationalAdvisers(industry, rivals);
  for (let county = 0; county < markets.counties; county++) {
    for (const p of countyPools(serviceConfig, markets, industry, rivals, county)) {
      const t = totals.find((t) => t.pool === p.pool);
      if (!t) throw Error('Missing fee pool');
      const unit = serviceConfig.pools[p.pool].unit;
      const r = clearPool(
        {
          ...p,
          aiWeight: p.pool === 'wealth' ? (p.reach * advisers.weight) / advisers.book : p.reach,
          outsideWeight: serviceConfig.outsideWeight,
        },
        county === 0 ? [{ id: 1, stock: 0, churn: 0, weight: 1, room: 1, cross: 0, referrals: 0, portable: 0 }] : [],
        0,
      );
      t.national = p.national;
      t.county += p.base;
      t.ai += r.ai * unit;
      t.outside += r.outside * unit;
      t.player += (r.awards[0]?.won ?? 0) * unit;
      t.unserved += r.unserved * unit;
      t.motion += r.motion * unit;
      t.refused += (r.awards[0]?.refused ?? 0) * unit;
    }
  }
  return {
    data: assets.dataVersion,
    evidence: filingEvidence(industry.seeds),
    counties: markets.counties,
    illustration: 'Opening stocks and an invented one-client bid in county zero. Native units, no booked revenue.',
    totals: totals.map((t) => ({
      ...t,
      rounding: t.national - t.county,
      residual: t.county - t.ai - t.outside - t.player - t.unserved,
    })),
    example: clearPool(
      { tam: 100, ai: 50, outside: 40, unserved: 0, rate: 0.1, aiWeight: 1, outsideWeight: 1 },
      [{ id: 1, stock: 10, churn: 0.2, weight: 2, room: 3, cross: 2, referrals: 1, portable: 0 }],
      0,
    ),
    costs: serviceCosts(serviceConfig, serviceConfig.pools.treasury, 110, 10, 100, 1, 'standard', 1),
  };
}
