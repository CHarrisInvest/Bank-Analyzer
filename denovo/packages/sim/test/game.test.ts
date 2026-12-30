import { bankConfig, DECISION_AREAS, gameConfig, operationsConfig, playerDefaults, standinConfig, funnelConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ALERT_KINDS,
  autoAdvance,
  cashBalance,
  createEngine,
  houseWaterfall,
  credit,
  debit,
  decisionsView,
  impactBetween,
  delegationDigest,
  marketDepositRate,
  uninsuredDeposits,
  marketRatesFromMacro,
  money,
  monthChangeList,
  PHASES,
  post,
  STOP_CONDITIONS,
  stopReason,
  type GameState,
  type MonthOutcome,
  type NewGameSetup,
  type StopCondition,
} from '../src/index';
import { COSTLY } from './costly-config';

const config = bankConfig;
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'OAK-7', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
const engine = createEngine(config, { checkInvariants: true });
/** A month of a basic loan origination platform for one kind of lending, dollars at opening prices. */
const originationFee = operationsConfig.platforms.origination[config.technology.opening.origination].monthly;
/** A bank that burns its cash, for the tests of what it does when cash runs short. */
const costly = createEngine(COSTLY, { checkInvariants: true });
/** A waterfall of the bank's overnight lines and the sale of its securities alone: nothing sold through brokers, and nothing borrowed against what it holds to maturity. */
const LINES_ONLY = houseWaterfall(engine.catalog).map((entry) => ({ step: entry.step, use: entry.step === 'fedFunds' || entry.step === 'sellSecurities' }));
const { catalog } = engine;
const depositIndex = (id: string) => catalog.deposits.findIndex((p) => p.id === id);

describe('new game', () => {
  it('opens the bank with its capital, default settings and the market deposit rates', () => {
    const state = engine.newGame(setup());
    expect(state.meta.monthIndex).toBe(0);
    // What was raised, less what was spent before opening and the first branch's fit-out, which is capitalized (Phase 7 stage 7).
    expect(cashBalance(catalog, state.bank)).toBe($(28_500_000 - bankConfig.offices.kinds.branch.tenures.lease.fitOut));
    expect(state.settings.modes).toEqual(playerDefaults.styles.balanced);
    expect(state.settings.depositRates[depositIndex('mmda')]).toBeCloseTo(0.0363 * 0.6, 12);
    expect(state.settings.depositRates[depositIndex('dda_consumer')]).toBe(0);
    expect(state.settings.loanPricingLevel).toEqual(catalog.loans.map(() => 3));
    expect(state.settings.loanOpens).toEqual(catalog.loans.map(() => -1));
    expect(engine.newGame(setup({ style: 'chair' })).settings.modes.loanPricing).toBe('delegated');
    expect(() => engine.newGame(setup({ homeState: 'ZZ' }))).toThrow(/unknown home state/);
    expect(() => engine.newGame(setup({ charter: 'thrift' as never }))).toThrow(/unknown charter/);
    expect(() => engine.newGame(setup({ businessModel: 'trust' as never }))).toThrow(/unknown business model/);
    expect(() => engine.newGame(setup({ countyDeposits: 0 }))).toThrow(RangeError);
    expect(() => engine.newGame(setup({ bankName: ' ' }))).toThrow(RangeError);
  });
});

describe('submitting decisions', () => {
  it('applies a valid patch and nothing of an invalid one', () => {
    const state = engine.newGame(setup());
    const ok = engine.submitDecisions(state, { depositRates: { savings: 0.02 }, loanPricingLevel: { auto_direct: 2 }, modes: { depositPricing: 'manual' }, cblrElected: true });
    expect(ok).toEqual({ ok: true, issues: [] });
    expect(state.settings.depositRates[depositIndex('savings')]).toBe(0.02);
    expect(state.settings.loanPricingLevel[0]).toBe(2);
    expect(state.settings.modes.depositPricing).toBe('manual');

    const before = structuredClone(state.settings);
    const bad = engine.submitDecisions(state, {
      depositRates: { savings: 0.03, mmda: 0.4, dda_consumer: 0.01, nope: 0.01 },
      loanStandardsLevel: { ci_term: 6, auto_direct: 2.5 },
      securitiesPolicy: { classId: 'ust_bill', maturityMonths: 36 },
      orders: [{ kind: 'buy', classIndex: 1, designation: 'afs', maturityMonths: 6, amount: $(1_000_000) }, { kind: 'sell', classIndex: 99, share: 0.5 }, { kind: 'sell', classIndex: 1, share: 1.5 }],
    });
    expect(bad.ok).toBe(false);
    expect(bad.issues.map((i) => `${i.control}:${i.code}`)).toEqual([
      'depositRates.mmda:outOfRange',
      'depositRates.dda_consumer:notAllowed',
      'depositRates.nope:unknown',
      'loanStandardsLevel.ci_term:outOfRange',
      'loanStandardsLevel.auto_direct:notWholeNumber',
      'securitiesPolicy.maturityMonths:outOfRange',
      'orders.0.maturityMonths:outOfRange',
      'orders.1.classIndex:unknown',
      'orders.2.share:outOfRange',
    ]);
    expect(bad.issues[0]).toMatchObject({ min: 0, max: 0.15 });
    expect(state.settings).toEqual(before);
  });

  it('sets every area at once from a management style', () => {
    const state = engine.newGame(setup());
    expect(engine.submitDecisions(state, { style: 'handsOn' }).ok).toBe(true);
    expect(Object.values(state.settings.modes)).toEqual(DECISION_AREAS.map(() => 'manual'));
    expect(engine.submitDecisions(state, { style: 'chair', modes: { funding: 'policy' } }).ok).toBe(true);
    expect(state.settings.modes).toEqual({ ...playerDefaults.styles.chair, funding: 'policy' });
  });
});

