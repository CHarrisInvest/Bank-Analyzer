/**
 * Operational losses and incidents (13_costs_staffing_operations.md §9; appendix B §13;
 * OWNER_DECISIONS.md 7.P7): the odds of a month from those of a year; size; the base losses,
 * expected in a forecast and drawn around it in the game, posted to their account; what raises the
 * odds of each kind (staff short of their work, security and controls done less well than a vendor
 * does them, partners, teasers, a lean lending posture); an incident's cost, its shock to
 * satisfaction, its program's odds of a finding at the next exam, and lenders leaving; what
 * examiners read of staffing and the back office; and the record in a save.
 */
import { bankConfig, COMPLIANCE_PROGRAMS, INCIDENT_KINDS, STAFF_FUNCTIONS, STAFF_POSTURES, STAFFED_FUNCTIONS, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  controlsFigure,
  createEngine,
  expectedBaseLoss,
  findingOdds,
  incidentFindingOdds,
  incidentOdds,
  incidentsStateProblem,
  marketRatesFromMacro,
  money,
  monthlyOdds,
  openPeriod,
  sizeFactor,
  staffingFigure,
  stepIncidents,
  technologyEffects,
  type GameState,
  type IncidentDraws,
  type NewGameSetup,
  type PlayerDecisions,
  type Rng,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'OPS-RISK-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const config = bankConfig.incidents;
const kind = (id: (typeof INCIDENT_KINDS)[number]) => INCIDENT_KINDS.indexOf(id);
const program = (id: (typeof COMPLIANCE_PROGRAMS)[number]) => COMPLIANCE_PROGRAMS.indexOf(id);
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], over = engine): GameState => {
  const state = over.newGame(setup);
  if (patch) expect(over.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) over.advanceMonth(state);
  return state;
};
/** Draws where every kind strikes at once, at what it costs in the middle of its spread. */
const certain = { uniform: () => 0, normal: () => 0 } as unknown as Rng;
const always: IncidentDraws = { base: certain, kind: () => certain, line: () => certain };
/** The losses posted to their account in the month just played, dollars. */
const posted = (game: GameState) => {
  const activity = game.bank.ledger.periods.at(-1)?.activity as ArrayLike<number>;
  return (activity[catalog.chart.leafByCode.get('8395') as number] as number) / 100;
};

