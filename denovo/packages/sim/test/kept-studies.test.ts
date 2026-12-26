import { bankConfig, type BusinessTerms } from '@denovo/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { createEngine, GameState } from '../src/index';
import * as pools from '../src/businesses/abs-economics';
import * as programs from '../src/businesses/baas-economics';
import * as mandates from '../src/businesses/capital-markets-economics';
import * as funds from '../src/businesses/community-economics';
import { deskEconomics, templateQuote } from '../src/businesses/economics';
import * as insurers from '../src/businesses/insurer-economics';
import { insurerOutlook } from '../src/businesses/insurer-outlook';
import { lineStudies, resources } from '../src/businesses/line-studies';
import { profile } from '../src/businesses/powers';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';
import { stormAssets } from '../bin/insurer-market';

/**
 * Every use of `businesses/kept.ts`: a study is made once for what it reads, and made again as soon as any one of those facts is
 * another (STATUS 46). A fact left out of a key would show a bank the study of an earlier month, or of another line.
 */
type Engine = ReturnType<typeof createEngine>;
interface Open { readonly s: GameState; readonly engine: Engine }
type Study = 'economics' | 'programCurves' | 'studyIssues' | 'studyMandates' | 'studyCommunity' | 'studyInsurer';
const spied = {
  economics: () => vi.spyOn(pools, 'economics'), programCurves: () => vi.spyOn(programs, 'programCurves'), studyIssues: () => vi.spyOn(mandates, 'studyIssues'), studyMandates: () => vi.spyOn(mandates, 'studyMandates'),
  studyCommunity: () => vi.spyOn(funds, 'studyCommunity'), studyInsurer: () => vi.spyOn(insurers, 'studyInsurer'),
};
afterEach(() => {
  vi.restoreAllMocks();
});
/** Asks of one state twice, and of each other once: how often the study was made for each. The first state is asked again before every other, so that only the last answer differs from it. */
function made<T>(study: Study, base: T, ask: (of: T) => unknown, others: Readonly<Record<string, T>>, once = 1) {
  const spy = spied[study](), calls = (of: T) => {
    spy.mockClear();
    ask(of);
    return spy.mock.calls.length;
  };
  ask(base);
  expect(calls(base), 'asked again').toBe(0);
  for (const [fact, other] of Object.entries(others)) {
    ask(base);
    expect([fact, calls(other)]).toEqual([fact, once]);
  }
}
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const strong = b.opening();
const changed = (s: GameState, change: (x: GameState) => unknown): GameState => {
  const x = structuredClone(s);
  change(x);
  return x;
};
const well = need(bankConfig.capital.pca.find((x) => x.category === 'wellCapitalized')?.total);
/** Each of these moves one of the three figures of what the bank has, and leaves the other two. */
const BANK = {
  capital: (x: GameState) => Object.assign(need(x.bank.capital), { totalCapital: need(x.bank.capital).totalCapital + 1_000_000 * well, riskWeightedAssets: need(x.bank.capital).riskWeightedAssets + 1_000_000 }),
  headroom: (x: GameState) => Object.assign(need(x.bank.capital), { riskWeightedAssets: need(x.bank.capital).riskWeightedAssets - 5_000_000 }),
  cash: (x: GameState) => Object.assign(need(x.summaries.at(-1)), { cash: need(x.summaries.at(-1)).cash + 1_000_000 }),
};
const rates = (x: GameState) => Object.assign(x, { rates: { ...x.rates, curveYields: x.rates.curveYields.map((y) => y + 0.01) } });
const sofr = (x: GameState) => Object.assign(x, { rates: { ...x.rates, sofr: x.rates.sofr + 0.001 } });
it('has a bank whose capital, room and cash move one at a time', () => {
  const p = profile(b.c, 'muniDealer'), of = (x: GameState) => resources(b.c, x, p), base = of(strong);
  for (const [key, change] of Object.entries(BANK)) {
    const now = of(changed(strong, change));
    expect((['capital', 'headroom', 'cash'] as const).filter((one) => now[one] !== base[one])).toEqual([key]);
  }
});

