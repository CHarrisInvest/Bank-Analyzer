/**
 * Catalog 20, a desk on a bank whose total capital as last reported is at or below nothing
 * (Phase 9 stage 26, second corrective round; I1, C10, C11). The base engine puts no floor under
 * regulatory capital and keeps a bank open while its tangible equity is above nothing. A desk
 * keeps total capital as last reported in each month's record of its buying: the record holds
 * the figure as it was reported, of either sign, and every limit worked out from it is nothing.
 *
 * Invented banks only, through the real month runner with invariants checked every month. The
 * report is the engine's own wherever a test saves the state: book equity is moved from retained
 * earnings to accumulated other comprehensive income by a posted entry (unrealized gains are
 * outside regulatory capital, so capital falls by what is moved and book equity does not), and
 * the month's close then reports the figure the test asks for, to the cent.
 *
 * Under the shipped rules the engine's own bar on new activity suspends an effective desk at the
 * close its capital falls at, and again as a month opens: no month opens on such a report with
 * the desk effective. That standing is held to the same tests under an invented rule book whose
 * bar begins a category lower, and nothing else differs. One test instead sets the reported
 * figure itself by hand on the shipped rules, to have a desk that is free to lead (a state the
 * save refuses, since the report then does not follow from its components: it is saved after its
 * month).
 */
import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { consensusPath, createEngine, defaultMaterialSettings, type GameState, type ParticipationOffer } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { credit, debit, openPeriod, periodRecord, post } from '../src/accounting/ledger';
import { concentrationLimit, judgeOrders, proposeTerms, type BuyFacts } from '../src/agents/syndication-policy';
import { lendingLimits } from '../src/bank/material';
import { cents } from '../src/core/money';
import { leadTerms } from '../src/businesses/syndication-book';
import { purchaseRuleInForce } from '../src/businesses/syndications';
import { markets, setup as national } from '../bin/treasury';
import { setup } from '../bin/servicing';
import { fixtureAssets } from './macro-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';
import { benchOf, engine, mandate, need } from './syndication-fixture';

type Run = typeof engine;
const c = engine.catalog;
const leaf = (code: string) => leafOf(c.chart, code);
const CUSTODY = leaf('2377'), FEES = leaf('7187'), CASH = leaf(c.roles.cash), REVIEW = leaf(c.roles.loanReview);
const RETAINED = need(c.chart.leaves[c.chart.retainedEarnings]).code, UNREALIZED = need(c.chart.leaves[c.chart.aoci]).code;
const TERM = c.loans.findIndex((l) => l.id === 'ci_term');
const BOUGHT = c.loans.findIndex((l) => l.id === 'participation_purchased_ci');
const SHARE = c.config.material.lendingLimit.shareOfCapital;
const copy = (run: Run, s: GameState) => run.load(run.save(s));
const go = (run: Run, s: GameState, months = 1) => run.advance(s, { target: { months }, stopOn: [] });
const month = (s: GameState) => s.meta.monthIndex;
const report = (s: GameState) => need(s.bank.capital);
const deskOf = (s: GameState) => need(s.entityBooks?.syndications?.[0]);
const lastOf = (s: GameState) => need(deskOf(s).history.at(-1));
const buying = (s: GameState) => need(lastOf(s).purchase);
const caseOf = (s: GameState) => need(s.businesses.cases[0]);
const view = (run: Run, s: GameState) => need(need(run.businesses(s).cases.find((x) => x.id === 1)).syndications?.purchase);
const legalOf = (s: GameState) => Number((BigInt(report(s).totalCapital) * 15n) / 100n);
const submit = (run: Run, s: GameState, o: object) => {
  const r = run.submitDecisions(s, o as never);
  if (!r.ok) throw Error('Refused: ' + JSON.stringify([o, r]));
};

