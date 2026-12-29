import { bankConfig, insurerUi, insurerUiFrom, marketDynamicsConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { marketAssets } from '../bin/insurer-market';
import { busyBench, child, closes, desk, last, line, need, partner, sells, titleBench } from '../bin/title-company';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import type { ClosingTeam, ClosingView, DecisionPatch, GameState } from '../src/index';

/** What the screens of the settlement company and the title agency read (Stage 35, E11): their own records, sums that add up, why an order is not open, and the order that stands in the way of new terms. */
const b = busyBench();
type Bench = ReturnType<typeof titleBench>;
const viewOf = (s: GameState, x: Bench = b) => need(x.engine.familyView(s, line(s, 1).id)) as ClosingView;
const answer = (s: GameState, patch: DecisionPatch, x: Bench = b) => { const { ok, issues } = x.engine.submitDecisions({ ...s }, patch); return ok ? null : (issues[0]?.reason ?? 'no reason'); };
const two = (pair: readonly [number, number]) => pair[0] + pair[1];
function probe(s: GameState, x: Bench = b) {
  const hash = x.engine.hash(s), v = viewOf(s, x);
  expect(x.engine.hash(s)).toBe(hash);
  if (v.stands === null) expect(answer(s, x.policy(s, { price: v.policy.price === 'premium' ? 'standard' : 'premium' }), x)).toBe(v.closed);
  for (const place of v.places) expect(answer(s, x.license(s, place.state), x)).toBe(place.why);
  const m = v.months.at(-1), h = desk(s).history.at(-1);
  if (m && h) {
    const { activity } = periodRecord(child(s).ledger, m.month), { chart, roles } = x.c, tax = [roles.currentTax, roles.deferredTax].map((code) => leafOf(chart, code));
    expect(m.result).toBe(0 - activity.reduce((n, cents, at) => (tax.includes(at) ? n : n + cents), 0));
    expect(m.result).toBe(m.fees + m.commission - m.people - m.office - m.files - m.partner - m.incurred);
    const before = v.months.at(-2);
    if (before) { expect(before.open + two(m.opened) - two(m.closed) - two(m.cancelled)).toBe(m.open); expect(before.held + m.premium - m.commission - m.remitted).toBe(m.held); }
  }
  return v;
}

describe('the words of the title companies', () => {
  it('follow the figures of the config wherever they are told, on their page and in the engine’s guidance', () => {
    const { titleCompany: q } = bankConfig, changed: BankConfig = { ...bankConfig, titleCompany: { ...q, agent: 0.7, errors: { ...q.errors, deductible: 1_200_000, delay: 5 }, rule: { months: 4, longer: 8 }, state: { ...q.state, life: 36 } } };
    const now = JSON.stringify(insurerUi.title), then = JSON.stringify(insurerUiFrom(changed).title);
    for (const [before, after] of [['keeps 80% of the premium', 'keeps 70% of the premium'], ['up to $10,000 of each', 'up to $12,000 of each'], ['mistakes six months later', 'mistakes five months later'], ['the last three months and charges', 'the last four months and charges'], ['24 months before', '36 months before']] as const) {
      expect(now).toContain(before); expect(then).toContain(after); expect(then).not.toContain(before);
    }
    const other = titleBench(changed), s = other.open(closes);
    expect(need(other.engine.businesses(s).cases[0]?.titleCompany).guidance).toContain('up to $12,000 of each');
  });
});

describe('a title company month by month', () => {
  it.each([['title', sells], ['settlement', closes]] as const)('has orders open as its page says, and files and money that add up, to its end: %s', (_, of) => {
    const s = b.start(of), team = need(b.engine.familyTeam(s, of)) as ClosingTeam;
    for (let k = 0; k < 14; k++) { probe(s); b.play(s); }
    const v = probe(s), h = last(s);
    expect(v.sells).toBe(of === sells);
    expect(v.months.reduce((n, m) => n + m.premium, 0) > 0).toBe(v.sells);
    expect([team.payroll, team.running]).toEqual([h.payroll, h.fixed]);
    expect(team.files).toBe(h.room);
    b.sign(s, b.act(s, 'runoff'));
    expect(probe(s).closed).toMatch(/^Its closing is signed/);
    while (desk(s).completed === undefined) { b.play(s); probe(s); }
    expect(probe(s).stage).toBe('over');
  }, 60_000);
  it('opens files and asks its fee in the coming month as said before it is played, whoever decides', () => {
    const s = b.start(sells, undefined, 8);
    for (const mode of ['policy', 'delegated', 'manual'] as const) {
      const v = viewOf(s), patch: DecisionPatch = { titleCompany: { id: 1, month: s.meta.monthIndex, policy: { ...v.handed[mode], share: 0.8 } } }, ahead = need(b.engine.monthAhead(s, 1, patch).month?.titleCompany);
      b.sign(s, patch); b.play(s);
      const h = last(s);
      expect([ahead.reason, ahead.price, ahead.room, ahead.seats, ahead.change]).toEqual([h.reason, h.price, h.room, h.seats, h.change]);
      expect(viewOf(s).policy.mode).toBe(mode);
    }
  });
  it('names the order signed beside it that new terms would undo, and takes them once that is withdrawn', () => {
    const s = b.start(sells, undefined, 6), stop = b.policy(s, { review: false });
    expect(answer(s, stop)).toBeNull();
    b.sign(s, b.fund(s, 'capitalize', 1_000_000));
    expect(viewOf(s).stands).toBe('capitalize');
    expect(answer(s, stop)).toMatch(/^An order signed for the company this month stands in the way: the capital to be paid into it\. .*Withdraw that order first/);
    // Terms that undo nothing are still taken.
    expect(answer(s, b.policy(s, { price: 'premium' }))).toBeNull();
    expect(b.engine.withdraw(s, need(b.engine.signedOrders(s).find((one) => one.key === 'entityOrders'))).ok).toBe(true);
    expect(answer(s, stop)).toBeNull();
    // Its restart takes the company's order of the month itself.
    b.sign(s, stop); b.play(s);
    b.sign(s, b.policy(s, { review: true })); b.play(s);
    b.sign(s, b.act(s, 'restart'));
    expect(answer(s, stop)).toMatch(/^Its restart is signed for this month/);
    expect(probe(s).closed).toMatch(/^Its restart is signed for this month/);
  });
  it('files for the license of another state exactly where its page says it may, through the grant and the renewal', () => {
    const x = titleBench({ ...bankConfig, marketDynamics: marketDynamicsConfig, mortgage: { ...bankConfig.mortgage, ticket: 400_000 } }, true, marketAssets()), s = x.open();
    x.sign(s, { offices: [{ county: 2, kind: 'lpo' }] }); x.play(s, 12);
    const of = () => need(probe(s, x).places.find((one) => one.state === 'NV')), seen = new Set<string>();
    expect(of()).toMatchObject({ works: false, home: false, filed: null, why: null });
    for (let k = 0; k < 28; k++) {
      const place = of(), filed = desk(s).licenses.length;
      seen.add(`${String(place.works)} ${place.why ?? 'open'}`);
      if (place.why === null && filed < 2) x.sign(s, x.license(s, 'NV'));
      x.play(s);
      expect(last(s).states.includes('NV')).toBe(need(desk(s).licenses[0]).granted === true && s.meta.monthIndex > need(desk(s).licenses[0]).due);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['false open', 'false A license is filed for there already, and its answer is still to come.', 'true open']));
  }, 60_000);
  it('may be given what is past its date while it winds down, to the cent and no more, and pays it with that', () => {
    const s = b.start(sells, 12_000_000);
    do b.play(s); while (!last(s).unpaid);
    expect(viewOf(s).owner).toMatchObject({ winding: false, busy: false });
    b.sign(s, b.act(s, 'runoff')); b.play(s);
    const { owner } = viewOf(s), before = last(s).unpaid;
    expect([owner.winding, owner.why, owner.lacks >= before]).toEqual([true, null, true]);
    expect([answer(s, b.fund(s, 'capitalize', owner.lacks)), answer(s, b.fund(s, 'capitalize', owner.lacks + 1)) === null]).toEqual([null, false]);
    b.sign(s, b.fund(s, 'capitalize', owner.lacks)); b.play(s, 2);
    expect(desk(s).history.slice(-1)[0]?.paid).toBeGreaterThanOrEqual(before);
    expect(b.engine.businesses(s).cases[0]?.status).toBe('runoff');
  });
  it('has a partner’s office do the work, with no people of its own', () => {
    const of = { ...sells, route: partner }, s = b.open(of), team = need(b.engine.familyTeam(s, of)) as ClosingTeam;
    b.play(s, 3);
    expect([team.people, team.payroll, last(s).payroll]).toEqual([0, 0, 0]);
    expect(probe(s)).toMatchObject({ partner: true, most: 1 });
  });
});