describe('a month', () => {
  it('runs the phases in order and leaves a summary, with every invariant holding', () => {
    const timed = createEngine(config, { checkInvariants: true, clock: () => performance.now() });
    const state = timed.newGame(setup());
    const turn = timed.advanceMonth(state);
    expect(turn.month).toBe(0);
    expect(state.meta.monthIndex).toBe(1);
    const order = turn.timings.map((t) => PHASES.indexOf(t.phase));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(turn.timings.map((t) => t.phase)).toEqual(['lockDecisions', 'macro', 'regulatoryCalendar', 'marketSizing', 'clearing', 'originations', 'runoff', 'securities', 'credit', 'feesAndCustomers', 'accrual', 'opex', 'corporate', 'funding', 'tax', 'postingAndCapital', 'riskChecks', 'mna', 'events', 'reports']);
    // 8.2 activates the H4 settlement slot, but a standalone month moves no corporate funds.
    expect(state.bank.ledger.journal.filter(entry => entry.phase === 'corporate')).toEqual([]);
    expect(turn.summary.month).toBe(0);
    expect(turn.summary.totalAssets).toBe(turn.summary.deposits + turn.summary.equity + (turn.summary.totalAssets - turn.summary.deposits - turn.summary.equity));
    expect(turn.summary.deposits).toBeGreaterThan(0);
    expect(turn.summary.loans).toBeGreaterThan(0);
    expect(turn.summary.netIncome).toBeLessThan(0);
    expect(turn.summary.wellCapitalized).toBe(true);
    expect(turn.failed).toBe(false);
    expect(turn.quarterEnd).toBe(false);
    expect(state.summaries).toEqual([turn.summary]);
    expect(state.decisions?.month).toBe(0);
  });

  it('follows the player\'s rates in Manual and the market in Policy, and lists what changed', () => {
    const state = engine.newGame(setup({ style: 'handsOn' }));
    const savings = depositIndex('savings');
    engine.submitDecisions(state, { depositRates: { savings: 0.03 } });
    engine.advanceMonth(state);
    expect(state.bank.deposits.rate[savings]).toBe(0.03);
    expect(monthChangeList(state)).toEqual([]); // first month: nothing to compare with

    engine.submitDecisions(state, { depositRates: { savings: 0.035 }, loanStandardsLevel: { ci_term: 4 } });
    engine.advanceMonth(state);
    expect(monthChangeList(state)).toEqual([
      { month: 1, area: 'depositPricing', mode: 'manual', kind: 'setting', control: 'depositRate.savings', from: 0.03, to: 0.035, unit: 'rate' },
      { month: 1, area: 'loanPricing', mode: 'manual', kind: 'setting', control: 'loanStandardsLevel.ci_term', from: 3, to: 4, unit: 'level' },
    ]);
    expect(delegationDigest(state)).toEqual([]);

    // Hand deposit pricing to a policy 25 basis points above the market: every rate moves, and the digest says so.
    // The band is set wide, so that the bank's funding adds nothing of its own (automation.test.ts covers that).
    engine.submitDecisions(state, { modes: { depositPricing: 'policy' }, depositOffsetVsMarket: 0.0025, fundingBand: { low: 0, high: 2 } });
    engine.advanceMonth(state);
    const market = marketDepositRate(catalog, rates, savings);
    expect(state.bank.deposits.rate[savings]).toBeCloseTo(market + 0.0025, 12);
    const digest = delegationDigest(state);
    expect(digest.find((c) => c.control === 'mode.depositPricing')).toMatchObject({ kind: 'mode', from: 'manual', to: 'policy', mode: 'policy' });
    expect(digest.find((c) => c.control === 'depositRate.savings')).toMatchObject({ from: 0.035, mode: 'policy', unit: 'rate', reason: { code: 'followedMarket' }, effect: { kind: 'annualInterestCost' } });
    expect(digest.filter((c) => c.control.startsWith('depositRate.')).length).toBe(catalog.deposits.filter((p, i) => p.type !== 'nib' && state.settings.depositOffered[i]).length);

    // Back to Manual: the policy's rates are the starting point, so nothing moves.
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' } });
    engine.advanceMonth(state);
    expect(state.settings.depositRates[savings]).toBeCloseTo(market + 0.0025, 12);
    expect(monthChangeList(state).map((c) => c.control)).toEqual(['mode.depositPricing']);
  });

  it('never changes a setting without an entry in the change list', () => {
    // Every sample starts from the same OAK-7 opening. Clone even the first so the
    // untouched template (including the approved plan) never reaches the engine again.
    const opening = engine.newGame(setup());
    const initialHash = engine.hash(opening);
    const controls = (state: GameState) => JSON.stringify([state.decisions?.depositRates, state.decisions?.loanPricingLevel, state.decisions?.loanStandardsLevel, state.decisions?.autoInvest, state.decisions?.minimumCashShareOfDeposits, state.decisions?.modes]);
    const mode = fc.constantFrom('manual', 'policy', 'delegated' as const);
    fc.assert(
      fc.property(fc.array(fc.record({ depositPricing: mode, loanPricing: mode, securities: mode, funding: mode }), { minLength: 1, maxLength: 6 }), (months) => {
        const state = structuredClone(opening);
        engine.submitDecisions(state, { depositOffsetVsMarket: 0.004, minimumCashShareOfDeposits: 0.05, securitiesPolicy: { maturityMonths: 24 } });
        engine.advanceMonth(state);
        for (const modes of months) {
          const before = controls(state);
          engine.submitDecisions(state, { modes });
          engine.advanceMonth(state);
          const settingChanges = monthChangeList(state).filter((c) => c.kind !== 'action');
          expect(controls(state) !== before).toBe(settingChanges.length > 0);
        }
      }),
      { numRuns: 25 },
    );
    expect(engine.hash(opening)).toBe(initialHash);
  });

  it('executes queued trades once, and invests spare cash only when the area is not Manual', () => {
    const manual = engine.newGame(setup({ style: 'handsOn' }));
    engine.submitDecisions(manual, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 60, amount: $(5_000_000) }] });
    engine.advanceMonth(manual);
    expect(monthChangeList(manual)).toEqual([{ month: 0, area: 'securities', mode: 'manual', kind: 'action', control: 'securities.bought.ust_note', to: $(5_000_000), unit: 'cents' }]);
    expect(manual.summaries[0]?.securities).toBe($(5_000_000));
    expect(manual.settings.orders).toEqual([]);
    engine.advanceMonth(manual);
    expect(manual.summaries[1]?.securities).toBe($(5_000_000));

    const policy = engine.newGame(setup());
    engine.advanceMonth(policy);
    const invested = delegationDigest(policy).find((c) => c.control === 'securities.invested');
    expect(invested?.mode).toBe('policy');
    // Cash is brought down to 8% of assets.
    const summary = policy.summaries[0];
    expect((summary?.cash ?? 0) / (summary?.totalAssets ?? 1)).toBeCloseTo(0.08, 2);
  });
});