/** Moves book equity between retained earnings and accumulated other comprehensive income by an entry posted in the open month; below nothing, back again. */
function move(run: Run, s: GameState, amount: number) {
  const [from, to] = amount > 0 ? [RETAINED, UNREALIZED] : [UNREALIZED, RETAINED];
  post(run.catalog.chart, s.bank.ledger, { period: openPeriod(s.bank.ledger), phase: 'corporate', source: 'test.equity', lines: [debit(from, cents(Math.abs(amount))), credit(to, cents(Math.abs(amount)))] });
}
/** Plays one month of a copy so that the bank's own report at its close is `target` cents of total capital exactly. Returns the game as the next month opens, and what was moved. */
function reportOf(run: Run, from: GameState, target: number) {
  let moved = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const s = copy(run, from);
    if (moved) move(run, s, moved);
    go(run, s);
    const reported = report(s).totalCapital;
    if (moved && reported === target) return { s, moved };
    moved += reported - target;
  }
  throw Error('The report could not be brought to ' + target);
}

/** Two parts on offer, made up, sound enough for the house's rule, and the player's signed orders for both. */
function part(over: Partial<ParticipationOffer> & { id: number }): ParticipationOffer {
  return { kind: 1, lead: 'nearby:0', borrower: 'Invented Borrower ' + over.id, industry: 0, product: BOUGHT, tier: 2, amount: 100_000_000, share: 0.25, spread: 0.03, expires: 999, odds: 0.12, lemon: false, ...over };
}
const ORDERS = [{ offer: 970, amount: 30_000_000, diligence: 'standard' }, { offer: 971, amount: 20_000_000, diligence: 'thorough' }];
const LOOKS = ORDERS.reduce((n, o) => n + Math.round(need(c.config.programs.participations.diligence.find((x) => x.id === o.diligence)).cost * 100), 0);
function offer(run: Run, s: GameState) {
  s.programs.participations.offers = [part({ id: 970, tier: 1, amount: 30_000_000 }), part({ id: 971, amount: 20_000_000, lead: 'nearby:2' })];
  s.programs.participations.nextId = Math.max(s.programs.participations.nextId, 972);
  submit(run, s, { participationOrders: ORDERS });
}
const made = (s: GameState, at: number, product: number) => s.bank.ledger.journal.filter((e) => e.period === at && e.phase === 'originations').flatMap((e) => e.lines)
  .filter((l) => l.account === leaf(need(c.loans[product]).ledger.balance) && l.amount > 0).reduce((n, l) => n + l.amount, 0);
/** What the marketplace did with the signed orders in a month: the same figures for a bank with a desk and for one without. */
const marketplace = (s: GameState, at: number) => ({
  looks: s.bank.ledger.journal.filter((e) => e.period === at && e.source === 'loans.diligence').map((e) => e.lines.map((l) => [l.account, l.amount])),
  bought: made(s, at, BOUGHT),
  left: s.programs.participations.offers.filter((x) => x.id === 970 || x.id === 971).map((x) => x.id),
  dealt: s.programs.participations.bought,
  notes: s.changes.filter((x) => x.month === at && x.control.startsWith('participation.')).map((x) => [x.control, x.to, x.mode]),
  month: s.programs.participations.month,
});
const refused = (s: GameState, at: number) => s.alerts.filter((x) => x.kind === 'overLendingLimit' && x.month === at).reduce((n, x) => n + ('amount' in x ? Number(x.amount) : 0), 0);

/** The shipped rules, but for one invented change: prompt corrective action bars new activity only from the lowest category, so that a desk keeps its standing on a report below nothing. */
const LENIENT: BankConfig = { ...bankConfig, enforcement: { ...bankConfig.enforcement, pca: { ...bankConfig.enforcement.pca, restrictedFrom: 'criticallyUndercapitalized', prevailingRatesFrom: 'criticallyUndercapitalized' } } };

