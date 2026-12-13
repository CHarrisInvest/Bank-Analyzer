/**
 * Policy and Delegated modes for what Phase 6 added (26_automation_and_delegation.md §1, §2, §4;
 * 10_capital_and_regulation.md §4.5, §12): compliance as a decision area, the growth gate that holds
 * automated lending to the bank's own capital targets and its cap on commercial real estate, the
 * leverage target holding what automated deposit pricing pays for growth, and the answers to
 * regulators that stay the player's own in every mode. Each rule on its own arithmetic, then in a game.
 */
import { bankConfig, COMPLIANCE_PROGRAMS, complianceConfig, creditConfig, playerDefaults, policiesConfig, type ComplianceProgram } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  COMPLIANCE_CALL,
  complianceCalls,
  createClosings,
  createEngine,
  decisionsView,
  GATE_HOLDS,
  holdToGate,
  marketRatesFromMacro,
  money,
  stepAutomation,
  type CapitalPosition,
  type GameState,
  type NewGameSetup,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'REGULATION-POLICIES-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const level = complianceConfig.level;
const policy = policiesConfig.compliance;
const at = (id: ComplianceProgram) => COMPLIANCE_PROGRAMS.indexOf(id);
const standardLevels = Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, level.standard])) as Record<ComplianceProgram, number>;
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame({ ...setup, ...over });
  // Tests of the policies, not of the de novo plan's gates.
  state.plan = null;
  if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};

describe('the compliance rule', () => {
  const strong = COMPLIANCE_PROGRAMS.map(() => level.standard);
  it('raises a program under the standard to the restore level, and leaves the others where they start', () => {
    const weak = strong.map((value, i) => (i === at('bsaAml') ? 0.8 : value));
    const ruled = complianceCalls(policy.house, standardLevels, { strength: weak, partnerCover: 0 }, policy, level);
    expect(ruled.levels.bsaAml).toBe(policy.restoreLevel);
    expect(ruled.calls[at('bsaAml')]).toBe(COMPLIANCE_CALL.restore);
    for (const id of COMPLIANCE_PROGRAMS) if (id !== 'bsaAml') expect(ruled.levels[id]).toBe(level.standard);
    // A program set higher than the restore level is left there; the rule's most holds what it adds, never what the player set.
    expect(complianceCalls(policy.house, { ...standardLevels, bsaAml: 1.8 }, { strength: weak, partnerCover: 0 }, policy, level).levels.bsaAml).toBe(1.8);
    expect(complianceCalls({ ...policy.house, most: 1.1 }, standardLevels, { strength: weak, partnerCover: 0 }, policy, level).levels.bsaAml).toBe(1.1);
    // Told not to restore, or without signals, it raises nothing.
    expect(complianceCalls({ ...policy.house, restorePrograms: false }, standardLevels, { strength: weak, partnerCover: 0 }, policy, level).levels.bsaAml).toBe(level.standard);
    expect(complianceCalls(policy.house, standardLevels, null, policy, level).calls.every((call) => call === COMPLIANCE_CALL.none)).toBe(true);
  });

  it('runs third-party risk at what lending through partners calls for, and a margin over it, to no more than its most', () => {
    const cover = 1.2;
    const ruled = complianceCalls(policy.house, standardLevels, { strength: strong, partnerCover: cover }, policy, level);
    expect(ruled.levels.thirdParty).toBeCloseTo(Math.min(policy.house.most, cover * (1 + policy.partnerMargin)), 12);
    expect(ruled.calls[at('thirdParty')]).toBe(COMPLIANCE_CALL.partners);
    expect(complianceCalls(policy.house, standardLevels, { strength: strong, partnerCover: 3 }, policy, level).levels.thirdParty).toBe(policy.house.most);
    // Partners the standard already oversees call for nothing; nor does a rule that does not cover them.
    expect(complianceCalls(policy.house, standardLevels, { strength: strong, partnerCover: 0.5 }, policy, level).calls[at('thirdParty')]).toBe(COMPLIANCE_CALL.none);
    expect(complianceCalls({ ...policy.house, coverPartners: false }, standardLevels, { strength: strong, partnerCover: cover }, policy, level).levels.thirdParty).toBe(level.standard);
  });
});