describe('funding and failure', () => {
  it('borrows overnight when a purchase leaves no cash for the month’s costs, then repays as deposits arrive', () => {
    const state = engine.newGame(setup({ style: 'handsOn' }));
    engine.submitDecisions(state, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 60, amount: $(29_000_000) }] });
    const turn = engine.advanceMonth(state);
    expect(state.bank.borrowed).toBeGreaterThan(0);
    expect(turn.alerts.map((a) => a.kind)).toContain('borrowedFunds');
    expect(monthChangeList(state).find((c) => c.control === 'funding.borrowed')).toMatchObject({ area: 'funding', kind: 'action', to: state.bank.borrowed });
    expect(turn.summary.cash).toBeGreaterThanOrEqual(0);
    let repaid = false;
    for (let m = 1; m < 24 && !repaid; m++) {
      engine.advanceMonth(state);
      repaid = state.bank.borrowed === 0;
    }
    expect(repaid).toBe(true);
    expect(monthChangeList(state).some((c) => c.control === 'funding.repaid')).toBe(true);
  });

  it('sells available-for-sale securities when borrowing lines run out', () => {
    const state = costly.newGame(setup({ style: 'handsOn', countyDeposits: 50_000_000 }));
    costly.submitDecisions(state, { orders: [{ kind: 'buy', classIndex: 1, designation: 'afs', maturityMonths: 60, amount: $(28_000_000) }] });
    let sold = false;
    let monthsOnTheLineAlone = 0;
    for (let m = 0; m < 24 && !sold; m++) {
      const turn = costly.advanceMonth(state);
      sold = turn.alerts.some((a) => a.kind === 'securitiesSoldForCash');
      expect(turn.summary.cash).toBeGreaterThanOrEqual(0);
      if (!sold && state.bank.borrowed > 0) {
        // What is borrowed covers its own interest: cash is not left short of the minimum.
        monthsOnTheLineAlone += 1;
        expect(turn.alerts.some((a) => a.kind === 'cashBelowMinimum')).toBe(false);
      }
    }
    // Borrowing comes first, for as long as the line lasts; only then are securities sold.
    expect(monthsOnTheLineAlone).toBeGreaterThan(6);
    expect(sold).toBe(true);
    expect(state.bank.borrowed).toBeGreaterThan(0);
    expect(monthChangeList(state).some((c) => c.control === 'funding.securitiesSold' && c.area === 'funding')).toBe(true);
  });

  it('finds the cash for a tax payment like any other outflow', () => {
    // A profitable bank that keeps no spare cash: the quarterly tax payment must not be what closes it.
    const state = engine.newGame(setup());
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.03, cd_12m: 0.041 }, loanPricingLevel: { ci_term: 2 }, minimumCashShareOfDeposits: 0, securitiesPolicy: { targetCashShareOfAssets: 0 } });
    let taxPaid = 0;
    for (let m = 0; m < 120; m++) {
      const turn = engine.advanceMonth(state);
      expect(turn.failed).toBe(false);
      expect(turn.summary.cash).toBeGreaterThanOrEqual(0);
      if (state.bank.ledger.journal.some((e) => e.period === turn.month && e.source === 'tax.paid')) taxPaid += 1;
    }
    expect(taxPaid).toBeGreaterThan(4);
  });

  it('earns interest on spare cash however short the securities it is invested in', () => {
    const earned = (maturityMonths: number) => {
      const state = engine.newGame(setup());
      engine.submitDecisions(state, { securitiesPolicy: { classId: 'ust_bill', maturityMonths } });
      engine.advance(state, { target: { months: 24 }, stopOn: [] });
      return state.summaries.reduce((sum, s) => sum + s.netInterestIncome, 0);
    };
    // One-month bills are bought at a month end and repaid at the next month's start: they still earn their month.
    const [oneMonth, threeMonths] = [earned(1), earned(3)];
    expect(oneMonth).toBeGreaterThan(0.95 * threeMonths);
  });

  it('ends the game when cash runs out with nothing left to sell', () => {
    const state = costly.newGame(setup({ style: 'handsOn', countyDeposits: 50_000_000 }));
    costly.submitDecisions(state, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(28_400_000) }], waterfall: LINES_ONLY });
    const recap = costly.advance(state, { target: { months: 36 }, stopOn: [] });
    expect(recap.stoppedBy).toBe('failure');
    expect(state.status).toBe('failed');
    expect(state.failure?.reason).toBe('liquidity');
    expect(recap.turns[recap.turns.length - 1]?.alerts.map((a) => a.kind)).toContain('liquidityFailure');
    expect(recap.turns.length).toBeLessThan(36);
    expect(() => engine.advanceMonth(state)).toThrow(/the game is over/);
  });

  it('ends the game when capital is exhausted', () => {
    const state = engine.newGame(setup());
    engine.advance(state, { target: { months: 30 }, stopOn: [] });
    // A loss that takes capital to 1% of assets: critically undercapitalized, closed after three months of it.
    const summary = state.summaries[state.summaries.length - 1];
    const loss = money.cents((summary?.equity ?? 0) - Math.round((summary?.totalAssets ?? 0) * 0.01));
    post(catalog.chart, state.bank.ledger, { period: 30, phase: 'opex', source: 'test.loss', lines: [debit('8390', loss), credit(catalog.roles.cash, loss)] });
    const recap = engine.advance(state, { target: { months: 12 }, stopOn: [] });
    expect(recap.stoppedBy).toBe('failure');
    expect(recap.turns.length).toBe(3);
    expect(state.failure).toEqual({ month: 32, reason: 'capital' });
    expect(recap.turns[0]?.alerts.map((a) => a.kind)).toEqual(expect.arrayContaining(['securitiesSoldForCash', 'deNovoLeverageShortfall', 'criticallyUndercapitalized']));
    expect(recap.turns[0]?.summary.category).toBe('criticallyUndercapitalized');
    expect(recap.turns[2]?.alerts.map((a) => a.kind)).toContain('capitalFailure');

    // With nothing left at all, the bank is closed at once.
    const wiped = engine.newGame(setup());
    engine.advance(wiped, { target: { months: 30 }, stopOn: [] });
    const all = money.cents((wiped.summaries[wiped.summaries.length - 1]?.equity ?? 0) + $(1_000_000));
    post(catalog.chart, wiped.bank.ledger, { period: 30, phase: 'opex', source: 'test.loss', lines: [debit('8390', all), credit(catalog.roles.cash, all)] });
    const closed = engine.advance(wiped, { target: { months: 12 }, stopOn: [] });
    expect(closed.turns.length).toBe(1);
    expect(wiped.failure?.reason).toBe('capital');
  });
});