describe('a study made before a launch', () => {
  interface Asked { readonly s: GameState; readonly line: string; readonly terms: BusinessTerms }
  const ask = ({ s, line, terms }: Asked) => lineStudies(b.c, s, null, profile(b.c, line), terms);
  const told = (s: GameState) => changed(s, (x) => Object.assign(x, { entityBooks: { ...x.entityBooks, services: { desks: [], ...x.entityBooks?.services, markets: [{ pool: 'insurance', rate: 0.01 }] } } }));
  const base = (line: string, mode: 'build' | 'partner' = 'build', s = strong): Asked => ({ s, line, terms: need(b.engine.launchProposal(s, line, mode)).terms });
  const route = (one: Asked, part: object): Asked => ({ ...one, terms: { ...one.terms, route: { ...one.terms.route, ...part } } as BusinessTerms });
  const state = (one: Asked, change: (x: GameState) => unknown): Asked => ({ ...one, s: changed(one.s, change) });
  const partner = (one: Asked, bankShare: number) => route({ ...one, terms: need(b.engine.launchProposal(strong, one.line, 'partner')).terms }, { bankShare });

  // Twice each time: in ordinary times and in the adverse case, which are two studies.
  it('of sales of loan pools is made again for another team and another share', () => {
    const one = base('securitization');
    made('economics', one, ask, { team: route(one, { producers: 2 }), share: partner(one, 0.7) }, 2);
    made('economics', partner(one, 0.7), ask, { share: partner(one, 0.6) }, 2);
  });
  it('of bond issues is made again for another line, team, share, setup, capital, room, cash and day’s rates', () => {
    const one = base('muniDealer');
    made('studyIssues', one, ask, {
      team: route(one, { producers: 2 }), share: partner(one, 0.7), setup: route(one, { platformCents: 1 }), rates: state(one, rates), funding: state(one, sofr),
      ...Object.fromEntries(Object.entries(BANK).map(([key, change]) => [key, state(one, change)])),
    }, 2);
    made('studyIssues', partner(one, 0.7), ask, { share: partner(one, 0.6) }, 2);
  });
  it('of mandates is another study than that of bond issues, at the same team, setup and money', () => {
    const issues = route(base('muniDealerCompany'), { platformCents: 5_000_000, rampMonths: 1 }), one = { ...issues, line: 'investmentBank', terms: { ...base('investmentBank').terms, route: issues.terms.route } };
    ask(issues);
    const spy = spied.studyMandates();
    ask(one);
    expect(spy).toHaveBeenCalledTimes(2);
    made('studyMandates', one, ask, { team: route(one, { producers: 2 }), setup: route(one, { platformCents: 1 }), rates: state(one, rates) }, 2);
  });
  it('of an insurer is made again for the day’s rates, how many change insurer, setup, teams, share and room', () => {
    const one = base('insurer', 'build', told(strong)), free = (x: GameState) => Object.assign(need(need(x.organization.parent).review), { capacity: need(need(x.organization.parent).review).capacity - 1_000_000 });
    made('studyInsurer', one, ask, {
      rates: state(one, rates), changing: state(one, (x) => Object.assign(need(x.entityBooks?.services?.markets[0]), { rate: 0.02 })), setup: route(one, { platformCents: 1 }), teams: route(one, { producers: 2 }),
      share: partner(one, 0.7), room: state(one, free),
    }, 2);
    made('studyInsurer', partner(one, 0.7), ask, { share: partner(one, 0.6) }, 2);
  });
  it('of community development is made again for the bank’s size, setup, share and the day’s rates', () => {
    const one = base('communityDesk'), cash = b.c.chart.leafByCode.get(b.c.roles.cash);
    made('studyCommunity', one, ask, { assets: state(one, (x) => { x.bank.ledger.balances[need(cash)] = Number(x.bank.ledger.balances[need(cash)]) + 1_000_000; }), setup: route(one, { platformCents: 1 }), share: partner(one, 0.7), rates: state(one, rates) }, 2);
    made('studyCommunity', partner(one, 0.7), ask, { share: partner(one, 0.6) }, 2);
  });
  it('of a sponsor bank’s programs is made again for prices, pay, team, share, the day’s rates and fees, and the kind of program', () => {
    const quote = ({ s, line, terms }: Asked) => templateQuote(b.c, s, { id: line, modes: ['build'] }, b.engine.markets, undefined, terms), one = base('baas_sponsor'), hsa = base('hsa_custodian');
    const savings = b.c.deposits.findIndex((p) => p.id === 'hsa');
    made('programCurves', one, quote, {
      prices: state(one, (x) => { x.staff.prices *= 1.1; }), pay: state(one, (x) => { x.staff.payIndex *= 1.1; }), team: route(one, { producers: 9 }), rates: state(one, (x) => { x.rates = { ...x.rates, fedFunds: x.rates.fedFunds + 0.01, sofr: x.rates.sofr + 0.01, curveYields: x.rates.curveYields.map((y) => y + 0.01) }; }),
      interchange: state(one, (x) => { x.bank.fees.covered = !x.bank.fees.covered; }), kind: { ...one, line: 'prepaid_payroll' },
    });
    made('programCurves', hsa, quote, { savings: state(hsa, (x) => { x.bank.deposits.rate[savings] = Number(x.bank.deposits.rate[savings]) + 0.01; }) });
    const shared = ({ s, terms }: Asked) => templateQuote(b.c, s, { id: 'baas_sponsor', modes: ['partner'] }, b.engine.markets, undefined, terms);
    made('programCurves', partner(one, 0.7), shared, { share: partner(one, 0.6) });
  });
});

