import {
  CRA_RATINGS,
  PLATFORMS,
  PLATFORM_TIERS,
  type BusinessTerms,
  type WealthContract,
} from '@denovo/config';
import type { GameState } from '../src/index';
import { engine, play, setup, sign } from './treasury';
import { wealthStudy } from '../src/businesses/wealth-economics';
import { annualAdvice, bankShare } from '../src/businesses/wealth';
import { exposure } from '../src/businesses/powers';

export const advice: WealthContract = {
  qualified: true,
  equity: 0.6,
  large: 0.25,
  schedule: 'tiered',
  fund: 0,
  model: 0,
  expires: 240,
};
export const network: WealthContract = {
  ...advice,
  schedule: 'blended',
  network: {
    licensedProvider: true,
    separatePremises: true,
    disclosures: true,
    referralsOnly: true,
    accepted: true,
  },
};
export const partner = {
  mode: 'partner',
  counterparty: 'outside',
  bankShare: 0.35,
  setupCents: 500000,
} as const;
export const team = { mode: 'build', platformCents: 1000000, producers: 2, rampMonths: 6 } as const;
export function applyWealth(
  line = 'privateBanking',
  existing?: GameState,
  route: BusinessTerms['route'] = line === 'networking' ? partner : team,
  wealth = line === 'networking'
    ? network
    : line === 'privateBanking'
      ? advice
      : { ...advice, fund: 0.4, model: 0.2 },
) {
  const s = existing ?? engine.newGame({ ...setup, charter: 'national' });
  if (!existing) {
    if (line === 'ria' || line==='brokerDealer') {
      sign(s, { filings: { bhc: true } });
      play(s, 4);
      const quote = engine.common(s).prices.find((p) => p.action === 'placement')?.quote;
      if (!quote) throw Error('No parent placement');
      sign(s, {
        common: {
          action: 'placement',
          authorized: true,
          issuer: 2,
          shares: line==='brokerDealer'?1000000:300000,
          price: quote.price,
          minimum: 1,
          settle: s.meta.monthIndex + 2,
        },
      });
      play(s, 4);
    } else play(s);
  }
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 200;
  s.supervision.reportDue = -1;
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  const id = s.businesses.next;
  sign(s, { business: { action: 'launch', terms: { line, wealth, route }, id, month: s.meta.monthIndex } });
  play(s);
  const b = s.businesses.cases.at(-1);
  if (!b?.earliest) throw Error(JSON.stringify(b));
  play(s, b.earliest - s.meta.monthIndex);
  if (s.meta.monthIndex >= b.consent + 8)
    sign(s, { business: { action: 'renew', id, month: s.meta.monthIndex } });
  play(s);
  return s;
}
export function openWealth(
  line='privateBanking',
  existing?:GameState,
  route:BusinessTerms['route']=line==='networking'?partner:team,
  wealth?:WealthContract,
){
  const s=applyWealth(line,existing,route,wealth);
  const id=s.businesses.next-1;
  if (line === 'advisory' || line === 'ria' || line==='brokerDealer') {
    sign(s, { entityOrders: [{ action: 'capitalize', id, month: s.meta.monthIndex, amount: line==='brokerDealer'?150000000:20000000 }] });
    play(s);
  }
  if (s.meta.monthIndex < 11) play(s, 11 - s.meta.monthIndex);
  sign(s, { entityOrders: [{ action: 'commit', id, month: s.meta.monthIndex, amount: exposure(route) }] });
  play(s);
  if (!s.entityBooks?.services?.desks.some((d) => d.id === id))
    throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
}
export function wealthExample() {
  const c = engine.catalog.config;
  const examples = ['networking', 'privateBanking', 'ria'].map((line) => {
    const s = openWealth(line);
    // Preserve cash for wind-down with separately voted equity before runoff.
    // No advance or support after the exit instruction.
    for (let month = 0; month < (line === 'ria' ? 6 : 14); month++) {
      if (line === 'ria' && month % 2 === 0)
        sign(s, {
          entityOrders: [{ action: 'capitalize', id: 1, amount: 15000000, month: s.meta.monthIndex }],
        });
      play(s);
    }
    const view = engine.businesses(s).cases[0];
    const reports = (['revenue', 'rwa'] as const).map((method) => {
      const r = engine.profitability(s, { method, span: 'month' });
      return { method, line: r.health.find((l) => l.name === line), totals: r.totals };
    });
    const filing = engine.statements(s, { span: 'month' }).schedules?.wealth;
    sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
    play(s);
    if (line === 'ria')
      sign(s, {
        wealthTransfer: {
          action: 'transfer',
          id: 1,
          month: s.meta.monthIndex,
          counterparty: 'successor',
          cost: 0,
          clientConsent: true,
          successorQualified: true,
        },
      });
    play(s, 71);
    const desk = s.entityBooks?.services?.desks[0];
    return { line, view, reports, filing, completed: desk?.completed, history: desk?.history };
  });
  return {
    anchors: [
      annualAdvice(c, 10000000000, 1, 'blended'),
      annualAdvice(c, 600000000, 1, 'tiered'),
      bankShare(10000000, 0.3),
      bankShare(10000000, 0.4),
    ],
    examples,
    study: wealthStudy(c),
  };
}