describe('auto-advance', () => {
  it('runs to the next quarter or year end, or a number of months', () => {
    const state = engine.newGame(setup());
    const quarter = engine.advance(state, { target: { until: 'quarterEnd' }, stopOn: [] });
    expect(quarter.turns.map((t) => t.month)).toEqual([0, 1, 2]); // July to September
    expect(quarter.stoppedBy).toBeNull();
    expect(quarter.start).toBeNull();
    expect(quarter.end.month).toBe(2);
    const year = engine.advance(state, { target: { until: 'yearEnd' }, stopOn: [] });
    expect(year.turns.map((t) => t.month)).toEqual([3, 4, 5]);
    expect(year.start?.month).toBe(2);
    const five = engine.advance(state, { target: { months: 5 }, stopOn: [] });
    expect(five.turns.length).toBe(5);
    expect(five.automatedChanges).toBeGreaterThan(0);
    expect(state.meta.monthIndex).toBe(11);
    expect(() => engine.advance(state, { target: { months: 0 }, stopOn: [] })).toThrow(RangeError);
  });

  it('stops at a quarter end when asked, and on an enabled alert', () => {
    const state = engine.newGame(setup({ style: 'handsOn' }));
    const run = engine.advance(state, { target: { months: 12 }, stopOn: ['quarterEnd'] });
    expect(run.stoppedBy).toBe('quarterEnd');
    expect(run.turns.length).toBe(3);
    // A purchase of more than the cash the bank holds takes all of it, and leaves the month’s costs to be borrowed.
    engine.submitDecisions(state, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 60, amount: cashBalance(catalog, state.bank) + $(1_000_000) }] });
    const borrowed = engine.advance(state, { target: { months: 12 }, stopOn: ['borrowedFunds'] });
    expect(borrowed.stoppedBy).toBe('borrowedFunds');
    expect(borrowed.turns.length).toBe(1);
  });

  it('always stops on the first month that meets an enabled stop condition', () => {
    const outcome = fc.record({
      alerts: fc.array(fc.record({ kind: fc.constantFrom(...ALERT_KINDS), severity: fc.constantFrom('red' as const, 'amber' as const) }), { maxLength: 3 }),
      quarterEnd: fc.boolean(),
      yearEnd: fc.boolean(),
      failed: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(outcome, { minLength: 1, maxLength: 24 }), fc.subarray([...STOP_CONDITIONS]), (script, stopOn: StopCondition[]) => {
        let i = 0;
        const months = script.length;
        const result = autoAdvance<MonthOutcome>(() => ({ ...(script[i] as (typeof script)[number]), month: i++ }), { target: { months }, stopOn });
        const firstStop = script.findIndex((o, index) => o.failed || (index < months - 1 && stopReason({ ...o, month: index }, stopOn) !== null));
        const expected = firstStop < 0 ? months : firstStop + 1;
        expect(result.outcomes.length).toBe(expected);
        const last = result.outcomes[result.outcomes.length - 1] as MonthOutcome;
        if (last.failed) expect(result.stoppedBy).toBe('failure');
        else if (expected < months) expect(stopOn).toContain(result.stoppedBy);
        else expect(result.stoppedBy).toBeNull();
        // No earlier month met an enabled condition.
        for (const o of result.outcomes.slice(0, -1)) expect(stopReason(o, stopOn)).toBeNull();
      }),
    );
  });
});

describe('ten years', () => {
  it('passes every invariant for 120 months under each management style, the same way each time', () => {
    for (const style of ['handsOn', 'balanced', 'chair'] as const) {
      const run = () => {
        const state = engine.newGame(setup({ style }));
        const recap = engine.advance(state, { target: { months: 120 }, stopOn: [] });
        expect(recap.stoppedBy).toBeNull();
        return state;
      };
      const a = run();
      const b = run();
      expect(a.status).toBe('active');
      expect(a.summaries.length).toBe(24);
      expect(a.summaries[23]?.month).toBe(119);
      expect(a.summaries).toEqual(b.summaries);
      expect(Array.from(a.bank.ledger.balances)).toEqual(Array.from(b.bank.ledger.balances));
      expect(a.meta.rng).toEqual(b.meta.rng);
    }
    // Six ten-year games: seconds on their own, more beside the rest of the suite.
  }, 30_000);

  it('resolves a month well inside the budget', () => {
    const state = engine.newGame(setup());
    engine.advance(state, { target: { months: 12 }, stopOn: [] });
    const start = performance.now();
    engine.advance(state, { target: { months: 108 }, stopOn: [] });
    expect((performance.now() - start) / 108).toBeLessThan(100);
  });
});

