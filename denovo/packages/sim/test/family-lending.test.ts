import { bankConfig, mortgageOrder, sbaOrder, servicingOrder, type DeskPolicy } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DecisionPatch, GameState, GuaranteedView, MortgageView, ServicingView } from '../src/index';
import { engine as small, launch } from '../bin/sba';
import { engine, exit, funded, play, sign } from '../bin/servicing';
import { companyBench, need } from '../bin/company-lines';

/** Mortgage banking, servicing and guaranteed lending as their screens read them (Stage 35, E4): each figure is the desk's own record, each reason that of the order itself, and reading changes nothing. */
const saves = new Map<string, Uint8Array>();
const home = (s: GameState) => need(engine.familyView(s, 1)) as MortgageView, rights = (s: GameState) => need(engine.familyView(s, 2)) as ServicingView, loans = (s: GameState) => need(small.familyView(s, 1)) as GuaranteedView;
beforeAll(() => {
  const s = funded();
  play(s, 6);
  saves.set('homes', engine.save(s));
  const fair = funded(true);
  play(fair, 6);
  saves.set('fair', engine.save(fair));
  const g = launch();
  small.advance(g, { target: { months: 8 }, stopOn: [] });
  saves.set('small', small.save(g));
}, 60_000);
const open = (name: string) => (name === 'small' ? small : engine).load(need(saves.get(name)));
const why = (s: GameState, patch: DecisionPatch, by = engine) => by.submitDecisions({ ...s }, patch).issues[0]?.reason ?? null;

describe('what moved its loans, its rights and its months', () => {
  it('adds up to the desk’s own record, month by month, and reading it changes nothing', () => {
    for (const name of ['homes', 'fair']) {
      const s = open(name), before = engine.hash(s), m = home(s), v = rights(s);
      expect(engine.hash(s)).toBe(before);
      for (const { record: h, income, costs, result } of m.months) {
        expect(h.due).toBe(h.closed + h.bought + h.fallout);
        expect(result).toBe(income - costs);
        expect(income).toBe(h.gain - h.marked + h.tba + h.interest - h.loss - h.partner);
      }
      let last = 0;
      for (const { record: h, income, costs } of v.months) {
        expect(h.beginning + h.added + h.external - h.scheduled - h.prepaid - h.defaults - h.transferred).toBe(h.stock);
        expect(h.right - h.initial + h.amortization + h.impairment - h.mark).toBe(last);
        expect(costs).toBe(h.cost);
        expect(income).toBe(h.fees + h.contractFees + h.float + h.ancillary + h.mark - h.amortization - h.impairment - h.loss - h.writtenOff);
        last = h.right;
      }
      const [group] = v.groups, h = need(v.months.at(-1)).record;
      expect([group?.kind, group?.owed, group?.right, group?.worth]).toEqual(['conventional', h.stock, h.right, h.value]);
      expect(v.fairValue).toBe(name === 'fair');
      // At today's rates the rights are worth what the month reckoned; lower rates take from them and higher ones add.
      const worth = v.rates.map((one) => one.worth);
      expect(v.rates[2]).toEqual({ move: 0, worth: h.value });
      expect([...worth].sort((a, b) => a - b)).toEqual(worth);
      expect(need(worth[0])).toBeLessThan(h.value);
    }
  });
  it('tells what guaranteed lending made, sold and still collects', () => {
    const v = loans(open('small'));
    expect(v.months.some((m) => m.record.sold > 0)).toBe(true);
    for (const { record: h, result } of v.months) {
      expect(h.opening + h.sold - h.scheduled - h.prepaid - h.defaulted - h.transferred).toBe(h.stock);
      expect(result).toBe(h.gain + h.servicing - h.amortization - h.annualFee - h.cost);
    }
    expect(v).toMatchObject({ trusted: true, sells: true, closed: null, follows: 'loanPricing', mode: 'manual', track: { needs: 6, months: 6, window: 12 } });
    expect(v.track.files).toBeGreaterThanOrEqual(6);
    expect(v.programs).toEqual([{ id: 'sba_7a', approved: 'held', offered: true }, { id: 'sba_504_first', approved: null, offered: expect.any(Boolean) as boolean }, { id: 'usda_bi', approved: 'none', offered: false }]);
    // The more of the interest the bank keeps, the less the sale brings and the more its right to it is worth.
    const [least, , most] = v.prices;
    expect([least?.fee, least?.premium, least?.right, most?.fee]).toEqual([bankConfig.sba.minimum, bankConfig.sba.prices[1], 0, bankConfig.sba.maximum]);
    expect(need(most).premium).toBeLessThan(need(least).premium);
  });
});