describe('the odds', () => {
  it('of a month compound to those of a year', () => {
    expect(monthlyOdds(0)).toBe(0);
    const month = monthlyOdds(0.2);
    expect(1 - (1 - month) ** 12).toBeCloseTo(0.2, 12);
  });

  it('scale with size, within the bounds', () => {
    expect(sizeFactor(config, config.size.reference)).toBe(1);
    expect(sizeFactor(config, config.size.reference * 16)).toBeCloseTo(16 ** config.size.elasticity, 12);
    expect(sizeFactor(config, 1)).toBe(config.size.lowest);
    expect(sizeFactor(config, 1e15)).toBe(config.size.highest);
  });

  it('rise with staff short of their work, security done in-house at a small bank, partners, teasers and a lean lending posture', () => {
    const game = played(6);
    const decided = game.decisions ?? game.settings;
    const base = incidentOdds(catalog, game, decided);
    // Operations and credit administration a fifth short of their work, against none.
    const staffed = (state: GameState, share: number) => {
      for (const fn of config.errors.functions) {
        const k = STAFFED_FUNCTIONS.indexOf(fn);
        state.staff.headcount[k] = (state.staff.required[k] as number) * share;
      }
      return state;
    };
    const full = staffed(engine.load(engine.save(game)), 1);
    const short = staffed(engine.load(engine.save(game)), 0.8);
    expect(incidentOdds(catalog, short, decided).annual[kind('fraud')]).toBeCloseTo((incidentOdds(catalog, full, decided).annual[kind('fraud')] as number) * (1 + config.errors.perShort * 0.2), 9);
    // IT security run by a bank too small to do it well.
    const inHouse = incidentOdds(catalog, game, { ...decided, backOffice: decided.backOffice.map((_, i) => (i === 2 ? 1 : 0)) });
    expect(inHouse.annual[kind('cyber')] as number).toBeGreaterThan((base.annual[kind('cyber')] as number) * 2);
    // Teasers in marketing: a lawsuit and a reputation event likelier.
    const teasing = engine.load(engine.save(game));
    teasing.marketing.teaser = 0.5;
    const teased = incidentOdds(catalog, teasing, decided);
    const was = game.marketing.teaser;
    expect(was).toBeLessThan(0.5);
    expect(teased.annual[kind('lawsuit')]).toBeCloseTo(((base.annual[kind('lawsuit')] as number) * (1 + config.kinds.lawsuit.perTeaser * 0.5)) / (1 + config.kinds.lawsuit.perTeaser * was), 9);
    expect(teased.annual[kind('reputation')]).toBeCloseTo(((base.annual[kind('reputation')] as number) * (1 + config.kinds.reputation.perTeaser * 0.5)) / (1 + config.kinds.reputation.perTeaser * was), 9);
    // A lean lending posture loses producers more often.
    const postures = decided.staffing.postures.map((posture, at) => (at === STAFF_FUNCTIONS.indexOf('lending') ? STAFF_POSTURES.indexOf('lean') : posture));
    expect(incidentOdds(catalog, game, { ...decided, staffing: { ...decided.staffing, postures } }).annual[kind('keyPerson')]).toBeCloseTo(config.kinds.keyPerson.annual * config.kinds.keyPerson.postures.lean, 12);
  });
});

describe('the base losses', () => {
  it('are expected in a forecast and posted to their account; in the game they are drawn around what is expected', () => {
    const game = played(12);
    const decided = game.decisions as PlayerDecisions;
    const expected = expectedBaseLoss(catalog, game, decided, technologyEffects(catalog, game.technology));
    expect(expected).toBeGreaterThan(0);
    // With no draws, what is expected, and nothing of the tail.
    const quiet = engine.load(engine.save(game));
    stepIncidents(catalog, quiet, decided, openPeriod(quiet.bank.ledger), null);
    expect(quiet.incidents.base).toBe(Math.round(expected * 100));
    expect(quiet.incidents.tail).toBe(0);
    // A month of the game posts its losses, base and tail, to their account.
    engine.advanceMonth(game);
    expect(posted(game)).toBeCloseTo((game.incidents.base + game.incidents.tail) / 100, 2);
    expect(game.incidents.base).toBeGreaterThan(0);
  });

  it('come to nothing more than what is expected with no noise, and none of the tail where no kind has odds', () => {
    const calm: BankConfig = { ...bankConfig, incidents: { ...config, base: { ...config.base, noise: 0 }, kinds: Object.fromEntries(Object.entries(config.kinds).map(([id, entry]) => [id, { ...entry, annual: 0, ...('largest' in entry ? { largest: 0 } : {}) }])) as unknown as BankConfig['incidents']['kinds'] } };
    const still = createEngine(calm, { checkInvariants: true });
    const game = played(24, undefined, still);
    expect(game.incidents.history).toEqual([]);
    expect(Array.from(game.incidents.counts)).toEqual(INCIDENT_KINDS.map(() => 0));
    expect(game.incidents.tail).toBe(0);
  });

  it('draw the same in two games of the same seed', () => {
    const one = played(36);
    const two = played(36);
    expect(Array.from(one.incidents.year)).toEqual(Array.from(two.incidents.year));
    expect(one.incidents.history).toEqual(two.incidents.history);
  });
});

