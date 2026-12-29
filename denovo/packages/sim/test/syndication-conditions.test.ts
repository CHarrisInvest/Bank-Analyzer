/**
 * Catalog 20 under conditions the desk does not choose (Phase 9 stage 26): a run on the bank's
 * deposits, the room its seats have left, and projections of a bank with a desk through runoff,
 * failure, a fan of economies and the board's removal of the player. An invented bank through
 * the real month runner, invariants on.
 */
import { bankConfig, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, FAN_FIGURES, fanView, impactBetween, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { credit, debit, periodRecord, post } from '../src/accounting/ledger';
import { cents } from '../src/core/money';
import { ask, desk, engine, last, need, openDesk, play, sign } from './syndication-fixture';

const c = engine.catalog, q = c.config.syndications;
const CUSTODY = leafOf(c.chart, '2377'), FEES = leafOf(c.chart, '7187');
const clone = (s: GameState) => engine.load(engine.save(s));
const legalOf = (s: GameState) => Math.floor(need(s.bank.capital).totalCapital * c.config.material.lendingLimit.shareOfCapital);
const view = (s: GameState, with_ = engine) => need(with_.businesses(s).cases.find((x) => x.id === 1));
const policy = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } as const;

// One bank: its desk funded at month 11 and by hand; its producer joins as month 15 opens.
const staffed = (() => {
  const s = openDesk();
  sign(s, { modes: { staffing: 'manual' } });
  play(s, 3);
  return s;
})();
/** The same bank a month on, having led one credit of four legal limits in month 15. */
const led = (() => {
  const s = clone(staffed);
  ask(s, 'ci_term', 4 * legalOf(s));
  play(s);
  return s;
})();
/** A loss made up and posted to the open month: what it takes to leave the bank `left` cents of equity. */
function lose(s: GameState, amount: number) {
  post(c.chart, s.bank.ledger, { period: s.meta.monthIndex, phase: 'opex', source: 'test.loss', lines: [debit('8390', cents(amount)), credit(c.roles.cash, cents(amount))] });
}