/** The fixture's bank under a rule book, with a desk and without one, at the same month. */
function bankOf(config: BankConfig) {
  const bench = benchOf(config), run = bench.engine;
  // Its desk is funded at month 11, its producer joins at month 15, and it leads one business term loan of four legal limits in month 15. By hand, with the house's purchase rule.
  const led = (() => {
    const s = bench.openDesk();
    bench.sign(s, { modes: { staffing: 'manual' } });
    bench.play(s, 3);
    bench.ask(s, 'ci_term', 4 * legalOf(s));
    bench.play(s);
    if (lastOf(s).led.length !== 1) throw Error('No credit was led');
    return s;
  })();
  // The same bank with no desk.
  const none = (() => {
    const s = run.newGame(setup);
    bench.sign(s, { modes: { securities: 'manual', funding: 'manual' }, spareCash: 'reserves', securitiesPolicy: { targetCashShareOfAssets: 0.25 } });
    bench.play(s, month(led));
    if (s.entityBooks?.syndications) throw Error('The twin has a desk');
    return s;
  })();
  const twins = new Map<number, GameState>();
  /** The bank with no desk as the month opens on a report of `target`, the engine's own. */
  function twinAt(target: number) {
    if (!twins.has(target)) twins.set(target, reportOf(run, none, target).s);
    return copy(run, need(twins.get(target)));
  }
  return { run, led, none, twinAt, ask: bench.ask };
}
const shipped = bankOf(bankConfig), lenient = bankOf(LENIENT);
/** The rule book a standing is tested under: an effective desk meets a report below nothing only where the bar on new activity begins lower. */
const bankFor = (standing: Standing) => (standing === 'effective' ? lenient : shipped);

type Standing = 'effective' | 'suspended' | 'runoff';
/** The desk bank as a month opens on the engine's own report of `target`, with its desk in the standing asked for and its led credit still on the desk's book. */
function fallen(run: Run, from: GameState, standing: Standing, target: number) {
  const before = copy(run, from);
  if (standing === 'runoff') submit(run, before, { business: { month: month(before), id: 1, action: 'runoff' } });
  const { s, moved } = reportOf(run, before, target);
  expect(report(s).totalCapital).toBe(target);
  // The bank is open on its tangible equity: the state the base engine admits.
  expect(report(s).tangibleEquity).toBeGreaterThan(0);
  expect(s.status).toBe('active');
  // Under the shipped rules the engine's own bar on new activity suspends an effective desk at the close its capital falls at.
  expect(caseOf(s).status).toBe(standing);
  expect(deskOf(s).book.credits).toHaveLength(1);
  return { s, moved };
}
/** Why the rule proposes nothing on a limit of nothing: the desk's standing where it has no authority, otherwise the amount (no more than nothing of any part). */
const why = (standing: Standing) => (standing === 'effective' ? 'Amount' : standing);

/**
 * A desk through a month that opens on a report of `target`, the months after it and the months
 * once capital is back: everything the round's finding names, for one standing and one figure.
 */
