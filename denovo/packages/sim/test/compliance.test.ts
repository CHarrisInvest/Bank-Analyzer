/**
 * Compliance programs, examiners' findings and civil money penalties
 * (10_capital_and_regulation.md §6.2-§6.3, §12; 07 §7.4, §9): what a program costs against what
 * the operating cost lines already hold, how it is built and run down, the odds of a finding, each
 * kind of finding from the books through its report, its deadline and its meeting, a program's
 * remediation and penalty, a penalty kept out of taxable income, the allowance's build, the age of
 * property held, lending through partners against what is overseen, and the guidance on commercial
 * real estate with its growth.
 */
import { bankConfig, COMPLIANCE_PROGRAMS, complianceConfig, FINDING_KINDS, STAFFED_FUNCTIONS, type BankConfig, type ComplianceProgram } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  functionPay,
  operationsStaff,
  applyDepositFlows,
  beginDepositMonth,
  beginLoanMonth,
  capitalize,
  checkFindings,
  closePeriod,
  complianceCosts,
  conditionHolds,
  createEngine,
  createPlayerBank,
  derivedRng,
  examinedOverlay,
  FINDING,
  findingOdds,
  findingsScore,
  guidanceStanding,
  leafOf,
  ledgerBalance,
  loanParams,
  marketRatesFromMacro,
  measureCapital,
  money,
  openFindings,
  originateLoans,
  parseSeed,
  partnerOversight,
  programNeeds,
  propertyPastLimit,
  provideForLoans,
  recordCompliance,
  recordFound,
  type GameState,
  type NewGameSetup,
  type PartnerProgram,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'COMPLIANCE-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const config = complianceConfig;
const standard = Object.fromEntries(COMPLIANCE_PROGRAMS.map((id) => [id, config.level.standard])) as Record<ComplianceProgram, number>;
const at = (id: ComplianceProgram) => COMPLIANCE_PROGRAMS.indexOf(id);
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
  const state = engine.newGame(setup);
  // A bank opens with compliance in a department head's hands: the programs are set here by hand.
  expect(engine.submitDecisions(state, { modes: { compliance: 'manual' } }).ok).toBe(true);
  if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};
const rng = () => derivedRng(parseSeed('COMPLIANCE-1'), 'regulation', 7, 0);
/** A partner program as the count of programs reads it. */
const partner = (id: number) => ({ id }) as unknown as PartnerProgram;

