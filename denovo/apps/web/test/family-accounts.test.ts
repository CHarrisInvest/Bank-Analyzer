import { describe, expect, it } from 'vitest';
import type { Engine, FamilyView, GameState } from '@denovo/sim';
import * as abl from '../../../packages/sim/bin/abl';
import { endedIn } from '../../../packages/sim/src/businesses/companies';
import * as programs from '../../../packages/sim/bin/baas';
import * as muni from '../../../packages/sim/bin/capital-markets';
import { launchCards } from '../../../packages/sim/bin/cards';
import * as clients from '../../../packages/sim/bin/correspondent';
import * as swaps from '../../../packages/sim/bin/customer-derivatives';
import * as leases from '../../../packages/sim/bin/equipment';
import { launchIssuing } from '../../../packages/sim/bin/issuing';
import { install } from '../../../packages/sim/bin/merchant';
import * as ndfi from '../../../packages/sim/bin/ndfi';
import { issue, openDesk as trusts, ticket } from '../../../packages/sim/bin/securitization';
import { engine as trustEngine } from '../../../packages/sim/bin/servicing';
import * as agent from '../../../packages/sim/bin/syndications';
import * as treasury from '../../../packages/sim/bin/treasury';
import * as warehouse from '../../../packages/sim/bin/warehouse';
import type { FamilyFigure } from '../src/screens/businesses/FamilyFigures';
import { figureRows } from '../src/screens/businesses/family/capital-markets-words';
import { cardCosts, cardIncome, cardRows, merchantCosts, merchantIncome, merchantRows } from '../src/screens/businesses/family/cards-words';
import { filesCosts, filesIncome, filesRows } from '../src/screens/businesses/family/files-words';
import { leaseCosts, leaseIncome, leaseRows, poolCosts, poolIncome, poolRows } from '../src/screens/businesses/family/pools-words';
import { short } from '../src/screens/businesses/family/rows';
import { bankCosts, bankIncome, bankRows, sponsorCosts, sponsorIncome, sponsorRows } from '../src/screens/businesses/family/sponsor-words';
import { swapCosts, swapIncome, swapRows } from '../src/screens/businesses/family/swaps-words';
import { syndicationCosts, syndicationIncome, syndicationRows } from '../src/screens/businesses/family/syndications-words';
import { costsOf, figureRows as treasuryRows } from '../src/screens/businesses/family/treasury-words';
import { BUSINESS_GAMES, marketAssets } from './business-games';

/** The result each family's page tells, against the line's own accounts, month by month at work and closing; and the lines over it, which have to come to it (Stage 35, E, round 1). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
type Months<F extends FamilyView['family']> = Extract<FamilyView, { family: F }>['months'];
interface Told { readonly result: number; readonly rows: readonly FamilyFigure[]; readonly row: string }
const told = (result: number, rows: readonly FamilyFigure[], row = 'result'): Told => ({ result, rows, row });
/** What the page has as the last month's result, in cents and as its row shows it. */
function pageOf(view: FamilyView): Told {
  const last = <T>(months: readonly T[]): T => need(months.at(-1));
  switch (view.family) {
    case 'treasury': { const m = last(view.months); return told(m.fees - costsOf(m), treasuryRows(view.months)); }
    case 'cards': { const m = last(view.months); return told(cardIncome(m) - cardCosts(m), cardRows(view.months)); }
    case 'merchant': { const m = last(view.months); return told(merchantIncome(m) - merchantCosts(m), merchantRows(view.months)); }
    case 'files': { const m = last(view.months); return told(filesIncome(m) - filesCosts(m), filesRows(view.months, view.pool)); }
    case 'sponsor': { const m = last(view.months); return told(sponsorIncome(m) - sponsorCosts(m), sponsorRows(view.months, view.hsa, view.processor !== null, view.deposits)); }
    case 'correspondent': { const m = last(view.months); return told(bankIncome(m) - bankCosts(m), bankRows(view.months)); }
    case 'leases': { const m = last(view.months); return told(leaseIncome(m) - leaseCosts(m), leaseRows(view.months), 'leaseResult'); }
    case 'pools': { const m = last(view.months); return told(poolIncome(m) - poolCosts(m), poolRows(view.months), 'poolResult'); }
    case 'swaps': { const m = last(view.months); return told(swapIncome(m) - swapCosts(m), swapRows(view.months)); }
    case 'syndications': { const m = last(view.months); return told(syndicationIncome(m) - syndicationCosts(m), syndicationRows(view.months)); }
    case 'underwriting': { const m = last(view.months); return told(m.result, figureRows(view.months, view.limits.total)); }
    default: throw new Error(view.family);
  }
}
/** The same in the accounts: before the common costs and what money costs or earns, which the page says it leaves out. */
function accountsOf(engine: Engine, s: GameState, line: string): number {
  const row = need(engine.profitability(s, { span: 'month' }).health.find((one) => one.name === line));
  return row.pretax + row.allocated + row.overhead - row.ftp;
}
function agree(engine: Engine, s: GameState, id: number, line: string): number {
  const { result, rows, row } = pageOf(need(engine.familyView(s, id)));
  expect(Math.abs(result - accountsOf(engine, s, line)), `${line}, month ${String(s.meta.monthIndex - 1)}`).toBeLessThanOrEqual(2);
  expect(need(rows.find((one) => one.id === row)).last).toBe(short(result));
  return result;
}