describe('the study of a business at work', () => {
  /** The line at work with a close behind it, its part of the bank's common costs more than nothing. */
  const open = async (line: string): Promise<Open> => {
    if (line in DESKS) {
      const one = (await need((DESKS as unknown as Record<string, () => Promise<Open>>)[line])());
      one.engine.advance(one.s, { target: { months: 1 }, stopOn: [] });
      return one;
    }
    const s = structuredClone(strong), [id = 0] = b.authorize(s, lineOf(line));
    b.form(s, id);
    b.open(s, id);
    b.play(s, 4);
    return { s, engine: b.engine };
  };
  const item = (x: GameState, line: string) => need(x.businesses.cases.find((one) => one.terms.line === line));
  const share = (line: string, bankShare: number) => (x: GameState) => Object.assign(item(x, line).terms, { route: { mode: 'partner', counterparty: 'outside1', bankShare, setupCents: 0 } });
  const common = (x: GameState) => { x.management.history = []; };
  const others = (s: GameState, changes: Readonly<Record<string, (x: GameState) => unknown>>) => Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, changed(s, change)]));

  it('is made again for a securitization desk of another team, share, kind of loan and part of the common costs', async () => {
    const { s, engine } = await open('securitization'), ask = (x: GameState) => engine.breakEvens(x), desk = (x: GameState) => need(x.entityBooks?.trusts?.[0]);
    made('economics', s, ask, others(s, {
      team: (x) => { desk(x).seats = 2; }, share: share('securitization', 0.7), common, kind: (x) => { need(desk(x).history.at(-1)).placed = { tape: { t: { kind: 'mortgage', amount: 1 } } } as never; },
    }));
    const shared = changed(s, share('securitization', 0.7));
    made('economics', shared, ask, others(shared, { share: share('securitization', 0.6) }));
  }, 60_000);
  it('is made again for a municipal dealer of another team, share, size, spread, money, day’s rates and part of the common costs', async () => {
    const { s, engine } = await open('muniDealer'), ask = (x: GameState) => engine.breakEvens(x), desk = (x: GameState) => need(x.entityBooks?.underwriters?.[0]);
    const dealt = (par: number, spread: number) => (x: GameState) => { need(desk(x).history.at(-1)).deals = [{ mandate: { par, spread } }] as never; };
    const one = changed(s, dealt(1_000_000_000, 0.007));
    made('studyIssues', one, ask, others(one, { team: (x) => { desk(x).seats = 2; }, share: share('muniDealer', 0.7), common, size: dealt(1_100_000_000, 0.007), spread: dealt(1_000_000_000, 0.008), rates, funding: sofr, ...BANK }));
    const shared = changed(one, share('muniDealer', 0.7));
    made('studyIssues', shared, ask, others(shared, { share: share('muniDealer', 0.6) }));
  }, 60_000);
  it('is another for an investment bank than for a municipal dealer on the same team, money and work', async () => {
    const { s, engine } = await open('muniDealerCompany'), other = changed(s, (x) => { Object.assign(item(x, 'muniDealerCompany').terms, { line: 'investmentBank' }); });
    engine.breakEvens(changed(s, common));
    const spy = spied.studyMandates();
    engine.breakEvens(changed(other, common));
    expect(spy).toHaveBeenCalledTimes(1);
  }, 60_000);
  it('is made again for an insurer at other rates, with other customers to win, teams, price, share, room and part of the common costs', async () => {
    const { s, engine } = await open('insurer'), ask = (x: GameState) => engine.breakEvens(x), desk = (x: GameState) => need(x.entityBooks?.insurers?.[0]), parent = (x: GameState) => need(need(x.organization.parent).review);
    made('studyInsurer', s, ask, others(s, {
      rates, changing: (x) => { need(desk(x).book).rate *= 2; }, teams: (x) => { desk(x).seats = 2; }, price: (x) => { need(need(desk(x).history.at(-1)).work).price = 'premium'; }, share: share('insurer', 0.7), common,
      room: (x) => Object.assign(parent(x), { capacity: parent(x).capacity - 1_000_000 }),
    }));
    const shared = changed(s, share('insurer', 0.7));
    made('studyInsurer', shared, ask, others(shared, { share: share('insurer', 0.6) }));
    // What an insurer of the usual size comes to, beside it.
    const usual = (x: GameState) => insurerOutlook(engine.catalog, x, item(x, 'insurer'), desk(x));
    made('studyInsurer', s, usual, others(s, { rates, changing: (x) => { need(desk(x).book).rate *= 2; }, setup: (x) => Object.assign(item(x, 'insurer').terms.route, { platformCents: 1 }) }));
  }, 60_000);
  it('is made again for a community development desk of another size of bank, share, day’s rates and part of the common costs', async () => {
    const { s, engine } = await open('communityDesk'), ask = (x: GameState) => engine.breakEvens(x), cash = need(engine.catalog.chart.leafByCode.get(engine.catalog.roles.cash));
    made('studyCommunity', s, ask, others(s, { assets: (x) => { x.bank.ledger.balances[cash] = Number(x.bank.ledger.balances[cash]) + 1_000_000; }, share: share('communityDesk', 0.7), rates, common }));
    const shared = changed(s, share('communityDesk', 0.7));
    made('studyCommunity', shared, ask, others(shared, { share: share('communityDesk', 0.6) }));
  }, 60_000);
  it('is made afresh each time for a sponsor bank’s own desk, which keeps none', async () => {
    const { s, engine } = await open('baas_sponsor'), spy = spied.programCurves(), desk = need(s.entityBooks?.services?.desks[0]);
    deskEconomics(engine.catalog, s, desk);
    deskEconomics(engine.catalog, s, desk);
    expect(spy).toHaveBeenCalledTimes(2);
  }, 60_000);
});