function through(standing: Standing, target: number) {
  const { run, led, twinAt } = bankFor(standing);
  const { s, moved } = fallen(run, led, standing, target);
  const at = month(s);
  offer(run, s);
  const twin = twinAt(target);
  offer(run, twin);
  // The state as it stands is saved and reloaded: the report below nothing is in the save itself.
  const saved = copy(run, s);
  expect(run.hash(saved)).toBe(run.hash(s));

  // Today's proposals: limits of nothing, so nothing of either part, and both signed orders outside the rule. No amount is below nothing.
  const told = view(run, s);
  expect(told.facts).toMatchObject({ month: at, capital: target, legal: 0, house: 0 });
  expect(told.proposed.map((x) => [x.offer, x.cap, x.room, x.amount, x.reason])).toEqual([[970, 0, 0, 0, why(standing)], [971, 0, 0, 0, why(standing)]]);
  expect(told.judged.map((x) => [x.offer, x.amount, x.outside])).toEqual([[970, 30_000_000, why(standing)], [971, 20_000_000, why(standing)]]);
  expect(concentrationLimit(told.rule, told.facts)).toBe(0);
  expect(lendingLimits(c.config.material, target, defaultMaterialSettings(c))).toEqual({ legal: 0, house: 0 });

  // A forecast and a forecast packet agree, and neither changes the game.
  const hash = run.hash(s);
  const direct = run.forecast(s, { months: 6 });
  expect(run.forecast(run.loadForecast(run.forecastPacket(s)), { months: 6 })).toEqual(direct);
  expect(run.hash(s)).toBe(hash);
  const projected = direct.businesses.map((m) => need(need(need(m.find((x) => x.id === 1)).syndications).purchase));
  expect(projected).toHaveLength(6);
  expect(need(projected[0])).toMatchObject({ month: at, capital: target, legal: 0, house: 0, bought: 0, diligence: LOOKS });
  // The invented bank loses money every month: the projected report goes on falling, and every limit stays at nothing.
  for (const [k, p] of projected.entries()) {
    if (k > 0) expect(p.capital).toBeLessThan(Math.min(0, target));
    expect(p).toMatchObject({ legal: 0, house: 0 });
    expect(p.proposed.every((x) => x.cap === 0 && x.room === 0 && x.amount === 0)).toBe(true);
  }

  // The month itself, every invariant checked.
  go(run, s);
  const p = buying(s);
  expect(p).toMatchObject({ month: at, capital: target, legal: 0, house: 0, open: standing === 'effective' ? '' : standing, bought: 0, diligence: LOOKS, declined: 0 });
  expect(p.proposed.map((x) => [x.offer, x.cap, x.room, x.amount, x.reason])).toEqual([[970, 0, 0, 0, why(standing)], [971, 0, 0, 0, why(standing)]]);
  expect(p.signed.map((x) => [x.offer, x.amount, x.outside])).toEqual([[970, 30_000_000, why(standing)], [971, 20_000_000, why(standing)]]);
  // The record is what the rule gives again from the recorded facts, to the letter.
  const facts: BuyFacts = { month: p.month, legal: p.legal, house: p.house, capital: p.capital, outstanding: p.outstanding, open: p.open };
  const known = p.proposed.map((x) => ({ id: x.offer, tier: x.tier, amount: x.offered, expires: at }));
  expect(proposeTerms(p.rule, facts, known)).toEqual(p.proposed);
  expect(judgeOrders(p.rule, facts, p.signed, known)).toEqual(p.signed);
  expect(p.rule).toEqual(purchaseRuleInForce(c, deskOf(s)));
  // The player's signed orders went to the marketplace exactly as a bank with no desk has them go: each part looked into and paid for, and nothing bought on a limit of nothing.
  go(run, twin);
  expect(marketplace(s, at)).toEqual(marketplace(twin, at));
  expect(marketplace(s, at)).toMatchObject({ looks: [[[REVIEW, LOOKS], [CASH, -LOOKS]]], bought: 0, left: [970, 971], dealt: [], notes: [], month: { diligence: LOOKS, declined: 0 } });
  // The desk leads nothing, and goes on servicing the credit on its book: nobody's money is held overnight.
  expect(lastOf(s)).toMatchObject({ led: [], fee: 0, placed: 0, legal: 0, house: 0 });
  expect(lastOf(s).reason).toBe(standing === 'effective' ? 'Capital' : standing);
  expect(lastOf(s).rows).toHaveLength(1);
  expect(periodRecord(s.bank.ledger, at).closing[CUSTODY]).toBe(0);
  expect(periodRecord(s.bank.ledger, at).activity[FEES]).toBe(0);

  // Saved before the month and played: the same game. Saved after it: the same again, and the same months on.
  go(run, saved);
  expect(run.hash(saved)).toBe(run.hash(s));
  const reloaded = copy(run, s);
  expect(run.hash(reloaded)).toBe(run.hash(s));
  // A packet now carries the close of that month, and a forecast from it is the forecast from the game.
  expect(run.forecast(run.loadForecast(run.forecastPacket(s)), { months: 3 })).toEqual(run.forecast(s, { months: 3 }));
  expect(run.hash(reloaded)).toBe(run.hash(s));
  go(run, s);
  go(run, reloaded);
  expect(run.hash(reloaded)).toBe(run.hash(s));
  // The month after opened on a report further below nothing.
  expect(buying(s).capital).toBeLessThan(Math.min(0, target));
  expect(buying(s)).toMatchObject({ legal: 0, house: 0 });

  // Capital restored: the equity moved comes back, the close reports capital above nothing, and the month after opens on it with limits again.
  move(run, s, -moved);
  go(run, s);
  expect(buying(s).capital).toBeLessThan(0);
  expect(report(s).totalCapital).toBeGreaterThan(0);
  go(run, s);
  expect(buying(s).capital).toBeGreaterThan(0);
  expect(buying(s).legal).toBe(Math.floor(buying(s).capital * SHARE));
  expect(buying(s).legal).toBeGreaterThan(0);
  // Every close is read again on a load: the months below nothing are in the desk's history, and the save is good.
  const kept = deskOf(s).history.slice(-4).map((h) => need(h.purchase).capital);
  expect(kept[0]).toBe(target);
  expect(kept.filter((k) => k < 0)).toHaveLength(target < 0 ? 3 : 2);
  const after = copy(run, s);
  expect(run.hash(after)).toBe(run.hash(s));
  go(run, s, 2);
  go(run, after, 2);
  expect(run.hash(after)).toBe(run.hash(s));
  expect(s.status).toBe('active');
  return s;
}