describe('the ways its orders are open, and what the month makes of them', () => {
  const policy = (s: GameState, change: Partial<DeskPolicy> = {}) => ({ ...home(s).policy, ...change });
  const at = (s: GameState) => s.meta.monthIndex;
  it('says of each order why the game would not take it, and is open where the game takes it', () => {
    const s = open('homes'), v = home(s), w = rights(s);
    expect([v.closed, w.closed, w.contracts]).toEqual([null, null, null]);
    expect(why(s, { mortgage: { id: 1, month: at(s), purchase: 100, policy: policy(s, { channel: 'correspondent' }) } })).toBe(v.buying);
    expect(v.buying).toMatch(/^Loans it has promised/);
    expect(why(s, { mortgage: { id: 1, month: at(s) + 1, policy: policy(s) } })).toBe('The order was made out for another month. Make it out again.');
    expect(why(s, { mortgage: { id: 9, month: at(s), policy: policy(s) } })).toBe('The bank has no such business set up.');
    expect(why(s, { mortgage: { id: 1, month: at(s), policy: policy(s, { execution: 'swap' }) } })).toMatch(/^Its agreement does not let it sell/);
    expect(why(s, { mortgage: { id: 1, month: at(s), purchase: 100 } })).toMatch(/^It buys loans only while/);
    expect(why(s, { mortgage: { id: 1, month: at(s), purchase: 1000, policy: policy(s, { channel: 'correspondent', limit: 100 }) } })).toMatch(/^It is more than the most/);
    expect(why(s, { mortgage: { id: 1, month: at(s), policy: { ...policy(s), hedge: 2 } } })).toBe('Something in the order is left out or outside its bounds.');
    expect(why(s, { servicing: { id: 2, month: at(s), transfer: true } })).toBe(w.handing);
    expect(why(s, { servicing: { id: 2, month: at(s), policy: { ...w.policy, limit: 5 }, contract: 100 } })).toMatch(/^It is more than the most/);
    sign(s, { mortgage: { id: 1, month: at(s), policy: policy(s, { hedge: 0.5 }) }, servicing: { id: 2, month: at(s), policy: w.policy } });
    expect([home(s).closed, home(s).buying, rights(s).closed, rights(s).contracts].map((x) => x?.slice(0, 24))).toEqual(Array(4).fill('An order of its own is s'));
    const g = open('small');
    expect(why(g, { sba: { id: 1, month: at(g), transfer: true } }, small)).toBe(loans(g).handing);
    expect(why(g, { sba: { id: 1, month: at(g), policy: { share: 1, fee: 0.02, utilization: 1 } } }, small)).toMatch(/^Something in the order/);
  });
  it('takes what the coming month would, as it is told before: loans kept, bought and taken on by contract', () => {
    const s = open('homes');
    // Its own borrowers are turned away first; what was promised closes, and then it may buy.
    sign(s, { mortgage: { id: 1, month: at(s), policy: policy(s, { channel: 'correspondent' }) } });
    const waiting = need(engine.monthAhead(s, 1, {}).month).mortgage;
    play(s);
    expect(home(s).months.at(-1)?.record).toMatchObject({ locked: 0, reason: 'Dated purchase and sale authority required', capacity: waiting?.capacity });
    expect(home(s).buying).toBeNull();
    const patch: DecisionPatch = { mortgage: { id: 1, month: at(s), purchase: 200_000_000 }, servicing: { id: 2, month: at(s), policy: { ...rights(s).policy, limit: 900_000_000 }, contract: 300_000_000 } };
    const buys = need(engine.monthAhead(s, 1, patch).month).mortgage, takes = need(engine.monthAhead(s, 2, patch).month).servicing;
    sign(s, patch);
    play(s);
    expect(home(s).months.at(-1)?.record).toMatchObject({ bought: buys?.bought });
    expect(buys?.bought).toBeGreaterThan(0);
    // Other lenders of the bank's markets have only so much to sell.
    expect(buys?.bought).toBeLessThanOrEqual(200_000_000);
    expect(rights(s).months.at(-1)?.record).toMatchObject({ external: 300_000_000, admitted: takes?.admitted });
    expect(rights(s).groups.map((one) => one.kind)).toEqual(['conventional', 'contract']);
  });
  it('is open to a successor only once it winds down, and tells it as the game does', () => {
    const s = open('homes');
    sign(s, { business: { action: 'runoff', id: 2, month: at(s) } });
    expect(rights(s).closed).toMatch(/^It is to be closed/);
    play(s);
    const v = rights(s);
    expect([v.winding, v.handing, v.closed]).toEqual([true, null, 'It is winding down, and its terms change nothing any more.']);
    const patch: DecisionPatch = { servicing: { id: 2, month: at(s), transfer: true } }, told = need(engine.monthAhead(s, 2, patch).month).servicing;
    sign(s, patch);
    play(s);
    const h = need(rights(s).months.at(-1)).record;
    expect([h.transferred, h.exitCost]).toEqual([told?.transferred, v.transferCost]);
    expect(rights(s)).toMatchObject({ groups: [], rates: [], handing: 'It has no loans left to hand over.' });
    const over = open('homes');
    exit(over);
    expect(home(over)).toMatchObject({ winding: true, closed: 'It is winding down, and its terms change nothing any more.' });
  });
});

