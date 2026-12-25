import type {GameState} from '../src/index';
import {
  CRA_RATINGS,
  PLATFORMS,
  PLATFORM_TIERS,
  type AgencyContract,
  type BusinessTerms,
} from '@denovo/config';
import { engine, play, setup, sign } from './treasury';
import { team } from './wealth';
import { exposure } from '../src/businesses/powers';

export const mandate: AgencyContract = {
  state: 'CA',
  licenses: ['casualty', 'life', 'health'],
  expires: 180,
  carrier: 'first',
  appointmentEnd: 160,
  consent: true,
  disclosures: true,
  accepted: true,
  annuities: true,
  // Its name is its draw (2026-12-25, Stage 33): `second` fails in month 35 of this seed, in the middle of the scenes that need it; `other` in none of 200 months.
  alternate: { carrier: 'other', share: 0.25, end: 170 },
  mix: [
    { product: 'personal', share: 0.4 },
    { product: 'commercial', share: 0.3 },
    { product: 'life', share: 0.1 },
    { product: 'health', share: 0.1 },
    { product: 'benefits', share: 0.1 },
  ],
};
export function openAgency(agency = mandate, route: BusinessTerms['route'] = team, capital = 50000000, runner=engine,surplus:number=setup.surplus) {
  const engine=runner;
  const play=(s:GameState,months=1)=>engine.advance(s,{target:{months},stopOn:[]});
  const sign=(s:GameState,p:Parameters<typeof engine.submitDecisions>[1])=>{
    const r=engine.submitDecisions(s,p);
    if(!r.ok)throw Error(JSON.stringify([p,r,s.businesses.cases,s.businesses.events.at(-1)]));
  };
  const s = engine.newGame({ ...setup,surplus:surplus as typeof setup.surplus, charter: 'national' });
  sign(s, { filings: { bhc: true } });
  play(s, 4);
  const quote = engine.common(s).prices.find((p) => p.action === 'placement')?.quote;
  if (!quote) throw Error('No parent placement');
  sign(s, {
    common: {
      action: 'placement',
      authorized: true,
      issuer: 2,
      shares: 300000,
      price: quote.price,
      minimum: 1,
      settle: 6,
    },
  });
  play(s, 4);
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 200;
  s.supervision.reportDue = -1;
  s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
  sign(s, { filings: { fhc: true } });
  play(s, 2);
  const id = s.businesses.next;
  sign(s, {
    business: { action: 'launch', month: s.meta.monthIndex, id, terms: { line: 'agency', agency, route } },
  });
  play(s);
  const b = s.businesses.cases.at(-1);
  if (!b?.earliest) throw Error(JSON.stringify(b));
  play(s, b.earliest - s.meta.monthIndex);
  if (s.meta.monthIndex >= b.consent + 8)
    sign(s, { business: { action: 'renew', id, month: s.meta.monthIndex } });
  play(s);
  if (route.mode === 'buy') return s;
  sign(s, { entityOrders: [{ action: 'capitalize', month: s.meta.monthIndex, id, amount: capital }] });
  play(s);
  sign(s, { entityOrders: [{ action: 'commit', month: s.meta.monthIndex, id, amount: exposure(route) }] });
  play(s);
  if (!s.entityBooks?.services?.desks.some((d) => d.id === id))
    throw Error(JSON.stringify(s.businesses.events.at(-1)));
  return s;
}

import { agencyStudy } from '../src/businesses/agency-economics';
export function agencyExample() {
  const s = openAgency(mandate, { ...team, producers: 1 });
  play(s, 19);
  const current = engine.businesses(s).cases[0];
  const study = agencyStudy(engine.catalog.config);
  const profits = (['revenue', 'rwa'] as const).map((method) =>
    engine.profitability(s, { span: 'month', method }).health.find((x) => x.name === 'agency'),
  );
  const d = s.entityBooks?.services?.desks[0];
  if (!d) throw Error('Missing agency');
  const id = d.id;
  const period = s.meta.monthIndex - 1;
  sign(s, { business: { action: 'runoff', month: s.meta.monthIndex, id } });
  play(s, 16);
  return {
    period,
    statement: current?.agency?.statement,
    economics: current?.economics,
    profits,
    study,
    tail: s.entityBooks?.services?.desks[0]?.history
      .slice(-3)
      .map((h) => [h.stock, h.unpaid, h.queue, h.payroll]),
    discharge: s.entityBooks?.services?.desks.find((x) => x.id === id)?.completed ?? null,
  };
}