describe('a run on the bank’s deposits', () => {
  // Depositors made certain to run as month 16 opens (08 §8): the score is read as the last month end left it.
  const run = clone(led);
  run.runs.player.score = c.config.runs.score.certain + 1;
  const legal = legalOf(run), asked = 4 * legal;
  ask(run, 'ci_term', asked);
  const turn = engine.advanceMonth(run);
  const h = last(run);

  it('stops the desk leading in the month the run begins, and the credit is made the old way without a fee', () => {
    expect(run.runs.player.months).toBe(1);
    expect(turn.alerts.some((a) => a.kind === 'depositRun')).toBe(true);
    expect(h).toMatchObject({ month: 16, reason: 'Funding interruption', capacity: 0, slots: 0, room: 0, led: [], placed: 0, fee: 0 });
    expect(periodRecord(run.bank.ledger, 16).activity[FEES]).toBe(0);
    // The borrower is still served: the bank lends its own limit and sells the rest at closing, as it did before there was a desk.
    const made = need(run.bank.loans.material.loans.find((x) => x.made === 16 && x.lent + x.participated === asked));
    expect(made).toMatchObject({ lent: legalOf(led), participated: asked - legalOf(led) });
    expect(made.agent).toBeUndefined();
    expect(run.changes.some((x) => x.month === 16 && x.control === 'business.syndications.1' && /^Funding interruption/.test(String(x.to)))).toBe(true);
  });

  it('goes on servicing what it leads through the run, with nothing held at the close', () => {
    const row = need(h.rows[0]);
    expect(row.principal).toBeGreaterThan(0);
    expect(row.interest).toBeGreaterThan(0);
    expect(h.collected).toBe(row.principal + row.interest);
    expect(h.remitted).toBe(h.collected - h.skim);
    expect(periodRecord(run.bank.ledger, 16).closing[CUSTODY]).toBe(0);
    // The desk's people and platform are paid as in any month.
    expect(h.cost).toBe(q.staff + q.platform + q.administer);
    expect(view(run).constraints).toMatchObject({ authority: true, funding: true, staffing: true, operational: false, capacity: 0, intake: false, serviceExisting: true });
    expect(need(run.businesses.cases[0]).status).toBe('effective');
  });

  it('leaves buying to the player in every mode: under a department head the rule proposes nothing while the run lasts, and stops no signed order', () => {
    // By hand the rule is the player's and a purchase is the player's signature: the run changes neither.
    expect(need(h.purchase).open).toBe('');
    const headed = clone(led);
    sign(headed, { modes: { staffing: 'delegated' } });
    headed.programs.participations.offers = [{ id: 950, kind: 1, lead: 'nearby:0', borrower: 'Invented Borrower 950', industry: 0, product: c.loans.findIndex((l) => l.id === 'participation_purchased_ci'), tier: 0,
      amount: 20_000_000, share: 0.25, spread: 0.03, expires: 999, odds: 0.12, lemon: false }];
    headed.programs.participations.nextId = 951;
    const calm = clone(headed);
    headed.runs.player.score = c.config.runs.score.certain + 1;
    sign(headed, { participationOrders: [{ offer: 950, amount: 20_000_000, diligence: 'standard' }] });
    sign(calm, { participationOrders: [{ offer: 950, amount: 20_000_000, diligence: 'standard' }] });
    play(headed);
    play(calm);
    const closed = need(last(headed).purchase), open = need(last(calm).purchase);
    // The department head recommends nothing in a run. The order is the player's own (4.10.1): it is looked into and, with the cash to hand, bought.
    expect(closed).toMatchObject({ open: 'Funding interruption', diligence: 600_000, signed: [{ offer: 950, amount: 20_000_000, outside: 'Funding interruption' }] });
    expect(closed.proposed.every((x) => x.amount === 0 && x.reason === 'Funding interruption')).toBe(true);
    expect(closed.bought + closed.declined).toBeLessThanOrEqual(20_000_000);
    // The same order in a calm month is inside the house's rule, and is looked into in the same way.
    expect(open).toMatchObject({ open: '', signed: [{ offer: 950, outside: '' }], diligence: 600_000, bought: 20_000_000 });
    engine.load(engine.save(headed));
  });

  it('leads again once the run is over, and saves and continues identically through it', () => {
    const twin = clone(run);
    for (const s of [run, twin]) ask(s, 'ci_term', 4 * legalOf(s));
    const next = engine.advanceMonth(run);
    engine.advanceMonth(twin);
    expect(engine.hash(twin)).toBe(engine.hash(run));
    // A sound bank: its depositors look again at the month's end and the run ends.
    expect(next.alerts.some((a) => a.kind === 'depositRunEnded')).toBe(true);
    expect(run.runs.player.months).toBe(0);
    expect(last(run)).toMatchObject({ month: 17, reason: '', capacity: 4 });
    expect(last(run).led).toHaveLength(1);
    expect(periodRecord(run.bank.ledger, 17).activity[FEES]).toBe(-last(run).fee);
  });
});

describe('the room the desk has left', () => {
  it('shows what it can still take on after the month’s credits, not what it could at the lock', () => {
    // With one credit on the books of a seat that administers 25, a month's four are all still open.
    expect(view(led).constraints).toMatchObject({ capacity: 4, intake: true });
    expect(view(staffed).constraints).toMatchObject({ capacity: 0, staffing: false });
    // An invented desk whose seat administers two credits and leads two a month.
    const small = createEngine({ ...bankConfig, syndications: { ...q, capacity: 2, span: 2 } }, { checkInvariants: true });
    const s = clone(staffed);
    sign(s, { syndications: { month: 15, id: 1, policy } });
    ask(s, 'ci_term', 4 * legalOf(s));
    small.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(last(s)).toMatchObject({ capacity: 2, slots: 2 });
    expect(last(s).led).toHaveLength(1);
    expect(view(s, small).constraints).toMatchObject({ capacity: 1, intake: true });
    ask(s, 'ci_term', 4 * legalOf(s));
    small.advance(s, { target: { months: 1 }, stopOn: [] });
    // The second credit fills the seat: the lock had room for one, and now there is none.
    expect(last(s)).toMatchObject({ capacity: 2, slots: 1 });
    expect(desk(s).book.credits).toHaveLength(2);
    expect(view(s, small).constraints).toMatchObject({ capacity: 0, intake: false, staffing: true, funding: true, serviceExisting: true });
    ask(s, 'ci_term', 4 * legalOf(s));
    small.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(last(s)).toMatchObject({ slots: 0, led: [] });
  });
});

