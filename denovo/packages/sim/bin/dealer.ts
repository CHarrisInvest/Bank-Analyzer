import { batchOpening } from './batch-a';
import type { DecisionPatch } from '../src/index';
import type { WealthContract } from '@denovo/config';
import { advice, openWealth, team } from './wealth';
import { example, openBroker } from './brokerage';
import { engine, play, sign } from './treasury';
import { dealerStudy } from '../src/businesses/dealer-economics';
import { dealerStanding } from '../src/businesses/dealer';

const program = { ...example };
delete program.credit;
export const owned: WealthContract = {
  ...advice,
  dealer: {
    sec: true,
    sipc: true,
    principal: true,
    representatives: true,
    control: true,
    segregated: true,
    clearing: 'Example clearing',
    accepted: true,
    brokerage: program,
  },
};
export function openDealer() {
  return openWealth('brokerDealer', undefined, team, owned);
}
export function dealerExample() {
  const s = openDealer();
  play(s, 14);
  const d = s.entityBooks?.services?.desks[0];
  const profit = (['revenue', 'rwa'] as const).map((method) =>
    engine.profitability(s, { span: 'month', method }).health.find((x) => x.name === 'brokerDealer'),
  );
  const allocation = profit.map((r) => {
    if (!r) throw Error('Missing allocation');
    return r.allocated + r.overhead;
  });
  const study = dealerStudy(engine.catalog.config, [Number(allocation[0]), Number(allocation[1])]);
  return {
    study,
    batch: batchDealer(),
    delivery: dealerDelivery(),
    capital: dealerStanding(engine.catalog, s, 1),
    desk: d?.history.at(-1),
    view: engine.businesses(s).cases[0],
    profit,
  };
}

export function batchDealer() {
  const { e, s, broker } = batchOpening();
  const play = (months = 1) => e.advance(s, { target: { months }, stopOn: [] });
  const now = () => s.meta.monthIndex;
  const submit = (p: DecisionPatch) => {
    const r = e.submitDecisions(s, p);
    if (!r.ok)
      throw Error(
        JSON.stringify([now(), p, r, s.businesses.events.at(-1), s.organization.parent?.review?.capacity]),
      );
  };
  const id = s.businesses.next;
  const quote = e.common(s).prices.find((p) => p.action === 'placement')?.quote;
  if (!quote) throw Error('No price');
  submit({
    common: {
      action: 'placement',
      authorized: true,
      issuer: 2,
      shares: 500000,
      price: quote.price,
      minimum: 1,
      settle: now() + 2,
    },
  });
  play(3);
  submit({
    business: {
      id,
      month: now(),
      action: 'launch',
      terms: { line: 'brokerDealer', wealth: owned, route: team },
    },
  });
  play(12);
  submit({ business: { id, month: now(), action: 'renew' } });
  play();
  submit({ entityOrders: [{ id, month: now(), action: 'capitalize', amount: 100000000 }] });
  play();
  submit({ entityOrders: [{ id, month: now(), action: 'commit', amount: team.platformCents }] });
  play(13);
  const close = () => {
    const desks = s.entityBooks?.services?.desks;
    const dealer = desks?.find((d) => d.id === id)?.history.at(-1);
    const partner = desks?.find((d) => d.id === broker)?.history.at(-1);
    return {
      month: now() - 1,
      flows: dealer?.dealer,
      owned: dealer?.wealth?.total,
      legacy: partner?.wealth?.total,
      legacyShare: partner?.wealth?.provider,
      credit: partner?.custody?.debt,
      oldSweep: partner?.custody?.sweep,
      deposit: s.bank.deposits.balance[e.catalog.deposits.findIndex((p) => p.id === 'sweep_brokerage')],
      company: e.profitability(s, { span: 'month' }).health.find((x) => x.name === 'brokerDealer'),
    };
  };
  const active = close();
  submit({ business: { action: 'runoff', month: now(), id } });
  play(2);
  const continuation = close();
  if (e.hash(e.load(e.save(s))) !== e.hash(s)) throw Error('Batch recovery mismatch');
  return { active, continuation };
}

export function dealerDelivery() {
  const s = openDealer();
  if (!example.sweep) throw Error('Missing sweep');
  openBroker({ supervised: true, policy: example.policy, sweep: example.sweep }, s);
  play(s, 7);
  return [false, true, true].map((accepted) => {
    const policy = s.entityBooks?.services?.desks[0]?.policy;
    if (!policy) throw Error('Missing dealer');
    const delivery = {
      source: 2,
      provider: 'outside',
      authorized: true,
      release: true,
      consent: 0.5,
      portable: 0.8,
      disputed: 0.25,
      accepted,
    } as const;
    sign(s, {
      service: {
        month: s.meta.monthIndex,
        lines: [{ id: 1, policy: { ...policy, mode: 'manual', growth: 100 }, delivery }],
      },
    });
    play(s);
    const desks = s.entityBooks?.services?.desks;
    const to = desks?.[0]?.history.at(-1),
      from = desks?.[1]?.history.at(-1);
    const active = to?.movement;
    const received = to?.wealth?.rows.reduce((n, r) => n + r.additions, 0);
    const released = from?.wealth?.rows.reduce((n, r) => n + r.transfer, 0);
    if (active && (received !== released || received !== active.small + active.large))
      throw Error('Unbalanced delivery');
    return {
      month: to?.month,
      active,
      received,
      released,
      remaining: from?.wealth?.total,
      share: from?.wealth?.provider,
      oldSweep: from?.custody?.sweep,
      newSweep: to?.dealer?.sweep,
      placed: s.bank.deposits.balance[engine.catalog.deposits.findIndex((p) => p.id === 'sweep_brokerage')],
    };
  });
}
