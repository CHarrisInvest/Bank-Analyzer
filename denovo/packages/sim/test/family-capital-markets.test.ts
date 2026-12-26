import { bankConfig, capitalMarketsUi, underwritingGuidance, type BankConfig, type UnderwriterOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { bench, bounds, company, desk, last, need, partner, route, terms } from '../bin/capital-markets';
import { ask, bankBench, bounds as bankerBounds, terms as banker } from '../bin/investment-bank';
import type { DecisionPatch, Engine, GameState, UnderwritingTeam, UnderwritingView } from '../src/index';

/** What the screens of the capital markets desks read (Stage 35, E10): their own view, the coming month as an order would leave it, and why an order is refused. */
type Bench = Pick<ReturnType<typeof bench>, 'engine' | 'play' | 'sign'>;
const muni = bench(bankConfig, true), banking = bankBench(bankConfig, true);
const GAMES: Record<string, { readonly b: Bench; readonly make: () => GameState; readonly rule: typeof bounds }> = {
  muniDealer: { b: muni, make: () => muni.working(terms), rule: bounds },
  muniDealerCompany: { b: muni, make: () => muni.working(company), rule: { ...bounds, commitment: 200_000_000, inventory: 400_000_000 } },
  investmentBank: { b: banking, make: () => banking.working(banker), rule: bankerBounds },
};
const LINES = Object.keys(GAMES);
/** A view is told from other families' by its `family`: these lines have this one. */
const viewOf = (engine: Engine, s: GameState, id: number) => need(engine.familyView(s, id)) as UnderwritingView;
const made = new Map<string, Uint8Array>();
const game = (line: string) => {
  const { b, make } = need(GAMES[line]);
  const bytes = made.get(line) ?? b.engine.save(make());
  made.set(line, bytes);
  return { b, s: b.engine.load(bytes) };
};
const order = (s: GameState, o: Omit<UnderwriterOrder, 'id' | 'month'>): DecisionPatch => ({ underwriting: { id: desk(s).id, month: s.meta.monthIndex, ...o } });
const takeAll = (s: GameState, view: { readonly offers: readonly { readonly issuer: number; readonly why: string | null }[] }): UnderwriterOrder['takes'] =>
  last(s).offers.filter((x) => view.offers.some((one) => one.issuer === x.issuer && one.why === null)).map((x) => ({ issuer: x.issuer, kind: x.kind, security: x.security, par: x.par, spread: x.spread, approved: true as const }));

describe('the words of a capital markets desk', () => {
  it('follow the figures of the config wherever they are told', () => {
    const { capitalMarkets, investmentBank, staffing } = bankConfig;
    const changed: BankConfig = {
      ...bankConfig,
      capitalMarkets: { ...capitalMarkets, failure: { ...capitalMarkets.failure, recovery: 0.55 }, limits: { ...capitalMarkets.limits, haircut: 0.09, issue: 0.2 } },
      investmentBank: { ...investmentBank, failure: { ...investmentBank.failure, recovery: 0.35 }, limits: { ...investmentBank.limits, total: 0.45 }, placement: { ...investmentBank.placement, least: 0.6 } },
      staffing: { ...staffing, hiring: { ...staffing.hiring, severanceMonths: 4 as unknown as typeof staffing.hiring.severanceMonths } },
    };
    const [was, now] = [bankConfig, changed].map((config) => [underwritingGuidance(config, 'muniDealer'), underwritingGuidance(config, 'investmentBank')] as const) as [readonly [string, string], readonly [string, string]];
    for (const [text, before, after] of [[0, 'worth 60% of their face value', 'worth 55% of their face value'], [0, 'One issue may take 25% of', 'One issue may take 20% of'], [0, 'three months of severance', 'four months of severance'],
      [1, 'worth 40% of their face value', 'worth 35% of their face value'], [1, '7% of bonds and 15% of shares', '9% of bonds and 15% of shares'], [1, 'all of them 50%', 'all of them 45%'], [1, 'less than 50% and withdraws', 'less than 60% and withdraws']] as const) {
      expect(was[text]).toContain(before);
      expect(now[text]).toContain(after);
      expect(now[text]).not.toContain(before);
    }
    // The view of the engine is on the figures of its own config, whatever the shipped ones are.
    const other = bench(changed), s = other.open(terms);
    expect(other.engine.businesses(s).cases[0]?.underwriting?.guidance).toBe(now[0]);
    expect(muni.engine.businesses(game('muniDealerCompany').s).cases.at(-1)?.underwriting?.guidance).toBe(was[0]);
  });

  it('name the sale of a company by its own place in the flow, and leave no figure out', () => {
    expect(bankConfig.investmentBank.flow.kinds[3]).toMatchObject({ kind: 'advice', security: 'company' });
    expect(JSON.stringify(capitalMarketsUi)).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
    expect(underwritingGuidance(bankConfig, 'investmentBank')).toContain('A sale takes six to 12 months');
  });
});

describe.each(LINES)('the view of %s', (line) => {
  it('is the desk’s own record, month by month, and moves nothing', () => {
    const { b, s } = game(line), id = desk(s).id;
    b.sign(s, order(s, { policy: need(GAMES[line]).rule }));
    b.play(s, 14);
    const hash = b.engine.hash(s), view = viewOf(b.engine, s, id), old = need(b.engine.businesses(s).cases.find((x) => x.id === id)), told = need(line === 'investmentBank' ? old.banking : old.underwriting);
    expect(b.engine.hash(s)).toBe(hash);
    expect(view.offers.map((x) => [x.issuer, x.part, x.fee])).toEqual(told.offers.map((x) => [x.issuer, x.allotment, x.fee]));
    expect(view.holdings.map((x) => [x.issuer, x.par, x.value])).toEqual(told.positions.map((x) => [x.issuer, x.par, x.value]));
    expect(view.limits.capital).toBe(told.capital);
    expect(view.netCapital).toEqual(line === 'investmentBank' ? need(old.banking).netCapital : null);
    const { history } = desk(s);
    expect(view.months).toHaveLength(Math.min(24, history.length));
    for (const m of view.months) {
      const i = history.findIndex((h) => h.month === m.month), h = need(history[i]), prev = history[i - 1];
      expect(m.asked).toBe(prev ? prev.offers.length : null);
      expect(m.market).toBe(prev ? prev.busy : null);
      // What is left is every line of the month's close, and with the cash it paid out and got back it is what the entity's equity moved by.
      expect(m.result).toBe(h.fee + h.trading + h.interest - h.cost - h.execution - h.payout);
      expect(m.inHand).toBeLessThanOrEqual(m.places);
    }
    expect(view.months.reduce((n, m) => n + m.signed, 0)).toBeGreaterThan(3);
  });

  it('says what the coming month makes of every order, as the month then does', () => {
    const { b, s } = game(line), id = desk(s).id;
    let signed = 0, left = 0, sold = 0;
    for (let month = 0; month < 16; month++) {
      // Few issues are small enough for a young company: two that are come to it by hand.
      if (line === 'investmentBank' && month % 6 === 0) ask(s, { ask: 'corporate' }, { ask: 'equity' });
      const view = viewOf(b.engine, s, id), takes = takeAll(s, view), held = view.holdings.map((x) => x.issuer);
      const policy = { ...need(GAMES[line]).rule, override: month % 4 === 1 }, one: Omit<UnderwriterOrder, 'id' | 'month'> = month % 2 === 1 && held.length ? { clear: held } : takes?.length ? { takes, ...(policy.override ? { policy } : {}) } : { policy: { ...policy, override: false } };
      const patch = order(s, one), hash = b.engine.hash(s), ahead = b.engine.monthAhead(s, id, patch);
      expect(b.engine.hash(s)).toBe(hash);
      expect(ahead.why).toBeNull();
      b.sign(s, patch);
      b.play(s);
      const close = last(s), told = need(need(ahead.month).underwriting);
      expect(told.deals).toEqual(close.deals);
      expect(told.refusals.filter((x) => x.reason !== close.failed)).toEqual(close.refusals.filter((x) => x.reason !== close.failed));
      expect(told.evidence).toEqual(close.evidence);
      signed += close.deals.length; left += close.refusals.length; sold += one.clear ? close.sales.filter((x) => x.all).length : 0;
    }
    expect(signed).toBeGreaterThan(3);
    expect(left).toBeGreaterThan(0);
    expect(sold).toBeGreaterThan(0);
  });

  it('gives a reason for every order it refuses', () => {
    const { b, s } = game(line), id = desk(s).id, { policy, expires } = desk(s), renew = { clearing: 'Example clearing', expires: expires + 12, accepted: true as const };
    while (!last(s).offers.length) b.play(s);
    const why = (copy: GameState, o: Omit<UnderwriterOrder, 'id' | 'month'>, at: Partial<UnderwriterOrder> = {}) => {
      const { ok, issues } = b.engine.submitDecisions({ ...copy }, { underwriting: { id, month: copy.meta.monthIndex, ...o, ...at } });
      expect(ok).toBe(false);
      expect(issues).toEqual([{ control: 'underwriting', code: 'notAllowed', reason: expect.any(String) as string }]);
      return need(issues[0]).reason;
    };
    const [asked] = last(s).offers, take = (change: object) => ({ takes: [{ issuer: need(asked).issuer, kind: need(asked).kind, security: need(asked).security, par: need(asked).par, spread: need(asked).spread, approved: true as const, ...change }] });
    expect(why(s, { policy }, { month: s.meta.monthIndex + 1 })).toBe('The order was made out for another month. Make it out again.');
    expect(why(s, { policy }, { id: 99 })).toMatch(/^It is not set up yet/);
    expect(why(s, take({ par: need(asked).par * 2 }))).toBe('Mandate withdrawn or changed');
    expect(why(s, { clear: [77] })).toBe('It no longer holds all of what is to be sold.');
    expect(why(s, { renew: { ...renew, clearing: 'Another firm' } })).toMatch(/with no other\.$/);
    expect(why(s, { renew: { ...renew, expires } })).toBe('The agreement has to run longer than it does now.');
    const at = (change: (copy: GameState) => void) => { const copy = b.engine.load(b.engine.save(s)); change(copy); return copy; };
    expect(why(at((copy) => { need(copy.businesses.cases.find((x) => x.id === id)).status = 'suspended'; }), take({}))).toBe('It is stopped, and takes on nothing new until it is started again.');
    expect(why(at((copy) => b.sign(copy, order(copy, { policy }))), { policy })).toMatch(/^An order of its own is signed this month already/);
    const closing = at((copy) => b.sign(copy, { business: { id, month: copy.meta.monthIndex, action: 'runoff' } }));
    expect(why(closing, { policy })).toMatch(/^It is to be closed/);
    expect(viewOf(b.engine, closing, id).closed).toMatch(/^It is to be closed/);
    b.play(closing);
    expect(why(closing, { policy })).toMatch(/^It is (winding down|not set up)|^It has wound down/);
    expect(b.engine.monthAhead(s, id, order(s, { clear: [77] }))).toEqual({ why: 'It no longer holds all of what is to be sold.', month: null });
  });
});

describe('what the line may not take on', () => {
  it('is told beside the work itself, and refused in the same word', () => {
    const { b, s } = game('muniDealer'), id = desk(s).id;
    const seen = new Set<string>();
    for (let month = 0; month < 30 && !seen.has('Not bank-eligible'); month++) {
      b.play(s);
      for (const x of viewOf(b.engine, s, id).offers) if (x.why !== null) {
        seen.add(x.why);
        const { issues } = b.engine.submitDecisions({ ...s }, order(s, { takes: [{ issuer: x.issuer, security: x.security, par: x.par, spread: x.spread, approved: true }] }));
        expect(issues[0]?.reason).toBe(x.why);
      }
    }
    expect([...seen]).toEqual(['Not bank-eligible']);
  });
});

describe('the team of a launch', () => {
  it('costs what the desk then pays, with an outside dealer or without one', () => {
    for (const [line, of] of [['muniDealer', terms], ['investmentBank', banker]] as const) {
      const { b, s } = game(line), told = need(b.engine.familyTeam(s, of)) as UnderwritingTeam, h = last(s), people = viewOf(b.engine, s, desk(s).id).team;
      expect(told.payroll).toBe(h.payroll);
      expect(told.payroll + told.running).toBe(h.cost);
      expect(told.places).toBe(h.physical);
      expect(told.people).toBe(people.directors + people.associates + people.analysts);
      // The business's page counts the same people, and not the teams they make.
      expect(need(b.engine.businesses(s).cases[0]).standing.close?.people).toBe(told.people);
      expect(need(b.engine.familyTeam(s, { ...of, route: { ...route, producers: 2 } })).payroll).toBe(2 * told.payroll);
      const beside = need(b.engine.familyTeam(s, { ...of, route: partner }));
      expect(beside.people).toBe(2);
      expect(beside.payroll).toBeLessThan(told.payroll);
    }
    // A line that has nothing of its own to tell of the people of its launch.
    expect(muni.engine.familyTeam(game('muniDealer').s, { ...terms, line: 'noSuchLine' })).toBeNull();
  });
});