describe('projection', () => {
  it('projects the months ahead without touching the game, and matches what then happens', () => {
    // A bank of consumer loans: it makes no loan one at a time, so nothing in its months is drawn. 2026-12-08 (Phase 6 stage 3): its
    // compliance programs are given no odds of a finding, which an exam draws and a forecast cannot know of.
    // 2026-12-11 (Phase 7 stage 6): nor is any operational incident drawn, nor the base losses drawn around what is expected (`incidents.ts`).
    const calm = { ...config.incidents, base: { ...config.incidents.base, noise: 0 }, kinds: Object.fromEntries(Object.entries(config.incidents.kinds).map(([id, entry]) => [id, { ...entry, annual: 0, ...('largest' in entry ? { largest: 0 } : {}) }])) as unknown as typeof config.incidents.kinds };
    const sure = createEngine({ ...config, incidents: calm, compliance: { ...config.compliance, programs: Object.fromEntries(Object.entries(config.compliance.programs).map(([id, program]) => [id, { ...program, findingOdds: 0 }])) as typeof config.compliance.programs } }, { checkInvariants: true });
    const state = sure.newGame(setup({ businessModel: 'consumer' }));
    sure.advance(state, { target: { months: 6 }, stopOn: [] });
    const before = structuredClone(state);
    const projected = sure.project(state, 24);
    expect(state).toEqual(before);
    expect(projected.map((s) => s.month)).toEqual(Array.from({ length: 24 }, (_, i) => 6 + i));
    // With no economy, no loan made one at a time and nothing found by chance, nothing is random: the path with unchanged settings is the projection.
    sure.advance(state, { target: { months: 24 }, stopOn: [] });
    expect(state.summaries).toEqual(projected);
    // Cross the three-year review and December with the same static path.
    // Forecasts hold hedges fixed. Remove the live quarterly hedge review as well.
    expect(sure.submitDecisions(state, { modes: { rateRisk: 'manual' } }).ok).toBe(true);
    const restored = sure.load(sure.save(state));
    const throughReview = sure.project(state, 12);
    for (const projection of throughReview) {
      expect(sure.advanceMonth(state).summary).toEqual(projection);
      sure.advanceMonth(restored);
      expect(restored.bank.tax).toEqual(state.bank.tax);
    }
    expect(sure.hash(restored)).toBe(sure.hash(state));
    expect(state.bank.tax.trailingPretax).not.toBeNull();
    expect(() => sure.project(state, 0)).toThrow(RangeError);
  });
});