describe('compliance programs', () => {
  it('are part people and part vendors: the vendors’ part bought here, the people’s asked of risk and compliance', () => {
    const state = played(3);
    const needs = programNeeds(catalog, state);
    const prices = (1 + bankConfig.opex.annualGrowth) ** (3 / 12);
    const bought = (id: (typeof COMPLIANCE_PROGRAMS)[number]) => {
      const need = needs[at(id)] as (typeof needs)[number];
      return (1 - config.programs[id].staffShare) * (need.fixed + need.onBalances / prices);
    };
    const costs = complianceCosts(catalog, state, standard, 3);
    expect(costs?.annual.dataProcessing).toBeCloseTo(bought('bsaAml') + bought('itCyber'), 6);
    expect(costs?.annual.professional).toBeCloseTo(bought('consumer') + bought('thirdParty') + bought('privacy'), 6);
    // The people: each program's staff share over the function's pay at the bank's size.
    const people = operationsStaff(catalog, state, { compliancePrograms: standard, backOffice: state.settings.backOffice }, 3, { assets: 5e7, loans: 0, employees: 0 });
    const staffed = COMPLIANCE_PROGRAMS.reduce((sum, id) => {
      const need = needs[at(id)] as (typeof needs)[number];
      return sum + config.programs[id].staffShare * (need.fixed + need.onBalances / prices);
    }, 0);
    const risk = STAFFED_FUNCTIONS.indexOf('riskCompliance');
    expect(people[risk]).toBeCloseTo(staffed / functionPay(bankConfig.staffing, 'riskCompliance', 5e7), 9);
  });

  it('spend a share of what the bank’s size calls for at another level, and what partners call for besides', () => {
    const state = played(0);
    const [bsa] = programNeeds(catalog, state);
    // At opening prices: $120,000 and 0.04% of deposits; a new bank holds none.
    expect(bsa).toEqual({ fixed: 120_000, onBalances: 0, partners: 0 });
    const base = complianceCosts(catalog, state, standard, 0);
    const lean = complianceCosts(catalog, state, { ...standard, bsaAml: 0.8 }, 0);
    const line = config.programs.bsaAml.line;
    expect((lean?.annual[line] ?? 0) - (base?.annual[line] ?? 0)).toBeCloseTo(-0.2 * (1 - config.programs.bsaAml.staffShare) * 120_000, 6);
    // Two partners: every program calls for more, all of it bought, at the standard as at any level.
    state.programs.partners.programs.push(partner(1), partner(2));
    const costs = complianceCosts(catalog, state, standard, 0);
    const more = (id: string) => (costs?.annual[id] ?? 0) - (base?.annual[id] ?? 0);
    expect(more('dataProcessing')).toBeCloseTo(2 * (config.programs.bsaAml.perPartner + config.programs.itCyber.perPartner), 6);
    expect(more('professional')).toBeCloseTo(2 * (config.programs.consumer.perPartner + config.programs.thirdParty.perPartner + config.programs.privacy.perPartner), 6);
  });

  it('are built and run down a share of the way each month', () => {
    const state = played(2, { compliancePrograms: { bsaAml: 0.5 } });
    const pace = config.buildPace;
    const first = 1 + pace * (0.5 - 1);
    expect(state.compliance.strength[at('bsaAml')]).toBeCloseTo(first + pace * (0.5 - first), 12);
    expect(state.compliance.strength[at('consumer')]).toBe(1);
    // The player's own setting, listed as such once a month has been played.
    expect(engine.submitDecisions(state, { compliancePrograms: { bsaAml: 1.25 } }).ok).toBe(true);
    const turn = engine.advanceMonth(state);
    expect(turn.changes.filter((change) => change.control === 'complianceProgram.bsaAml').map((change) => [change.from, change.to, change.area, change.mode])).toEqual([[0.5, 1.25, 'compliance', 'manual']]);
    expect(engine.compliance(state).programs[at('bsaAml')]).toMatchObject({ level: 1.25, ownLevel: 1.25 });
  });

  it('refuse a level outside its range or a program that does not exist', () => {
    const state = played(0);
    const result = engine.submitDecisions(state, { compliancePrograms: { bsaAml: config.level.highest + 0.1 } });
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([{ control: 'compliancePrograms.bsaAml', code: 'outOfRange', min: config.level.lowest, max: config.level.highest }]);
    expect(engine.submitDecisions(state, { compliancePrograms: { nothing: 1 } as never }).issues[0]).toMatchObject({ control: 'compliancePrograms.nothing', code: 'unknown' });
  });

  it('make a finding likelier the less is spent, and buy less and less with each dollar more', () => {
    const base = config.programs.bsaAml.findingOdds;
    expect(findingOdds(catalog, [1, 1, 1, 1, 1])[0]).toBeCloseTo(base, 12);
    expect(findingOdds(catalog, [2, 1, 1, 1, 1])[0]).toBeCloseTo(base / 8, 12);
    expect(findingOdds(catalog, [0.5, 1, 1, 1, 1])[0]).toBeCloseTo(Math.min(config.odds.highest, base * 8), 12);
    fc.assert(
      fc.property(fc.double({ min: 0.5, max: 2, noNaN: true }), fc.double({ min: 0.01, max: 0.5, noNaN: true }), (strength, more) => {
        const odds = (s: number) => findingOdds(catalog, [s, 1, 1, 1, 1])[0] as number;
        const now = odds(strength);
        // More spent never raises the odds, and the same step does less the more is spent already.
        expect(odds(strength + more)).toBeLessThanOrEqual(now + 1e-15);
        expect(now - odds(strength + more)).toBeGreaterThanOrEqual(odds(strength + more) - odds(strength + 2 * more) - 1e-15);
      }),
    );
  });
});