describe('an incident', () => {
  it('costs what its kind does at the bank’s size, strikes satisfaction at once, counts against its program and takes a producer team', () => {
    const game = played(8);
    const decided = game.decisions as PlayerDecisions;
    const month = openPeriod(game.bank.ledger);
    const retail = game.satisfaction.score[0] as number;
    const lenders = Float64Array.from(game.staff.lenders);
    const odds = incidentOdds(catalog, game, decided);
    const alerts = stepIncidents(catalog, game, decided, month, always);
    // Every kind struck at once, each at the middle of its spread.
    const assets = game.summaries.at(-1)?.totalAssets ?? 0;
    expect(assets).toBeGreaterThan(0);
    const kinds = INCIDENT_KINDS.filter((id) => id !== 'keyPerson');
    expect(alerts.filter((alert) => alert.kind === 'operationalIncident' && !alert.policy?.startsWith('keyPerson')).map((alert) => alert.policy)).toEqual(kinds);
    let points = 0;
    for (const id of kinds) points += config.kinds[id].satisfaction.retail;
    expect(game.satisfaction.score[0]).toBeCloseTo(Math.max(0, retail - points), 9);
    expect(game.incidents.tail).toBeGreaterThan(0);
    expect(game.incidents.hits[program('itCyber')]).toBe(2);
    expect(game.incidents.hits[program('bsaAml')]).toBe(2);
    expect(game.incidents.hits[program('consumer')]).toBe(2);
    // Each business line with lenders lost a share of them.
    expect(odds.lines.length).toBeGreaterThan(0);
    for (const f of odds.lines) expect(game.staff.lenders[f]).toBeCloseTo((lenders[f] as number) * (1 - config.kinds.keyPerson.share), 9);
    // Its program's odds of a finding at the next exam are raised, to the most.
    const raised = incidentFindingOdds(catalog, game);
    expect(raised[program('itCyber')]).toBe(Math.min(config.findingOdds.most, 1 + 2 * config.findingOdds.perIncident));
    expect(raised[program('privacy')]).toBe(1);
    const strength = game.compliance.strength;
    expect(findingOdds(catalog, strength, 1, raised)[program('itCyber')]).toBeCloseTo(Math.min(bankConfig.compliance.odds.highest, (findingOdds(catalog, strength)[program('itCyber')] as number) * (raised[program('itCyber')] as number)), 12);
  });

  it('is read at the next exam, and forgotten after it', () => {
    const game = played(2);
    game.incidents.hits[program('itCyber')] = 1;
    while (game.supervision.lastExam < 0) engine.advanceMonth(game);
    expect(Array.from(game.incidents.hits)).toEqual(COMPLIANCE_PROGRAMS.map(() => 0));
  });
});

describe('what examiners read', () => {
  it('of a function held short of its work for a year, and of a back office run in-house before the bank is large enough to do it well', () => {
    const lean = played(14, { staffing: { postures: Object.fromEntries(STAFF_FUNCTIONS.map((id) => [id, 'lean'])) } } as never);
    const standard = played(14);
    expect(staffingFigure(catalog, lean) as number).toBeGreaterThan(0.08);
    expect(staffingFigure(catalog, standard) as number).toBeLessThan(0.05);
    const decided = standard.decisions ?? standard.settings;
    const vendor = controlsFigure(catalog, standard, decided);
    expect(vendor).toBeCloseTo(0.75, 9);
    expect(controlsFigure(catalog, standard, { ...decided, backOffice: decided.backOffice.map(() => 1) })).toBeLessThan(vendor - 0.1);
    expect(engine.supervision(lean).today?.figures.staffing).toBeCloseTo(staffingFigure(catalog, lean) as number, 12);
  });

  it('is kept in a save, and a save of another shape is refused', () => {
    const game = played(13);
    const back = engine.load(engine.save(game));
    expect(back.incidents).toEqual(game.incidents);
    expect(incidentsStateProblem(back.incidents)).toBeNull();
    expect(incidentsStateProblem({ ...back.incidents, counts: new Float64Array(2) })).not.toBeNull();
  });
});