describe('a desk on a bank whose own report of total capital is below nothing (I1, C11)', () => {
  for (const standing of ['effective', 'suspended', 'runoff'] as const) {
    it(`plays, saves, reloads and forecasts with the desk ${standing}, and again once capital is back`, () => {
      through(standing, -500_000_000);
    });
    it(`does the same with the desk ${standing} at a cent below nothing, at nothing and at a cent above`, () => {
      for (const target of [-1, 0, 1]) through(standing, target);
    });
  }

  it('refuses a saved close that gives a limit on capital at or below nothing, or a figure that is not whole cents', () => {
    const run = shipped.run, s = through('runoff', -1);
    const bytes = run.save(s);
    const broken = (change: (g: GameState) => void) => () => {
      const g = run.load(bytes);
      change(g);
      run.load(run.save(g));
    };
    type Loose = { capital: number; legal: number; house: number };
    const fell = (g: GameState) => need(need(deskOf(g).history.find((h) => need(h.purchase).capital === -1)).purchase) as unknown as Loose;
    expect(broken(() => undefined)).not.toThrow();
    expect(broken((g) => { fell(g).legal = 1; })).toThrow(/Invalid syndication close/);
    expect(broken((g) => { fell(g).house = 1; })).toThrow(/Invalid syndication close/);
    expect(broken((g) => { fell(g).capital = -1.5; })).toThrow(/Invalid syndication close/);
    expect(broken((g) => { fell(g).capital = -(2 ** 60); })).toThrow(/Invalid syndication close/);
    // At nothing exactly the limits are nothing too.
    expect(broken((g) => { Object.assign(fell(g), { capital: 0, legal: 1 }); })).toThrow(/Invalid syndication close/);
  });
});

