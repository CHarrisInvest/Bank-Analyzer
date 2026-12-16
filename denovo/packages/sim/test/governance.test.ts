import { bankConfig, ENFORCEMENT_ACTIONS, governanceSchema } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  createEngine,
  credit,
  debit,
  marketRatesFromMacro,
  money,
  post,
  type GameState,
  type NewGameSetup,
  COST_PARTS,
} from '../src/index';
import { directorCount, boardFees } from '../src/game/operations';
import { boards } from '../src/governance/selectors';
import { currentConsent, deliberate, requiresBoard, type Proposal } from '../src/governance/consent';
import {
  assess,
  cushion,
  escalation,
  evaluate,
  payAward,
  privateReturn,
  withheld,
  breaches,
} from '../src/governance/performance';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';
import { marketsFixture } from './markets-fixture';
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
const reload = (s: GameState) => {
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(engine.hash(s));
  return copy;
};
function required<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw Error('Missing fixture value');
  return value;
}
function formed() {
  const s = engine.newGame(setup);
  expect(file(s, 'bhc')).toBe(true);
  play(s, 4);
  expect(engine.organization(s).structure).toBe('bhc');
  return s;
}
const rules = bankConfig.governance;
const budget = { growth: 0.07, roa: 0.012, expenseRatio: 0.032 };
const loss = (s: GameState, dollars: number) =>
  post(catalog.chart, s.bank.ledger, {
    period: s.meta.monthIndex,
    phase: 'opex',
    source: 'test.loss',
    lines: [debit('8390', $(dollars)), credit(catalog.roles.cash, $(dollars))],
  });

