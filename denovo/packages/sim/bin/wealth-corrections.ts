import { serviceConfig } from '@denovo/config';
import { engine, play, sign } from './treasury';
import { advice, network, partner, openWealth } from './wealth';
import { wealthCurves } from '../src/businesses/wealth-economics';

export function portableBook(large: number, ample: boolean) {
  const route = {
    mode: 'liftout',
    producers: ample ? 12 : 2,
    rampMonths: 1,
    signingCents: 1000000,
    guaranteesCents: 1000000,
    portableClients: 10,
    disputeRisk: 0.2,
    attrition: 0.25,
  } as const;
  const s = openWealth('privateBanking', undefined, route, { ...advice, large });
  if (ample) for (const p of s.entityBooks?.services?.markets ?? []) if (p.pool === 'wealth') p.rate = 0.1;
  sign(s, {
    service: {
      month: s.meta.monthIndex,
      lines: [{ id: 1, policy: { ...serviceConfig.defaults, growth: ample ? 1440 : 240, utilization: 1 } }],
    },
  });
  play(s, 8);
  return s;
}
export function reviewedBook(minimumAssets: number, afterMonths = 4) {
  if (!network.network) throw Error('Missing agreement');
  const terms = { ...network, network: { ...network.network, review: { afterMonths, minimumAssets } } };
  const s = openWealth('networking', undefined, partner, terms);
  play(s, afterMonths);
  return s;
}

// Isolate the date boundary with a qualified team and an empty book.
// Hold everything except the commissioning date and election constant.
export function commissionQuotes() {
  const w = {
    accounts: 0,
    total: 0,
    providerAssets: 0,
    fund: 0,
    model: 0,
    gross: 0,
    billed: 0,
    income: 0,
    referrals: 0,
    reversal: 0,
  };
  const h = {
    month: 20,
    policy: { ...serviceConfig.defaults, utilization: 1 },
    authority: true,
    staffing: true,
    funding: true,
    operational: true,
    stock: 0,
    opening: 0,
    lost: 0,
    backlog: 0,
    unitCost: 0,
    step: 0,
    payout: 0,
  };
  const quote = (fund: number, wait: number) => {
    const terms = { ...advice, schedule: 'blended' as const, large: 0, fund };
    const live = { paid: h.month - 2 + wait, h, w, terms, active: true, ftp: 0, expense: 300000 };
    const model = {
      current: 0,
      capacity: 100,
      share: 1,
      prices: 1,
      fixed: 300000,
      upfront: 2000000,
      ramp: 1,
    };
    return wealthCurves(engine.catalog.config, model, live)[2];
  };
  return { early: quote(0.4, 1), ready: quote(0.4, 0), advice: quote(0, 0) };
}
export function wealthCorrections() {
  const mixes = [0, 0.5, 1, 1].map((large, i) => {
    const ample = i !== 3;
    const s = portableBook(large, ample);
    const h = s.entityBooks?.services?.desks[0]?.history.find((h) => h.moved);
    return {
      large,
      ample,
      offered: h?.portable,
      won: h?.wealth?.portable,
      countyUnits: h?.moved,
      cross: h?.wealth?.cross,
      attorney: h?.wealth?.attorney,
      cpa: h?.wealth?.cpa,
      marketing: h?.wealth?.marketingWins,
    };
  });
  const short = openWealth('networking', undefined, partner, { ...network, expires: 18 });
  play(short, 5);
  const expiry = engine.businesses(short).cases[0]?.economics?.curves;
  const s = reviewedBook(10000000000);
  play(s, 75);
  const d = s.entityBooks?.services?.desks[0];
  return {
    mixes,
    expiry,
    commission: commissionQuotes(),
    provider: { exit: d?.exit, completed: d?.completed, history: d?.history.slice(3, 6) },
  };
}