describe('business model', () => {
  const offered = (ids: readonly string[], flags: readonly boolean[]) => ids.filter((_, i) => flags[i]);
  const loanIds = engine.catalog.loans.map((p) => p.id);
  const depositIds = engine.catalog.deposits.map((p) => p.id);

  it('records what the bank was founded as', () => {
    const state = engine.newGame(setup({ countyName: 'Pulaski County', charter: 'national', charterNumber: 25017, businessModel: 'commercial' }));
    expect(state.setup).toMatchObject({ countyName: 'Pulaski County', charter: 'national', charterNumber: 25017, businessModel: 'commercial' });
    expect(engine.newGame(setup()).setup).toMatchObject({ charter: 'stateNonmember', charterNumber: 0, businessModel: null });
  });

  it('opens a consumer bank with consumer products only, and a commercial bank with business ones', () => {
    const consumer = engine.newGame(setup({ businessModel: 'consumer' }));
    const commercial = engine.newGame(setup({ businessModel: 'commercial' }));
    // 21_new_game_and_onboarding.md §4: auto, personal, a portfolio mortgage and a home equity line; and business lines and term loans with commercial real estate.
    expect(offered(loanIds, consumer.settings.loanOffered)).toEqual(['auto_direct', 'res_1st_fixed30', 'heloc', 'personal_installment']);
    expect(offered(loanIds, commercial.settings.loanOffered)).toEqual(['ci_term', 'cre_owner_occ', 'cre_nonowner_office', 'cre_nonowner_retail', 'cre_nonowner_industrial', 'cre_nonowner_other', 'ci_line']);
    // Either takes the checking of households and of businesses: a branch turns away neither.
    expect(offered(depositIds, consumer.settings.depositOffered)).toEqual(expect.arrayContaining(['dda_consumer', 'dda_business', 'checking_interest', 'savings']));
    expect(offered(depositIds, commercial.settings.depositOffered)).toEqual(expect.arrayContaining(['dda_consumer', 'dda_business', 'mmda', 'cd_12m']));
    expect(offered(depositIds, commercial.settings.depositOffered)).not.toContain('savings');
    // Without a business model: the deposit products a new bank can open with, and none that is raised in Treasury or opens with a business line.
    expect(engine.newGame(setup()).settings.depositOffered).toEqual(catalog.depositOpening);
    expect(offered(depositIds, catalog.depositOpening)).toHaveLength(12);
    expect(offered(depositIds, catalog.depositOfferable)).toEqual(expect.arrayContaining(['business_interest_checking', 'ira_savings', 'ira_cd']));
    for (const id of ['brokered_cd', 'public_funds', 'reciprocal', 'hsa', 'escrow']) expect(catalog.depositOfferable[depositIds.indexOf(id)]).toBe(false);
    // Without a business model: every product a bank may add from Lending, and none that waits for a business line, a partner or an approval.
    expect(engine.newGame(setup()).settings.loanOffered).toEqual(catalog.loanOfferable);
    expect(offered(loanIds, catalog.loanOfferable)).toHaveLength(23);
    for (const id of ['credit_card_consumer', 'auto_indirect', 'sba_7a', 'equipment_lease']) expect(catalog.loanOfferable[loanIds.indexOf(id)]).toBe(false);
  });

  it('adds a loan product after its lead time, charges for a kind of lending the bank did not open with, and stops one at once', () => {
    const state = engine.newGame(setup({ businessModel: 'consumer', style: 'handsOn' }));
    const twin = engine.newGame(setup({ businessModel: 'consumer', style: 'handsOn' }));
    const at = (id: string) => loanIds.indexOf(id);
    const lead = playerDefaults.loanProductLaunch.leadMonths;
    const view = (id: string) => decisionsView(catalog, state).loans[at(id)];
    // A consumer bank lends on homes and to households: a jumbo mortgage is more of the same, a farm loan a new kind of lending.
    expect(view('heloc')).toMatchObject({ status: 'offered', family: 'residential', waitsFor: null });
    expect(view('res_jumbo')).toMatchObject({ status: 'available', toAdd: { leadMonths: lead, annualCost: 0 } });
    expect(view('farmland')).toMatchObject({ status: 'available', toAdd: { leadMonths: lead, annualCost: originationFee * 12 } });
    // What the bank cannot add from Lending says what it waits for.
    expect(view('credit_card_consumer')).toMatchObject({ status: 'business', waitsFor: 'Credit cards' });
    expect(view('auto_indirect')).toMatchObject({ status: 'program', waitsFor: 'a dealer network' });
    expect(view('sba_7a')).toMatchObject({ status: 'approval', waitsFor: 'The bank must be approved as a Small Business Administration lender.' });
    for (const id of ['credit_card_consumer', 'auto_indirect', 'sba_7a']) expect(engine.submitDecisions(state, { loanOffered: { [id]: true } })).toMatchObject({ ok: false, issues: [{ control: `loanOffered.${id}`, code: 'notAllowed' }] });
    expect(engine.submitDecisions(state, { loanOffered: { nothing: true } }).issues[0]).toMatchObject({ control: 'loanOffered.nothing', code: 'unknown' });

    // It adds business term loans and 15-year mortgages: before it opens, they join its de novo plan (Phase 6 stage 4).
    expect(engine.submitDecisions(state, { loanOffered: { ci_term: true, res_1st_fixed15: true } }).ok).toBe(true);
    expect([state.settings.loanOffered[at('ci_term')], state.settings.loanOpens[at('ci_term')]]).toEqual([false, lead]);
    expect(view('ci_term')).toMatchObject({ status: 'opening', opensInMonths: lead });
    // Once the bank is setting up to lend to businesses, another business loan adds no cost of its own.
    expect(view('ci_line')?.toAdd.annualCost).toBe(0);
    const products = (changes: readonly { control: string; to: unknown }[]) => changes.filter((change) => change.control.startsWith('product.')).map((change) => [change.control, change.to]);
    expect(products(engine.advanceMonth(state).changes)).toEqual([['product.started.ci_term', lead], ['product.started.res_1st_fixed15', lead]]);
    engine.advanceMonth(twin);
    // The loan origination platform for business lending is paid for from the month it is decided: one kind of lending, a month's fixed fee.
    const dataProcessing = (game: GameState) => game.bank.ledger.periods.at(-1)?.activity[catalog.chart.leafByCode.get('8310') as number] as number;
    expect(dataProcessing(state) - dataProcessing(twin)).toBe($(originationFee));
    // Asking again changes nothing; until the lead time is up neither product lends.
    engine.submitDecisions(state, { loanOffered: { ci_term: true } });
    expect(state.settings.loanOpens[at('ci_term')]).toBe(lead);
    engine.advance(state, { target: { months: lead - 1 }, stopOn: [] });
    expect(state.settings.loanOffered[at('ci_term')]).toBe(false);
    const balance = (id: string) => state.bank.ledger.balances[catalog.chart.leafByCode.get(catalog.loans[at(id)]?.ledger.balance ?? '') as number] as number;
    expect(balance('ci_term')).toBe(0);
    expect(products(engine.advanceMonth(state).changes)).toEqual([['product.opened.ci_term', true], ['product.opened.res_1st_fixed15', true]]);
    expect([state.settings.loanOffered[at('ci_term')], state.settings.loanOpens[at('ci_term')]]).toEqual([true, -1]);
    // Its first loans are approved that month and close when a business loan closes.
    expect(balance('ci_term')).toBe(0);
    expect(state.bank.loans.booked.slice(at('ci_term') * catalog.tiers, (at('ci_term') + 1) * catalog.tiers).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    engine.advance(state, { target: { months: funnelConfig.closingMonths.commercial }, stopOn: [] });
    // Business loans are made one at a time: what has closed is lent, or waits to make up the next loan.
    expect(balance('ci_term') + (state.bank.loans.material.pending[at('ci_term')] as number)).toBeGreaterThan(0);
    expect(decisionsView(catalog, state).loans[at('ci_term')]?.status).toBe('offered');

    // Stopping is at once: the loans made stay and are repaid, no new ones are approved, and the platform is no longer paid for.
    engine.advance(state, { target: { months: 12 }, stopOn: [] });
    expect(balance('ci_term')).toBeGreaterThan(0);
    expect(engine.submitDecisions(state, { loanOffered: { ci_term: false } }).ok).toBe(true);
    expect(products(engine.advanceMonth(state).changes)).toEqual([['product.stopped.ci_term', false]]);
    expect(state.bank.loans.booked.slice(at('ci_term') * catalog.tiers, (at('ci_term') + 1) * catalog.tiers).reduce((a, b) => a + b, 0)).toBe(0);
    // Loans already approved are honored: they close when their time comes, and then no more.
    engine.advance(state, { target: { months: funnelConfig.closingMonths.commercial }, stopOn: [] });
    const before = balance('ci_term');
    engine.advanceMonth(state);
    expect(balance('ci_term')).toBeLessThan(before);
    expect(balance('ci_term')).toBeGreaterThan(0);
    expect(state.bank.loans.flows.originated[at('ci_term')]).toBe(0);
    // A product still being added can be dropped before it opens.
    engine.submitDecisions(state, { loanOffered: { farmland: true } });
    engine.submitDecisions(state, { loanOffered: { farmland: false } });
    expect(state.settings.loanOpens[at('farmland')]).toBe(-1);
    // A game started without a business model opened with every product, and pays for no platform.
    const every = engine.newGame(setup({ style: 'handsOn' }));
    expect(decisionsView(catalog, every).loans[at('farmland')]).toMatchObject({ status: 'offered', toAdd: { annualCost: 0 } });
  });

  it('books loans and takes deposits only in products it offers', () => {
    const state = engine.newGame(setup({ businessModel: 'commercial' }));
    engine.advance(state, { target: { months: 12 }, stopOn: [] });
    const loans = engine.catalog.loans.map((p) => state.bank.ledger.balances[engine.catalog.chart.leafByCode.get(p.ledger.balance) as number] as number);
    expect(loans[loanIds.indexOf('ci_term')]).toBeGreaterThan(0);
    expect(loans[loanIds.indexOf('auto_direct')]).toBe(0);
    expect(loans[loanIds.indexOf('res_1st_fixed30')]).toBe(0);
    state.settings.depositOffered.forEach((on, i) => {
      if (on) expect(state.bank.deposits.balance[i], depositIds[i]).toBeGreaterThan(0);
      else expect(state.bank.deposits.balance[i], depositIds[i]).toBe(0);
    });
  });

  it('refuses a price or a rate for a product the bank does not offer', () => {
    const state = engine.newGame(setup({ businessModel: 'consumer' }));
    expect(engine.submitDecisions(state, { loanPricingLevel: { ci_term: 2 } }).issues).toEqual([{ control: 'loanPricingLevel.ci_term', code: 'notAllowed' }]);
    expect(engine.submitDecisions(state, { depositRates: { dda_business: 0.01 } }).issues[0]?.code).toBe('notAllowed');
    expect(engine.submitDecisions(state, { loanPricingLevel: { auto_direct: 2 } }).ok).toBe(true);
  });
});

describe('what a new game is started from', () => {
  it('refuses figures that are not numbers, before any month is played', () => {
    expect(() => engine.newGame(setup({ countyDeposits: Infinity }))).toThrow(/county deposits/);
    expect(() => engine.newGame(setup({ rates: { ...rates, prime: NaN } }))).toThrow(/starting rate prime/);
    expect(() => engine.newGame(setup({ rates: { ...rates, curveYields: rates.curveYields.slice(1) } }))).toThrow(/one yield for each maturity/);
    expect(() => engine.newGame(setup({ rates: { ...rates, curveMonths: [...rates.curveMonths].reverse() } }))).toThrow(/ascending/);
  });

  it('gives the same game whatever order the starting rates are listed in', () => {
    const { curveYields, curveMonths, mortgage30y, prime, sofr, iorb, fedFunds } = rates;
    const reordered = { curveYields, curveMonths, mortgage30y, prime, sofr, iorb, fedFunds };
    expect(engine.hash(engine.newGame(setup({ rates: reordered })))).toBe(engine.hash(engine.newGame(setup())));
  });

  it('refuses a catalog whose parts do not fit together', () => {
    const withPolicy = (maturityMonths: number) => createEngine({ ...config, player: { ...playerDefaults, securitiesPolicy: { ...playerDefaults.securitiesPolicy, classId: 'ust_note', maturityMonths } } }, { checkInvariants: true });
    expect(() => withPolicy(6)).toThrow(/ust_note at 6 months/);
    expect(() => withPolicy(36)).not.toThrow();
    expect(() => createEngine({ ...config, game: { ...gameConfig, startDate: '2026-09-01' } }, { checkInvariants: true })).toThrow(/first month of a quarter/);
    expect(() => createEngine({ ...config, standin: { ...standinConfig, deposits: { ...standinConfig.deposits, mix: { ...standinConfig.deposits.mix, cd_120m: 0 } } } }, { checkInvariants: true })).toThrow(/cd_120m/);
  });
});

describe('the decisions view', () => {
  it('shows the deposit rate the coming month will pay, in every mode', () => {
    const state = engine.newGame(setup({ style: 'balanced' }));
    engine.submitDecisions(state, { fundingBand: { low: 0, high: 2 } });
    engine.advanceMonth(state);
    const mmda = depositIndex('mmda');
    // The market moves after the month closes, as it will once the economy is simulated.
    state.rates = { ...state.rates, fedFunds: state.rates.fedFunds + 0.005 };
    const market = marketDepositRate(catalog, state.rates, mmda);
    expect(decisionsView(catalog, state).deposits[mmda]?.rate).toBeCloseTo(market, 12);
    engine.advanceMonth(state);
    expect(state.decisions?.depositRates[mmda]).toBeCloseTo(market, 12);
    // In Manual the rate stays where the player put it.
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.031 } });
    expect(decisionsView(catalog, state).deposits[mmda]?.rate).toBe(0.031);
  });
});