describe('the leading side on a legal limit of nothing', () => {
  it('leads nothing, and the credit waits or is turned away exactly as at a bank with no desk, with no close refused', () => {
    const asked = 4 * legalOf(shipped.led);
    /** What became of the credit asked: lent, turned away as over the bank's limit, or still waiting for closings to make it up. */
    const lent = (s: GameState, at: number) => ({ made: made(s, at, TERM), turnedAway: refused(s, at) >= asked, waiting: Number(s.bank.loans.material.forming[TERM]) === asked });
    // The desk as it stands, on its real capital: free to lead, and it leads the credit asked.
    const sound = copy(shipped.run, shipped.led);
    shipped.ask(sound, 'ci_term', asked);
    go(shipped.run, sound);
    expect(lastOf(sound)).toMatchObject({ reason: '', led: [{ asked }] });
    expect(lastOf(sound).fee).toBeGreaterThan(0);
    expect(leadTerms(asked, { legal: 0, house: 0, hold: 0.5, skin: c.config.syndications.skin, room: Number.MAX_SAFE_INTEGER, slots: 1 })).toEqual({ led: false, reason: 'Lending limit' });

    // The reported figure set by hand under the shipped rules, the desk effective and the bank still counted well capitalized: only the limit of nothing stands between the desk and the credit.
    // With lending run by policy, as the bank opens, nothing closes for a bank short of its capital targets and the credit waits. With lending by hand it reaches the lenders and is turned away.
    for (const lending of ['policy', 'manual'] as const) for (const figure of [-1, 0, 1, -500_000_000]) {
      const { run, led, none, ask } = shipped;
      const s = copy(run, led), twin = copy(run, none), at = month(s);
      for (const g of [s, twin]) {
        if (lending === 'manual') submit(run, g, { modes: { loanPricing: 'manual' } });
        (report(g) as { totalCapital: number }).totalCapital = figure;
        ask(g, 'ci_term', asked);
      }
      expect(lendingLimits(c.config.material, figure, defaultMaterialSettings(c))).toEqual({ legal: 0, house: 0 });
      go(run, s);
      go(run, twin);
      const h = lastOf(s);
      // Free to lead (no reason, a slot and the panel's room), and nothing led: no fee, no agent loan beyond the one it had, nothing in custody.
      expect(h).toMatchObject({ month: at, reason: '', legal: 0, house: 0, led: [], opened: [], fee: 0, placed: 0 });
      expect(h.slots).toBeGreaterThan(0);
      expect(h.room).toBeGreaterThan(0);
      expect(need(h.purchase)).toMatchObject({ capital: figure, legal: 0, house: 0, open: '' });
      expect(s.bank.loans.material.loans.filter((l) => l.agent === 1)).toHaveLength(1);
      expect(s.bank.ledger.journal.filter((e) => e.period === at && e.source === 'syndications.agentFee')).toEqual([]);
      expect(periodRecord(s.bank.ledger, at).closing[CUSTODY]).toBe(0);
      // A bank with no capital to lend against makes no loan one at a time: the same with a desk and with none.
      expect(lent(s, at)).toEqual(lending === 'manual' ? { made: 0, turnedAway: true, waiting: false } : { made: 0, turnedAway: false, waiting: true });
      expect(lent(twin, at)).toEqual(lent(s, at));
      // The close is good on a load, with the month in the desk's history, and the game goes on the same.
      const reloaded = copy(run, s);
      expect(run.hash(reloaded)).toBe(run.hash(s));
      go(run, s, 2);
      go(run, reloaded, 2);
      expect(run.hash(reloaded)).toBe(run.hash(s));
      expect(deskOf(s).history.at(-3)?.purchase?.capital).toBe(figure);
    }

    // The engine's own report at and below nothing, the desk effective under the invented rule book: the bank is not well capitalized, the desk leads nothing for that reason, and the credit is turned away the same.
    for (const target of [-1, 0]) {
      const { run, led, twinAt, ask } = lenient;
      const { s } = fallen(run, led, 'effective', target);
      const twin = twinAt(target), at = month(s);
      for (const g of [s, twin]) {
        submit(run, g, { modes: { loanPricing: 'manual' } });
        ask(g, 'ci_term', asked);
      }
      go(run, s);
      go(run, twin);
      expect(lastOf(s)).toMatchObject({ reason: 'Capital', slots: 0, room: 0, legal: 0, house: 0, led: [], fee: 0, placed: 0 });
      expect(lent(s, at)).toEqual({ made: 0, turnedAway: true, waiting: false });
      expect(lent(twin, at)).toEqual(lent(s, at));
      expect(run.hash(copy(run, s))).toBe(run.hash(s));
    }
  });
});

describe('a forecast whose own projected capital falls below nothing (C10)', () => {
  for (const standing of ['effective', 'suspended', 'runoff'] as const) {
    it(`projects the months below nothing with the desk ${standing}, the same from a packet, and the game then plays them`, () => {
      const { run, led } = bankFor(standing);
      // The month opens on a report of $50,000: a small legal limit. The invented bank loses more than that in a month.
      const { s } = fallen(run, led, standing, 5_000_000);
      const hash = run.hash(s);
      const direct = run.forecast(s, { months: 6 });
      expect(run.forecast(run.loadForecast(run.forecastPacket(s)), { months: 6 })).toEqual(direct);
      expect(run.hash(s)).toBe(hash);
      expect(direct.failure).toBeNull();
      const projected = direct.businesses.map((m) => need(need(need(m.find((x) => x.id === 1)).syndications).purchase));
      expect(projected).toHaveLength(6);
      expect(need(projected[0])).toMatchObject({ capital: 5_000_000, legal: 750_000 });
      expect(need(projected[0]).house).toBeGreaterThan(0);
      for (const p of projected.slice(1)) {
        expect(p.capital).toBeLessThan(0);
        expect(p).toMatchObject({ legal: 0, house: 0 });
        expect(p.proposed.every((x) => x.amount === 0)).toBe(true);
      }
      // The game then opens its second month on a report below nothing too, and plays, saves and reloads.
      go(run, s);
      expect(buying(s)).toMatchObject({ capital: 5_000_000, legal: 750_000 });
      expect(report(s).totalCapital).toBeLessThan(0);
      go(run, s);
      expect(buying(s).capital).toBeLessThan(0);
      expect(buying(s)).toMatchObject({ legal: 0, house: 0 });
      expect(run.hash(copy(run, s))).toBe(run.hash(s));
    });
  }
});