describe('what a launch’s people cost and can do', () => {
  it('is reckoned on the terms as they are drafted, and the same pay as the month books', () => {
    const b = companyBench(), s = b.opening(), team = (line: string, way: 'build' | 'partner') => need(b.engine.familyTeam(s, need(b.engine.launchProposal(s, line, way)).terms));
    const { mortgage: m, servicing: v, sba: g } = bankConfig;
    expect(team('mortgage', 'build')).toEqual({ family: 'lending', kind: 'mortgage', people: 2, loans: 2 * m.files, amount: 2 * m.files * m.ticket, payroll: 2 * m.seat, running: m.fixed, each: m.retail });
    expect(team('mortgage', 'partner')).toMatchObject({ people: 1, payroll: 0, running: 0 });
    expect(team('servicing', 'build')).toMatchObject({ kind: 'servicing', loans: 2 * v.capacity, payroll: 2 * v.seat, running: v.platform, each: v.performing });
    expect(team('sba', 'build')).toMatchObject({ kind: 'guaranteed', loans: g.files, payroll: g.seat, running: g.platform });
    const own = open('homes'), h = need(home(own).months.at(-1)).record;
    expect(h.expense - h.variable).toBe(2 * m.seat + m.fixed);
  });
  it('has orders in the bounds the schemas hold', () => {
    const s = open('homes');
    expect(mortgageOrder.safeParse({ id: 1, month: 1, policy: home(s).policy }).success).toBe(true);
    expect(servicingOrder.safeParse({ id: 1, month: 1, policy: rights(s).policy }).success).toBe(true);
    expect(sbaOrder.safeParse({ id: 1, month: 1, policy: loans(open('small')).policy }).success).toBe(true);
  });
});
