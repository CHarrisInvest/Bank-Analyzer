import { describe, expect, it, vi } from 'vitest';
import type { DecisionPatch, GameState } from '../src/index';
import { bench as banker, bounds as dealing } from '../bin/capital-markets';
import { bench as communities, bounds as lending } from '../bin/community';
import { engine as derivatives } from '../bin/customer-derivatives';
import { bench as processors } from '../bin/data-services';
import { engine as leasing, openLease } from '../bin/equipment';
import { insurerBench } from '../bin/insurer';
import { engine as acquirer, install, quote } from '../bin/merchant';
import { engine as sbaEngine, launch as openSba } from '../bin/sba';
import { arranger, openDesk as openTrusts, ticket } from '../bin/securitization';
import { engine as mortgages, funded } from '../bin/servicing';
import { engine as syndicate, mandate as panel, openDesk as openSyndications } from '../bin/syndications';
import { act, allBack, convert, eachAndEveryPair, grown, launch, money, month, nameOf, need, offer, play, sign, type Orders } from './withdraw-fixture';

// Every pair of a line's orders is signed, saved, taken back and played.
vi.setConfig({ testTimeout: 90_000 });

describe('an order of a line’s own, withdrawn alone and beside its closing, its sale and its money:', () => {
  const rest = (id = 1): Orders => ({ offer: offer(id), runoff: act('runoff', id) });
  it('syndications', () => {
    const s = openSyndications(), q = syndicate.catalog.config.syndications;
    const order = (o: object) => (x: GameState): DecisionPatch => ({ syndications: { id: 1, month: month(x), ...o } as never });
    expect(eachAndEveryPair(syndicate, s, { ...rest(), policy: order({ policy: { mode: 'manual', lead: false, hold: q.hold.standard, fee: q.fees[1] } }), renew: order({ renew: { panel: panel.panel, expires: 300, accepted: true } }), convert: convert() })('syndications.order').firsts).toEqual(['business.convert']);
  });
  it('securitization, with a pool of the bank’s loans to be sold', () => {
    const s = openTrusts();
    const order = (o: object) => (x: GameState): DecisionPatch => ({ securitization: { id: 1, month: month(x), ...o } as never });
    allBack(eachAndEveryPair(derivatives, s, { ...rest(), issue: order({ issue: ticket(s) }), renew: order({ renew: { trustee: arranger.trustee, expires: 300, accepted: true } }) }), 'securitization.order');
  });
  it('underwriting and community development', () => {
    const b = banker(), s = b.working();
    allBack(eachAndEveryPair(b.engine, s, { ...rest(), policy: (x) => ({ underwriting: { id: 1, month: month(x), policy: { ...dealing, utilization: 0.5 } } }) }), 'underwriting.order');
    const c = communities(), t = c.working();
    allBack(eachAndEveryPair(c.engine, t, { ...rest(), policy: (x) => c.order(x, { policy: { ...lending, total: 500_000_000 } }) }), 'community.order');
  });
  it('an insurer and a processing company', () => {
    const b = insurerBench(), s = b.working();
    allBack(eachAndEveryPair(b.engine, s, { ...rest(), policy: (x) => b.policy(x, { margin: 3 }), money: money([1, 'capitalize', 5_000_000]) }), 'insurer.order', 'entityOrders.capitalize');
    const p = processors(), t = p.working();
    const steps = (x: GameState): DecisionPatch => ({ dataServices: { id: 1, month: month(x), policy: { ...need(x.entityBooks?.dataServices?.[0]).policy, most: 10 } } as never });
    allBack(eachAndEveryPair(p.engine, t, { ...rest(), steps, money: money([1, 'capitalize', 5_000_000]) }), 'dataServices.order');
  });
  it('leasing, guaranteed loans, mortgages and servicing', () => {
    const l = play(leasing, openLease(), 2);
    allBack(eachAndEveryPair(leasing, l, { ...rest(), policy: (x) => ({ lease: { month: month(x), id: 1, policy: { review: true, utilization: 0.5, modify: true } } }) }), 'lease.order');
    const b = play(sbaEngine, openSba(), 2);
    allBack(eachAndEveryPair(sbaEngine, b, { ...rest(), policy: (x) => ({ sba: { month: month(x), id: 1, policy: { share: 0.5, fee: 0.0125, utilization: 1 } } }) }), 'sba.order');
    const m = play(mortgages, funded(), 2);
    allBack(eachAndEveryPair(mortgages, m, {
      ...rest(), policy: (x) => ({ mortgage: { month: month(x), id: 1, policy: { ...need(x.mortgages?.[0]).policy } } }),
      rights: (x) => ({ servicing: { month: month(x), id: 2, policy: { retain: false, limit: 0, utilization: 1 } } }),
    }), 'mortgage.order', 'servicing.order');
  });
  it('a referral raised to the next step, and an agreement with a card processor', () => {
    const s = play(acquirer, install('referral'), 2), iso = quote('iso');
    const upgrade = launch({ ...iso, merchant: { ...need(iso.merchant), upgradeFrom: 1 } });
    allBack(eachAndEveryPair(acquirer, s, { upgrade, offer: offer(), service: grown(3) }), 'business.launch', 'service.order');
    sign(acquirer, s, upgrade);
    // The closing of the first step is part of the raise, and goes with it.
    expect(acquirer.signedOrders(s).map(nameOf)).toEqual(['business.launch']);
  });
});
