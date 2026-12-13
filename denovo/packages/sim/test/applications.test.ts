/**
 * Applications and charters (10_capital_and_regulation.md §1, §5, §7, §11): the odds worked by
 * hand from what the regulator reads; the law's gates; a decision drawn, and a forecast's as the
 * odds make likely; a memorandum's month; the wait after a refusal; approvals to lend under a
 * guarantee withdrawn; the waiver to take brokered deposits and its lapse; an amended de novo plan;
 * a charter conversion, with the charter's fees and the Reserve Bank stock of a member of the
 * Federal Reserve.
 */
import { applicationsConfig, bankConfig, chartersConfig, CRA_RATINGS, ENFORCEMENT_ACTIONS } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  applicationCosts,
  applicationOdds,
  charterCosts,
  charterFees,
  createEngine,
  decideApplications,
  fileApplication,
  KIND_AT,
  marketRatesFromMacro,
  money,
  payReserveDividend,
  plannedAt,
  RATING_SLOTS,
  reserveStockHeld,
  reviewApplications,
  waiverHeld,
  type ChangeEntry,
  type GameState,
  type NewGameSetup,
  type PlayerBank,
  type Rng,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const { kinds, odds } = applicationsConfig;
const sigmoid = (logit: number) => 1 / (1 + Math.exp(-logit));
const played = (months: number, over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame({ ...setup, ...over });
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};
/** A generator whose every draw is `at`. */
const drawing = (at: number) => ({ uniform: () => at }) as unknown as Rng;
const rate = (state: GameState, composite: number) => (state.supervision.ratings[RATING_SLOTS - 1] = composite);
const categorized = (state: GameState, category: NonNullable<PlayerBank['capital']>['category']) => {
  state.bank.capital = { ...(state.bank.capital as NonNullable<PlayerBank['capital']>), category, wellCapitalized: category === 'wellCapitalized' };
};
const refusedBy = (state: GameState, patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(state, patch).issues.map((issue) => `${issue.control}:${issue.code}`);

describe('the odds of an application', () => {
  it('are a logistic sum of the kind’s own and what the regulator reads, worked by hand', () => {
    const game = played(1);
    // A new bank, well capitalized and not yet rated or evaluated: the kind's own odds.
    expect(applicationOdds(catalog, game, 'branch').odds).toBeCloseTo(sigmoid(kinds.branch.logit), 12);
    expect(applicationOdds(catalog, game, 'guaranteedLending').odds).toBeCloseTo(sigmoid(kinds.guaranteedLending.logit), 12);
    // Rated 3, under a memorandum of understanding, and needing to improve under the Community Reinvestment Act: a branch reads all three; guaranteed lending not the last.
    rate(game, 3);
    game.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
    game.cra.ratings[0] = CRA_RATINGS.indexOf('needsToImprove') + 1;
    const branch = applicationOdds(catalog, game, 'branch');
    expect(branch.parts).toEqual({ kind: kinds.branch.logit, composite: odds.composite[2], category: 0, cra: odds.cra.needsToImprove, informal: odds.informal.logit, plan: 0 });
    expect(branch.odds).toBeCloseTo(sigmoid(4 - 2 - 3 - 1.5), 12);
    expect(applicationOdds(catalog, game, 'guaranteedLending').odds).toBeCloseTo(sigmoid(3.5 - 2 - 1.5), 12);
    // An amended plan that asks for half again as much growth.
    // An amended plan that asks for half again as much growth, from a bank keeping its capital and before its first quarter is reported.
    const asked = applicationOdds(catalog, game, 'planAmendment', { assets: 1.5, wholesale: 0, loans: [], partners: false });
    expect(asked.parts.plan).toBeCloseTo(odds.plan.growthAsked * 0.5, 12);
    expect(asked.odds).toBeCloseTo(sigmoid(kinds.planAmendment.logit - 2 - 1.5 + odds.plan.growthAsked * 0.5), 12);
  });

  it('are nothing where a gate of the law bars the application', () => {
    const game = played(1);
    // A charter conversion is not entertained from a bank rated 4.
    rate(game, 4);
    expect(applicationOdds(catalog, game, 'charter')).toMatchObject({ odds: 0, barred: 'composite' });
    expect(applicationOdds(catalog, game, 'branch').odds).toBeCloseTo(sigmoid(4 - 5), 12);
    rate(game, 0);
    // A waiver is only for a bank adequately capitalized: a well-capitalized one needs none.
    expect(applicationOdds(catalog, game, 'brokeredWaiver')).toMatchObject({ odds: 0, barred: 'capital' });
    categorized(game, 'adequatelyCapitalized');
    expect(applicationOdds(catalog, game, 'brokeredWaiver').odds).toBeCloseTo(sigmoid(kinds.brokeredWaiver.logit + odds.category.adequatelyCapitalized), 12);
    // Undercapitalized: prompt corrective action bars new offices, kinds of lending, approvals and charters, and the Home Loan Bank admits no such bank.
    categorized(game, 'undercapitalized');
    for (const kind of ['branch', 'guaranteedLending', 'planAmendment', 'charter'] as const) expect(applicationOdds(catalog, game, kind).barred).toBe('restricted');
    expect(applicationOdds(catalog, game, 'homeLoanBank').barred).toBe('capital');
  });
});

describe('deciding an application', () => {
  it('is a draw in the game, and as the odds make likely in a forecast; a memorandum adds a month, and preparing it costs once', () => {
    const game = played(2);
    const changes: ChangeEntry[] = [];
    const month = game.meta.monthIndex;
    const filed = fileApplication(catalog, game, 'charter', 'national', month, changes);
    expect(filed.decides).toBe(month + kinds.charter.months);
    expect(changes).toEqual([{ month, area: 'corporate', mode: 'manual', kind: 'action', control: 'application.applied.charter', to: kinds.charter.months, unit: 'months' }]);
    expect(applicationCosts(catalog, game, month)).toEqual({ annual: {}, oneTime: { [applicationsConfig.line]: kinds.charter.cost } });
    expect(applicationCosts(catalog, game, month + 1)).toBeUndefined();
    // Nothing is decided before its month.
    expect(decideApplications(catalog, game, month + kinds.charter.months - 1, drawing(0), changes)).toEqual([]);
    // A draw above the odds refuses it, and the charter stays.
    const chance = applicationOdds(catalog, game, 'charter').odds;
    const refused = decideApplications(catalog, game, filed.decides, drawing(chance + 0.001), changes);
    expect(refused).toMatchObject([{ granted: false }]);
    expect(refused[0]?.odds).toBeCloseTo(chance, 12);
    expect(game.setup.charter).toBe('stateNonmember');
    expect(game.applications).toMatchObject({ pending: [], decided: [{ kind: KIND_AT.charter, target: 'national', granted: 0 }] });
    // Under a memorandum the next is a month slower; without a draw, a likely one is granted and an unlikely one refused.
    game.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('informal');
    const slower = fileApplication(catalog, game, 'branch', '0', filed.decides, changes);
    expect(slower.decides - filed.decides).toBe(kinds.branch.months + odds.informal.months);
    expect(decideApplications(catalog, game, slower.decides, null, changes)).toMatchObject([{ granted: true }]);
    rate(game, 4);
    const unlikely = fileApplication(catalog, game, 'branch', '0', slower.decides, changes);
    expect(applicationOdds(catalog, game, 'branch').odds).toBeLessThan(odds.likely);
    expect(decideApplications(catalog, game, unlikely.decides, null, changes)).toMatchObject([{ granted: false }]);
  });

  it('has a bank refused wait before applying again, and comes with the charter where membership is asked for before the bank opens', () => {
    const game = played(1);
    expect(engine.submitDecisions(game, { approvals: ['usdaLender'] }).ok).toBe(true);
    engine.advanceMonth(game);
    const [pending] = game.applications.pending;
    if (!pending) throw new Error('nothing was filed');
    decideApplications(catalog, game, pending.decides, drawing(0.999_999), []);
    expect(game.programs.approvals.status[bankConfig.programs.approvals.findIndex((approval) => approval.id === 'usdaLender')]).toBe(0);
    expect(refusedBy(game, { approvals: ['usdaLender'] })).toEqual(['approvals.usdaLender:notAllowed']);
    // Membership of the Home Loan Bank asked for before the bank's first month: a member as it opens.
    const opening = engine.newGame(setup);
    expect(engine.submitDecisions(opening, { homeLoanBank: true }).ok).toBe(true);
    const first = engine.advanceMonth(opening);
    expect(opening.bank.borrowings.member).toBe(true);
    // The first month has no change list of settings: what was set before it was never decided otherwise.
    expect(first.changes.filter((change) => /homeloanbank/i.test(change.control)).map((change) => change.control)).toEqual(['application.applied.homeLoanBank', 'application.granted.homeLoanBank', 'funding.joinedHomeLoanBank']);
  });
});

describe('what is withdrawn', () => {
  it('takes an approval to lend under a guarantee from a bank undercapitalized or under a consent order, and its loans off the shelf', () => {
    const game = played(1);
    const sba = bankConfig.programs.approvals.findIndex((approval) => approval.id === 'sbaLender');
    const product = catalog.loans.findIndex((loan) => loan.id === 'sba_7a');
    game.programs.approvals.status[sba] = 2;
    game.settings.loanOffered[product] = true;
    const changes: ChangeEntry[] = [];
    expect(reviewApplications(catalog, game, 1, changes)).toEqual({ approvals: [], waiver: false });
    game.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
    expect(reviewApplications(catalog, game, 1, changes)).toEqual({ approvals: ['sbaLender'], waiver: false });
    expect(game.programs.approvals.status[sba]).toBe(0);
    expect(game.settings.loanOffered[product]).toBe(false);
    expect(changes).toEqual([{ month: 1, area: 'loanPricing', mode: 'manual', kind: 'action', control: 'approval.lost.sbaLender', to: false, unit: 'flag' }]);
  });

  it('holds a waiver to take brokered deposits while the bank is adequately capitalized, for two years at most', () => {
    const game = played(1);
    expect(refusedBy(game, { filings: { brokeredWaiver: true } })).toEqual(['filings.brokeredWaiver:notAllowed']);
    categorized(game, 'undercapitalized');
    expect(refusedBy(game, { filings: { brokeredWaiver: true } })).toEqual(['filings.brokeredWaiver:undercapitalized']);
    categorized(game, 'adequatelyCapitalized');
    expect(engine.submitDecisions(game, { filings: { brokeredWaiver: true } }).ok).toBe(true);
    expect(engine.applications(game).waiver.standing).toBe('open');
    const month = game.meta.monthIndex;
    const waiver = fileApplication(catalog, game, 'brokeredWaiver', '', month, []);
    decideApplications(catalog, game, waiver.decides, drawing(0), []);
    expect(game.applications.waiverUntil).toBe(waiver.decides + applicationsConfig.waiverMonths);
    expect(waiverHeld(game, waiver.decides)).toBe(true);
    expect(reviewApplications(catalog, game, waiver.decides, [])).toEqual({ approvals: [], waiver: false });
    // Its term ends it; so does a fall to undercapitalized, which is told; a bank well capitalized again needs it no longer, and is not told.
    expect(reviewApplications(catalog, game, game.applications.waiverUntil - 1, [])).toEqual({ approvals: [], waiver: true });
    game.applications.waiverUntil = 30;
    categorized(game, 'wellCapitalized');
    expect(reviewApplications(catalog, game, 2, [])).toEqual({ approvals: [], waiver: false });
    expect(game.applications.waiverUntil).toBe(-1);
  });
});

describe('an amended de novo plan', () => {
  it('may be asked for in the de novo period, and once the regulator does not object the plan allows more growth, wholesale funding and kinds of lending', () => {
    const fresh = engine.newGame(setup);
    // Before the first month what the bank decides joins the plan: there is nothing to amend.
    expect(refusedBy(fresh, { filings: { planAmendment: { assets: 1.5 } } })).toEqual(['filings.planAmendment:notAllowed']);
    const game = played(1);
    expect(refusedBy(game, { filings: { planAmendment: { assets: 3 } } })).toEqual(['filings.planAmendment.assets:outOfRange']);
    expect(refusedBy(game, { filings: { planAmendment: { loans: ['bitcoin'] } } })).toEqual(['filings.planAmendment.loans.bitcoin:unknown']);
    expect(refusedBy(game, { filings: { planAmendment: {} } })).toEqual(['filings.planAmendment:notAllowed']);
    const plan = game.plan;
    if (!plan) throw new Error('no plan');
    const last = plan.endsAt.length - 1;
    const before = { assets: plannedAt(plan, last, 'assets'), wholesale: plannedAt(plan, last, 'wholesale'), first: plannedAt(plan, 0, 'assets') };
    expect(engine.submitDecisions(game, { filings: { planAmendment: { assets: 1.5, wholesale: 0.05, partners: true } } }).ok).toBe(true);
    engine.advanceMonth(game);
    const [asked] = game.applications.pending;
    expect(asked?.plan).toEqual({ assets: 1.5, wholesale: 0.05, loans: [], partners: true });
    // A second is not filed while one is pending.
    expect(refusedBy(game, { filings: { planAmendment: { assets: 1.2 } } })).toEqual(['filings.planAmendment:notAllowed']);
    decideApplications(catalog, game, asked?.decides ?? 0, drawing(0), []);
    // The quarters still to end are amended; one already ended is not.
    expect(plannedAt(plan, last, 'assets')).toBeCloseTo(before.assets * 1.5, 0);
    expect(plannedAt(plan, last, 'wholesale')).toBeCloseTo(before.wholesale + 0.05, 12);
    expect(plannedAt(plan, 0, 'assets')).toBe(before.first);
    expect(plan.partners).toBe(1);
  });
});

describe('the charter', () => {
  it('costs a national bank the OCC’s assessments over a state’s, worked by hand', () => {
    expect(charterFees(catalog, 'national', 100_000_000)).toBeCloseTo(10_000 + 100_000_000 * 0.00035, 6);
    expect(charterFees(catalog, 'national', 500_000_000)).toBeCloseTo(10_000 + 200_000_000 * 0.00035 + 300_000_000 * 0.0002, 6);
    expect(charterFees(catalog, 'stateNonmember', 100_000_000)).toBeCloseTo(6_000 + 100_000_000 * 0.00021, 6);
    const state = played(1);
    expect(charterCosts(catalog, state, 1)).toBeUndefined();
    state.setup.charter = 'national';
    const assets = (state.summaries.at(-1)?.totalAssets ?? 0) / 100;
    const beyond = charterFees(catalog, 'national', assets) - charterFees(catalog, 'stateNonmember', assets);
    expect(charterCosts(catalog, state, 0)?.annual[chartersConfig.line]).toBeCloseTo(beyond, 6);
  });

  it('has a member of the Federal Reserve hold Reserve Bank stock, weighing nothing, with its dividend; and converts on an application, buying or redeeming the stock', () => {
    const national = played(1, { charter: 'national' });
    // Six percent of capital stock and surplus subscribed, half paid in.
    expect(reserveStockHeld(catalog, national.bank)).toBe($(30_000_000 * 0.06 * 0.5));
    expect(national.bank.capital?.items.find((item) => item.id === 'reserveBankStock')).toEqual({ id: 'reserveBankStock', exposure: $(900_000), weight: 0 });
    expect(payReserveDividend(catalog, national.bank, national.meta.monthIndex, rates)).toBe(Math.round(($(900_000) * 0.06) / 12));
    // A state nonmember bank holds none until it converts to a member's charter.
    const game = played(2);
    expect(reserveStockHeld(catalog, game.bank)).toBe(0);
    expect(refusedBy(game, { filings: { charter: 'stateNonmember' } })).toEqual(['filings.charter:notAllowed']);
    expect(refusedBy(game, { filings: { charter: 'thrift' as never } })).toEqual(['filings.charter:unknown']);
    expect(engine.submitDecisions(game, { filings: { charter: 'stateMember' } }).ok).toBe(true);
    const filed = engine.advanceMonth(game);
    expect(filed.changes.some((change) => change.control === 'application.applied.charter')).toBe(true);
    const [conversion] = game.applications.pending;
    expect(conversion).toMatchObject({ target: 'stateMember', decides: 2 + kinds.charter.months });
    expect(refusedBy(game, { filings: { charter: 'national' } })).toEqual(['filings.charter:notAllowed']);
    decideApplications(catalog, game, conversion?.decides ?? 0, drawing(0), []);
    expect(game.setup.charter).toBe('stateMember');
    engine.advanceMonth(game);
    expect(reserveStockHeld(catalog, game.bank)).toBe($(900_000));
    expect(engine.applications(game).charter).toMatchObject({ charter: 'stateMember', reserveStock: { held: 900_000, required: 900_000, dividendRate: 0.06 } });
    // Back to a nonmember's charter, the stock is redeemed at par.
    game.setup.charter = 'stateNonmember';
    engine.advanceMonth(game);
    expect(reserveStockHeld(catalog, game.bank)).toBe(0);
    // The applications are saved with the game.
    const reopened = engine.load(engine.save(game));
    expect(reopened.applications).toEqual(game.applications);
    expect(engine.hash(reopened)).toBe(engine.hash(game));
  });
});
