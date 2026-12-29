import {beforeCards} from './pre-card-layout';
import {beforeCommunity,beforeInsurance,beforeUnderwriting,beforeSyndications,beforeSwaps,beforeTrust,beforeCorrespondent,previousBooks} from './previous-books';
import { bankConfig, macroModelConfig, standinConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { credit, debit, post, impactBetween, createEngine, cycleEffects, marketDepositRate, marketRatesFromMacro, marketRatesOf, money, NO_CYCLE, readSaveHeader, type GameState, type NewGameSetup } from '../src/index';
import { fixtureAssets } from './macro-fixture';

const config = bankConfig;
const $ = money.fromDollars;
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'ECON-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
const { catalog } = engine;
const frozenRates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const frozen = createEngine(config, { checkInvariants: true });
const played = (months: number, over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame(setup(over));
  if (months > 0) engine.advance(state, { target: { months }, stopOn: [] });
  return state;
};
const tenYear = (state: GameState) => state.rates.curveYields[state.rates.curveMonths.indexOf(120)] as number;

describe('a game with an economy', () => {
  it('opens on the rates of the starting data', () => {
    const state = engine.newGame(setup());
    expect(state.macro).not.toBeNull();
    expect(state.setup.volatility).toBe('historical');
    expect(state.rates).toMatchObject({ fedFunds: 0.0363, iorb: 0.0365, prime: 0.0675, mortgage30y: 0.0649 });
    expect(state.rates.curveMonths).toEqual(macroModelConfig.curve.tenorsMonths);
    expect(tenYear(state)).toBeCloseTo(0.0447, 12);
    expect(engine.newGame(setup({ volatility: 'turbulent' })).macro?.setting).toBe('turbulent');
  });

  it('takes its rates from the economy or from the setup, never both and never neither', () => {
    expect(() => engine.newGame(setup({ rates: frozenRates }))).toThrow(/starting data/);
    expect(() => frozen.newGame(setup())).toThrow(/needs starting rates/);
    expect(() => engine.newGame(setup({ volatility: 'wild' as never }))).toThrow(/unknown economic volatility/);
  });

  it('moves the rates the bank prices from, month by month', () => {
    const state = engine.newGame(setup());
    const seen = new Set<number>();
    for (let m = 0; m < 60; m++) {
      engine.advanceMonth(state);
      expect(state.rates).toEqual(marketRatesOf(catalog.macro, state.macro as NonNullable<GameState['macro']>));
      seen.add(tenYear(state));
    }
    expect(seen.size).toBe(60);
    expect(state.macro?.historyRows).toBe(120);
    // A frozen economy stays exactly where it was put.
    const still = frozen.newGame(setup({ rates: frozenRates }));
    frozen.advance(still, { target: { months: 24 }, stopOn: [] });
    expect(still.macro).toBeNull();
    expect(still.rates).toEqual(frozenRates);
  });

  it('prices deposits off the moving market when the area runs by policy', () => {
    const state = engine.newGame(setup({ style: 'balanced' }));
    // The band is set wide, so that the bank's funding adds nothing of its own to the market's rate.
    engine.submitDecisions(state, { fundingBand: { low: 0, high: 2 } });
    engine.advance(state, { target: { months: 36 }, stopOn: [] });
    const mmda = catalog.deposits.findIndex((p) => p.id === 'mmda');
    // Decisions are locked before the month's economy is known: last month's market, as the player would have seen it.
    const before = structuredClone(state.rates);
    engine.advanceMonth(state);
    expect(state.decisions?.depositRates[mmda]).toBeCloseTo(marketDepositRate(catalog, before, mmda), 12);
  });

  // Six games of ten years, every invariant checked every month: the longest test there is, so it is given the time.
  it('passes every invariant for ten years under each setting, the same way each time', { timeout: 30_000 }, () => {
    for (const volatility of ['calm', 'historical', 'turbulent'] as const) {
      const [a, b] = [played(120, { volatility }), played(120, { volatility })];
      expect(engine.hash(a)).toBe(engine.hash(b));
      expect(a.meta.monthIndex).toBe(a.status === 'active' ? 120 : (a.failure?.month ?? 0) + 1);
    }
    expect(engine.hash(played(24, { seed: 'ECON-2' }))).not.toBe(engine.hash(played(24)));
  });

  it('projects without touching the game, and without knowing the random months ahead', () => {
    const state = played(12);
    const hash = engine.hash(state);
    const projection = engine.project(state, 24);
    expect(engine.hash(state)).toBe(hash);
    expect(engine.project(state, 24)).toEqual(projection);
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    // What happened differs from what was expected: the projection had no random parts.
    expect(state.summaries.map((s) => s.netInterestIncome)).not.toEqual(projection.map((s) => s.netInterestIncome));
  });
});

describe('the business cycle and the bank', () => {
  const { at } = catalog.macro.layout;
  const economy = (slack: number, gap: number) => {
    const macro = structuredClone(engine.newGame(setup()).macro) as NonNullable<GameState['macro']>;
    macro.values[at.unemploymentRate] = (macro.values[at.nairu] as number) + slack;
    macro.values[at.outputGap] = gap;
    return macro;
  };

  it('cuts loan demand with the output gap, inside bounds', () => {
    const { cycle } = standinConfig;
    expect(cycleEffects(catalog, null)).toEqual(NO_CYCLE);
    expect(cycleEffects(catalog, economy(0, 0))).toEqual({ demandMultiple: 1 });
    const severe = cycleEffects(catalog, economy(0.05, -0.065));
    expect(severe.demandMultiple).toBeGreaterThan(0.6);
    expect(severe.demandMultiple).toBeLessThan(0.75);
    expect(cycleEffects(catalog, economy(0.3, -0.5))).toEqual({ demandMultiple: cycle.lowestDemandMultiple });
    expect(cycleEffects(catalog, economy(-0.05, 0.2))).toEqual({ demandMultiple: cycle.highestDemandMultiple });
  });

  it('makes a bank in a slump lend less, lose more and provide more than the same bank in a quiet economy', () => {
    const run = (slack: number, gap: number) => {
      const state = played(36);
      // Hold the economy still at the given slack for a year, so only the cycle differs between the two runs.
      let lost = 0;
      let provided = 0;
      const loansBefore = state.summaries.at(-1)?.loans ?? 0;
      for (let m = 0; m < 12; m++) {
        const macro = state.macro as NonNullable<GameState['macro']>;
        const pinned = economy(slack, gap).values;
        for (const name of ['unemploymentRate', 'nairu', 'outputGap', 'outputGapCore', 'outputGapNoise', 'laborWedge'] as const) macro.values[at[name]] = pinned[at[name]] as number;
        macro.values[at.outputGapCore] = gap;
        macro.values[at.outputGapNoise] = 0;
        macro.values[at.laborWedge] = slack + catalog.config.macro.real.okun * gap;
        engine.advanceMonth(state);
        lost += state.bank.loans.chargedOff.reduce((a, b) => a + b, 0);
        provided += state.summaries.at(-1)?.provision ?? 0;
      }
      return { lost, provided, lent: (state.summaries.at(-1)?.loans ?? 0) - loansBefore };
    };
    const [quiet, slump] = [run(0, 0), run(0.04, -0.05)];
    expect(slump.lost).toBeGreaterThan(1.8 * quiet.lost);
    expect(slump.provided).toBeGreaterThan(quiet.provided);
    expect(slump.lent).toBeLessThan(quiet.lent);
  });
});

describe('saving a game with an economy', () => {
  it('round-trips exactly and plays on identically', () => {
    const state = played(30);
    const bytes = engine.save(state);
    const loaded = engine.load(bytes);
    expect(loaded).toEqual(state);
    expect(engine.save(loaded)).toEqual(bytes);
    expect(readSaveHeader(bytes).catalog.macro).toEqual(catalog.macro.layout.names);
    engine.advance(state, { target: { months: 18 }, stopOn: [] });
    engine.advance(loaded, { target: { months: 18 }, stopOn: [] });
    expect(engine.hash(loaded)).toBe(engine.hash(state));
  });

  it('refuses a save whose economy has a different set of series', () => {
    const bytes = engine.save(played(3));
    const fewer = createEngine({ ...config, macro: { ...macroModelConfig, auxiliary: macroModelConfig.auxiliary.slice(0, -1) } }, { checkInvariants: true, assets: fixtureAssets() });
    expect(() => fewer.load(bytes)).toThrow(/different set of economic series/);
  });
});

// Re-pinned 2026-12-06 with the credit model (docs/spec/24, Phase 4 stage 3): results changed. Charge-offs and the allowance come from
// each cohort's probability of default and loss on a default, which answer to the economy, the loans' age and the terms they were made
// on, where before every loan lost its product's rate for the cycle. The state also gained each cohort's collateral value and terms,
// and the factors lenders share.
// Re-pinned 2026-12-06 with delinquency and the allowance's forecast (docs/spec/24, Phase 4 stage 4): results changed. Loans fall behind
// and are charged off months after they default, a loan that is behind earns nothing, and the allowance is what the loans are expected
// to lose over the rest of their lives on a forecast. The state also gained what is behind in each cohort, what each was lent and has
// lost, each vintage's losses by quarter, recoveries to come, the reserve for unfunded commitments and the allowance's settings.
// Re-pinned 2026-12-06 with the origination funnel (docs/spec/24, Phase 4 stage 5): results changed. Applications are approved by tier
// on the bank's standards, term sheet and tier limits and on how far lenders everywhere have tightened; applicants weaken in a
// downturn; an approved loan closes one or two months later, as far as the bank's offices can close it; and two months of operating
// costs are kept back from what the bank will lend. The state also gained the pipeline, the month's funnel, the term sheet and the
// tier limits.
// Re-pinned 2026-12-06 with stage 5's second part (docs/spec/24, Phase 4 stage 5): results changed. Fixed-rate loans prepay as their rates
// stand against the market's, their age, the season and house prices; lines of credit and construction loans are commitments, drawn harder
// in a downturn or part by part, and lose by what is left to draw; and each loan market's demand answers to the economy as it bears on that
// kind of loan. The state also gained what is drawn of each cohort's commitment and the month's draws.
// Re-pinned 2026-12-06 with the loans kept one by one (docs/spec/24, Phase 4 stage 7): results changed. Business, farm and property loans are
// made one at a time, the largest kept as records that fall behind and are charged off as single loans, by a draw. The state also gained
// those records, the review program, the bank's own limit on a loan and the actions queued on single loans.
// Re-pinned 2026-12-06 with foreclosure, property held and modifications (docs/spec/24, Phase 4 stage 8): results changed. What is left of a
// written-down loan on real property waits for its foreclosure, by the state's process, instead of being sold on a fixed schedule; the
// property is then held as other real estate owned, costs money and is sold in the way chosen. The state also gained the loans on modified
// terms, the workouts book, the program and the way of selling by product, the actions queued on single properties and the appraisal term.
// Re-pinned 2026-12-07 with the deposit book by segment (docs/spec/24, Phase 5 stage 1): the state changed and the results did not. The
// catalog gained thirteen deposit products and fourteen accounts, and the bank's deposits are kept by kind of depositor. Three games of a
// bank in no county market (this one, one run by hand and one as a bank opens) were set beside the commit before: every month's summary,
// the ledger and the deposits by product are what they were to the cent through 120 months.
// Re-pinned 2026-12-07 with deposit pricing and behaviour (docs/spec/24, Phase 5 stage 2): the state changed and the results did not.
// The state gained the money that came for the rate, balances on a rate for new money, what betas are measured from, the pricing
// beyond the rates and one product (the certificate special). The same three games of a bank in no county market were set beside the
// commit before: every month's summary, the ledger and the deposits by product are what they were to the cent through 120 months.
// Re-pinned 2026-12-07 with the other banks' deposits (docs/spec/24, Phase 5 stage 3): the state changed and the results did not. A
// bank's deposit book now carries the policy rate its shifts between accounts are measured from. The same three games of a bank in no
// county market were set beside the commit before: the same to the cent through 120 months.
describe('golden hashes, with an economy', () => {
  // Pinned 2026-12-05 with the national model (docs/spec/24, Phase 2). These move with any change to
  // the economy or the bank; the hashes in save.test.ts cover the bank alone, with rates frozen.
  // Re-pinned the same day with the regional economy: the state gained a `regional` field, empty in this game.
  // Results did not change: without the field the hashes are the ones pinned before.
  // Re-pinned 2026-12-05 with the other banks (Phase 3): the state gained an `industry` field, empty in this game.
  // Results did not change: hashed without the field, the game gave the hashes pinned before.
  // Re-pinned again the same day with the county markets: a `markets` field, empty here, and the same check made.
  // And again with the bank's own place in the markets: a `franchise` field and the home county's position, both empty here; same check.
  // And with offices to open: an empty list in the settings and in the month's decisions; hashed without them the game gave the hashes pinned before.
  // Re-pinned 2026-12-05 with pricing by policy (docs/spec/24, Phase 3): results changed. This game runs deposit and loan pricing by policy,
  // which now answer to the bank's funding. Games run entirely by hand were checked against the code before and are unchanged to the bit.
  // Re-pinned 2026-12-06: the invented history this game starts from was built with the ** operator, whose last bit differs between
  // Windows and Linux, so the hash pinned on one failed on the other (the checks on GitHub run on Linux). The history now uses the
  // engine's own power function. The engine itself was not changed.
  // Re-pinned 2026-12-06 with loan repricing (docs/spec/24, Phase 4 stage 1): the bank's loan grid gained the rate each cohort was made at
  // and its month the balloons paid off. Results did not change: hashed without the two fields the game gave the hashes pinned before.
  // Re-pinned 2026-12-06 with the loan catalog (docs/spec/24, Phase 4 stage 2): results changed. Loan fees are deferred and earned over each
  // loan's life, and the state holds the 34 loan products of the catalog.
  // Re-pinned 2026-12-06 with loan sales, guaranteed lending, lending partners and participations (docs/spec/24, Phase 4 stage 9): results
  // changed a little. The bank is now paid for servicing the parts of its loans that other banks took because they were over its own limit
  // (the first in month 34 of the game in save.test.ts, $53; to month 33 its ledger is what it was to the cent). The state also gained five loan
  // products, the loans held for sale, the approvals, the partner programs and the parts of loans on offer, and the settings for them.
  // Re-pinned 2026-12-07 with policies and department heads for lending and credit (docs/spec/24, Phase 4 stage 10): results changed. In
  // these games loan pricing follows a policy, which now tightens credit standards when loans fall behind and holds pricing to a floor
  // on return; mortgages are sold by a rule; and department heads run workouts (on a program, which now costs staff time and keeps some
  // borrowers behind) and the loans kept one by one. The state gained the modes of four areas, the policies and what they carry. A game
  // run entirely by hand was checked against the commit before: its ledger is what it was to the cent through 60 months.
  // Re-pinned 2026-12-07 at Phase 4's acceptance (docs/spec/24, Phase 4 stage 11), the 120-month hash only: its last month now carries
  // the alert that a review graded a large loan special mention or worse. With that alert taken out of the state the hash is the one
  // pinned before, to the bit: nothing else moved.
  // Re-pinned 2026-12-07 with wholesale deposits, fees and interchange (docs/spec/24, Phase 5 stage 4): results changed, for the
  // service charges and interchange every bank now earns. With both switched off in the config the game is the commit before's to the
  // cent through 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-07 with wholesale funding and the contingency plan (docs/spec/24, Phase 5 stage 5): the state changed and the
  // results did not. Other banks' lines are now cut in stressed markets, and this bank never needed more than was left of its own:
  // every month's summary and the ledger are the commit before's to the cent through 120 months.
  // Re-pinned 2026-12-07 with securities in depth and capital all in (docs/spec/24, Phase 5 stage 6): the state changed and the
  // results did not. The other banks now carry a mark on their securities beside their balance sheets, and the market rates the
  // credit spread; every month's summary, alerts and the ledger are the commit before's to the cent through 120 months.
  // Re-pinned 2026-12-07 with interest-rate risk and the loan terms Phase 4 left (docs/spec/24, Phase 5 stage 7): the state changed and
  // the results did not, but for the alerts the stage adds (a limit on interest-rate risk passed, an assumption about deposits no longer
  // what they do). With those two kinds of alert left out, every month's summary, alerts and the ledger are the commit before's to the
  // cent through 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-07 with hedges (docs/spec/24, Phase 5 stage 8): the state changed and the results did not. Every month's summary,
  // alerts and the ledger are the commit before's to the cent through 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with deposit runs (docs/spec/24, Phase 5 stage 9): the state changed and the results did not. Every month's
  // summary, alerts and the ledger are the commit before's to the cent through 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with Policy and Delegated modes for the treasury (docs/spec/24, Phase 5 stage 10): results changed, for this
  // bank is in the Balanced style, whose funding and interest-rate risk are now run by rules (the comment in save.test.ts).
  // Re-pinned 2026-12-08 at Phase 5's acceptance (docs/spec/24, Phase 5 stage 12): results changed, for operating costs were fitted to
  // banks of like size (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with capital in full (docs/spec/24, Phase 6 stage 1): results changed, for the bank elects the community
  // bank leverage ratio and saves its reporting cost (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with CAMELS and examinations (docs/spec/24, Phase 6 stage 2): results changed, for the bank pays for its exams
  // (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with compliance programs and findings (docs/spec/24, Phase 6 stage 3): results changed, for examiners' findings
  // come of its exams (the comment in save.test.ts).
  // Re-pinned 2026-12-08 with enforcement and the de novo plan (docs/spec/24, Phase 6 stage 4): results changed. The same to the cent
  // through its 73rd month, whose report rates it 4: a formal agreement then holds its growth and it is a problem bank (the comment
  // in save.test.ts).
  // Re-pinned 2026-12-08 with the Community Reinvestment Act (docs/spec/24, Phase 6 stage 5): the state changed and the results did
  // not. Every month's summary, alerts but the new report, change list and the ledger are the commit before's to the cent through
  // 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-09 with applications and charters (docs/spec/24, Phase 6 stage 6): results changed. The same to the cent
  // through its 20th month; its Balanced style's funding rule then applies to the Home Loan Bank, and the bank joins two months
  // later than it did, once its application is granted: $4,389 less equity after ten years (the comment in save.test.ts).
  // Re-pinned 2026-12-09 with deposit insurance and the thresholds (docs/spec/24, Phase 6 stage 7): results changed. The same to the
  // cent through its 75th month; the report of its 73rd rated it 4, and from the next quarter the FDIC prices it within composite 4's
  // bounds of 18 to 32 basis points where it paid 5: $259,274 less equity after ten years (the comment in save.test.ts).
  // Re-pinned 2026-12-09 with failure and resolution (docs/spec/24, Phase 6 stage 8): the state changed and the results did not. Every
  // month's summary, alerts and the ledger are the commit before's to the cent through 120 months (the comment in save.test.ts).
  // Re-pinned 2026-12-09 with Policy and Delegated modes for Phase 6 (docs/spec/24, Phase 6 stage 10): the state changed and the
  // results did not. Every month's summary, alerts, change list and the ledger are the commit before's to the cent through 120
  // months (the comment in save.test.ts).
  // Re-pinned 2026-12-10 at Phase 6's acceptance (docs/spec/24, Phase 6 stage 12), the 120-month hash only: results changed. A report
  // now lifts no enforcement action while a finding stands past due. The same to the cent through its 96th month; the report of its
  // 97th month, which eased the consent order of month 91 to a formal agreement while its finding on deposit assumptions stood past
  // due, now leaves it in force until the finding is met, and the report of month 109 eases it: $273,869 less equity and $21.2
  // million less of assets after ten years. The game of save.test.ts, which has no economy, is unchanged.
  // Re-pinned 2026-12-10 with staff (docs/spec/24, Phase 7 stage 1): results changed, as in save.test.ts. Salaries are built from
  // the bank's people, lenders bound what closes, and a loan officer is paid on every first mortgage closed.
  // Re-pinned 2026-12-10 with premises, vendors and the back office (docs/spec/24, Phase 7 stage 2): results changed, as in
  // save.test.ts. Every expense line but marketing is built from what the bank runs on.
  // Re-pinned 2026-12-11 with customers (docs/spec/24, Phase 7 stage 3): results changed, as in save.test.ts.
  // Re-pinned 2026-12-11 with satisfaction, fees and features (docs/spec/24, Phase 7 stage 4): results changed, as in save.test.ts.
  // Re-pinned 2026-12-11 with marketing and brand (docs/spec/24, Phase 7 stage 5): results changed, as in save.test.ts.
  // Re-pinned 2026-12-11 with technology, operational losses and incidents (docs/spec/24, Phase 7 stage 6): results changed, as in save.test.ts.
  // Re-pinned 2026-12-12 with branches and facilities (docs/spec/24, Phase 7 stage 7): results changed, as in save.test.ts.
  // Re-pinned 2026-12-12 with Policy and Delegated modes for Phase 7's areas (docs/spec/24, Phase 7 stage 9): results changed from the 37th
  // month, where this bank, losing money past its de novo period, is run lean by the department head of staffing; the same to the cent
  // through the 36th (the comment in save.test.ts).
  // Re-pinned 2026-12-14 for P75.4. The new accounts, opening reserve, paired tax schedules and
  // closing rates change saved state. Treasury relief, OCI remeasurement and the release test change earnings.
  // 2026-12-15 P75.10.17–19. Treasury income on both returns and v58 tax histories
  // change the 24-month state. Capacity limits and cash settlements change later earnings.
  // 2026-12-16 8.2, v59. Only the private register changes either standalone pin.
  // 2026-12-16 8.3, v60. Only retained reporting schedules change standalone state.
  // 2026-12-16 8.5, v62. Removing governance must reproduce the v61 hash exactly.
  // Verify both earlier bodies, including every ledger period, alongside the new layout.
  // 2026-12-26, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes; the owner, 25 December 2026):
  // the game's results change, so every hash below is set again. Each older body is now the repaired game with that stage's columns taken off: it still
  // shows that the stage added only what it says. That those bodies are the ones earlier stages shipped is proved up to Stage 33's commit, ff190407,
  // where all of them pass. Stage 34's records keep every hash as it was there, after each repair, and as it is (golden-on-stage-33.json). The game was 885125328318501d and 9a2acb4835fd29df (repair 1 alone: 8103c46bd4c89c1c and 2dc275c08164cd4b).
  it('reproduces the same state from the same seed and decisions at 24 and 120 months', () => {
    const state = engine.newGame(setup({ seed: 'GOLDEN-2' }));
    engine.submitDecisions(state, { loanPricingLevel: { ci_term: 2 }, cblrElected: true });
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    // 2026-12-17, v65. Empty schedules and seven unused leaves only.
    // 2026-12-17, 8.9, v66. The valuation archive alone separates v65.
    // 2026-12-17, 8.10, v67. Remove only the unused common book to verify v66.
    // 2026-12-19 9.10, v81. Only appended marketing and holding positions.
    // 2026-12-20 v96, 9.18. Remove just the unused settlement leaves to recover v95.
    // 2026-12-20 9.24, exact prior payload without three unused leaves.
    expect(engine.hash(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))))).toBe('c6acb44034b0e9e8');
    const v95at24=beforeCorrespondent(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))));
    expect(engine.hash(v95at24)).toBe('f8e0f3b3f6d831f0');
    const v65at24 = beforeCards(v95at24);
    expect(engine.hash(v65at24)).toBe('bc0cec3655f54c6b');
    // 2026-12-18 9.5, v74. Remove only read-only attribution to reproduce v73.
    Reflect.deleteProperty(v65at24, 'management');
    expect(engine.hash(v65at24)).toBe('9df1b6d9e5e3c761');
    // 2026-12-18 9.2, v71. Removing only the idle business register reproduces v70.
    Reflect.deleteProperty(v65at24, 'businesses');
    expect(engine.hash(v65at24)).toBe('c1968bee528fc38a');
    // 2026-12-17, 8.11, v68. Removing the empty access history reproduces v67.
    // 2026-12-17 8.12. Removing only trading must reproduce v68.
    Reflect.deleteProperty(v65at24, 'trading');
    expect(engine.hash(v65at24)).toBe('03fe1b7b2c39dcf3');
    Reflect.deleteProperty(v65at24, 'access');
    expect(engine.hash(v65at24)).toBe('b6e38cffabea1306');
    Reflect.deleteProperty(v65at24, 'common');
    expect(engine.hash(v65at24)).toBe('ec3bce00b1e7f2b6');
    Reflect.deleteProperty(v65at24, 'valuation');
    expect(engine.hash(v65at24)).toBe('5795d5142885eb3c');
    const prior24 = previousBooks(v65at24);
    expect(engine.hash(prior24)).toBe('57743512203afd82');
    // 2026-12-16 8.6, v63. Only the empty distribution schedule separates this game from v62.
    // 2026-12-17 8.7, v64. Unsolicited player coverage remains off. Reproduce v63.
    Reflect.deleteProperty(prior24, 'ratings');
    expect(engine.hash(prior24)).toBe('81246acd4b2d10ac');
    Reflect.deleteProperty(prior24, 'distributions');
    expect(engine.hash(prior24)).toBe('00f08df82e5f9cfc');
    Reflect.deleteProperty(prior24, 'governance');
    expect(engine.hash(prior24)).toBe('8c2499a14ae6566d');
    Reflect.deleteProperty(prior24, 'closes');
    expect(engine.hash(prior24)).toBe('19e678282ec6465d');
    Reflect.deleteProperty(prior24, 'organization');
    expect(engine.hash(prior24)).toBe('f5141c7d94ead492');
    // 2026-12-21. Before the four empty customer trading columns, retain the Stage 24 pin.
    expect(engine.hash(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))))).toBe('80e869301651a0fb');
    // 2026-12-21 9.26. Before the two empty syndication columns (2377, 7187), retain the Stage 25 pin.
    expect(engine.hash(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))).toBe('5749a045c39de070');
    // 2026-12-24 9.28. Before the five empty underwriting columns (1350, 4227, 4228, 7188, 7189), retain the Stage 26 pin.
    expect(engine.hash(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))).toBe('486a264434f969d7');
    // 2026-12-24 9.29. Before the eleven empty insurance columns (1660, 1662, 1664, 2380, 2382, 2384, 7192, 7193, 8396, 8397, 8398), retain the Stage 28 pin.
    expect(engine.hash(beforeInsurance(beforeCommunity(state)))).toBe('6c4f85488fdc08a7');
    // 2026-12-25 9.30. Before the seven empty community development columns (1132, 1476, 1478, 8391, 9030, 4142, 4216), retain the Stage 29 pin.
    expect(engine.hash(beforeCommunity(state))).toBe('c58372fd8750e99c');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"a4f2a65d990f12ad"`);
    engine.advance(state, { target: { months: 96 }, stopOn: [] });
    expect(state.meta.monthIndex).toBe(120);
    // 2026-12-17, v65. Empty schedules and seven unused leaves only.
    // 2026-12-17, 8.9, v66. The valuation archive alone separates v65.
    // 2026-12-17, 8.10, v67. Remove only the unused common book to verify v66.
    // 2026-12-19 9.10, v81. Only appended marketing and holding positions.
    // 2026-12-20 v96, 9.18. Remove just the unused settlement leaves to recover v95.
    // 2026-12-20 9.24, exact prior payload without three unused leaves.
    expect(engine.hash(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))))).toBe('d12ca8312cebebe7');
    const v95at120=beforeCorrespondent(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))));
    expect(engine.hash(v95at120)).toBe('8f8eb8a08dee7efb');
    const v65at120 = beforeCards(v95at120);
    expect(engine.hash(v65at120)).toBe('e334325b9314783a');
    // 2026-12-18 9.5, v74. Remove only read-only attribution to reproduce v73.
    Reflect.deleteProperty(v65at120, 'management');
    expect(engine.hash(v65at120)).toBe('b167669c9d941d12');
    // 2026-12-18 9.2, v71. Removing only the idle business register reproduces v70.
    Reflect.deleteProperty(v65at120, 'businesses');
    expect(engine.hash(v65at120)).toBe('e35d38360f39485d');
    // 2026-12-17, 8.11, v68. Removing the empty access history reproduces v67.
    // 2026-12-17 8.12. Removing only trading must reproduce v68.
    Reflect.deleteProperty(v65at120, 'trading');
    expect(engine.hash(v65at120)).toBe('992ec3d97881f313');
    Reflect.deleteProperty(v65at120, 'access');
    expect(engine.hash(v65at120)).toBe('1619be63115dfcfa');
    Reflect.deleteProperty(v65at120, 'common');
    expect(engine.hash(v65at120)).toBe('586df07d0d314fc7');
    Reflect.deleteProperty(v65at120, 'valuation');
    expect(engine.hash(v65at120)).toBe('b6406a2b8534b372');
    const prior120 = previousBooks(v65at120);
    expect(engine.hash(prior120)).toBe('68baba48b0ca6125');
    // 2026-12-16 8.6, v63. Only the empty distribution schedule separates this game from v62.
    // 2026-12-17 8.7, v64. Unsolicited player coverage remains off. Reproduce v63.
    Reflect.deleteProperty(prior120, 'ratings');
    expect(engine.hash(prior120)).toBe('2cecda1145d1fcc5');
    Reflect.deleteProperty(prior120, 'distributions');
    expect(engine.hash(prior120)).toBe('9f271066db8d8f9b');
    Reflect.deleteProperty(prior120, 'governance');
    expect(engine.hash(prior120)).toBe('dfde8821116c1a40');
    Reflect.deleteProperty(prior120, 'closes');
    expect(engine.hash(prior120)).toBe('dbd7a6dfc84f186c');
    Reflect.deleteProperty(prior120, 'organization');
    expect(engine.hash(prior120)).toBe('ae0c99cef4ed102f');
    // 2026-12-21. Before the four empty customer trading columns, retain the Stage 24 pin.
    expect(engine.hash(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))))).toBe('4e3c0695e3b760b3');
    // 2026-12-21 9.26. Before the two empty syndication columns (2377, 7187), retain the Stage 25 pin.
    expect(engine.hash(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))).toBe('e2d7ef3f2b649ade');
    // 2026-12-24 9.28. Before the five empty underwriting columns (1350, 4227, 4228, 7188, 7189), retain the Stage 26 pin.
    expect(engine.hash(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))).toBe('dd8ba2e307d9cee4');
    // 2026-12-24 9.29. Before the eleven empty insurance columns (1660, 1662, 1664, 2380, 2382, 2384, 7192, 7193, 8396, 8397, 8398), retain the Stage 28 pin.
    expect(engine.hash(beforeInsurance(beforeCommunity(state)))).toBe('da7c50b6d5446141');
    // 2026-12-25 9.30. Before the seven empty community development columns (1132, 1476, 1478, 8391, 9030, 4142, 4216), retain the Stage 29 pin.
    expect(engine.hash(beforeCommunity(state))).toBe('0edf094bb1209105');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"fdd02e3623f9990f"`);
  });
});

it('counts closure in the only forecast month', () => {
  const state = played(30);
  const base = engine.forecast(state, { months: 1 });
  const loss = money.cents((state.summaries.at(-1)?.equity ?? 0) + $(5_000_000));
  post(catalog.chart, state.bank.ledger, { period: 30, phase: 'opex', source: 'test.loss', lines: [debit('8390', loss), credit(catalog.roles.cash, loss)] });
  const changed = engine.forecast(state, { months: 1 });
  expect(base.failure).toBeNull();
  expect(changed.failure).toEqual({ month: 30, reason: 'capital' });
  expect(changed.months).toHaveLength(1);
  expect.soft(impactBetween(base, changed).closesBank).toBe(true);
  expect.soft(engine.fan(state, 1).shareClosed).toBe(1);
  expect(engine.fan(state, 2).shareClosed).toBe(1);
});