describe('an economy made to follow a path, from a report below nothing (I1, C10, C11)', () => {
  const assets = { ...fixtureAssets(), industry: participantIndustry(), markets };
  const partner: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
  /** A bank in three invented counties with an invented economy, under a rule book: a partner desk that leads one business term loan of four legal limits. */
  function economyOf(config: BankConfig) {
    const live = createEngine(config, { assets, checkInvariants: true });
    const s = live.newGame(national);
    submit(live, s, { modes: { securities: 'manual' } });
    go(live, s);
    submit(live, s, { business: { month: 1, id: 1, action: 'launch', terms: partner } });
    while (caseOf(s).status !== 'effective') {
      if (month(s) > 30) throw Error('The desk never became effective');
      if (caseOf(s).status === 'expired') submit(live, s, { business: { month: month(s), id: 1, action: 'renew' } });
      go(live, s);
    }
    submit(live, s, { entityOrders: [{ id: 1, action: 'commit', month: month(s), amount: 500_000 }] });
    go(live, s);
    submit(live, s, { modes: { staffing: 'manual' } });
    lockTermPipeline(live.catalog, s, TERM);
    s.bank.loans.material.forming[TERM] = 4 * legalOf(s);
    s.bank.loans.material.pending[TERM] = 4 * legalOf(s);
    go(live, s);
    if (lastOf(s).led.length !== 1) throw Error('No credit was led');
    return { live, opened: s };
  }
  const economies = { shipped: economyOf(bankConfig), lenient: economyOf(LENIENT) };

  for (const standing of ['effective', 'suspended', 'runoff'] as const) {
    for (const options of [undefined, { failures: true }] as const) {
      it(`keeps its books and its save with the desk ${standing}${options ? ', with failures' : ''}`, () => {
        const { live, opened } = economies[standing === 'effective' ? 'lenient' : 'shipped'];
        const { s } = fallen(live, opened, standing, -500_000_000);
        const path = consensusPath(need(s.macro).outlook);
        // Three months on the path, one at a time, every invariant checked each month.
        for (let k = 0; k < 3; k++) {
          const at = month(s), opening = report(s).totalCapital;
          live.playAlong(s, { ...path, start: path.start + k }, 1, options);
          expect(opening).toBeLessThan(0);
          expect(buying(s)).toMatchObject({ month: at, capital: opening, legal: 0, house: 0, bought: 0 });
          expect(lastOf(s)).toMatchObject({ led: [], fee: 0 });
          expect(periodRecord(s.bank.ledger, at).closing[CUSTODY]).toBe(0);
        }
        expect(s.status).toBe('active');
        // Saved and reloaded, it goes on in its own economy the same.
        const reloaded = copy(live, s);
        expect(live.hash(reloaded)).toBe(live.hash(s));
        go(live, s, 2);
        go(live, reloaded, 2);
        expect(live.hash(reloaded)).toBe(live.hash(s));
        expect(deskOf(s).history.slice(-5).every((h) => need(h.purchase).capital < 0)).toBe(true);
        // A packet carries the closes below nothing, and a forecast from it is the forecast from the game.
        expect(live.forecast(live.loadForecast(live.forecastPacket(s)), { months: 3 })).toEqual(live.forecast(s, { months: 3 }));
        expect(live.hash(reloaded)).toBe(live.hash(s));
      });
    }
  }
});