describe('examiners’ findings', () => {
  const { firstExamMonth, reportMonthsAfter } = bankConfig.exams.cycle;
  const report = firstExamMonth + reportMonthsAfter;

  it('find what the books fail at the exam, open it with the report and meet it once the condition holds', () => {
    const state = played(firstExamMonth);
    // The bank stood outside a limit of the board's on interest-rate risk as the last month closed.
    state.bank.rateRisk.breached[0] = 1;
    engine.advanceMonth(state);
    expect(state.supervision.findings.map((finding) => [finding.kind, finding.status, finding.found])).toContainEqual([FINDING_KINDS.indexOf('rateRiskLimits'), FINDING.found, firstExamMonth]);
    while (state.meta.monthIndex < report) engine.advanceMonth(state);
    const turn = engine.advanceMonth(state);
    expect(turn.alerts.find((alert) => alert.kind === 'examFindings')?.policy).toContain('rateRiskLimits');
    // A new bank funded by its owners' money is not judged on those limits: the condition holds at the report's month end.
    expect(turn.alerts.find((alert) => alert.kind === 'findingsMet')?.policy).toContain('rateRiskLimits');
    const met = engine.supervision(state).findings.met.find((finding) => finding.kind === 'rateRiskLimits');
    expect(met).toMatchObject({ status: 'met', found: firstExamMonth, opened: report, deadline: report + config.findings.rateRiskLimits.deadlineMonths, closed: report });
  });

  it('require a build of the allowance while the finding stands, and call it past due at its deadline', () => {
    const state = played(firstExamMonth, { modes: { allowance: 'manual' }, allowance: { overlay: -0.2 } });
    expect(engine.supervision(state).findings.wouldFind).toContain('allowance');
    while (state.meta.monthIndex <= report) engine.advanceMonth(state);
    const finding = state.supervision.findings.find((entry) => entry.kind === FINDING_KINDS.indexOf('allowance'));
    expect(finding).toMatchObject({ status: FINDING.open, opened: report, deadline: report + config.findings.allowance.deadlineMonths });
    expect(examinedOverlay(state, -0.2)).toBe(0);
    expect(engine.compliance(state).allowance).toMatchObject({ overlay: -0.2, buildRequired: true });
    // Beside the same bank without the finding, the next month's allowance is built to what the model calls for.
    const twin = engine.load(engine.save(state));
    twin.supervision.findings = [];
    engine.advanceMonth(state);
    engine.advanceMonth(twin);
    const allowance = (s: GameState) => -ledgerBalance(catalog, s.bank.ledger, catalog.roles.allowance);
    expect(allowance(state)).toBeGreaterThan(allowance(twin) * 1.2);
    // Left as it is, it passes its deadline.
    const due = report + config.findings.allowance.deadlineMonths;
    let told = false;
    while (state.meta.monthIndex <= due) told ||= engine.advanceMonth(state).alerts.some((alert) => alert.kind === 'findingsPastDue' && alert.policy === 'allowance');
    expect(told).toBe(true);
    expect(state.supervision.findings.find((entry) => entry.kind === FINDING_KINDS.indexOf('allowance'))?.status).toBe(FINDING.pastDue);
    // Set within examiners' line, it is met at the month end.
    expect(engine.submitDecisions(state, { allowance: { overlay: -0.05 } }).ok).toBe(true);
    expect(engine.advanceMonth(state).alerts.some((alert) => alert.kind === 'findingsMet' && alert.policy === 'allowance')).toBe(true);
    expect(examinedOverlay(state, -0.05)).toBe(-0.05);
  });

  it('meet a finding on a program once it has been run at the standard for the months remediation takes', () => {
    const state = played(3);
    recordFound(state, ['bsaAml'], 3);
    expect(openFindings(catalog, state, 3)).toEqual(['bsaAml']);
    for (let month = 3; month < 3 + config.remediation.months - 1; month++) expect(checkFindings(catalog, state, month, rng()).met).toEqual([]);
    expect(checkFindings(catalog, state, 3 + config.remediation.months - 1, rng()).met).toEqual(['bsaAml']);
    expect(state.supervision.findings).toEqual([]);
    expect(state.supervision.findingsMet[0]).toMatchObject({ status: FINDING.met, closed: 3 + config.remediation.months - 1 });
  });

  it('penalize a program left weak past its finding’s deadline, and keep the penalty out of taxable income', () => {
    const sure: BankConfig = { ...bankConfig, compliance: { ...bankConfig.compliance, penalties: { ...bankConfig.compliance.penalties, pastDueOdds: 1 } } };
    const strict = createEngine(sure, { checkInvariants: true });
    const state = strict.newGame(setup);
    expect(strict.submitDecisions(state, { modes: { compliance: 'manual' }, compliancePrograms: { bsaAml: 0.5 } }).ok).toBe(true);
    for (let i = 0; i < 3; i++) strict.advanceMonth(state);
    recordFound(state, ['bsaAml'], 3);
    openFindings(catalog, state, 3);
    const deadline = 3 + config.findings.bsaAml.deadlineMonths;
    while (state.meta.monthIndex < deadline) strict.advanceMonth(state);
    const turn = strict.advanceMonth(state);
    expect(turn.alerts.some((alert) => alert.kind === 'findingsPastDue' && alert.policy === 'bsaAml')).toBe(true);
    const penalty = turn.alerts.find((alert) => alert.kind === 'civilMoneyPenalty' && alert.policy === 'bsaAml');
    const assets = (state.summaries[state.summaries.length - 1]?.totalAssets ?? 0) / 100;
    expect(penalty?.amount).toBe(Math.round((config.programs.bsaAml.penalty.fixed + config.programs.bsaAml.penalty.perAssets * assets) * 100));
    // A Bank Secrecy Act finding left past due brings a consent order too, with a penalty of its own (Phase 6 stage 4).
    const ordered = turn.alerts.find((alert) => alert.kind === 'civilMoneyPenalty' && alert.policy === 'consentOrder');
    expect(state.enforcement.action).toBe(3);
    const both = (penalty?.amount ?? 0) + (ordered?.amount ?? 0);
    expect(ordered?.amount).toBeGreaterThan(0);
    // Paid the next month, as an expense of its own; the twin that is not penalized pays nothing, and their taxable incomes are the same.
    const twin = strict.load(strict.save(state));
    twin.compliance.penaltyDue.fill(0);
    twin.enforcement.penaltyDue = 0;
    strict.advanceMonth(state);
    strict.advanceMonth(twin);
    // The month's activity, now that it is closed into retained earnings.
    const paidIn = (s: GameState) => s.bank.ledger.periods[s.bank.ledger.periods.length - 1]?.activity[leafOf(catalog.chart, catalog.roles.civilMoneyPenalties)] ?? 0;
    expect(paidIn(state)).toBe(both);
    expect(paidIn(twin)).toBe(0);
    expect(state.compliance.penaltyPaid).toBe(both);
    expect(state.compliance.penalties).toEqual([{ month: deadline + 1, program: at('bsaAml'), amount: penalty?.amount }]);
    expect(state.enforcement.penalties).toEqual([{ month: deadline + 1, amount: ordered?.amount }]);
    expect(Math.abs(state.bank.tax.taxableIncome - twin.bank.tax.taxableIncome)).toBeLessThan(both * 0.01);
    expect(state.summaries[state.summaries.length - 1]?.pretaxIncome).toBeLessThan((twin.summaries[twin.summaries.length - 1]?.pretaxIncome ?? 0) - both * 0.99);
  });

  it('weigh in management: each new one, more for one found before and still open, more again past its deadline', () => {
    const state = played(0);
    expect(findingsScore(catalog, state, 2)).toBe(2);
    recordFound(state, ['consumer', 'privacy'], 0);
    openFindings(catalog, state, 0);
    (state.supervision.findings[1] as { status: number }).status = FINDING.pastDue;
    expect(findingsScore(catalog, state, 2)).toBe(2 + config.findingsScore.earlierOpen + config.findingsScore.pastDue);
  });
});