describe('private boards and oversight', () => {
  it('validates judgment ranges and the two weight vectors', () => {
    expect(governanceSchema.safeParse(rules).success).toBe(true);
    for (const patch of [
      { remove: 35 },
      { memory: 1 },
      { established: [100] },
      { startup: rules.startup.map(() => 0) },
      { expires: -1 },
      { near: 0 },
    ]) {
      expect(governanceSchema.safeParse({ ...rules, ...patch }).success).toBe(false);
    }
  });
  it('uses exactly the existing director schedule at every breakpoint', () => {
    const ops = bankConfig.operations;
    for (let i = 1; i <= 7; i++) {
      const at = ops.board.from * 2 ** i;
      for (const delta of [-1, 0, 1]) {
        const count = directorCount(ops, at + delta);
        expect(count).toBe(Math.min(13, 7 + i - (delta < 0 ? 1 : 0)));
        expect(boardFees(ops, at + delta)).toBeCloseTo(count * 30000 * Math.sqrt((at + delta) / 1e9), 4);
      }
    }
  });
  it('has no phantom parent, second executive team or committee bill', () => {
    const s = engine.newGame(setup);
    const [bank] = engine.governance(s).boards;
    expect(bank?.directors).toHaveLength(7);
    expect(bank?.committees.audit).not.toContain(1);
    expect(bank?.fullBoard).toContain('risk');
    expect(boards(catalog, s, true)[0]?.committees.nominating).toHaveLength(3);
    expect(file(s, 'bhc')).toBe(true);
    play(s, 4);
    const [sub, parent] = engine.governance(s).boards;
    expect(sub?.fees).toBe(s.operations.month[COST_PARTS.indexOf('board')]);
    expect(parent?.fees).toBeGreaterThan(0);
    expect(parent?.directors).toEqual(sub?.directors);
    expect(parent?.duties).toContain('source of strength');
    expect(s.organization.parent?.ledger.journal.filter((e) => e.source === 'parent.administration')).toHaveLength(1);
    expect(s.bank.ledger.journal.filter((e) => e.source === 'staff.paid')).toHaveLength(4);
    play(s, 8);
    const q = required(s.governance.quarters.at(-1));
    expect(q.parent).toBe('order');
    expect(q.book).toBe(engine.organization(s).books?.consolidated.equity);
    expect(q.issuer).toBe(2);
    expect(s.status).toBe('active');
    expect(withheld(catalog, s)).toBe(true);
    expect(boards(catalog, s)[1]?.committees.risk).toHaveLength(3);
    expect(deliberate(catalog, s, { kind: 'support', terms: 'cash', amount: 1, cost: 0 }, true).accepted).toBe(false);
  });
  it('keeps shares and external distributions distinct from asset growth', () => {
    expect(privateReturn(1000, 100, 1000, 100, 0)).toBe(0);
    expect(privateReturn(1000, 100, 2000, 200, 100)).toBeCloseTo(0.05);
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100000 }), fc.integer({ min: 1, max: 100000 }), (book, shares) => {
        expect(privateReturn(book, shares, book * 2, shares * 2, 0)).toBe(0);
      }),
    );
  });
});
describe('consent, votes and execution', () => {
  it.each(['manual', 'policy', 'delegated'] as const)('requires the same explicit mandate in %s', (mode) => {
    const s = engine.newGame(setup);
    engine.submitDecisions(s, { modes: { loanPricing: mode, branchNetwork: mode } });
    expect(s.governance.minutes).toHaveLength(0);
    const hash = engine.hash(s);
    const preview = engine.previewBoard(s, { filings: { bhc: true } });
    expect(preview.minutes[0]?.vote).toMatchObject({ passed: true, yes: 3000000, eligible: 3000000 });
    expect(engine.hash(s)).toBe(hash);
    expect(file(s, 'bhc')).toBe(true);
    const voted = reload(s);
    expect(voted.organization.cases).toHaveLength(0);
    const packet = engine.loadForecast(engine.forecastPacket(voted));
    const before = engine.hash(voted);
    expect(engine.forecast(packet, { months: 6 })).toEqual(engine.forecast(voted, { months: 6 }));
    expect(engine.hash(voted)).toBe(before);
    play(voted, 3);
    expect(voted.organization.cases[0]?.status).toBe('approved');
    expect(voted.governance.minutes[0]?.effective).toBeNull();
    const after = reload(voted);
    play(after);
    expect(after.governance.minutes[0]?.effective).toBe(3);
    expect(after.organization.issuer).toBe(2);
    const charter = deliberate(catalog, after, { kind: 'charter', terms: 'national', cost: 0 }, true);
    expect(charter.vote?.ballots).toEqual([{ holder: 2, shares: 3000000, yes: true }]);
  });
  it('counts voting interests rather than cohorts and requires more than half', () => {
    const s = engine.newGame(setup);
    const register = required(s.organization.entities[0]);
    s.governance.sentiment = 50;
    for (const yes of [1499999, 1500000, 1500001]) {
      register.owners = [
        { holder: 'organizers', shares: yes },
        { holder: 'community', shares: 3000000 - yes },
      ];
      const m = deliberate(catalog, s, { kind: 'bhc', terms: 'one for one', cost: 0 }, true);
      expect(m.decision).toBe('approved');
      expect(m.vote?.yes).toBe(yes);
      expect(m.accepted).toBe(yes > 1500000);
    }
  });
  it('retains a failed vote but cannot submit, charge or post the exchange', () => {
    const config = structuredClone(bankConfig);
    config.governance.votes.local = 90;
    const local = createEngine(config, { checkInvariants: true });
    const s = local.newGame(setup);
    expect(local.submitDecisions(s, { filings: { bhc: true }, creditLimit: 0.01 }).ok).toBe(false);
    expect(s.governance.creditLimit).toBe(rules.late);
    expect(local.load(local.save(s)).governance.minutes[0]).toMatchObject({
      decision: 'approved',
      accepted: false,
      vote: { passed: false },
    });
    local.advance(s, { target: { months: 5 }, stopOn: [] });
    expect(s.organization.cases).toEqual([]);
    expect(s.bank.ledger.journal.some((e) => e.source.startsWith('bhc.'))).toBe(false);
  });
  it('blocks changed terms, a withdrawn request, stale capacity and expired consent', () => {
    const s = engine.newGame(setup);
    file(s, 'bhc');
    const m = required(s.governance.minutes[0]);
    expect(currentConsent(catalog, s, m, m.proposal)).toBe(true);
    expect(currentConsent(catalog, s, m, { ...m.proposal, cost: m.proposal.cost + 1 })).toBe(false);
    expect(currentConsent(catalog, s, { ...m, authorized: false }, m.proposal)).toBe(false);
    for (const expires of [-1, 0, 1]) expect(currentConsent(catalog, s, { ...m, expires }, m.proposal)).toBe(expires > 0);
    expect(engine.submitDecisions(s, { filings: {} }).ok).toBe(true);
    expect(s.governance.minutes[0]?.withdrawn).toBe(true);
    play(s);
    expect(s.organization.cases).toEqual([]);
    const other = engine.newGame(setup);
    file(other, 'bhc');
    play(other, 3);
    Object.assign(required(other.summaries.at(-1)), { cash: 0 });
    play(other);
    expect(other.organization.cases[0]).toMatchObject({ status: 'lapsed', closingCents: 0 });
    expect(other.bank.ledger.journal.filter((e) => e.source.startsWith('bhc.'))).toHaveLength(1);
  });
  it('keeps future actions as pure contracts with exact size and earn-back lines', () => {
    const s = engine.newGame(setup),
      before = engine.hash(s);
    const p: Proposal = { kind: 'raise', terms: 'fixture', cost: 0 };
    for (const amount of [99, 100, 101]) expect(requiresBoard(catalog, { ...p, amount }, 1000)).toBe(amount > 100);
    for (const earnBack of [3.999, 4, 4.001])
      expect(deliberate(catalog, s, { ...p, kind: 'acquisition', earnBack }, true).decision).toBe(
        earnBack > 4 ? 'counter' : 'approved',
      );
    for (const kind of ['raise', 'acquisition', 'dividendPolicy', 'fhcActivity'] as const)
      expect(deliberate(catalog, s, { ...p, kind }, false).accepted).toBe(false);
    expect(engine.hash(s)).toBe(before);
  });
  it('requires state entry consent before a delegated office commitment', () => {
    const local = createEngine(bankConfig, {
      checkInvariants: true,
      assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() },
    });
    const marketSetup = { ...setup, homeCounty: 1, countyName: 'Larch', countyDeposits: 316000000 };
    delete marketSetup.rates;
    const s = local.newGame(marketSetup);
    const patch = { modes: { branchNetwork: 'delegated' }, offices: [{ county: 2, kind: 'branch' }] } as const;
    expect(local.submitDecisions(s, patch).ok).toBe(true);
    expect(s.governance.minutes.at(-1)?.proposal.kind).toBe('stateEntry');
    const bad = structuredClone(s);
    bad.governance.minutes = [];
    expect(() => local.load(local.save(bad))).toThrow();
    expect(() => local.advanceMonth(bad)).toThrow(/board consent/);
    expect(bad.applications.pending).toEqual([]);
    local.advanceMonth(s);
    expect(s.franchise?.opening[0]?.approved).toBe(-1);
    expect(local.load(local.save(s)).governance.minutes[0]?.effective).toBeNull();
    expect(s.applications.pending[0]?.stateEntry).toBe(true);
    s.governance.minutes = [];
    expect(() => local.load(local.save(s))).toThrow();
    local.advance(s, { target: { months: 4 }, stopOn: [] });
    expect(s.franchise?.opening).toEqual([]);
    expect(s.premises.offices).toHaveLength(1);
  });
});
describe('quarterly packages, reviews and performance pay', () => {
  it('locks December plans prospectively and keeps regulatory commitments separate', () => {
    const s = engine.newGame(setup);
    expect(engine.submitDecisions(s, { budget }).ok).toBe(false);
    play(s, 5);
    const prior = structuredClone(s.governance.plans);
    const original = required(s.plan).planned.slice();
    expect(engine.submitDecisions(s, { budget: { ...budget, growth: 0.51 } }).ok).toBe(false);
    expect(s.governance.minutes.at(-1)?.decision).toBe('counter');
    expect(engine.submitDecisions(s, { budget, creditLimit: 0.03 }).ok).toBe(true);
    const restored = reload(s);
    for (const game of [restored, s]) play(game, 4);
    expect(engine.hash(s)).toBe(engine.hash(restored));
    expect(s.governance.plans[0]).toEqual(prior[0]);
    expect(s.governance.plans[1]).toMatchObject({ approved: 5, from: 6, budget, proposed: true });
    expect(s.governance.quarters.map((q) => q.plan)).toEqual([0, 0, 6]);
    expect(s.governance.quarters[2]?.target).toEqual(s.governance.plans[1]?.targets[0]);
    expect(s.plan?.planned).toEqual(original);
    expect(s.governance.evaluations[0]?.reason).toBe('Partial year');
    for (const q of s.governance.quarters) {
      expect(q.sentiment).toBeCloseTo(
        Object.values(q.contributions).reduce((a, b) => a + b),
        9,
      );
      expect(q.peers).toBeNull();
    }
    const old = structuredClone(s.governance.plans);
    expect(engine.submitDecisions(s, { budget }).ok).toBe(false);
    expect(engine.submitDecisions(s, { capitalTargets: { leverage: 0.12 } }).ok).toBe(true);
    expect(s.governance.plans).toEqual(old);
  });
  it('enforces the limit as approved and refuses a relaxation under enforcement atomically', () => {
    const s = engine.newGame(setup);
    play(s);
    expect(engine.submitDecisions(s, { creditLimit: 0.06 }).ok).toBe(false);
    expect(s.governance.minutes.at(-1)?.counter).toContain('creditLimit');
    expect(
      engine.submitDecisions(s, {
        modes: { loanPricing: 'delegated' },
        creditLimit: 0.01,
        lendingPolicy: { appetite: 'conservative', concentrationCap: 0.3 },
        loanTierLimits: { auto_direct: [1, 1, 0.4, 1, 1] },
      }).ok,
    ).toBe(true);
    play(s);
    expect(s.decisions?.growthGate?.concentrationCap).toBe(0.3);
    const first = catalog.loans.findIndex((product) => product.id === 'auto_direct') * catalog.tiers;
    const ceiling = required(bankConfig.policies.lending.appetites.find((a) => a.id === 'conservative')).tierLimits;
    for (const [tier, cap] of ceiling.entries()) {
      expect(s.decisions?.loanTierLimits[first + tier]).toBeLessThanOrEqual(Math.min(cap, tier === 2 ? 0.4 : 1));
    }
    for (const late of [0.00999, 0.01, 0.01001]) {
      s.governance.late = late;
      expect(breaches(catalog, s).includes('credit')).toBe(late > 0.01);
    }
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    const before = structuredClone(s.settings);
    expect(engine.submitDecisions(s, { creditLimit: 0.03, capitalTargets: { leverage: 0.12 } }).ok).toBe(false);
    expect(s.settings).toEqual(before);
    expect(s.governance.creditLimit).toBe(0.01);
    expect(reload(s).governance.minutes.at(-1)?.decision).toBe('refused');
  });
  it('scores deterioration on capital without waiting for a PCA downgrade', () => {
    const s = engine.newGame(setup);
    play(s);
    const cap = required(s.bank.capital);
    for (const delta of [-0.00001, 0, 0.00001]) {
      Object.assign(cap, { leverageRatio: bankConfig.capital.deNovo.minLeverage + rules.near + delta });
      expect(cushion(catalog, s).regulatory).toBeCloseTo(rules.near + delta, 10);
    }
    const config = structuredClone(bankConfig);
    config.capital.deNovo.minLeverage = 1;
    const local = createEngine(config, { checkInvariants: true });
    const test = local.newGame(setup);
    local.advance(test, { target: { months: 3 }, stopOn: [] });
    expect(test.governance.events.some((e) => e.message.includes('capital'))).toBe(true);
    expect(local.load(local.save(test)).governance.near).toBe(true);
  });
  it('awards only excess earnings and pays once through January wages with tax and cash on the same books', () => {
    const s = engine.newGame(setup);
    play(s, 18);
    // Invented four clean, profitable quarterly evaluations. Keep actual legal books.
    const g = s.governance;
    g.near = false;
    s.enforcement.action = 0;
    for (const q of g.quarters.slice(-4))
      Object.assign(q, { action: 'none', review: false, findings: 0, breaches: [], recurring: $(2000000) });
    g.evaluations.pop();
    evaluate(catalog, s, 17);
    const e = required(g.evaluations.at(-1));
    expect(e.award).toBeGreaterThan(0);
    for (const action of ['informal', 'formal', 'consent'] as const) {
      const held = structuredClone(s);
      held.enforcement.action = ENFORCEMENT_ACTIONS.indexOf(action);
      expect(payAward(catalog, held, 18, $(500000))).toBe(0);
    }
    const short = structuredClone(s);
    Object.assign(required(short.bank.capital), { maxPayoutShare: 0.6 });
    expect(payAward(catalog, short, 18, $(500000))).toBe(0);
    const tight = structuredClone(s);
    tight.settings.capitalTargets.leverage = required(tight.bank.capital).leverageRatio;
    expect(payAward(catalog, tight, 18, $(500000))).toBe(0);
    const plain = structuredClone(s);
    required(plain.governance.evaluations.at(-1)).award = 0;
    play(plain);
    play(s);
    expect(e.paid).toBeGreaterThan(0);
    expect(e.paid).toBeLessThanOrEqual(e.award);
    expect(s.staff.month.pay - plain.staff.month.pay).toBe(e.paid);
    // Lower cash also reduces reserve income and two size-based costs.
    const delta = (code: string) => {
      const leaf = required(catalog.chart.leafByCode.get(code));
      return Number(s.bank.ledger.periods.at(-1)?.activity[leaf]) - Number(plain.bank.ledger.periods.at(-1)?.activity[leaf]);
    };
    expect(delta('8110')).toBe(e.paid);
    const expense = e.paid + delta('8330') + delta('8390');
    const actual = required(s.summaries.at(-1)),
      baseline = required(plain.summaries.at(-1));
    expect(actual.noninterestExpense - baseline.noninterestExpense).toBe(expense);
    expect(actual.netIncome - baseline.netIncome).toBe(-expense - delta('4210'));
    expect(actual.equity - baseline.equity).toBe(actual.netIncome - baseline.netIncome);
    expect(payAward(catalog, s, 18, $(500000))).toBe(0);
    expect(engine.statements(s, { scope: 'bank' }).cashFlow.closing).toBe(s.summaries.at(-1)?.cash);
  });
  it('holds group distress distinct from bank closure and retains bounded forecast evidence', () => {
    const s = formed();
    play(s, 22);
    const packet = engine.loadForecast(engine.forecastPacket(s));
    expect(packet.governance.quarters).toHaveLength(4);
    expect(packet.governance.plans).toHaveLength(1);
    expect(packet.governance.events).toHaveLength(0);
    expect(s.governance.quarters.length).toBeGreaterThan(4);
    expect(engine.forecast(s, { months: 18 })).toEqual(engine.forecast(packet, { months: 18 }));
    expect(s.failure).toBeNull();
    expect(s.governance.removed).toBeNull();
  });
  it('rejects a forged vote, rewritten package, changed appetite and missing history under a fresh checksum', () => {
    const s = formed();
    const damage = [
      (g: GameState) => {
        required(g.governance.minutes[0]?.vote).yes--;
      },
      (g: GameState) => {
        required(g.governance.quarters[0]).sentiment++;
      },
      (g: GameState) => {
        g.settings.capitalTargets.total += 0.01;
      },
      (g: GameState) => {
        g.governance.plans = [];
      },
    ];
    for (const corrupt of damage) {
      const bad = structuredClone(s);
      corrupt(bad);
      expect(() => engine.load(engine.save(bad))).toThrow();
    }
  });
});
describe('escalation and removal', () => {
  it.each([45, 35, 20])('requires strict crossings at %i and resets after recovery or a missing quarter', (threshold) => {
    const key = threshold === 45 ? 'concern' : threshold === 35 ? 'review' : 'remove';
    for (const sentiment of [threshold - 0.001, threshold, threshold + 0.001]) {
      const history = [
        { month: 2, sentiment },
        { month: 5, sentiment },
      ];
      expect(escalation(catalog, history, false, false)[key]).toBe(sentiment < threshold);
      if (key === 'concern') continue;
      expect(escalation(catalog, history.slice(1), false, false)[key]).toBe(false);
      expect(
        escalation(catalog, [...history, { month: 8, sentiment: threshold }, { month: 11, sentiment }], false, false)[key],
      ).toBe(false);
      expect(escalation(catalog, [...history, { month: 11, sentiment }], false, false)[key]).toBe(false);
    }
  });
  it('saves a concern, recovers or escalates on the next report, and preserves the same removal after reload', () => {
    const config = structuredClone(bankConfig);
    config.governance.startup = [0, 0, 0, 100, 0, 0, 0];
    config.governance.memory = 0.1;
    const local = createEngine(config, { checkInvariants: true });
    const s = local.newGame(setup);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    local.advance(s, { target: { months: 3 }, stopOn: [] });
    expect(s.governance.sentiment).toBeLessThan(20);
    expect(s.governance.events.some((e) => e.message.includes('concern'))).toBe(true);
    expect(s.status).toBe('active');
    const again = local.load(local.save(s));
    const cured = structuredClone(s);
    cured.enforcement.action = 0;
    for (const game of [s, again, cured]) local.advance(game, { target: { months: 3 }, stopOn: [] });
    expect(s.governance.quarters.at(-1)?.review).toBe(true);
    expect(s.status).toBe('removed');
    expect(local.hash(again)).toBe(local.hash(s));
    expect(local.load(local.save(again)).status).toBe('removed');
    expect(cured.status).toBe('active');
    expect(cured.governance.sentiment).toBeGreaterThanOrEqual(45);
  });
  it('measures the large-loss boundary in cents on opening book', () => {
    const s = engine.newGame(setup);
    play(s, 2);
    const g = s.governance;
    const at = g.openingBook * rules.largeLoss;
    for (const cents of [at - 1, at, at + 1]) {
      g.period.income = -cents;
      const q = assess(catalog, s, 2, g.openingBook - cents, cushion(catalog, s));
      expect(q.largeLoss).toBe(cents >= at);
    }
  });
  it('removes only when both consent and loss are present, preserving the final bank and committed terminal state', () => {
    for (const consent of [false, true])
      for (const large of [false, true]) {
        const s = engine.newGame(setup);
        play(s, 2);
        if (consent) s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
        if (large) loss(s, 7000000);
        const result = play(s);
        expect(result.stoppedBy).toBe(consent && large ? 'removal' : null);
        expect(s.failure).toBeNull();
        expect(s.status).toBe(consent && large ? 'removed' : 'active');
        if (s.status === 'removed') {
          const restored = reload(s);
          expect(() => play(restored)).toThrow(/removed/);
          expect(file(restored, 'bhc')).toBe(false);
          expect(engine.postMortem(restored)).toBeNull();
        }
      }
  });
  it('never converts a simultaneous bank failure into a dismissal', () => {
    const s = engine.newGame(setup);
    play(s, 2);
    s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    loss(s, 40000000);
    expect(play(s, 3).stoppedBy).toBe('failure');
    expect(s.governance.removed).toBeNull();
    expect(reload(s).failure?.month).toBe(2);
  });
});