describe('compliance as a decision area', () => {
  it('opens by hand in the Hands-on style and with a department head in the Balanced and the Chair’s', () => {
    expect(playerDefaults.styles.handsOn.compliance).toBe('manual');
    expect(playerDefaults.styles.balanced.compliance).toBe('delegated');
    expect(playerDefaults.styles.chair.compliance).toBe('delegated');
    expect(engine.newGame(setup).settings.modes.compliance).toBe('delegated');
  });

  it('has a department head restore a program left weak, then let it back to the standard', () => {
    // Run by hand at half the standard for a year, the program stands well under it.
    const state = played(12, { modes: { compliance: 'manual' }, compliancePrograms: { bsaAml: 0.5 } });
    const weak = state.compliance.strength[at('bsaAml')] as number;
    expect(weak).toBeLessThan(0.7);
    expect(engine.submitDecisions(state, { modes: { compliance: 'delegated' } }).ok).toBe(true);
    // The month it takes charge it sets the area as the house does, the weak program at the restore level.
    const took = engine.advanceMonth(state);
    expect(took.changes.find((change) => change.control === 'complianceProgram.bsaAml')).toMatchObject({ area: 'compliance', mode: 'delegated', from: 0.5, to: policy.restoreLevel, reason: { code: 'tookCharge' } });
    // The player's own level is kept for the day the area is taken back.
    expect(state.settings.compliancePrograms.bsaAml).toBe(0.5);
    expect(engine.compliance(state).programs[at('bsaAml')]).toMatchObject({ level: policy.restoreLevel, ownLevel: 0.5 });
    // Run there until it stands at the standard again, then back to the standard, with the reason.
    let restored: ReturnType<typeof engine.advanceMonth>['changes'][number] | undefined;
    for (let month = 0; month < 24 && !restored; month++) restored = engine.advanceMonth(state).changes.find((change) => change.control === 'complianceProgram.bsaAml');
    expect(restored).toMatchObject({ area: 'compliance', mode: 'delegated', from: policy.restoreLevel, to: level.standard, reason: { code: 'programRestored', limit: level.standard } });
    expect(state.compliance.strength[at('bsaAml')]).toBeGreaterThanOrEqual(level.standard - 1e-9);
    // Taken back by hand, it starts from what was last decided (26 §1: no reset), and nothing else moves.
    expect(engine.submitDecisions(state, { modes: { compliance: 'manual' } }).ok).toBe(true);
    expect(state.settings.compliancePrograms.bsaAml).toBe(level.standard);
    expect(engine.advanceMonth(state).changes.filter((change) => change.area === 'compliance').map((change) => change.control)).toEqual(['mode.compliance']);
  });

  it('keeps the player’s levels in Policy, raising only what the rule names, to the policy’s most', () => {
    const state = played(12, { modes: { compliance: 'manual' }, compliancePrograms: { privacy: 0.5, itCyber: 1.2 } });
    expect(engine.submitDecisions(state, { modes: { compliance: 'policy' }, compliancePolicy: { most: 1.1 } }).ok).toBe(true);
    engine.advanceMonth(state);
    expect(state.decisions?.compliancePrograms).toMatchObject({ privacy: 1.1, itCyber: 1.2, bsaAml: level.standard });
    expect(state.decisions?.complianceCalls[at('privacy')]).toBe(COMPLIANCE_CALL.restore);
    // Told not to restore, the policy runs the program where the player set it.
    expect(engine.submitDecisions(state, { compliancePolicy: { restorePrograms: false } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(state.decisions?.compliancePrograms.privacy).toBe(0.5);
    expect(turn.changes.find((change) => change.control === 'complianceProgram.privacy')).toMatchObject({ mode: 'policy', from: 1.1, to: 0.5, reason: { code: 'programRestored' } });
    // The read model says what is in force and why.
    expect(decisionsView(catalog, state, engine.policySignals(state)).policies.compliance).toMatchObject({ inForce: { restorePrograms: false, coverPartners: true, most: 1.1 }, programs: { privacy: { own: 0.5, inForce: 0.5, call: 'none' }, itCyber: { own: 1.2, inForce: 1.2 } } });
  });

  it('keeps outreach and community development at the standard when delegated, and the player’s own in Policy', () => {
    const state = played(1, { modes: { compliance: 'manual' }, communityReinvestment: { outreach: 2, development: 1.5 } });
    expect(state.decisions?.communityReinvestment).toEqual({ outreach: 2, development: 1.5 });
    engine.submitDecisions(state, { modes: { compliance: 'delegated' } });
    engine.advanceMonth(state);
    const standard = bankConfig.cra.programs.level.standard;
    expect(state.decisions?.communityReinvestment).toEqual({ outreach: standard, development: standard });
    engine.submitDecisions(state, { modes: { compliance: 'policy' } });
    engine.advanceMonth(state);
    expect(state.decisions?.communityReinvestment).toEqual({ outreach: 2, development: 1.5 });
  });

  it('refuses a policy outside its range', () => {
    const state = played(0);
    const issues = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(state, patch).issues.map((issue) => `${issue.control}: ${issue.code}`);
    expect(issues({ compliancePolicy: { most: level.standard - 0.1 } })).toEqual(['compliancePolicy.most: outOfRange']);
    expect(issues({ compliancePolicy: { most: level.highest + 0.1 } })).toEqual(['compliancePolicy.most: outOfRange']);
    expect(issues({ compliancePolicy: { restorePrograms: 'yes' as never } })).toEqual(['compliancePolicy.restorePrograms: unknown']);
    expect(issues({ lendingPolicy: { concentrationCap: policiesConfig.lending.concentrationCap.highest + 1 } })).toEqual(['lendingPolicy.concentrationCap: outOfRange']);
    expect(engine.submitDecisions(state, { compliancePolicy: { coverPartners: false, most: 1.75 }, lendingPolicy: { concentrationCap: 0.5 } }).ok).toBe(true);
    expect(state.settings.compliancePolicy).toEqual({ restorePrograms: true, coverPartners: false, most: 1.75 });
    expect(state.settings.lendingPolicy.concentrationCap).toBe(0.5);
  });
});

describe('the growth gate', () => {
  // The books of a bank some months in: what is held of each product, its capital measured.
  const base = played(6);
  const position = base.bank.capital as CapitalPosition;
  const office = catalog.loans.findIndex((p) => p.id === 'cre_nonowner_office');
  const land = catalog.loans.findIndex((p) => p.id === 'land_development');
  const ci = catalog.loans.findIndex((p) => p.id === 'ci_term');
  const T = catalog.tiers;
  const guidance = creditConfig.concentration;
  const roomy = { leverage: 0.04, cet1: 0.04, total: 0.04 };
  /** The month's closings with `amount` cents wanted of each product named, in its middle tier. */
  const closings = (wanted: Readonly<Record<number, number>>) => {
    const closing = createClosings(catalog);
    for (const [product, amount] of Object.entries(wanted)) closing.volume[Number(product) * T + 2] = amount;
    return closing;
  };
  const sum = (closing: ReturnType<typeof createClosings>, product: number) => closing.volume.slice(product * T, (product + 1) * T).reduce((a, b) => a + b, 0);
  const none = catalog.loans.map(() => false);

  it('holds construction and commercial real estate to the cap’s multiple of the guidance on total capital, construction first', () => {
    const capital = position.totalCapital;
    expect(capital).toBeGreaterThan(0);
    // The bank holds none yet: at the guidance it may take on three times its capital of property, and its capital of construction.
    const closing = closings({ [office]: 4 * capital, [land]: 2 * capital, [ci]: 5 * capital });
    const result = holdToGate(catalog, base.bank.loans.grid, position, roomy, { concentrationCap: 1 }, none, closing);
    expect(sum(closing, land)).toBeLessThanOrEqual(guidance.construction.ofCapital * capital);
    expect(sum(closing, land) + sum(closing, office)).toBeLessThanOrEqual(guidance.commercialRealEstate.ofCapital * capital);
    expect(sum(closing, land) + sum(closing, office)).toBeGreaterThan(guidance.commercialRealEstate.ofCapital * capital - 4);
    // Other lending is held only by capital, which is roomy here.
    expect(sum(closing, ci)).toBe(5 * capital);
    expect(result.held).toBeCloseTo(6 * capital - guidance.commercialRealEstate.ofCapital * capital, -1);
    expect(GATE_HOLDS).toContain(result.by);
    // A cap of half the guidance holds to half as much; a product the player has taken over is not held.
    const half = closings({ [office]: 4 * capital });
    holdToGate(catalog, base.bank.loans.grid, position, roomy, { concentrationCap: 0.5 }, none, half);
    expect(sum(half, office)).toBeLessThanOrEqual(0.5 * guidance.commercialRealEstate.ofCapital * capital);
    const taken = closings({ [office]: 4 * capital });
    expect(holdToGate(catalog, base.bank.loans.grid, position, roomy, { concentrationCap: 0.5 }, none.map((_, i) => i === office), taken)).toEqual({ held: 0, by: null });
    expect(sum(taken, office)).toBe(4 * capital);
    // Before its capital is first measured, nothing is held.
    const early = closings({ [office]: 4 * capital });
    expect(holdToGate(catalog, base.bank.loans.grid, null, roomy, { concentrationCap: 1 }, none, early)).toEqual({ held: 0, by: null });
  });

  it('holds every product the area runs to what the risk-based targets leave of risk-weighted assets', () => {
    // A total capital target that leaves room for $1 million more of risk-weighted assets.
    const room = 100_000_000;
    const total = position.totalCapital / (position.riskWeightedAssets + room);
    const targets = { leverage: 0.04, cet1: 0.04, total };
    const closing = closings({ [ci]: 300_000_000 });
    const result = holdToGate(catalog, base.bank.loans.grid, position, targets, { concentrationCap: 1 }, none, closing);
    expect(result.by).toBe('total');
    const weight = catalog.loanRiskWeight[ci] as number;
    expect(sum(closing, ci) * weight).toBeLessThanOrEqual(room + 1);
    expect(sum(closing, ci) * weight).toBeGreaterThan(room - T * weight);
    // Already under the target: nothing is lent.
    const under = closings({ [ci]: 300_000_000 });
    holdToGate(catalog, base.bank.loans.grid, position, { ...targets, total: total * 2 }, { concentrationCap: 1 }, none, under);
    expect(sum(under, ci)).toBe(0);
  });

  it('turns borrowers away in a game while lending is automated, and says why; by hand it lends', () => {
    // Its capital as measured is set for the month to stand at its total capital target: what is set is not what the books give, so this engine checks no invariant.
    const unchecked = createEngine(bankConfig, { checkInvariants: false });
    const month = (mode: 'policy' | 'manual') => {
      const state = unchecked.load(engine.save(base));
      expect(unchecked.submitDecisions(state, { modes: { loanPricing: mode } }).ok).toBe(true);
      const measured = state.bank.capital as CapitalPosition;
      state.bank.capital = { ...measured, riskWeightedAssets: measured.totalCapital / state.settings.capitalTargets.total };
      const loans = (s: GameState) => Array.from(s.bank.loans.grid.balance).reduce((a, b) => a + b, 0);
      const before = loans(state);
      const turn = unchecked.advanceMonth(state);
      return { turn, grew: loans(state) - before };
    };
    const automated = month('policy');
    const held = automated.turn.alerts.find((alert) => alert.kind === 'lendingHeld');
    expect(held).toMatchObject({ severity: 'amber', policy: 'total' });
    expect(held?.amount ?? 0).toBeGreaterThan(0);
    const own = month('manual');
    expect(own.turn.alerts.some((alert) => alert.kind === 'lendingHeld')).toBe(false);
    expect(own.grew).toBeGreaterThan(automated.grew);
    // The read model shows the gate, the bank's standing against the guidance and its room under each target.
    const view = decisionsView(catalog, base, engine.policySignals(base)).policies.lending;
    expect(view.gate.inForce).toEqual({ concentrationCap: policiesConfig.lending.concentrationCap.house });
    expect(view.gate.capitalRoom?.total).toBeGreaterThan(0);
    expect(view.house.concentrationCap).toBe(policiesConfig.lending.concentrationCap.house);
  });

  it('pays nothing over the posture for growth while the bank stands under its leverage target', () => {
    const signals = engine.policySignals(base);
    // Loans far over the band: funding would add to what deposits are paid.
    const wanting = stepAutomation(catalog, base.settings, base.automation, 2, signals);
    expect(wanting.depositPremium).toBeGreaterThan(base.automation.depositPremium);
    const short = stepAutomation(catalog, base.settings, { ...base.automation, depositPremium: 0 }, 2, { ...signals, capitalRoom: { leverage: -1, cet1: 1, total: 1 } });
    expect(short.depositPremium).toBe(0);
    // Funding to spare still takes the premium down.
    const ample = stepAutomation(catalog, base.settings, { ...base.automation, depositPremium: 0.002 }, 0, { ...signals, capitalRoom: { leverage: -1, cet1: 1, total: 1 } });
    expect(ample.depositPremium).toBeLessThan(0.002);
  });
});

describe('answers to regulators', () => {
  it('stay the player’s own in every mode (26 §4)', () => {
    // Applications, the bank's capital targets and its elections are no decision area: no mode reaches them.
    expect(engine.submitDecisions(engine.newGame(setup), { modes: { corporate: 'delegated' } as never }).issues).toEqual([{ control: 'modes.corporate', code: 'unknown' }]);
    expect(engine.submitDecisions(engine.newGame(setup), { modes: { applications: 'delegated' } as never }).issues).toEqual([{ control: 'modes.applications', code: 'unknown' }]);
    // A bank in the Chair's style, every area with a department head, for two years.
    const state = played(0, undefined, { style: 'chair' });
    const targets = { ...state.settings.capitalTargets };
    const elected = state.settings.cblrElected;
    const changes = [];
    for (let month = 0; month < 24; month++) changes.push(...engine.advanceMonth(state).changes);
    expect(state.settings.capitalTargets).toEqual(targets);
    expect(state.settings.cblrElected).toBe(elected);
    // Nothing of the corporate kind, and no application of the player's, was made by anyone but the player.
    expect(changes.filter((change) => change.area === 'corporate' && change.mode !== 'manual')).toEqual([]);
    expect(changes.filter((change) => change.control.startsWith('application.') && change.mode !== 'manual')).toEqual([]);
  });
});
