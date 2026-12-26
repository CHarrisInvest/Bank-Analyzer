import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bankConfig, serviceConfig, type BusinessTerms, type EntityOrder, type ServiceEdits } from '@denovo/config';
import type { DecisionPatch, Engine, GameState } from '../src/index';
import { engine as abl, opening as openAbl } from '../bin/abl';
import { mandate as agencyTerms, openAgency } from '../bin/agency';
import { engine as programs, opening as openPrograms } from '../bin/ndfi';
import { bid, opening as openBaas } from '../bin/baas';
import { openBroker } from '../bin/brokerage';
import { bench as banker, bounds as dealing } from '../bin/capital-markets';
import { launchCards } from '../bin/cards';
import { bench as communities, bounds as lending } from '../bin/community';
import { companyBench, lineOf } from '../bin/company-lines';
import { engine as correspondent, opening as openCorrespondent } from '../bin/correspondent';
import { engine as derivatives, openDesk as openSwaps, tickets } from '../bin/customer-derivatives';
import { bench as processors, bounds as processing } from '../bin/data-services';
import { engine as leasing, openLease } from '../bin/equipment';
import { insurerBench } from '../bin/insurer';
import { launchIssuing } from '../bin/issuing';
import { install, engine as acquirer } from '../bin/merchant';
import { engine as sbaEngine, launch as openSba } from '../bin/sba';
import { arranger, openDesk as openTrusts, ticket } from '../bin/securitization';
import { engine as mortgages, exit as closeServicing, funded } from '../bin/servicing';
import { engine as syndicate, openDesk as openSyndications } from '../bin/syndications';
import { engine, launch as openTreasury, play, terms as clientTerms } from '../bin/treasury';
import { openTrust } from '../bin/trust';
import { engine as warehouse, opening as openWarehouse } from '../bin/warehouse';
import { openWealth } from '../bin/wealth';
import { everyWithdrawal, nameOf, refOf, type Outcome } from './withdraw-fixture';

function need<T>(v: T | undefined | null): T {
  if (v === undefined || v === null) throw Error('Missing evidence');
  return v;
}
const month = (s: GameState) => s.meta.monthIndex;
const deskOf = (s: GameState, id = 1) => need(s.entityBooks?.services?.desks.find((d) => d.id === id));
const act = (action: 'runoff' | 'restart' | 'renew' | 'cancel', id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action } });
const offer = (id = 1) => (s: GameState): DecisionPatch => ({ business: { id, month: month(s), action: 'offer', share: 0.5, askingCents: 1_000_000 } });
const service = (row: Partial<ServiceEdits['lines'][number]>, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: deskOf(s, id).policy, ...row }] } });
const grown = (growth: number, id = 1) => (s: GameState): DecisionPatch => ({ service: { month: month(s), lines: [{ id, policy: { ...deskOf(s, id).policy, growth } }] } });
const handover = (key: 'agencyTransfer' | 'trustTransfer' | 'wealthTransfer', counterparty = 'successor') => (s: GameState): DecisionPatch => ({
  [key]: { action: 'transfer', id: 1, month: month(s), counterparty, cost: 0, clientConsent: true, successorQualified: true },
});
const on = (e: Engine, s: GameState, ...patches: DecisionPatch[]) => {
  for (const p of patches) expect(e.submitDecisions(s, p), JSON.stringify(p)).toMatchObject({ ok: true });
  return e.advance(s, { target: { months: 1 }, stopOn: [] });
};

interface Scene {
  readonly engine: Engine;
  readonly s: GameState;
  /** Orders of the coming month, each taken alone, then in pairs both ways round. */
  readonly orders: Readonly<Record<string, (s: GameState) => DecisionPatch>>;
}
const seen = new Map<string, Outcome[]>();
/** Every order alone, and beside every other in both orders of signing. */
function scene(name: string, kinds: readonly string[], open: () => Scene) {
  it(name, () => {
    const { engine: e, s, orders } = open();
    const bytes = e.save(s), base = e.load(bytes), given = Object.values(orders).map((make) => make(base));
    const ask = (patches: DecisionPatch[]) => {
      const out = everyWithdrawal(e, bytes, patches);
      for (const o of out) seen.set(nameOf(o.order), [...(seen.get(nameOf(o.order)) ?? []), o]);
      return out;
    };
    for (const [i, a] of given.entries()) {
      const alone = ask([a]);
      expect(alone.length, Object.keys(orders)[i]).toBeGreaterThan(0);
      for (const [j, b] of given.entries()) if (i !== j) ask([a, b]);
    }
    for (const kind of kinds) expect(seen.has(kind), kind).toBe(true);
  }, 120_000);
}

describe('an order withdrawn before its month is played leaves the game as if it had never been signed', () => {
  scene('a service desk: its price and growth, a price asked for it, its closing, and the first boxes of an office', ['service.order', 'business.offer', 'business.runoff', 'treasury.boxes'], () => {
    const s = openTreasury();
    play(s, 2);
    return { engine, s, orders: {
      service: grown(40), offer: offer(), runoff: act('runoff'), addon: act('runoff', 3),
      boxes: (x) => ({ treasury: { action: 'boxes', month: month(x), terms: { office: 0, capacity: 100, rent: 1000, mode: 'manual' } } }),
      allocation: (x) => ({ allocation: { month: month(x), method: 'rwa' } as unknown as NonNullable<DecisionPatch['allocation']> }),
    } };
  });
});
void [abl, openAbl, agencyTerms, openAgency, programs, openPrograms, bid, openBaas, openBroker, banker, dealing, launchCards, communities, lending, companyBench, lineOf, correspondent, openCorrespondent, derivatives, openSwaps, tickets, processors, processing, leasing, openLease, insurerBench, launchIssuing, install, acquirer, sbaEngine, openSba, arranger, openTrusts, ticket, mortgages, closeServicing, funded, syndicate, openSyndications, clientTerms, openTrust, warehouse, openWarehouse, openWealth, afterAll, beforeAll, bankConfig, serviceConfig, handover, on, refOf];
export type X = BusinessTerms | EntityOrder;