describe('the projected effect of a change', () => {
  it('compares the months both paths have, and says when the change closes the bank', () => {
    const month = (netIncome: number, loans: number) => ({ netIncome, netInterestIncome: netIncome, provision: 0, loans, deposits: 0, leverageRatio: 0.1 }) as unknown as Parameters<typeof impactBetween>[0]['months'][number];
    const base = Array.from({ length: 12 }, () => month(-100_00, 5_000_00));
    const closes = [month(-300_00, 9_000_00), month(-300_00, 9_500_00)];
    const path = (months: typeof base, failure: GameState['failure'] = null) => ({
      months, organization: [], profitability: [], businesses: [], governance: [], ratings: [], distributions: [], requestedMonths: 12, simulatedMonths: months.length, economy: null, failure,
      reports: months.map(m => ({ ...m, depositFees: 0, releaseBenefit: 0, earningAssets: m.loans + (m.cash ?? 0), adjustment: 0, exemptInterest: 0,
        noninterestIncome: money.cents(0), securitiesGains: money.cents(0), incomeTax: money.cents(m.netInterestIncome - m.provision - m.netIncome) })),
    });
    const impact = impactBetween(path(base), path(closes, { month: 1, reason: 'liquidity' }));
    expect(impact.months).toBe(2);
    expect(impact.closesBank).toBe(true);
    // Two months against two months: not the changed path's two against the base's twelve.
    expect(impact.netIncome).toBe(-400);
    expect(impact.loans).toBe(4_500);
    expect(impactBetween(path(base), path(base))).toMatchObject({ months: 12, closesBank: false, netIncome: 0, netInterestMargin: 0, cashToDeposits: 0, driver: 'none' });
    // What accounts for most of a change is named.
    const lends = base.map((m) => ({ ...m, netIncome: m.netIncome + 900_00, netInterestIncome: m.netInterestIncome + 1_000_00, provision: m.provision + 100_00, cash: 1_000_00, loans: 9_000_00, securities: 0, deposits: 5_000_00 }));
    expect(impactBetween(path(base), path(lends)).driver).toBe('netInterestIncome');
    const reserves = base.map((m) => ({ ...m, netIncome: m.netIncome - 700_00, provision: m.provision + 800_00 }));
    expect(impactBetween(path(base), path(reserves)).driver).toBe('provision');
  });
});

