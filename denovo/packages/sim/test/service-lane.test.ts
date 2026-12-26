import { authority, bankConfig, beyondUsual, fieldsOf, withTerm } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { exposure } from '../src/businesses/powers';
import { peopleFor } from '../src/businesses/service-lane';
import { laneCapacity } from '../src/businesses/treasury';
import { companyBench, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/** The people proposed for a service of a treasury desk at work (Stage 35, B2): as many as the desk's customers need. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01)), { engine } = b;
const services = authority.profiles.filter((p) => p.addonOf === 'treasury').map((p) => p.id);
/** A bank whose treasury desk has worked so many months, with basic remote deposit on offer. */
function working(months: number): GameState {
  const s = b.opening(), [treasury = 0] = b.authorize(s, { id: 'treasury', terms: need(engine.launchProposal(s, 'treasury', 'build')).terms, capital: 0 });
  b.sign(s, { modes: { staffing: 'policy', fees: 'manual' } });
  b.sign(s, { features: { remoteDeposit: true } });
  b.sign(s, b.batch(s, [treasury, 'commit', exposure(b.caseOf(s, treasury).terms.route)]));
  b.play(s, months);
  return s;
}
const capacity = bankConfig.service.pools.treasury.capacity;

describe('the people proposed for a service of a treasury desk at work', () => {
  let young: GameState, few: GameState, many: GameState;
  beforeAll(() => {
    young = working(2);
    few = working(6);
    many = working(30);
  }, 60_000);
  /** The desk's customers and those who wait, month by month, with the service opened on so many people. */
  const served = (s: GameState, line: string, people: number) => {
    const { terms } = need(engine.launchProposal(s, line, 'build')), { forecast, ahead } = engine.previewLaunch(s, { terms: withTerm(terms, 'route.producers', people), capital: 0 }, { months: 16 });
    const desk = need(forecast).businesses.map((month) => need(need(month[0]).service)), opened = need(need(ahead).opens) - s.meta.monthIndex;
    return { before: need(desk[opened]).stock, after: desk.slice(opened + 1).map(({ stock, queue }) => ({ stock, queue })) };
  };

  it('are nine services, each asked for as the same function tells it to the catalog, the add-ons, the launch and the study', () => {
    expect(services).toHaveLength(9);
    for (const s of [young, few, many]) for (const id of services) {
      const { terms, lane } = need(engine.launchProposal(s, id, 'build')), { customers, ready, each, team } = need(lane), route = terms.route as Extract<typeof terms.route, { mode: 'build' }>;
      expect([id, route.producers, route.platformCents]).toEqual([id, team, team * 500_000]);
      // The month's own reckoning: a hundred customers for each person, a third of them in the first of three months.
      expect(need(each).full).toBe(capacity);
      expect(need(each).first).toBeCloseTo(capacity / route.rampMonths, 9);
      expect([ready >= customers, team * need(each).first >= ready, team === 1 || (team - 1) * need(each).first < ready]).toEqual([true, true, true]);
      const way = need(need(engine.businessCatalog(s).lines.find((line) => line.id === id)).ways.find((one) => one.mode === 'build'));
      expect([id, way.team, way.setup]).toEqual([id, team, route.platformCents]);
      expect(need(engine.launchReview(s, terms)).setup).toBe(route.platformCents);
      expect(need(engine.businessStudies(s, id).find((study) => study.mode === 'build')).usual.most.count).toBe(team * capacity);
      const cost = need(need(engine.addonTrees(s).steps.find((step) => step.id === id)).cost);
      expect([id, cost.most]).toEqual([id, route.platformCents]);
    }
    const people = (s: GameState) => need(need(engine.launchProposal(s, 'lockbox', 'build')).lane).team;
    // No customer yet and room for 90, 32 of them and room for 90, and 193 on a desk that is full.
    expect([young, few, many].map(people)).toEqual([3, 3, 6]);
  }, 60_000);

  it.each(services.filter((id) => id !== 'integratedPayables' && id !== 'internationalWire'))('keep the customers of the desk, few or many, where one person would lose them: %s', (id) => {
    for (const s of [few, many]) {
      const { team } = need(need(engine.launchProposal(s, id, 'build')).lane), { before, after } = served(s, id, team);
      // None waits, and in no month are there fewer than there were but for the month's own coming and going.
      expect([id, Math.max(...after.map(({ queue }) => queue))]).toEqual([id, 0]);
      expect(Math.min(...after.map(({ stock }) => stock))).toBeGreaterThan(before * 0.98);
      const alone = served(s, id, 1);
      expect(Math.max(...alone.after.map(({ queue }) => queue))).toBeGreaterThan(0);
      expect(Math.min(...alone.after.map(({ stock }) => stock))).toBeLessThan(before * 0.95);
    }
  }, 60_000);

  it('are enough for a desk that has only begun, by the time it has customers', () => {
    const { team } = need(need(engine.launchProposal(young, 'lockbox', 'build')).lane), { before, after } = served(young, 'lockbox', team);
    expect(before).toBeGreaterThan(20);
    expect(Math.max(...after.map(({ queue }) => queue))).toBe(0);
    expect(need(after.at(-1)).stock).toBeGreaterThan(need(served(young, 'lockbox', 1).after.at(-1)).stock);
  }, 60_000);

  it.each([[33, 1], [34, 2], [49, 2], [50, 2], [51, 2], [66, 2], [67, 3], [99, 3], [100, 3], [101, 4], [150, 5], [200, 6], [300, 9], [16_600, 498], [16_650, 500], [16_667, 501], [99_900, 2997]])('are the fewest who serve %i customers in the first month, by the month’s own reckoning: %i', (customers, people) => {
    expect(peopleFor(customers, capacity, 3)).toBe(people);
    const month = (team: number) => laneCapacity(b.c, { producers: team, rampMonths: 3 }, 1);
    expect([month(people) >= customers, people === 1 || month(people - 1) < customers]).toEqual([true, true]);
  });

  it('are no more than the form takes, and what they serve is told as it is', () => {
    const s = engine.load(engine.save(many)), desk = need(s.entityBooks?.services?.desks[0]), last = need(desk.history.at(-1));
    const of = (customers: number) => {
      Object.assign(last, { stock: customers, opening: customers, queue: 0 });
      return need(engine.launchProposal(s, 'lockbox', 'build'));
    };
    expect(need(of(100).lane)).toMatchObject({ needed: 3, team: 3 });
    expect(need(of(16_650).lane)).toMatchObject({ needed: 500, team: 500 });
    const { terms, lane } = of(16_700);
    expect(lane).toMatchObject({ customers: 16_700, needed: 501, team: 500 });
    expect(terms.route).toMatchObject({ producers: 500, platformCents: 250_000_000 });
    expect(beyondUsual(terms, terms)).toEqual([]);
  });

  it('may be fewer where the player knows it, at no less for each of them', () => {
    const { terms } = need(engine.launchProposal(many, 'lockbox', 'build')), one = withTerm(terms, 'route.producers', 1);
    expect(one.route).toMatchObject({ producers: 1, platformCents: 500_000 });
    expect(beyondUsual(one, terms)).toEqual([]);
    // What they serve is told on the terms as drafted: a year to full pace, and a twelfth of it in the first month.
    const slow = need(engine.launchReview(many, withTerm(terms, 'route.rampMonths', 12)).lane);
    expect(need(slow.each).first).toBeCloseTo(capacity / 12, 9);
    expect([need(slow.each).full, slow.team]).toEqual([capacity, 24]);
    expect(need(fieldsOf(terms, terms).find((field) => field.path === 'route.producers'))).toMatchObject({ min: 1, max: 500 });
    expect(beyondUsual(withTerm(terms, 'route.platformCents', 500_000), terms)).toEqual(['route.platformCents']);
  });

  it('are told with what the service lacks to do anything, which no team makes up for', () => {
    const waits = (s: GameState, id: string, mode: 'partner' | 'build' = 'build') => need(need(engine.launchProposal(s, id, mode)).lane).waits;
    expect(services.map((id) => [id, waits(many, id)]).filter(([, lacks]) => lacks !== null)).toEqual([['integratedPayables', 'businessCards'], ['internationalWire', 'domesticWire']]);
    expect(waits(many, 'internationalWire', 'partner')).toBe('domesticWire');
    const without = engine.load(engine.save(many));
    b.sign(without, { features: { remoteDeposit: false } });
    expect([waits(without, 'remoteCapture'), waits(without, 'lockbox')]).toEqual(['remoteDeposit', null]);
    const { before, after } = served(without, 'remoteCapture', 6);
    expect(need(after.at(-1)).stock).toBeLessThan(before * 0.9);
  }, 60_000);

  it('are asked of no other line, nor of a bank without the desk', () => {
    for (const p of authority.profiles) for (const mode of p.modes) if (!services.includes(p.id)) expect([p.id, engine.launchProposal(many, p.id, mode)?.lane ?? null]).toEqual([p.id, null]);
    expect(need(engine.launchProposal(b.opening(), 'lockbox', 'build'))).toMatchObject({ lane: null, terms: { route: { producers: 1 } } });
    // An outside company serves them all: nobody of the bank's is named.
    expect(need(engine.launchProposal(many, 'lockbox', 'partner')).lane).toMatchObject({ each: null, team: 0 });
  });
});