describe('projections of a bank with a desk', () => {
  // 2026-12-25, Stage 33: the loan origination provider fails in this seed's first month: $10,000, and customers put out. Before: 0.
  it('reconciles the six earnings effects and the capital path of a wind-down on the common months', () => {
    // The producer has joined and nothing is led: a runoff pays notice and termination once and then nothing.
    const s = clone(staffed);
    play(s);
    const before = engine.hash(s);
    const v = engine.previewBusiness(s, { month: s.meta.monthIndex, id: 1, action: 'runoff' }, { months: 6 });
    expect(v.result.ok).toBe(true);
    expect(engine.hash(s)).toBe(before);
    const base = need(v.baseline), draft = need(v.forecast), impact = impactBetween(base, draft);
    expect(impact).toMatchObject({ months: 6, closesBank: false, driver: 'noninterestExpense', provision: 0, noninterestIncome: 0.01, securitiesGains: 0 });
    // Net income moves by the six effects and nothing else, to the cent.
    const sixth = impact.netInterestIncome - impact.provision + impact.noninterestIncome + impact.securitiesGains - impact.noninterestExpense - impact.incomeTax;
    expect(Math.round(impact.netIncome * 100)).toBe(Math.round(sixth * 100));
    // The desk's own costs: six months of $25,000 against $41,000 once. The rest of the expense effect is what a little more cash does to the bank's other costs.
    const costs = (f: typeof base) => f.businesses.map((m) => need(m.find((x) => x.id === 1)?.syndications).cost);
    expect(costs(base)).toEqual([2_500_000, 2_500_000, 2_500_000, 2_500_000, 2_500_000, 2_500_000]);
    expect(costs(draft)).toEqual([2 * q.staff + q.platform, 0, 0, 0, 0, 0]);
    expect(Math.abs(impact.noninterestExpense * 100 + 10_900_000)).toBeLessThan(50_000);
    // Capital: equity at the last common month differs by the net income and nothing else.
    expect(need(draft.months[5]).equity - need(base.months[5]).equity).toBe(Math.round(impact.netIncome * 100));
    expect(impact.leverageRatio).toBeGreaterThan(0);
    expect(draft.months.reduce((n, m, i) => n + m.netIncome - need(base.months[i]).netIncome, 0)).toBe(Math.round(impact.netIncome * 100));
  });

  // A loss made up to leave the bank $1,000,000.00 of equity: it loses about $160,000 a month and is closed for want of capital.
  const failing = clone(led);
  lose(failing, need(failing.summaries.at(-1)).equity - 100_000_000);
  const whole = engine.forecast(failing, { months: 12 });
  const closes = need(whole.failure).month, months = closes - failing.meta.monthIndex + 1;

  it('services the participants through the month the bank is closed in, and projects nothing after it', () => {
    const before = engine.hash(failing);
    expect(whole).toMatchObject({ requestedMonths: 12, simulatedMonths: months, failure: { month: closes, reason: 'capital' } });
    expect(months).toBeGreaterThan(2);
    expect(months).toBeLessThan(12);
    const exact = engine.forecast(failing, { months });
    expect(exact).toMatchObject({ requestedMonths: months, simulatedMonths: months, failure: whole.failure });
    expect(exact.businesses).toHaveLength(months);
    expect(exact.reports).toHaveLength(months);
    const rows = exact.businesses.map((m) => need(m.find((x) => x.id === 1)?.syndications));
    expect(rows.map((r) => r.month)).toEqual(Array.from({ length: months }, (_, i) => failing.meta.monthIndex + i));
    for (const r of rows) {
      // Nothing is led in a projection; what is led is serviced every month, the closing month included, and remitted whole.
      expect(r).toMatchObject({ led: [], fee: 0, placed: 0, cost: q.staff + q.platform + q.administer });
      expect(r.rows).toHaveLength(1);
      expect(r.collected).toBeGreaterThan(0);
      expect(r.remitted).toBe(r.collected - r.skim);
    }
    // A bank short of capital leads nothing more; by its closing month its authority is suspended.
    expect(need(rows.at(-1)).reason).not.toBe('');
    expect(impactBetween(exact, exact)).toMatchObject({ months, closesBank: true, netIncome: 0, driver: 'none' });
    // A shorter look ahead does not inherit the closure.
    expect(impactBetween(exact, exact, months - 1).changed.failure).toBeNull();
    expect(engine.hash(failing)).toBe(before);
  });

  it('gives the forecast worker’s packet the same months, desk rows and closure as the game', () => {
    const packet = engine.loadForecast(engine.forecastPacket(failing));
    const there = engine.forecast(packet, { months }), here = engine.forecast(failing, { months });
    expect(there.failure).toEqual(here.failure);
    expect(there.months).toEqual(here.months);
    expect(JSON.stringify(there.businesses)).toBe(JSON.stringify(here.businesses));
    // The game itself is then closed in the month the projection said, its desk's custody at nothing.
    const game = clone(failing);
    expect(engine.advance(game, { target: { months: 12 }, stopOn: [] }).stoppedBy).toBe('failure');
    expect(game.failure).toEqual({ month: closes, reason: 'capital' });
    expect(last(game).month).toBe(closes);
    expect(game.bank.ledger.balances[CUSTODY]).toBe(0);
    expect(engine.forecast(game, { months: 3 })).toMatchObject({ simulatedMonths: 0, months: [], failure: game.failure });
  });

  it('counts survivors month by month across a fan of economies, with bands only where a path is open', () => {
    const before = engine.hash(failing);
    const fan = engine.fan(failing, months + 1), shown = fanView(engine.calendar, fan);
    expect(engine.hash(failing)).toBe(before);
    expect(fan.paths).toBe(50);
    expect(shown.survivors).toHaveLength(months + 1);
    for (const [i, open] of shown.survivors.entries()) {
      expect(open + fan.failures.filter((f) => f.month - failing.meta.monthIndex <= i).length).toBe(fan.paths);
      for (const id of FAN_FIGURES) {
        const band = shown.figures[id], values = [band.p10[i], band.p50[i], band.p90[i]];
        if (!open) expect(values).toEqual([null, null, null]);
        else expect(values.every(Number.isFinite)).toBe(true);
      }
    }
    // The loss closes the bank on every path by the month the forecast named; a sound bank with the same desk survives them all.
    expect(shown.survivors[0]).toBe(50);
    expect(shown.survivors.at(-1)).toBe(0);
    expect(shown.shareClosed).toBe(1);
    expect(engine.fan(led, 3)).toMatchObject({ paths: 50, survivors: [50, 50, 50], failures: [] });
  });

  it('leaves the desk’s books as they closed when the board removes the player, and takes no further order', () => {
    const s = clone(led);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    lose(s, 700_000_000);
    expect(engine.advance(s, { target: { months: 3 }, stopOn: [] }).stoppedBy).toBe('removal');
    expect(s.status).toBe('removed');
    expect(s.failure).toBeNull();
    // Under the order the desk led nothing and went on servicing its credit until the last month played.
    const closes = desk(s).history.filter((x) => x.month >= 16);
    expect(closes.length).toBeGreaterThan(0);
    for (const x of closes) expect(x).toMatchObject({ led: [], fee: 0, capacity: 0 });
    expect(need(closes.at(-1)).rows).toHaveLength(1);
    expect(desk(s).book.credits).toHaveLength(1);
    expect(s.bank.ledger.balances[CUSTODY]).toBe(0);
    const refused = { ok: false, issues: [{ control: 'career', code: 'notAllowed' }] };
    expect(engine.submitDecisions(s, { syndications: { month: s.meta.monthIndex, id: 1, policy } })).toEqual(refused);
    expect(engine.submitDecisions(s, { participationOrders: [] })).toEqual(refused);
    expect(engine.submitDecisions(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } })).toEqual(refused);
    expect(engine.previewSyndications(s, { month: s.meta.monthIndex, id: 1, policy }, { months: 2 })).toMatchObject({ result: refused, forecast: null });
    expect(() => play(s)).toThrow(/removed/);
    expect(engine.forecast(s, { months: 3 })).toMatchObject({ simulatedMonths: 0, months: [] });
    // The record is still read, and saved as it stands.
    expect(view(s).syndications?.credits).toHaveLength(1);
    expect(view(s).constraints).toMatchObject({ intake: false, capacity: 0, serviceExisting: true });
    expect(engine.hash(clone(s))).toBe(engine.hash(s));
  });
});