describe('adding and dropping deposit products', () => {
  const at = depositIndex;
  it('adds a product from the coming month at the market’s rate, and refuses one that is not added from Deposits', () => {
    const state = engine.newGame(setup({ businessModel: 'consumer', style: 'handsOn' }));
    expect(state.settings.depositOffered[at('ira_cd')]).toBe(false);
    for (const id of ['brokered_cd', 'public_funds', 'hsa']) expect(engine.submitDecisions(state, { depositOffered: { [id]: true } })).toMatchObject({ ok: false, issues: [{ control: `depositOffered.${id}`, code: 'notAllowed' }] });
    expect(engine.submitDecisions(state, { depositOffered: { nothing: true } })).toMatchObject({ ok: false, issues: [{ code: 'unknown' }] });
    // A rate cannot be set on a product the bank does not offer, and can in the patch that adds it.
    expect(engine.submitDecisions(state, { depositRates: { ira_cd: 0.04 } }).ok).toBe(false);
    engine.advanceMonth(state);
    // Not offered, its rate is the market's and no line of the change list.
    expect(state.decisions?.depositRates[at('ira_cd')]).toBeCloseTo(marketDepositRate(catalog, rates, at('ira_cd')), 12);
    expect(engine.submitDecisions(state, { depositOffered: { ira_cd: true, ira_savings: true }, depositRates: { ira_savings: 0.011 } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(turn.changes.filter((entry) => entry.control.startsWith('product.'))).toEqual([
      { month: 1, area: 'depositPricing', mode: 'manual', kind: 'action', control: 'product.opened.ira_savings', to: true, unit: 'flag' },
      { month: 1, area: 'depositPricing', mode: 'manual', kind: 'action', control: 'product.opened.ira_cd', to: true, unit: 'flag' },
    ]);
    expect(state.bank.deposits.balance[at('ira_cd')]).toBeGreaterThan(0);
    expect(state.bank.deposits.balance[at('ira_savings')]).toBeGreaterThan(0);
    expect(state.bank.deposits.rate[at('ira_savings')]).toBe(0.011);
    expect(state.bank.deposits.rate[at('ira_cd')]).toBeCloseTo(marketDepositRate(catalog, rates, at('ira_cd')), 12);
  });

  it('stops a product at once: no new money, and its certificates are paid out as they come due', () => {
    const state = engine.newGame(setup({ businessModel: 'consumer', style: 'handsOn' }));
    engine.advance(state, { target: { months: 2 }, stopOn: [] });
    const cd = at('cd_3m');
    const savings = at('savings');
    const held = state.bank.deposits.balance[cd] as number;
    expect(held).toBeGreaterThan(0);
    expect(engine.submitDecisions(state, { depositOffered: { cd_3m: false, savings: false } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(turn.changes.map((entry) => entry.control)).toEqual(expect.arrayContaining(['product.stopped.savings', 'product.stopped.cd_3m']));
    expect(state.bank.deposits.inflow[cd]).toBe(0);
    expect(state.bank.deposits.inflow[savings]).toBe(0);
    // Savings accounts stay until their owners leave; the certificates are gone once the last of them has come due.
    expect(state.bank.deposits.balance[savings]).toBeGreaterThan(0);
    engine.advance(state, { target: { months: 3 }, stopOn: [] });
    expect(state.bank.deposits.balance[cd]).toBe(0);
    expect(state.bank.deposits.renewed[cd]).toBe(0);
  });
});

describe('whose the deposits are', () => {
  const at = depositIndex;
  it('keeps every product’s balance by kind of depositor, and reads the uninsured share from it', () => {
    const state = engine.newGame(setup({ businessModel: 'consumer' }));
    engine.advance(state, { target: { months: 18 }, stopOn: [] });
    const view = engine.deposits(state);
    const S = catalog.depositSegments.length;
    expect(view.segments.map((segment) => segment.id)).toEqual(catalog.depositSegments.map((segment) => segment.id));
    expect(view.total * 100).toBeCloseTo(state.summaries.at(-1)?.deposits ?? 0, 6);
    expect(view.segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(1, 12);
    expect(view.insured + view.uninsured).toBeCloseTo(view.total, 6);
    expect(view.uninsured * 100).toBe(uninsuredDeposits(catalog, state.bank.deposits));
    for (const product of view.products) {
      expect(product.bySegment).toHaveLength(S);
      expect(product.bySegment.reduce((sum, part) => sum + part, 0)).toBeCloseTo(product.balance, 6);
      // Nothing is held by a kind of depositor the product is not for.
      const i = at(product.id);
      product.bySegment.forEach((part, s) => (catalog.depositServes[i * S + s] ? undefined : expect(part).toBe(0)));
    }
    // Household checking is held by households, business checking by businesses.
    const held = (id: string, segment: string) => view.products.find((product) => product.id === id)?.bySegment[catalog.depositSegments.findIndex((entry) => entry.id === segment)] ?? 0;
    expect(held('dda_consumer', 'consumerTransaction')).toBeGreaterThan(0);
    expect(held('dda_consumer', 'smallBusiness')).toBe(0);
    expect(held('dda_business', 'smallBusiness') + held('dda_business', 'commercial')).toBeGreaterThan(0);
    // The bank's uninsured share lies between its least and its most insured kinds of depositor.
    expect(view.uninsuredShare).toBeGreaterThan(0.05);
    expect(view.uninsuredShare).toBeLessThan(0.8);
    expect(view.accounts).toBeGreaterThan(0);
  });
});

describe('decision closure at the preview boundary', () => {
  it.each([[27_000_000, 11], [26_900_000, 12]] as const)('reports a purchase of %i closing the bank in month %i', (amount, month) => {
    const state = costly.newGame(setup({ style: 'handsOn', countyDeposits: 50_000_000 }));
    expect(costly.submitDecisions(state, { waterfall: LINES_ONLY }).ok).toBe(true);
    const base = costly.forecast(state, { months: 12 });
    const copy = costly.forecastState(state);
    expect(costly.submitDecisions(copy, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(amount) }] }).ok).toBe(true);
    const changed = costly.forecast(copy, { months: 12 });
    expect(base.failure).toBeNull();
    expect(changed.months).toHaveLength(month);
    expect(changed.failure).toEqual({ month: month - 1, reason: 'liquidity' });
    expect(impactBetween(base, changed).closesBank).toBe(true);
  });
});
