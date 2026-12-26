import { bankConfig, clientsUi, clientsUiFrom, trustUi, trustUiFrom, wealthUi, wealthUiFrom, withService, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { attach, openTrust } from '../bin/trust';
import { engine, play, sign } from '../bin/treasury';
import { openBroker } from '../bin/brokerage';
import { openWealth } from '../bin/wealth';
import { electedTerms } from '../src/businesses/addon-trees';
import type { DecisionPatch, GameState, TrustTeam, TrustView, WealthTeam, WealthView } from '../src/index';

/** What the screens of the trust department, its services, the investment program and the advisers read (Stage 35, E7): the desks' own records, the money that adds up, and an order as the month carries it out. */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const made = new Map<string, Uint8Array>();
const MAKE: Record<string, () => GameState> = {
  trust: () => { const s = openTrust(); for (const line of ['estate', 'custody', 'institutional', 'retirement', 'collective']) attach(s, line); play(s, 4); return s; },
  networking: () => { const s = openWealth('networking'); play(s, 6); return s; },
  program: () => { const s = openBroker(); play(s, 6); return s; },
  privateBanking: () => { const s = openWealth(); play(s, 8); return s; },
  ria: () => { const s = openWealth('ria'); play(s, 4); return s; },
};
const game = (name: string) => { const bytes = made.get(name) ?? engine.save(need(MAKE[name])()); made.set(name, bytes); return engine.load(bytes); };
const trustOf = (s: GameState, id = 1) => need(engine.familyView(s, id)) as TrustView, wealthOf = (s: GameState) => need(engine.familyView(s, 1)) as WealthView;
const deskOf = (s: GameState) => need(s.entityBooks?.services?.desks.find((d) => d.id === 1)), closeOf = (s: GameState) => need(deskOf(s).history.at(-1));
const WEALTH = ['networking', 'program', 'privateBanking', 'ria'];

describe('the words of trust and wealth', () => {
  it('follow the figures of the config wherever they are told', () => {
    const { trust, wealth, brokerage } = bankConfig, changed: BankConfig = { ...bankConfig, trust: { ...trust, blended: 0.0125, minimum: 420000, referralCost: 45000, participants: 250 }, wealth: { ...wealth, blended: 0.0095, fund: 0.004 }, brokerage: { ...brokerage, oversight: 77700, commission: 900 } };
    for (const [was, now, before, after] of [
      [trustUi, trustUiFrom(changed), 'pays 0.75% a year', 'pays 1.25% a year'], [trustUi, trustUiFrom(changed), '$3,000 a year at least', '$4,200 a year at least'], [trustUi, trustUiFrom(changed), 'with 100 members', 'with 250 members'],
      [wealthUi, wealthUiFrom(changed), '0.8% a year on what', '0.95% a year on what'], [wealthUi, wealthUiFrom(changed), 'earns 0.2% a year more', 'earns 0.4% a year more'], [wealthUi, wealthUiFrom(changed), 'watched over for $300', 'watched over for $777'], [wealthUi, wealthUiFrom(changed), '$5 for a trade', '$9 for a trade'],
    ] as const) {
      expect(JSON.stringify(was)).toContain(before);
      expect(JSON.stringify(now)).toContain(after);
      expect(JSON.stringify(now)).not.toContain(before);
    }
    expect(JSON.stringify(clientsUiFrom({ ...bankConfig, trust: { ...trust, withdrawal: 0.031 } }))).toContain('about 3.1% a year');
    for (const words of [trustUi, wealthUi, clientsUi]) expect(JSON.stringify(words)).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});

/** Every part of the assets' movement, in and out. */
const adds = (f: NonNullable<TrustView['flows']>['last']) => f.opening + f.joined + f.added - f.paid - f.withdrawn - f.left - f.spent + f.market;
describe('client assets', () => {
  it.each(['trust', ...WEALTH])('add up from the start of a span to its end, are the desk’s own record, and no figure of the bank’s: %s', (name) => {
    const s = game(name), hash = engine.hash(s), view = need(engine.familyView(s, 1)) as TrustView | WealthView, { last, year } = need(view.flows), h = closeOf(s), total = need(h.trust ?? h.wealth).total;
    expect(engine.hash(s)).toBe(hash);
    expect(adds(last)).toBe(last.ending);
    expect(adds(year)).toBe(year.ending);
    expect(last.ending).toBe(total);
    expect(last.spent).toBeGreaterThanOrEqual(0);
    expect(total).toBeGreaterThan(0);
    const months = deskOf(s).history.slice(-12);
    expect(year.opening).toBe(need(months[0]?.trust ?? months[0]?.wealth).rows.reduce((n, r) => n + r.opening, 0));
  });
  it('of each service are its own kind of client’s, and all of them the department’s', () => {
    const s = game('trust'), all = trustOf(s), t = need(closeOf(s).trust);
    expect(all.clients.map((row) => row.kind)).toEqual(['personal', 'estate', 'custody', 'institutional', 'retirement']);
    expect(all.clients.reduce((n, row) => n + row.fees, 0)).toBe(t.gross);
    expect(all.services.map((x) => [x.name, x.working])).toEqual([['estate', true], ['custody', true], ['institutional', true], ['retirement', true], ['collective', true]]);
    expect(need(all.funds).held).toBe(t.collective);
    for (const { id, name } of all.services) {
      const own = trustOf(s, id);
      expect([own.module, own.host]).toEqual([name, 1]);
      if (name !== 'collective') expect(own.clients).toEqual(all.clients.filter((row) => row.kind === name));
    }
    expect(need(engine.businesses(s).cases[0]).standing.close?.people).toBeGreaterThan(1);
  });
});

describe('the months of a desk', () => {
  it.each(['trust', ...WEALTH])('are what the books hold for it, line by line: %s', (name) => {
    const s = game(name), view = need(engine.familyView(s, 1)) as TrustView | WealthView, last = need(view.months.at(-1)), h = closeOf(s), t = need(h.trust ?? h.wealth);
    expect(last.month).toBe(s.meta.monthIndex - 1);
    expect(last.kept).toBe(t.income);
    expect(last.result).toBe(last.kept + last.lending - last.people - last.office - last.work);
    // The line's own costs in the group's accounts, which hold what it spent on advertising beside these.
    const row = need(engine.profitability(s, { span: 'month' }).health.find((x) => x.name === need(s.businesses.cases[0]).terms.line)), media = need(t.inputs.media);
    expect(row.fees).toBe(last.kept);
    expect(row.direct - media).toBe(last.people + last.office + last.work);
    expect(view.months.length).toBe(Math.min(24, deskOf(s).history.length));
  });
});

describe('the people of a launch', () => {
  it('cost what the desk then pays, and are the bank’s own only where they are', () => {
    for (const name of ['trust', 'privateBanking', 'ria', 'program', 'networking']) {
      const s = game(name), h = closeOf(s), told = need(engine.familyTeam(s, need(s.businesses.cases[0]).terms)) as TrustTeam | WealthTeam;
      // The team as it opened: what it hired since is beside it.
      const heads = told.family === 'trust' ? told.officers : told.advisers;
      if (heads > 0 && heads === h.team.producers) expect(told.payroll / h.payroll, name).toBeCloseTo(1, 1);
      expect(told.family === 'wealth' && told.outside).toBe(name === 'networking');
      if (name === 'networking') expect([told.people, h.payroll]).toEqual([0, 0]);
    }
    const s = game('trust'), service = need(engine.familyTeam(s, { line: 'estate', route: { mode: 'build', producers: 1, rampMonths: 1, platformCents: 500000 } })) as TrustTeam;
    expect([service.people, service.part]).toEqual([0, bankConfig.trust.mix.estate[0]]);
  });
});

const hand = (key: 'trustTransfer' | 'wealthTransfer', month: number, cost: number): DecisionPatch => ({ [key]: { action: 'transfer', id: 1, month, counterparty: 'Trust company 1', cost, clientConsent: true, successorQualified: true } });
describe('handing clients to a successor', () => {
  it.each(['trust', 'privateBanking', 'ria', 'networking', 'program'])('is open exactly where the game takes the order, and does what the coming month was said to: %s', (name) => {
    const s = game(name), key = name === 'trust' ? 'trustTransfer' as const : 'wealthTransfer' as const;
    const view = () => need(engine.familyView(s, 1)) as TrustView | WealthView;
    const tried = () => { const { handing } = view(), copy = { ...s }, { ok, issues } = engine.submitDecisions(copy, hand(key, s.meta.monthIndex, handing.cost)); expect([ok, issues[0]?.reason ?? null]).toEqual([handing.why === null, handing.why]); return ok; };
    expect(tried()).toBe(false);
    sign(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
    expect(tried()).toBe(false);
    let open = false;
    for (let month = 0; !open && month < 20; month++) { play(s); open = tried(); }
    // A program without services has no client of its own to hand on.
    expect(open).toBe(name !== 'networking');
    if (!open) return;
    const { handing } = view(), patch = hand(key, s.meta.monthIndex, handing.cost), ahead = engine.monthAhead(s, 1, patch), before = closeOf(s).stock;
    expect(handing.cost).toBe(Math.ceil(handing.clients) * bankConfig.trust.referralCost);
    sign(s, patch);
    expect(tried()).toBe(false);
    play(s);
    expect(!!closeOf(s).handoff).toBe(!!ahead.month?.service?.handoff);
    if (closeOf(s).handoff) { expect(closeOf(s).stock).toBe(0); expect(before).toBeGreaterThan(0); }
  });
});

describe('the services of a program', () => {
  it('are told with the month each starts, as it then does', () => {
    const s = openBroker(), told = need(wealthOf(s).brokerage).services.map((x) => [x.service, x.ready] as const), started = new Map<string, number>();
    for (let month = 0; month < 12; month++) {
      const at = s.meta.monthIndex;
      play(s);
      for (const x of need(wealthOf(s).brokerage).services) if (x.live && !started.has(x.service)) started.set(x.service, at);
    }
    expect(told.length).toBe(8);
    expect(told.map(([service]) => [service, started.get(service)])).toEqual(told);
  });
  it('run on the terms the coming month was said to, whoever decides', () => {
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const s = game('program'), policy = { ...deskOf(s).policy, mode, producers: null }, brokerage = { rate: 0.05, free: false, ltv: 0.65 };
      if (s.settings.modes.staffing !== mode) sign(s, { modes: { staffing: mode } });
      play(s);
      const patch: DecisionPatch = { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy, brokerage }] } }, ahead = engine.monthAhead(s, 1, patch), { cap } = need(wealthOf(s).brokerage);
      sign(s, patch);
      expect(need(wealthOf(s).brokerage).policy).toEqual(brokerage);
      play(s);
      const ran = need(need(wealthOf(s).brokerage).ran);
      expect(ahead.month?.service?.wealth?.broker?.policy).toEqual(ran);
      expect(ran.rate).toBeCloseTo(mode === 'manual' ? 0.05 : Math.min(0.05, cap), 9);
    }
  });
  it('have linked clients’ cash insured for one month by the bank’s own record of what they hold', () => {
    const s = game('program');
    // The figure its agreement was signed with served one month.
    for (let month = 0; month < 6 && need(wealthOf(s).brokerage).linked.used !== null; month++) play(s);
    const { linked, book } = need(wealthOf(s).brokerage), holds = need(linked.holds);
    expect(linked.clients).toBeGreaterThan(0);
    expect([linked.used, linked.recorded, linked.why]).toEqual([null, null, null]);
    expect(need(book).uninsured).toBeGreaterThan(0);
    const patch: DecisionPatch = { service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: deskOf(s).policy, linkedDeposits: holds }] } }, ahead = need(engine.monthAhead(s, 1, patch).month?.service?.wealth?.broker);
    sign(s, patch);
    expect(need(wealthOf(s).brokerage).linked.recorded).toBe(holds);
    play(s);
    const next = need(wealthOf(s).brokerage);
    expect([next.linked.used, next.linked.recorded]).toEqual([holds, null]);
    expect(ahead.insured / ahead.sweep).toBeCloseTo(need(next.book).insured / need(next.book).sweep, 1);
  });
  it('are put into an agreement as the trees of add-ons ask the game for them', () => {
    const s = game('privateBanking'), c = engine.catalog, plain = need(engine.launchProposal(s, 'networking', 'partner')).terms;
    for (const [step, service] of [['brokerSweep', 'sweep'], ['brokerOptions', 'options'], ['brokerMargin', 'margin'], ['brokerCredit', 'credit'], ['brokerRobo', 'robo'], ['brokerCrypto', 'crypto'], ['brokerResearch', 'research'], ['brokerAnnuity', 'annuity']] as const) {
      const path = `wealth.network.brokerage.${service}`, put = withService(plain, path, true);
      expect(put.wealth, service).toEqual(need(electedTerms(c, s, step, 'networking')).wealth);
      const back = withService(put, path, false);
      expect(service === 'margin' ? withService(back, 'wealth.network.brokerage.options', false) : back).toEqual(plain satisfies BusinessTerms);
    }
  });
});