type Game = { readonly engine: Engine; readonly s: GameState; readonly order?: (s: GameState) => void };
const muniDesk = muni.bench(undefined, true);
const DESKS: Readonly<Record<string, () => Game>> = {
  treasury: () => ({ engine: treasury.engine, s: treasury.launch() }),
  agentCards: () => ({ engine: treasury.engine, s: launchCards() }),
  ownCards: () => ({ engine: treasury.engine, s: launchIssuing() }),
  merchantAgent: () => ({ engine: ndfi.engine, s: install('iso') }),
  merchantOwn: () => ({ engine: ndfi.engine, s: install('own') }),
  sponsor: () => ({ engine: programs.engine, s: programs.installed('baas_sponsor', true, 6).s }),
  healthSavings: () => ({ engine: programs.engine, s: programs.installed('hsa_custodian', true, 6).s }),
  clientBanks: () => ({ engine: clients.engine, s: clients.opening() }),
  funds: () => ({ engine: ndfi.engine, s: ndfi.opening() }),
  abl: () => ({ engine: abl.engine, s: abl.opening() }),
  warehouse: () => ({ engine: warehouse.engine, s: warehouse.opening() }),
  leases: () => ({ engine: leases.engine, s: leases.openLease() }),
  issues: () => { const s = trusts(); issue(s, ticket(s)); return { engine: trustEngine, s }; },
  borrowedOn: () => { const s = trusts(); issue(s, { ...ticket(s), isolated: false, fundInstead: true }); return { engine: trustEngine, s }; },
  swaps: () => { const s = swaps.openDesk(); swaps.sign(s, { swaps: { id: 1, month: s.meta.monthIndex, tickets: swaps.tickets(s) } }); return { engine: swaps.engine, s }; },
  syndications: () => ({ engine: agent.engine, s: agent.lead().s }),
  muniDealer: () => ({
    engine: muniDesk.engine, s: muniDesk.working(),
    order: (s) => { const view = need(muniDesk.engine.familyView(s, 1)); if (view.family !== 'underwriting' || view.closed !== null || view.stopped) return; const takes = muni.last(s).offers.filter((one) => view.offers.some((x) => x.issuer === one.issuer && x.why === null)).slice(0, 2).map((one) => ({ ...muni.take(one), kind: one.kind })); if (takes.length > 0) muniDesk.engine.submitDecisions(s, { underwriting: { id: 1, month: s.meta.monthIndex, takes } }); },
  }),
};
const WORK = 8, CLOSING = 6;
describe('the result of its page is what the line has in the accounts, at work and closing', () => {
  it.each(Object.keys(DESKS))('%s', (name) => {
    const { engine, s, order } = need(DESKS[name])(), { id, terms: { line } } = need(s.businesses.cases[0]), seen = new Set<number>();
    for (let month = 0; month < WORK + CLOSING; month++) {
      if (month === WORK) expect(engine.submitDecisions(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
      else if (month < WORK) order?.(s);
      engine.advance(s, { target: { months: 1 }, stopOn: [] });
      // One that is over shows its last month and no later one, and the accounts have nothing of it since.
      const ended = endedIn(s, { id });
      if (ended !== null && ended < s.meta.monthIndex - 1) expect(accountsOf(engine, s, line)).toBe(0);
      else seen.add(agree(engine, s, id, line));
    }
    expect(seen.size).toBeGreaterThan(3);
  });
  it('the two merchant companies, which pay their own part of the systems all desks share', async () => {
    const { engine, game } = BUSINESS_GAMES.served(await marketAssets(true));
    for (let month = 0; month < 3; month++) {
      for (const { id, terms: { line } } of game.businesses.cases) if (line === 'merchantSub' || line === 'merchantCompany') { agree(engine, game, id, line); expect(need(game.entityBooks?.services?.desks.find((desk) => desk.id === id)?.history.at(-1)).shared).toBeGreaterThan(0); }
      engine.advance(game, { target: { months: 1 }, stopOn: [] });
    }
  }, 60_000);
});

/** A month in which every figure is a sum of dollars of its own, so that each row shows its own exactly. */
function numbered<T>(like: T, set: object = {}): T {
  let next = 0;
  const walk = (value: unknown): unknown => (typeof value === 'number' ? (++next * 7) * 100 : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, walk(one)])) : value);
  return Object.assign(walk(like) as object, set) as T;
}
const dollars = (text: string) => { expect(text).toMatch(/^−?\$\d{1,3}(\.\d+)?$/); return Number(text.replace('−', '-').replace('$', '')); };
const month = <F extends FamilyView['family']>(name: string, _: F): Months<F>[number] => {
  const { engine, s } = need(DESKS[name])();
  engine.advance(s, { target: { months: 1 }, stopOn: [] });
  return need((need(engine.familyView(s, need(s.businesses.cases[0]).id)) as Extract<FamilyView, { family: F }>).months.at(-1)) as Months<F>[number];
};
describe('the lines over a result come to it, each with its sign', () => {
  const swept = numbered(month('sponsor', 'sponsor')), monthly = { ...swept, partner: swept.distribution + swept.processor };
  const agentMonth = numbered(month('agentCards', 'cards'), { partner: 0 }), ownMonth = numbered(month('ownCards', 'cards'), { share: 0, bounty: 0 }), banker = numbered(month('muniDealer', 'underwriting'));
  it.each<[string, readonly FamilyFigure[], string, string]>([
    ['treasury', treasuryRows([numbered(month('treasury', 'treasury'))]), 'fees partner people running interest', 'result'],
    ['cards of an issuer', cardRows([agentMonth]), 'share bounty winning people running', 'result'],
    ['own cards', cardRows([ownMonth]), 'interchange yearly interest rewards partner winning people running provision', 'result'],
    ['merchants', merchantRows([numbered(month('merchantOwn', 'merchant'))]), 'residual bounties losses checks people running', 'result'],
    ['sponsor', sponsorRows([{ ...monthly, interest: 0 }], false, true, 1), 'monthly interchange distribution processor people oversight search running', 'result'],
    ['health savings', sponsorRows([{ ...monthly, interchange: 0 }], true, true, 1), 'monthly distribution processor people oversight search running interest', 'result'],
    ['client banks', bankRows([numbered(month('clientBanks', 'correspondent'))]), 'service lending placing paid people clearing losses', 'result'],
    ['files', filesRows([numbered(month('funds', 'files'))], 'ndfi'), 'interest fees people audits running losses', 'result'],
    ['leases', leaseRows([numbered(month('leases', 'leases'))]), 'interest resale commission people running losses', 'leaseResult'],
    ['issues', poolRows([numbered(month('issues', 'pools'))]), 'gain kept marks fees borrowed issue people desk', 'poolResult'],
    ['swaps', swapRows([numbered(month('swaps', 'swaps'))]), 'fees partner execution moves people running', 'result'],
    ['syndications', syndicationRows([numbered(month('syndications', 'syndications'))]), 'fees passed partner putOff servicing people running', 'result'],
    ['dealers', figureRows([{ ...banker, result: banker.fees + banker.trading - banker.office - banker.work }], 1), 'fees trading office work', 'result'],
  ])('%s', (_, rows, over, result) => {
    const at = (id: string) => dollars(need(rows.find((row) => row.id === id)).last);
    expect(over.split(' ').reduce((sum, id) => sum + at(id), 0)).toBeCloseTo(at(result), 6);
  });
});