describe('what examiners read beside the programs', () => {
  it('age the property held in each pool a month at a time, what is sold going oldest first', () => {
    const state = played(0);
    const book = state.bank.loans.workouts;
    const p = catalog.loanProperty.findIndex((property) => property !== null);
    const limit = config.propertyHoldingMonths;
    book.cost[p] = 1_000_000;
    book.done.taken[p] = 1_000_000;
    recordCompliance(catalog, state, standard, 0, false);
    book.done.taken[p] = 0;
    for (let month = 1; month < limit; month++) recordCompliance(catalog, state, standard, month, false);
    expect(propertyPastLimit(catalog, state, limit - 1)).toEqual({ amount: 0, longest: limit - 1 });
    expect(conditionHolds(catalog, state, 'propertyHeld', limit - 1)).toBe(true);
    // A quarter sold, and as much taken anew, in the month it reaches the limit.
    book.cost[p] = 1_000_000;
    book.done.taken[p] = 250_000;
    recordCompliance(catalog, state, standard, limit, false);
    expect(propertyPastLimit(catalog, state, limit)).toEqual({ amount: 750_000, longest: limit });
    expect(conditionHolds(catalog, state, 'propertyHeld', limit)).toBe(false);
    // Sold down to what was taken last month: the old property is gone first, and nothing is past the limit.
    book.cost[p] = 250_000;
    book.done.taken[p] = 0;
    recordCompliance(catalog, state, standard, limit + 1, false);
    expect(propertyPastLimit(catalog, state, limit + 1)).toEqual({ amount: 0, longest: 1 });
    // A pool that sells a share every month holds nothing past the limit, however long it is fed.
    for (let month = limit + 2; month < 3 * limit; month++) {
      book.done.taken[p] = 10_000;
      book.cost[p] = (book.cost[p] as number) * (11 / 12) + 10_000;
      recordCompliance(catalog, state, standard, month, false);
    }
    expect(propertyPastLimit(catalog, state, 3 * limit - 1).amount).toBe(0);
  });

  it('oversee a year of lending through partners in proportion to tier 1 capital and where third-party risk stands', () => {
    const state = played(2);
    const tier1 = state.bank.capital?.tier1 ?? 0;
    expect(partnerOversight(catalog, state)).toBeCloseTo(tier1 * config.partnerOversight.ofTier1, 6);
    state.compliance.partnerLent.fill((tier1 * 1.2) / 12);
    expect(conditionHolds(catalog, state, 'partnerOversight', 2)).toBe(false);
    state.compliance.strength[at('thirdParty')] = 1.25;
    expect(conditionHolds(catalog, state, 'partnerOversight', 2)).toBe(true);
  });

  it('read the guidance on commercial real estate with its growth over three years', () => {
    const state = played(0);
    const bank = createPlayerBank(catalog, 'Test Bank');
    capitalize(catalog, bank, { commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) });
    const none = new Float64Array(catalog.deposits.length);
    const inflow = new Float64Array(catalog.deposits.length);
    inflow[0] = $(200_000_000);
    beginDepositMonth(catalog, bank.deposits, bank.ledger, 0, none);
    applyDepositFlows(catalog, bank.deposits, bank.ledger, 0, inflow, none);
    const cre = catalog.loans.findIndex((_, i) => catalog.credit.inCommercialRealEstate[i] === 1 && catalog.credit.inConstruction[i] !== 1);
    const volume = new Float64Array(catalog.loans.length * catalog.tiers);
    volume[cre * catalog.tiers + 2] = $(100_000_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, loanParams(catalog, rates));
    originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(0.07), new Float64Array(volume.length));
    provideForLoans(catalog, bank.loans, bank.ledger, 0);
    closePeriod(catalog.chart, bank.ledger);
    measureCapital(catalog, bank, 0, { monthsIntoQuarter: 1, monthsOpen: 0 });
    state.bank = bank;
    // About three times total capital, grown from nothing: past the guidance.
    const total = bank.capital?.totalCapital ?? 0;
    expect(guidanceStanding(catalog, state)).toMatchObject({ commercialRealEstate: $(100_000_000) / total, growth: null, past: true });
    // Kept as it was three years ago, it has not grown by half: within the guidance, and no step-up to pay.
    for (let quarter = 0; quarter <= config.concentration.growthQuarters; quarter++) recordCompliance(catalog, state, standard, quarter * 3 + 2, true);
    expect(guidanceStanding(catalog, state)).toMatchObject({ growth: 0, past: false });
    expect(conditionHolds(catalog, state, 'concentration', 40)).toBe(true);
    const stepLine = config.concentration.stepUp.line;
    const plain = complianceCosts(catalog, state, standard, 0)?.annual[stepLine] ?? 0;
    expect(complianceCosts(catalog, state, standard, 0, [], guidanceStanding(catalog, state).past)?.annual[stepLine]).toBeCloseTo(plain, 6);
    expect((complianceCosts(catalog, state, standard, 0, [], true)?.annual[stepLine] ?? 0) - plain).toBeCloseTo(config.concentration.stepUp.fixed + (config.concentration.stepUp.perPropertyLoans * $(100_000_000)) / 100, 4);
  });

  it('are kept in a save', () => {
    const state = played(bankConfig.exams.cycle.firstExamMonth + bankConfig.exams.cycle.reportMonthsAfter + 1);
    expect(engine.compliance(engine.load(engine.save(state)))).toEqual(engine.compliance(state));
    expect(engine.supervision(engine.load(engine.save(state))).findings).toEqual(engine.supervision(state).findings);
  });
});
