import { credit, debit, entriesBetween, grossLoans, impactBetween, incomeStatement, leafOf, money, periodRecord, playerExamFigures, post, readSaveHeader, totalAssets } from '@denovo/sim';
import { applicationsConfig, authority, newGameConfig, officesConfig, operationsConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { EngineApi, NewGameRequest } from '../src/engine/api';
import { buildEngine, createForecastHost, createHost as createBareHost } from '../src/engine/host';
import { boundaryBank } from './forecast-fixture';
import { splitCapital } from '../src/engine/split-capital';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { industryFixture } from '../../../packages/sim/test/industry-fixture';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';
import { marketsFixture } from '../../../packages/sim/test/markets-fixture';
import { regionalFixture } from '../../../packages/sim/test/regional-fixture';

/** A host that has been handed the starting data, as the app does once its data is read. */
const createHost = (options: { checkInvariants: boolean }) => {
  const host = createBareHost(options);
  host.setStartingData(macroFixture());
  return host;
};

/** The forecast worker's side, handed the game as the app hands it over: as a save without its counties. */
const forecasting = (host: EngineApi) => {
  const worker = createForecastHost();
  worker.setGame(host.forecastSnapshot(), 1);
  return worker;
};

const request = (over: Partial<NewGameRequest> = {}): NewGameRequest => ({
  seed: 'OAK-7',
  bankName: 'Kestrel Bank',
  homeState: 'AR',
  countyName: 'Pulaski County',
  countyDeposits: 3_000_000_000,
  charter: 'stateNonmember',
  charterNumber: 25017,
  businessModel: 'consumer',
  style: 'balanced',
  capital: 30_000_000,
  preOpeningCosts: 1_500_000,
  volatility: 'historical',
  ...over,
});

describe('splitting the capital raised', () => {
  it('puts par value in common stock and the rest in surplus', () => {
    const { shares, commonStock, surplus } = splitCapital(30_000_000);
    expect(shares).toBe(30_000_000 / newGameConfig.share.price);
    expect(commonStock).toBe(shares * newGameConfig.share.par);
    expect(commonStock + surplus).toBe(30_000_000);
  });
});

describe('engine host', () => {
  it('compares an actual twelve-month worker preview with the scenario before and after Apply', () => {
    const { engine, game } = boundaryBank(4_500_000, 0.045);
    const host = createHost({ checkInvariants: true });
    expect(host.loadGame(engine.save(game)).ok).toBe(true);
    const before = host.saveGame('x');
    const worker = createForecastHost();
    worker.setGame(host.forecastSnapshot(before.revision), before.revision);
    const request = { months: 12, scenario: 'consensus' } as const;
    expect(worker.forecast(request).failure).toBeNull();
    const patch = { depositRates: { mmda: 0 } };
    const warning = worker.previewImpact(patch).impact;
    const failure = { month: 11, reason: 'liquidity' };
    expect(warning).toMatchObject({ months: 12, closesBank: true, baseline: { failure: null }, changed: { failure } });
    expect(worker.previewImpact({ depositRates: { mmda: 0.4 } })).toMatchObject({ impact: null, businesses: null, issues: [{ control: 'depositRates.mmda', code: 'outOfRange' }] });
    expect(worker.previewImpact(patch).impact).toEqual(warning);
    expect(host.saveGame('x').stateHash).toBe(before.stateHash);
    expect(worker.forecast(request).failure).toBeNull();

    const { snapshot } = host.submitDecisions(patch);
    expect(() => host.forecastSnapshot(before.revision)).toThrow(/changed/);
    worker.setGame(host.forecastSnapshot(snapshot.revision), snapshot.revision);
    expect(worker.forecast(request).failure).toMatchObject({ month: { period: 11 }, reason: 'liquidity' });
    expect(worker.previewImpact({ depositRates: { mmda: 0.045 } }).impact).toMatchObject({ baseline: { failure }, changed: { failure: null } });
    // Even before month one, applying a patch re-approves the plan. Compare with
    // the actual applied forecast rather than assuming a repeated order has no effect.
    const again = worker.previewImpact(patch).impact;
    expect(again).toMatchObject({ baseline: { failure }, changed: { failure } });
    const income = () => worker.forecast(request).months.reduce((total, month) => total + month.netIncome, 0);
    const previous = income();
    const repeated = host.submitDecisions(patch).snapshot;
    worker.setGame(host.forecastSnapshot(repeated.revision), repeated.revision);
    expect(again?.netIncome).toBeCloseTo(income() - previous, 2);
    worker.clearGame();
    expect(() => worker.previewImpact(patch)).toThrow(/no game/);
  });

  it('retains both causes when a purchase changes a capital failure to a cash shortage', () => {
    const { engine, game } = boundaryBank(10_000_000);
    const base = engine.forecast(game, { months: 60 });
    const copy = engine.forecastState(game);
    const orders = [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: money.fromDollars(7_400_000) }] as const;
    expect(engine.submitDecisions(copy, { orders }).ok).toBe(true);
    const changed = engine.forecast(copy, { months: 60 });
    const result = impactBetween(base, changed);
    expect(result.baseline.failure).toEqual({ month: 42, reason: 'capital' });
    expect(result.changed.failure?.reason).toBe('liquidity');
    expect(result.months).toBeLessThan(43);
    expect(result.months).toBe(changed.simulatedMonths);
  });

  it('does not present carried plan limits as later quarters after a founding failure', () => {
    const host = createHost({ checkInvariants: true });
    const plan = host.businessPlan(request({ style: 'handsOn', capital: 3_000_000, countyDeposits: 50_000_000 }));
    expect(plan.approval.failure).not.toBeNull();
    expect(plan.plan.quarters).toHaveLength(Math.floor(plan.approval.simulatedMonths / 3));
    expect(plan.years).toHaveLength(Math.floor(plan.outcome.simulatedMonths / 12));
  });

  it('keeps first-month results and no empty-band zeros on the worker', () => {
    const { engine, game } = boundaryBank(2_500_000);
    const worker = createForecastHost();
    worker.setGame(engine.save(game), 1);
    const path = worker.forecast({ months: 12, scenario: 'consensus' });
    expect(path.failure).toMatchObject({ month: { period: 0 }, reason: 'liquidity' });
    expect(path.months).toHaveLength(1);
    expect(worker.fan(1)).toMatchObject({ paths: 50, survivors: [0], shareClosed: 1, figures: { equity: { p50: [null] } } });
    const rates = worker.rateRiskAhead();
    expect(rates.base.dynamic).toEqual([null, null]);
    expect(rates.outcomes?.base.failure).toEqual({ month: 0, reason: 'liquidity' });
  });

  it('starts a game and describes it for the shell', () => {
    const host = createHost({ checkInvariants: true });
    const { shell, revision } = host.newGame(request());
    expect(shell).toMatchObject({ bankName: 'Kestrel Bank', charter: 'stateNonmember', charterNumber: 25017, countyName: 'Pulaski County', homeState: 'AR', businessModel: 'consumer', status: 'active', monthsPlayed: 0 });
    expect(shell.month).toEqual({ period: 0, year: 2026, monthOfYear: 7 });
    // The first branch's fit-out is bought before opening and capitalized: cash, not equity (Phase 7 stage 7).
    expect(shell.cash).toBe(28_500_000 - officesConfig.kinds.branch.tenures.lease.fitOut);
    expect(shell.equity).toBe(28_500_000);
    expect(shell.leverageRatio).toBeNull();
    expect(shell.lastMonth).toBeNull();
    expect(revision).toBe(1);
    const home = host.home();
    expect(home.history).toEqual([]);
    expect(home.opening).toEqual({ totalAssets: 28_500_000, cash: 28_500_000 - officesConfig.kinds.branch.tenures.lease.fitOut, equity: 28_500_000, capitalRaised: 30_000_000, preOpeningCosts: 1_500_000 });
  });

  it('refuses to answer when no game is open', () => {
    const host = createHost({ checkInvariants: true });
    expect(() => host.home()).toThrow(/no game is open/);
    host.newGame(request());
    host.closeGame();
    expect(() => host.decisions()).toThrow(/no game is open/);
  });

  it('plays months and reports them in dollars', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    const { recap, snapshot } = host.advance({ target: { months: 3 }, stopOn: [] });
    expect(recap.months).toBe(3);
    expect(recap.from).toEqual({ period: 0, year: 2026, monthOfYear: 7 });
    expect(recap.to).toEqual({ period: 2, year: 2026, monthOfYear: 9 });
    expect(snapshot.shell.month).toEqual({ period: 3, year: 2026, monthOfYear: 10 });
    expect(snapshot.revision).toBe(2);
    const home = host.home();
    expect(home.history).toHaveLength(3);
    expect(recap.netIncome).toBeCloseTo(home.history.reduce((sum, p) => sum + p.netIncome, 0), 6);
    expect(snapshot.shell.lastMonth?.netIncome).toBe(home.history[2]?.netIncome);
    expect(snapshot.shell.leverageRatio).toBeGreaterThan(0.08);
    // A new bank loses money while it builds its book.
    expect(home.netIncomeYearToDate).toBeLessThan(0);
    expect(home.capital.deNovoMonthsLeft).toBe(33);
  });

  it('lays out statements that add up', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 7 }, stopOn: [] });
    const sheet = host.statement('balanceSheet', 'month', 6);
    expect(sheet.columns).toHaveLength(6);
    expect(sheet.columns[5]?.to).toEqual({ period: 6, year: 2027, monthOfYear: 1 });
    const row = (view: typeof sheet, key: string) => view.rows.find((r) => r.key === key)?.amounts ?? [];
    expect(row(sheet, 'total-1')).toEqual(row(sheet, 'total-liabilities-equity'));
    // Sub-accounts add up to their group, and groups to the total.
    const loans = sheet.rows.filter((r) => r.kind === 'line' && r.code?.startsWith('14'));
    const group = sheet.rows.find((r) => r.code === '14');
    expect(loans.reduce((sum, r) => sum + (r.amounts[5] ?? 0), 0)).toBeCloseTo(group?.amounts[5] ?? Number.NaN, 2);

    const all = host.statement('balanceSheet', 'month', 99);
    expect(all.columns[0]?.opening).toBe(true);
    expect(all.columns).toHaveLength(8);

    const quarters = host.statement('incomeStatement', 'quarter', 8);
    expect(quarters.columns.map((c) => [c.from.period, c.to.period, c.partial])).toEqual([
      [-1, -1, false],
      [0, 2, false],
      [3, 5, false],
      [6, 6, true],
    ]);
    const months = host.statement('incomeStatement', 'month', 99);
    const net = (view: typeof months) => row(view, 'net-income').reduce((sum, v) => sum + v, 0);
    expect(net(quarters)).toBeCloseTo(net(months), 2);
    const years = host.statement('incomeStatement', 'year', 5);
    expect(years.columns.map((c) => [c.from.period, c.to.period, c.partial])).toEqual([
      [-1, -1, false],
      [0, 5, false],
      [6, 6, true],
    ]);
    expect(net(years)).toBeCloseTo(net(months), 2);
  });

  it('lists the entries behind a statement figure', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 2 }, stopOn: [] });
    const statement = host.statement('incomeStatement', 'month', 1);
    const line = statement.rows.find((r) => r.drillable && !r.empty);
    expect(line?.code).toBeTruthy();
    const postings = host.postings(line?.code as string, 1, 1);
    expect(postings.monthsNotKept).toBe(0);
    expect(postings.postings.length).toBeGreaterThan(0);
    expect(postings.postings.reduce((sum, p) => sum + p.amount, 0)).toBeCloseTo(line?.amounts[0] ?? Number.NaN, 2);
    expect(() => host.postings('0000', 0, 1)).toThrow(/no account/);
  });

  it('shows the credit quality of the loans the bank has made', () => {
    const host = createHost({ checkInvariants: true });
    expect(() => host.creditQuality()).toThrow(/no game is open/);
    host.newGame(request());
    expect(host.creditQuality().products).toEqual([]);
    host.advance({ target: { months: 6 }, stopOn: [] });
    const view = host.creditQuality();
    // Without the county markets, only the products the stand-in for them knows draw borrowers.
    expect(view.products.map((p) => p.id)).toEqual(['auto_direct', 'res_1st_fixed30']);
    expect(view.products.reduce((sum, p) => sum + p.balance, 0)).toBeCloseTo(view.loans, 6);
    expect(view.expectedRate).toBeGreaterThan(0);
    expect(view.allowance.end).toBeGreaterThan(0);
    // Loans are behind by now, the allowance rolls forward, and each kind of loan is followed by the quarter it was made in.
    expect(view.days30).toBeGreaterThan(0);
    expect(view.allowance.begin + view.allowance.provision - view.allowance.chargedOff + view.allowance.recovered).toBeCloseTo(view.allowance.end, 2);
    const vintages = host.vintages();
    expect(vintages.products.map((p) => p.id)).toEqual(['auto_direct', 'res_1st_fixed30']);
    expect(vintages.products[0]?.vintages.map((v) => [v.year, v.quarter])).toEqual([[2026, 4], [2026, 3]]);
    // The allowance's overlay is the player's to set, and shows in the month's changes.
    expect(host.submitDecisions({ allowance: { overlay: 0.1 } }).result.ok).toBe(true);
    expect(host.creditQuality().settings.overlay).toBe(0.1);
    // The nation's economy is in it; this game has no counties of its own.
    expect(view.drivers).toHaveLength(7);
    expect(view.local).toBe(false);
  });

  it('shows the funnel, and takes a term sheet and tier limits', () => {
    const host = createHost({ checkInvariants: true });
    expect(() => host.lending()).toThrow(/no game is open/);
    host.newGame(request({ style: 'handsOn' }));
    host.advance({ target: { months: 3 }, stopOn: [] });
    const view = host.lending();
    const mortgage = view.products.find((p) => p.id === 'res_1st_fixed30');
    // Dollars, tier by tier: more applied than were approved, and a home loan approved last month closes in the coming one.
    expect(mortgage?.applications.reduce((a, b) => a + b, 0)).toBeGreaterThan(mortgage?.approved.reduce((a, b) => a + b, 0) ?? 0);
    expect(mortgage?.pipeline[0]).toBeCloseTo(mortgage?.booked.reduce((a, b) => a + b, 0) ?? 0, 2);
    expect(mortgage?.returns?.lifetimeLoss).toBeGreaterThan(0);
    expect(view.capacity.map((entry) => entry.family)).toEqual(['residential', 'consumer', 'commercial', 'cre', 'ag', 'specialty']);
    expect(host.submitDecisions({ loanTerms: { res_1st_fixed30: { loanToValue: 'low' } }, loanTierLimits: { res_1st_fixed30: [1, 1, 1, 0.25, 0] } }).result.ok).toBe(true);
    const next = host.lending().products.find((p) => p.id === 'res_1st_fixed30');
    expect(next?.terms.find((term) => term.id === 'loanToValue')?.chosen).toBe('low');
    expect(next?.tierLimits).toEqual([1, 1, 1, 0.25, 0]);
    // Lower loan to value and no subprime: a loan made on them is expected to lose less.
    expect(next?.returns?.lifetimeLoss).toBeLessThan(mortgage?.returns?.lifetimeLoss ?? 0);
    const { recap } = host.advance({ target: { months: 1 }, stopOn: [] });
    expect(recap.to.monthOfYear).toBe(10);
  });

  it('shows the loans kept one by one, and takes what is decided about them', () => {
    const host = createHost({ checkInvariants: true });
    expect(() => host.materialLoans()).toThrow(/no game is open/);
    host.newGame(request({ style: 'handsOn', businessModel: 'commercial' }));
    const opening = host.materialLoans();
    expect(opening.loans).toEqual([]);
    // $30 million of capital: a loan of $150,000 is kept one by one, and $4.5 million is the most one borrower may have.
    expect(opening.threshold).toBeGreaterThan(100_000);
    expect(opening.legalLimit).toBeGreaterThan(opening.threshold);
    expect(opening.houseLimit).toBe(opening.legalLimit);
    host.advance({ target: { months: 24 }, stopOn: [] });
    const view = host.materialLoans();
    expect(view.loans.length).toBeGreaterThan(0);
    const loan = view.loans[0];
    if (!loan) throw new Error('no loan');
    expect(loan.borrower.length).toBeGreaterThan(5);
    expect(loan.balance).toBeGreaterThan(0);
    expect(host.submitDecisions({ material: { program: 'none', houseLimitShare: 0.5 }, loanActions: [{ loan: loan.id, action: 'watch' }] }).result.ok).toBe(true);
    expect(host.materialLoans().loans.find((entry) => entry.id === loan.id)?.queued).toEqual(['watch']);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const after = host.materialLoans();
    expect(after.settings).toMatchObject({ program: 'none', houseLimitShare: 0.5 });
    expect(after.houseLimit).toBeCloseTo(after.legalLimit / 2, 0);
    const watched = after.loans.find((entry) => entry.id === loan.id);
    if (watched) expect(watched.watch).toBe(true);
  });

  it('shows the policies of lending and credit, previews a change to one, and says what they did', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    // A bank opens with each policy at the department head's figures, and the areas as its style has them.
    const opening = host.decisions();
    expect(opening.modes).toMatchObject({ loanPricing: 'policy', creditAdministration: 'delegated', materialLoans: 'delegated', mortgageSales: 'policy', allowance: 'delegated' });
    expect(opening.policies.lending).toMatchObject({ appetite: 'moderate', house: { appetite: 'moderate' } });
    expect(opening.policies.lending.returnFloor).toBe(opening.policies.lending.house.returnFloor);
    expect(opening.policies.creditAdministration.stances.map((stance) => stance.id)).toEqual(['patient', 'balanced', 'aggressive']);
    expect(opening.policies.materialLoans.grades.length).toBeGreaterThan(5);
    // The department head's stance is in force for the coming month, whatever the player's own settings say.
    const balanced = opening.policies.creditAdministration.stances.find((stance) => stance.id === 'balanced');
    expect(opening.policies.creditAdministration.inForce.program).toEqual(balanced?.program);
    // A rule that holds no mortgage sells every new one: the preview shows fewer loans, and the month does it.
    const preview = forecasting(host).previewImpact({ mortgagePolicy: { holdCap: 0 } }).impact;
    expect(preview?.loans).toBeLessThan(0);
    expect(host.submitDecisions({ mortgagePolicy: { holdCap: 0 }, lendingPolicy: { appetite: 'conservative' }, modes: { allowance: 'policy' }, allowancePolicy: { rule: 'cautious' } }).result.ok).toBe(true);
    expect(host.submitDecisions({ lendingPolicy: { appetite: 'bold' } }).result.issues).toEqual([{ control: 'lendingPolicy.appetite', code: 'unknown' }]);
    host.advance({ target: { months: 4 }, stopOn: [] });
    const later = host.decisions();
    expect(later.policies.mortgageSales).toMatchObject({ holdCap: 0, selling: 'overCap', inForce: { res_1st_fixed30: 1 } });
    expect(later.policies.mortgageSales.held).toBeGreaterThan(0);
    expect(later.policies.allowance).toMatchObject({ rule: 'cautious', inForce: { adverseWeight: 0.25, severelyAdverseWeight: 0.05 } });
    // A conservative bank takes none of the weakest tier, though the player's own limit is still all of it.
    const home = later.loans.find((loan) => loan.id === 'res_1st_fixed30');
    expect(home?.tierLimitsInForce.at(-1)).toBe(0);
    expect(host.lending().products.find((product) => product.id === 'res_1st_fixed30')?.tierLimits.at(-1)).toBe(1);
    expect(host.loanSales().totals.sold).toBeGreaterThan(0);
  });

  it('shows loan sales, programs and participations, and takes what is decided about them', () => {
    const host = createHost({ checkInvariants: true });
    expect(() => host.loanSales()).toThrow(/no game is open/);
    expect(() => host.programs()).toThrow(/no game is open/);
    expect(() => host.participations()).toThrow(/no game is open/);
    host.newGame(request({ style: 'handsOn' }));
    // A consumer bank makes 30-year mortgages, which buyers take: none is made for sale until it says so.
    const opening = host.loanSales();
    expect(opening.mortgages.map((product) => [product.id, product.share])).toEqual([['res_1st_fixed30', 0]]);
    expect(opening.totals.heldForSale).toBe(0);
    expect(opening.market.margin).toBeGreaterThan(0.004);
    const programs = host.programs();
    expect(programs.approvals.map((approval) => approval.standing)).toEqual(['none', 'none', 'none', 'none']);
    expect(programs.approvalsAllowed).toBe(true);
    expect(programs.development.level).toBe('none');
    expect(host.participations().offers).toEqual([]);
    // Half its mortgages made for sale, an approval applied for, and partners looked for.
    expect(host.submitDecisions({ loanSales: { mortgageShare: { res_1st_fixed30: 0.5 } }, approvals: ['fhaVaLender'], partners: { development: 'active' } }).result.ok).toBe(true);
    expect(host.programs().approvals.find((approval) => approval.id === 'fhaVaLender')?.queued).toBe(true);
    const preview = forecasting(host).previewImpact({ loanSales: { mortgageShare: { res_1st_fixed30: 1 } } }).impact;
    expect(preview?.loans).toBeLessThan(0);
    host.advance({ target: { months: 5 }, stopOn: [] });
    const sales = host.loanSales();
    expect(sales.mortgages[0]).toMatchObject({ share: 0.5 });
    expect(sales.totals.heldForSale).toBeGreaterThan(0);
    expect(sales.totals.sold).toBeGreaterThan(0);
    expect(sales.pools.some((pool) => pool.id === 'auto_direct' && pool.sellable > 0 && pool.price > 0.9)).toBe(true);
    // Loans held for sale are on the balance sheet under their own line.
    const sheet = host.statement('balanceSheet', 'month', 1);
    expect(sheet.rows.find((row) => row.name === 'Loans held for sale')?.amounts.at(-1)).toBeCloseTo(sales.totals.heldForSale, 2);
    // The approval was decided when its four months were up, and a quarter's end has brought partners' offers.
    const after = host.programs();
    expect(after.approvals.find((approval) => approval.id === 'fhaVaLender')).toMatchObject({ standing: 'held', products: [{ id: 'res_fha_va', standing: 'available' }] });
    expect(after.offers.length).toBeGreaterThan(0);
    const offer = after.offers[0];
    if (!offer) throw new Error('no offer');
    expect(host.submitDecisions({ partnerActions: [{ kind: 'accept', offer: offer.id }], loanOffered: { res_fha_va: true } }).result.ok).toBe(true);
    expect(host.programs().offers.find((entry) => entry.id === offer.id)?.queued).toEqual({ tiers: 5, cap: 0 });
    // A part of another bank's loan, bought after a look.
    const parts = host.participations();
    expect(parts.offers.length).toBeGreaterThan(0);
    const part = parts.offers[0];
    if (!part) throw new Error('no part of a loan on offer');
    expect(part.most).toBeLessThanOrEqual(parts.houseLimit);
    expect(host.submitDecisions({ participationOrders: [{ offer: part.id, amount: Math.round(part.most * 100), diligence: 'thorough' }] }).result.ok).toBe(true);
    expect(host.participations().offers.find((entry) => entry.id === part.id)?.queued).toEqual({ amount: part.most, diligence: 'thorough' });
    const recap = host.advance({ target: { months: 1 }, stopOn: [] }).recap;
    expect(recap.months).toBe(1);
    expect(host.programs().programs.map((program) => program.name)).toEqual([offer.name]);
    const held = host.participations().bought;
    expect(held.month.diligence).toBe(18_000);
    expect(held.month.bought + held.month.declined).toBeCloseTo(part.most, 2);
    expect(host.decisions().loans.find((loan) => loan.id === 'res_fha_va')?.status).toBe('opening');
  });

  it('shows the deposits, the treasury and the bank’s liquidity in dollars, and takes what is decided about them', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 6 }, stopOn: [] });
    const deposits = host.deposits();
    expect(deposits.total).toBeGreaterThan(100_000);
    expect(deposits.segments.reduce((sum, segment) => sum + segment.balance, 0)).toBeCloseTo(deposits.total, 2);
    expect(deposits.ownTerms.relationshipBonus).toBe(0);
    const funding = host.funding();
    expect(funding.cash).toBeCloseTo(host.decisions().cash, 2);
    expect(funding.waterfall).toHaveLength(7);
    expect(host.wholesale().certificates.map((certificate) => certificate.id)).toEqual(['brokered_cd', 'listing_service_cd']);
    const securities = host.securities();
    expect(securities.totals.marketValue).toBeGreaterThan(1_000_000);
    expect(securities.lots.reduce((sum, lot) => sum + lot.par, 0)).toBeCloseTo(securities.totals.par, 2);
    expect(host.runs()).toMatchObject({ standing: 'calm', run: null, otherBanks: null });
    // One patch across the screens: a fee level, a posture, a limit of the board's, membership with an advance, and a purchase. Money goes in as cents.
    const patch = {
      feeLevels: { household: 'high' },
      depositPolicy: { posture: { savings: 'top' }, newMoneyOnly: true },
      liquidityLimits: { liquidity: 0.2 },
      homeLoanBank: true,
      advanceOrders: [{ amount: 200_000_000, termMonths: 12 }],
      orders: [{ kind: 'buy', classIndex: 1, designation: 'afs', maturityMonths: 24, amount: 50_000_000 }],
    } as const;
    expect(forecasting(host).previewImpact(patch).impact).not.toBeNull();
    expect(host.submitDecisions(patch).result.ok).toBe(true);
    expect(host.submitDecisions({ feeLevels: { household: 'ruinous' } }).result.issues).toEqual([{ control: 'feeLevels.household', code: 'unknown' }]);
    // The advance asked for is queued in dollars.
    expect(host.funding().homeLoanBank.queued).toEqual([{ amount: 2_000_000, termMonths: 12 }]);
    host.advance({ target: { months: 1 }, stopOn: [] });
    // Membership is an application, decided in its months: until then the advance asked for is refused (10 §7).
    expect(host.funding().homeLoanBank).toMatchObject({ member: false, joining: true, term: 0 });
    expect(host.funding().limits.find((limit) => limit.id === 'liquidity')?.limit).toBe(0.2);
    expect(host.deposits().fees.families.find((family) => family.id === 'household')).toMatchObject({ preset: 'high', presetInForce: 'high' });
    expect(host.decisions().policies.depositPricing).toMatchObject({ posture: { savings: 'top' }, newMoneyOnly: true });
    expect(host.securities().lots.some((lot) => lot.monthsLeft === 23)).toBe(true);
    // Decided on its odds: a sound bank is nearly always admitted, and this seed's draw is one of the few that is not; the bank no longer means to join.
    const decided = host.advance({ target: { months: applicationsConfig.kinds.homeLoanBank.months }, stopOn: [] }).recap.alerts.filter((alert) => alert.kind === 'approvalGranted' || alert.kind === 'approvalRefused');
    expect(decided.map((alert) => [alert.kind, alert.policy])).toEqual([['approvalRefused', 'homeLoanBank']]);
    expect(host.funding().homeLoanBank).toMatchObject({ member: false, joining: false });
  });

  it('measures interest-rate risk with hedges not yet ordered, says what the rule would do, and has the forecast’s figures from the worker', () => {
    const host = createHost({ checkInvariants: true });
    // A bank with less capital has more deposits than equity within the year, from when the board's limits are judged.
    host.newGame(request({ capital: 15_000_000 }));
    host.advance({ target: { months: 12 }, stopOn: [] });
    const risk = host.rateRisk();
    expect(risk.judged).toBe(true);
    expect(risk.limits).toHaveLength(6);
    expect(risk.base.dynamic).toBeNull();
    // A pay-fixed swap gains when rates rise: with one on order, a rise of two points takes less off the economic value of equity.
    const order = { kind: 'open', instrument: 'payFixedSwap', notional: 500_000_000, termMonths: 36 } as const;
    const rise = (view: typeof risk) => view.limits.find((limit) => limit.id === 'economicValue.200')?.up ?? 0;
    expect(rise(host.rateRisk([order]))).toBeGreaterThan(rise(risk));
    // Nothing was ordered by asking, and an order no dealer would write is refused.
    expect(host.hedges().orders).toEqual([]);
    expect(() => host.rateRisk([{ ...order, termMonths: 5000 }])).toThrow(/no hedge orders/);
    // The rule, by policy from the start, has nothing to do inside every limit; asked to keep half of what is held at fixed rates hedged, it would write the swap, and the limits are shown with it.
    expect(host.rateRule()).toMatchObject({ judged: true, open: null, close: [], why: null, after: null });
    const standing = host.rateRule({ rateRiskPolicy: { hedgeBand: { low: 0.5, high: 1 } } });
    expect(standing).toMatchObject({ open: { instrument: 'payFixedSwap', termMonths: 36 }, why: 'hedgesUnderBand', item: 'fixedAssets', limit: 0.5 });
    expect(standing?.open?.notional).toBeGreaterThanOrEqual(host.hedges().smallestNotional);
    expect(standing?.after).toHaveLength(6);
    expect(rise({ ...risk, limits: standing?.after ?? [] })).toBeGreaterThan(rise(risk));
    // The game's own settings are as they were; by hand there is no rule, and a patch that would be refused has no answer.
    expect(host.decisions().policies.rateRisk.rule.hedgeBand.low).toBe(0);
    expect(host.rateRule({ modes: { rateRisk: 'manual' } })).toBeNull();
    expect(host.rateRule({ rateRiskPolicy: { hedgeBand: { low: 0.9, high: 0.1 } } })).toBeNull();
    // Net interest income as the forecast has the bank grow comes from the forecast worker: a figure for each scenario and each span.
    const ahead = forecasting(host).rateRiskAhead();
    expect(ahead.base.dynamic).toHaveLength(ahead.horizons.length);
    expect(ahead.scenarios.every((scenario) => scenario.dynamic?.length === ahead.horizons.length)).toBe(true);
    expect(ahead.base.dynamic?.[0]).toBeGreaterThan(0);
  });

  it('takes decisions, and previews them without changing the game', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request({ style: 'handsOn' }));
    const before = host.decisions();
    expect(before.loans.filter((p) => p.offered).map((p) => p.id)).toEqual(['auto_direct', 'res_1st_fixed30', 'heloc', 'personal_installment']);
    // A household lender takes business checking too; it opens with no retirement certificates.
    expect(before.deposits.find((p) => p.id === 'dda_business')?.offered).toBe(true);
    expect(before.deposits.find((p) => p.id === 'ira_cd')?.offered).toBe(false);
    const auto = before.loans.find((p) => p.id === 'auto_direct');
    expect(auto?.quotedRateByLevel).toHaveLength(before.pricingLevels.length);
    expect(auto?.quotedRateByLevel[(auto?.pricingLevel ?? 1) - 1]).toBe(auto?.quotedRate);

    const patch = { loanPricingLevel: { auto_direct: 1, res_1st_fixed30: 1 } };
    const worker = forecasting(host);
    const { impact } = worker.previewImpact(patch);
    expect(impact?.months).toBe(12);
    expect(impact?.loans).toBeGreaterThan(0);
    expect(host.decisions()).toEqual(before);
    expect(worker.previewImpact({ loanPricingLevel: { ci_term: 1 } })).toEqual({ issues: [{ control: 'loanPricingLevel.ci_term', code: 'notAllowed' }], impact: null, businesses: null });
    expect(worker.previewImpact({}).impact).toMatchObject({ netIncome: 0, loans: 0, deposits: 0, leverageRatio: 0 });

    const refused = host.submitDecisions({ depositRates: { savings: 9 } });
    expect(refused.result.ok).toBe(false);
    expect(refused.snapshot.revision).toBe(1);
    const accepted = host.submitDecisions({ ...patch, orders: [{ kind: 'buy', classIndex: 1, designation: 'afs', maturityMonths: 24, amount: 500_000_000 }] });
    expect(accepted.result.ok).toBe(true);
    expect(accepted.snapshot.revision).toBe(2);
    const after = host.decisions();
    expect(after.loans.find((p) => p.id === 'auto_direct')?.pricingLevel).toBe(1);
    expect(after.orders).toEqual([{ classId: 'ust_note', className: 'Treasury notes', designation: 'afs', maturityMonths: 24, amount: 5_000_000 }]);
    host.advance({ target: { months: 1 }, stopOn: [] });
    expect(host.decisions().orders).toEqual([]);
  });

  it('projects a three-year business plan without starting a game, and the plan the regulator approves from it', () => {
    const host = createHost({ checkInvariants: true });
    const { years: plan, plan: approved } = host.businessPlan(request());
    expect(plan).toHaveLength(newGameConfig.planMonths / 12);
    expect(plan.map((y) => y.month)).toEqual([
      { period: 11, year: 2027, monthOfYear: 6 },
      { period: 23, year: 2028, monthOfYear: 6 },
      { period: 35, year: 2029, monthOfYear: 6 },
    ]);
    expect(plan[2]?.deposits).toBeGreaterThan(plan[0]?.deposits ?? Infinity);
    // The plan is kept by quarter over the same three years, nothing reported yet; the products it covers are the bank's own.
    expect(approved.approved).toBe(true);
    expect(approved.quarters).toHaveLength(newGameConfig.planMonths / 3);
    expect(approved.quarters.every((quarter) => quarter.actual === null)).toBe(true);
    expect(approved.quarters[approved.quarters.length - 1]?.planned.assets).toBeCloseTo(plan[2]?.totalAssets ?? 0, -5);
    expect(approved.loanProducts.length).toBeGreaterThan(0);
    expect(() => host.home()).toThrow(/no game is open/);
    // More capital leaves a higher leverage ratio.
    const richer = host.businessPlan(request({ capital: 60_000_000 })).years;
    expect(richer[2]?.leverageRatio).toBeGreaterThan(plan[2]?.leverageRatio ?? Infinity);
  });

  it('sets the three charters side by side', () => {
    const host = createHost({ checkInvariants: true });
    const charters = host.charters(30_000_000, [100_000_000, 1_000_000_000]);
    expect(charters.map((c) => c.charter)).toEqual(['national', 'stateMember', 'stateNonmember']);
    const [national, member, nonmember] = charters;
    // The OCC examines a national bank alone; the state banks' federal supervisors alternate with their states.
    expect(national).toMatchObject({ examiner: 'occ', alternatesWithState: false });
    expect(member).toMatchObject({ examiner: 'federalReserve', alternatesWithState: true });
    expect(nonmember).toMatchObject({ examiner: 'fdic', alternatesWithState: true, reserveStock: null });
    // The operating cost lines hold a state charter's assessments: a national bank pays more over them.
    expect(nonmember?.fees.every((size) => size.beyondLines === 0)).toBe(true);
    expect(national?.fees[0]?.beyondLines).toBeGreaterThan(0);
    // A member of the Federal Reserve pays in half of 6% of its capital stock and surplus.
    expect(national?.reserveStock?.held).toBeCloseTo(900_000, 6);
    expect(member?.reserveStock?.held).toBeCloseTo(900_000, 6);
  });

  it('saves and loads a game exactly', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 5 }, stopOn: [] });
    const saved = host.saveGame('2026-12-05T10:00:00.000Z');
    expect(saved).toMatchObject({ bankName: 'Kestrel Bank', monthIndex: 5, month: { period: 5, year: 2026, monthOfYear: 12 }, status: 'active' });
    const other = createHost({ checkInvariants: true });
    const loaded = other.loadGame(saved.bytes);
    expect(loaded.ok).toBe(true);
    expect(other.saveGame('2026-12-05T10:00:00.000Z').stateHash).toBe(saved.stateHash);
    expect(other.home()).toEqual(host.home());
    host.advance({ target: { months: 4 }, stopOn: [] });
    other.advance({ target: { months: 4 }, stopOn: [] });
    expect(other.saveGame('x').stateHash).toBe(host.saveGame('x').stateHash);
  });

  it('says why a file cannot be opened and keeps the open game', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    expect(host.loadGame(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toEqual({ ok: false, code: 'notASave' });
    const saved = host.saveGame('x');
    const damaged = saved.bytes.slice();
    damaged[damaged.length - 5] = (damaged[damaged.length - 5] as number) ^ 0xff;
    const outcome = host.loadGame(damaged);
    expect(outcome.ok).toBe(false);
    expect(host.home().history).toEqual([]);
  });

  it('recaps a run of months: where the bank stood before and after, and every alert with its month', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    const first = host.advance({ target: { months: 2 }, stopOn: [] }).recap;
    // Nothing had closed before the first run, so it has no starting point.
    expect(first.start).toBeNull();
    expect(first.end.totalAssets).toBe(host.home().history[1]?.totalAssets);
    const second = host.advance({ target: { months: 4 }, stopOn: [] }).recap;
    expect(second.start).toEqual(first.end);
    const history = host.home().history;
    expect(second.end).toEqual({ totalAssets: history[5]?.totalAssets, loans: history[5]?.loans, deposits: history[5]?.deposits, equity: history[5]?.equity, leverageRatio: history[5]?.leverageRatio });

    // A purchase that takes all of the bank's cash leaves the month's costs to be borrowed: the alert carries the month it was raised in.
    const strapped = createHost({ checkInvariants: true });
    strapped.newGame(request({ style: 'handsOn' }));
    strapped.submitDecisions({ orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 60, amount: 2_900_000_000 }] });
    const { recap } = strapped.advance({ target: { months: 3 }, stopOn: [] });
    const borrowed = recap.alerts.filter((a) => a.kind === 'borrowedFunds');
    expect(borrowed.length).toBeGreaterThan(0);
    expect(borrowed[0]?.when).toEqual({ period: 0, year: 2026, monthOfYear: 7 });
    expect(borrowed.every((a) => a.when.period === a.month)).toBe(true);
  });

  it('will not play on or save a game whose last month did not finish, until a save is opened', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 2 }, stopOn: [] });
    const saved = host.saveGame('x');
    expect(() => host.advance({ target: { months: 0 }, stopOn: [] })).toThrow();
    expect(() => host.saveGame('x')).toThrow(/stopped part-way/);
    expect(() => host.advance({ target: { months: 1 }, stopOn: [] })).toThrow(/stopped part-way/);
    // A half-played month is not handed to the forecast worker either.
    expect(() => host.forecastSnapshot()).toThrow(/stopped part-way/);
    // The screens can still be read, and a save puts the game right.
    expect(host.home().history).toHaveLength(2);
    expect(host.loadGame(saved.bytes).ok).toBe(true);
    expect(host.advance({ target: { months: 1 }, stopOn: [] }).recap.months).toBe(1);
  });

  it('projects the effect of a change over the months both paths last', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    const { impact } = forecasting(host).previewImpact({ depositOffsetVsMarket: 0.002 });
    expect(impact).toMatchObject({ months: 12, closesBank: false });
    expect(impact?.deposits).toBeGreaterThan(0);
  });
});

describe('the engine host and the economy screens', () => {
  const withCounties = () => {
    const host = createBareHost({ checkInvariants: true });
    host.setStartingData(macroFixture(), regionalFixture());
    host.newGame(request());
    return host;
  };

  it('answers the national screens from the economy as published', () => {
    const host = createHost({ checkInvariants: true });
    host.newGame(request());
    host.advance({ target: { months: 6 }, stopOn: [] });
    const economy = host.economy();
    expect(economy?.month).toMatchObject({ year: 2026, monthOfYear: 12 });
    expect(economy?.indicators.map((row) => row.id)).toContain('unemploymentRate');
    expect(economy?.indicators.find((row) => row.id === 'unemploymentRate')?.lagMonths).toBe(1);
    expect(host.rates()?.curve.months).toContain(120);
    expect(host.consensus()?.rows).toHaveLength(9);
    expect(host.fed()?.meetingsPerYear).toBe(8);
    // No regional data was handed over: the county screens say so instead of failing.
    expect(host.regional()).toBeNull();
    expect(host.county(0)).toBeNull();
    expect(host.disasters()).toBeNull();
    expect(host.countyHazards(0)).toBeNull();
  });

  it('answers the county screens when the regional data is there', () => {
    const host = withCounties();
    host.advance({ target: { months: 3 }, stopOn: [] });
    const table = host.regional();
    expect(table?.count).toBe(8);
    expect(table?.unemployment).toHaveLength(8);
    const county = host.county(0);
    expect(county?.variables.map((variable) => variable.id)).toEqual(['unemployment', 'income', 'housePrices']);
    expect(county?.sectors.find((sector) => sector.id === 'energy')?.share).toBeCloseTo(0.6, 6);
    // Left out, the month is the one about to be played: October, three months after the July start.
    expect(host.disasters()?.monthOfYear).toBe(10);
    expect(host.disasters(9)?.hazards.find((hazard) => hazard.id === 'hurricane')?.countiesInSeason).toBe(3);
    expect(host.countyHazards(7)?.source).toBe('assumed');
  });

  it('hands the forecast worker the game without its counties, and the worker forecasts it', () => {
    const host = withCounties();
    host.advance({ target: { months: 4 }, stopOn: [] });
    const whole = host.saveGame('x').bytes;
    const snapshot = host.forecastSnapshot();
    expect(snapshot.byteLength).toBeLessThan(whole.byteLength);
    const worker = createForecastHost();
    expect(worker.revision()).toBeNull();
    expect(() => worker.forecast({ months: 12, scenario: 'consensus' })).toThrow(/no game/);
    worker.setGame(snapshot, 7);
    expect(worker.revision()).toBe(7);
    const base = worker.forecast({ months: 24, scenario: 'consensus' });
    expect(base.months).toHaveLength(24);
    expect(base.start?.month).toMatchObject({ year: 2026, monthOfYear: 10 });
    expect(base.economy?.policyRate).toHaveLength(24);
    const severe = worker.forecast({ months: 24, scenario: 'severelyAdverse' });
    expect(severe.economy?.unemploymentRate[18]).toBeGreaterThan(base.economy?.unemploymentRate[18] ?? 1);
    const fan = worker.fan(12);
    expect(fan.months).toHaveLength(12);
    expect(fan.figures.netIncome.p10[11]).toBeLessThanOrEqual(fan.figures.netIncome.p90[11] ?? -Infinity);
    // The game itself is untouched by any of it.
    expect(host.saveGame('x').stateHash).toBe(host.saveGame('y').stateHash);
    worker.clearGame();
    expect(worker.revision()).toBeNull();
  });
});

describe('the engine host and the starting data', () => {
  it('cannot found a bank until it has the starting data, and then gives it a simulated economy', () => {
    const host = createBareHost({ checkInvariants: true });
    expect(() => host.newGame(request())).toThrow(/starting rates/);
    host.setStartingData(macroFixture());
    host.newGame(request({ volatility: 'turbulent' }));
    const before = host.decisions().deposits.find((p) => p.id === 'mmda')?.marketRate;
    host.advance({ target: { months: 12 }, stopOn: [] });
    // Market rates move with the economy.
    expect(host.decisions().deposits.find((p) => p.id === 'mmda')?.marketRate).not.toBe(before);
  });
});

describe('engine host, with the other banks and the county markets', () => {
  const data = () => [macroFixture(), undefined, industryFixture(), marketsFixture()] as const;
  const among = () => {
    const host = createBareHost({ checkInvariants: true });
    host.setStartingData(...data());
    return host;
  };
  // Larch County of the invented markets: position 1.
  const founded = request({ homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000 });

  it('founds the bank in its home county and wins its business there', () => {
    const host = among();
    host.newGame(founded);
    const opening = host.decisions();
    // Its opening rates are what the county's banks pay, not a national rule of thumb.
    const savings = opening.deposits.find((p) => p.id === 'savings');
    expect(savings?.rate).toBeGreaterThan(0);
    host.advance({ target: { months: 12 }, stopOn: [] });
    const year = host.home();
    expect(year.history.at(-1)?.deposits ?? 0).toBeGreaterThan(1_000_000);
    expect(year.history.at(-1)?.loans ?? 0).toBeGreaterThan(500_000);
    // The same request without the county markets founds a bank that takes a share of its county by rule.
    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    alone.newGame(founded);
    alone.advance({ target: { months: 12 }, stopOn: [] });
    expect(alone.home().history.at(-1)?.deposits).not.toBe(year.history.at(-1)?.deposits);
  });

  it('hands the forecast worker a game it can open and play forward, once the worker has the same data', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 6 }, stopOn: [] });
    const snapshot = host.forecastSnapshot();
    // Without the banks and markets the worker cannot place the bank, and says so by refusing the game.
    expect(() => createForecastHost().setGame(snapshot, 1)).toThrow();
    const worker = createForecastHost();
    const [macro, , industry, markets] = data();
    worker.setStartingData(macro, industry, markets);
    worker.setGame(snapshot, 1);
    const forecast = worker.forecast({ months: 12, scenario: 'consensus' });
    expect(forecast.months).toHaveLength(12);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const real = host.home().history.at(-1);
    expect((forecast.months[0]?.deposits ?? 0) / (real?.deposits ?? 1)).toBeGreaterThan(0.9);
    expect((forecast.months[0]?.deposits ?? 0) / (real?.deposits ?? 1)).toBeLessThan(1.1);
    // A decision's projected effect comes from the same copy.
    expect(worker.previewImpact({ depositOffsetVsMarket: 0.005 }).impact).not.toBeNull();
    // The snapshot leaves the banks behind: it is a small file.
    expect(snapshot.byteLength).toBeLessThan(host.saveGame('x').bytes.byteLength);
  });

  it('saves and loads the game with its banks and markets exactly', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 3 }, stopOn: [] });
    const saved = host.saveGame('2026-12-05T10:00:00.000Z');
    const other = among();
    expect(other.loadGame(saved.bytes).ok).toBe(true);
    host.advance({ target: { months: 2 }, stopOn: [] });
    other.advance({ target: { months: 2 }, stopOn: [] });
    expect(other.saveGame('x').stateHash).toBe(host.saveGame('x').stateHash);
    // A site without the banks' data says the save does not fit, and keeps what it had open.
    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    expect(alone.loadGame(saved.bytes)).toEqual({ ok: false, code: 'incompatible' });
  });
});

describe('the bank’s offices, through the host', () => {
  const among = () => {
    const host = createBareHost({ checkInvariants: true });
    host.setStartingData(macroFixture(), undefined, industryFixture(), marketsFixture());
    return host;
  };
  const founded = request({ homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, style: 'handsOn' });
  const FIR = 0;
  const MAPLE = 2;

  it('shows where the bank is and what it may still start', () => {
    const host = among();
    host.newGame(founded);
    // Its one branch costs its space, upkeep, ATM and other running costs a year (the fixture's counties carry no price of housing: the nation's).
    const { branch } = operationsConfig.offices;
    const branchYear = branch.squareFeet * operationsConfig.space.branchRent + branch.operating + branch.atms * operationsConfig.atm + branch.other;
    expect(host.network()).toMatchObject({ counties: [{ county: 1, label: 'Larch, CA', branches: 1, loanOffices: 0 }], opening: [], queued: [], branches: 1, loanOffices: 0, states: 1, annualCost: branchYear, branchesAllowed: true, homeCounty: 1 });
    expect(host.network()?.room).toBeGreaterThan(0);
    // A game without the county markets has its one office and no screen of them.
    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    alone.newGame(founded);
    expect(alone.network()).toBeNull();
    expect(alone.officePlan([{ county: FIR, kind: 'branch' }])).toBeNull();
  });

  it('reports both office paths closing and stops the five-year table', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 3 }, stopOn: [] });
    const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture(), industry: industryFixture(), markets: marketsFixture() } });
    const state = engine.load(host.saveGame('x').bytes);
    const loss = money.cents((state.summaries.at(-1)?.equity ?? 0) + money.fromDollars(5_000_000));
    post(engine.catalog.chart, state.bank.ledger, { period: 3, phase: 'opex', source: 'test.loss', lines: [debit('8390', loss), credit(engine.catalog.roles.cash, loss)] });
    expect(host.loadGame(engine.save(state)).ok).toBe(true);
    const failure = { reason: 'capital', month: 3 };
    const impact = { months: 1, baseline: { failure }, changed: { failure } };
    const plan = host.officePlan([{ county: FIR, kind: 'branch' }]);
    expect(plan?.impact).toMatchObject(impact);
    expect(plan?.years).toMatchObject({ baseline: { failure }, proposed: { failure }, with: [], without: [] });
    expect(host.officeActionPlan([{ office: 0, action: 'remodel' }])?.impact).toMatchObject(impact);
    expect(host.home().history).toHaveLength(3);
  });

  it('keeps a queued office as the impact baseline and compares the five-year table against none', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 3 }, stopOn: [] });
    const offices = [{ county: FIR, kind: 'branch' }] as const;
    expect(host.submitDecisions({ offices }).result.ok).toBe(true);
    const saved = host.saveGame('unchanged');
    expect(host.officePlan(offices)?.impact).toMatchObject({ months: 12, netIncome: 0 });
    const cancel = host.officePlan([]);
    expect(cancel?.impact?.netIncome).toBeGreaterThan(0);
    expect(cancel?.years?.baseline.requestedMonths).toBe(60);
    expect(cancel?.years?.with).toEqual(cancel?.years?.without);
    expect(host.saveGame('unchanged').stateHash).toBe(saved.stateHash);
    const control = among();
    expect(control.loadGame(saved.bytes).ok).toBe(true);
    for (const bank of [host, control]) bank.advance({ target: { months: 2 }, stopOn: [] });
    expect(host.saveGame('end').stateHash).toBe(control.saveGame('end').stateHash);
  });

  it('costs a list of offices, compares the bank with and without them, and leaves the game as it was', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 3 }, stopOn: [] });
    const before = host.saveGame('x').stateHash;
    const plan = host.officePlan([{ county: FIR, kind: 'branch' }, { county: MAPLE, kind: 'lpo' }], { county: MAPLE, kind: 'branch' });
    expect(host.saveGame('x').stateHash).toBe(before);
    expect(plan?.issues).toEqual([]);
    expect(plan?.quotes.map((quote) => [quote.label, quote.kind, quote.newState !== null])).toEqual([['Fir, CA', 'branch', false], ['Maple, NV', 'lpo', true]]);
    // The branch opens six months on, the loan office in two.
    expect(plan?.quotes[0]?.opensMonth).toEqual({ period: 9, year: 2027, monthOfYear: 4 });
    expect(plan?.quotes[1]?.opensMonth).toEqual({ period: 5, year: 2026, monthOfYear: 12 });
    // The office being considered comes after the list: Nevada has been entered by then.
    expect(plan?.candidate).toMatchObject({ label: 'Maple, NV', kind: 'branch', allowed: true, newState: null });
    expect(plan?.spentAtOnce).toBeCloseTo((plan?.quotes[0]?.oneTime ?? 0) + (plan?.quotes[1]?.oneTime ?? 0) + (plan?.quotes[1]?.newState?.oneTime ?? 0), 6);
    // Five years with and without: more deposits and loans with the offices, and their cost in the first year.
    expect(plan?.years?.with).toHaveLength(5);
    expect(plan?.years?.with[4]?.deposits ?? 0).toBeGreaterThan(plan?.years?.without[4]?.deposits ?? Infinity);
    expect(plan?.years?.with[4]?.loans ?? 0).toBeGreaterThan(plan?.years?.without[4]?.loans ?? Infinity);
    expect(plan?.impact?.netIncome ?? 0).toBeLessThan(0);
    // An empty list is the bank as it is.
    const none = host.officePlan([]);
    expect(none).toMatchObject({ issues: [], quotes: [], candidate: null, spentAtOnce: 0 });
    expect(none?.years?.with).toEqual(none?.years?.without);
    // A list that cannot be started says why, and is not forecast.
    const many = Array.from({ length: 13 }, () => ({ county: FIR, kind: 'lpo' as const }));
    expect(host.officePlan(many)).toMatchObject({ issues: [{ control: 'offices', code: 'outOfRange' }], years: null, impact: null });
    expect(host.officePlan([{ county: 99, kind: 'branch' }])).toMatchObject({ issues: [{ control: 'offices.0.county', code: 'outOfRange' }], quotes: [], years: null });
  });

  it('queues an office, starts it with the month, and opens it when its months are up', () => {
    const host = among();
    host.newGame(founded);
    expect(host.submitDecisions({ offices: [{ county: MAPLE, kind: 'lpo' }] }).result.ok).toBe(true);
    expect(host.network()?.queued).toEqual([{ county: MAPLE, kind: 'lpo', label: 'Maple, NV', tenure: 'lease' }]);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const underWay = host.network();
    expect(underWay?.queued).toEqual([]);
    expect(underWay?.opening).toEqual([{ id: 1, county: MAPLE, kind: 'lpo', tenure: 'lease', label: 'Maple, NV', started: 0, opens: 2, approved: 0, replaces: null, startedMonth: { period: 0, year: 2026, monthOfYear: 7 }, opensMonth: { period: 2, year: 2026, monthOfYear: 9 } }]);
    // The county is the bank's from the day it decides, with no office in it yet.
    expect(underWay?.counties.map((entry) => [entry.label, entry.branches, entry.loanOffices])).toEqual([['Larch, CA', 1, 0], ['Maple, NV', 0, 0]]);
    host.advance({ target: { months: 2 }, stopOn: [] });
    const open = host.network();
    expect(open).toMatchObject({ opening: [], loanOffices: 1, states: 2 });
    expect(open?.annualCost ?? 0).toBeGreaterThan(0);
    host.advance({ target: { months: 3 }, stopOn: [] });
    expect(host.network()?.counties.find((entry) => entry.label === 'Maple, NV')?.loans ?? 0).toBeGreaterThan(0);
  });
});

describe('the markets and the other banks, through the host', () => {
  const among = () => {
    const host = createBareHost({ checkInvariants: true });
    host.setStartingData(macroFixture(), undefined, industryFixture(), marketsFixture());
    return host;
  };
  const founded = request({ bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000 });

  it('lists every county, with the bank’s place in its own', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 6 }, stopOn: [] });
    const rows = host.markets() ?? [];
    expect(rows.map((row) => row.county)).toEqual([0, 1, 2]);
    expect(rows.map((row) => row.player !== null)).toEqual([false, true, false]);
    const home = rows[1]?.player;
    expect(home?.branches).toBe(1);
    expect(home?.deposits ?? 0).toBeGreaterThan(0);
    expect(home?.depositShare ?? 0).toBeCloseTo((home?.deposits ?? 0) / (rows[1]?.deposits ?? 1), 12);
    // The same county in detail: the bank is one of its holders, by name, and the shares add up.
    const larch = host.marketCounty(1);
    expect(larch?.deposits).toBeCloseTo(rows[1]?.deposits ?? 0, 2);
    const own = larch?.holders.find((holder) => holder.kind === 'player');
    expect(own).toMatchObject({ name: 'Sycamore Bank', offices: 1, deposits: home?.deposits });
    expect(larch?.holders.reduce((total, holder) => total + holder.share, 0)).toBeCloseTo(1, 9);
    expect(larch?.holders.filter((holder) => holder.kind === 'bank').map((holder) => holder.name)).toEqual(expect.arrayContaining(['Alder Bank']));
    expect(larch?.holders.filter((holder) => holder.kind === 'channel').map((holder) => holder.name)).toEqual(expect.arrayContaining(['digital']));
    expect(larch?.segments.reduce((total, segment) => total + segment.deposits, 0)).toBeCloseTo(larch?.deposits ?? 0, 0);
    // Its loan markets, largest first, with every lender's share adding to one.
    expect(larch?.loans.length ?? 0).toBeGreaterThan(0);
    for (const market of larch?.loans ?? []) expect(market.player + market.localBanks + market.remoteBanks + market.creditUnions + market.other).toBeCloseTo(1, 9);
    expect([...(larch?.loans ?? [])].sort((a, b) => b.stock - a.stock)).toEqual(larch?.loans);
    expect(larch?.loans.some((market) => market.player > 0)).toBe(true);
    expect(host.marketCounty(9)).toBeNull();
  });

  it('lists the other banks and sets the bank beside those of its size', () => {
    const host = among();
    host.newGame(founded);
    expect(host.peers()?.assets).toBe(host.home().opening.totalAssets);
    expect(host.peers()).toMatchObject({ months: 0, own: { netInterestMargin: null, returnOnAssets: null } });
    host.advance({ target: { months: 6 }, stopOn: [] });
    const banks = host.competitors() ?? [];
    expect(banks.map((bank) => bank.name)).toEqual(['Alder Bank', 'Birch National Bank', 'Cedar Bank', 'Dogwood Branch']);
    expect(banks[1]?.assets ?? 0).toBeGreaterThan(banks[0]?.assets ?? Infinity);
    expect(banks[0]?.netInterestMargin ?? 0).toBeGreaterThan(0.01);
    const peers = host.peers();
    expect(peers?.own).toEqual(host.kpis().own);
    expect(peers?.comparable).toEqual(host.kpis().comparable);
    expect(peers?.months).toBe(6);
    // The invented banks come in two size groups; a new bank is in the smaller.
    expect(peers?.group).toMatchObject({ group: 0, label: 'Under $1 billion' });
    expect(peers?.group.banks ?? 0).toBeGreaterThan(0);
    expect(peers?.assets).toBe(host.home().history.at(-1)?.totalAssets);
    // A new bank loses money and holds far more capital than it has lent.
    expect(peers?.own.returnOnAssets ?? 0).toBeLessThan(0);
    expect(peers?.own.equityToAssets ?? 0).toBeGreaterThan(0.3);
    expect(peers?.own.netInterestMargin ?? 0).toBeGreaterThan(0);
  });

  it('answers the Businesses screens, with the other banks and without them', () => {
    const host = among();
    expect(() => host.businesses()).toThrow('no game is open');
    host.newGame(founded);
    const opening = host.businesses();
    expect(opening).toMatchObject({ month: 0, cases: [] });
    expect(opening.profiles.map((profile) => profile.id)).toEqual(authority.profiles.map((profile) => profile.id));
    host.advance({ target: { months: 1 }, stopOn: [] });
    // One month's result by line adds up to the bank's own, in cents.
    const month = host.profitability({ dimension: 'line', span: 'month' });
    expect(month.health.reduce((sum, row) => sum + row.pretax, 0)).toBe(month.totals.pretax);
    expect(month.totals.net).toBe(host.statements({ span: 'month' }).income.totals.netIncome);
    expect(host.shocks()).toMatchObject({ own: [], shut: [] });
    expect(host.industryBusinesses()).not.toBeNull();
    expect(host.loanMarket()?.month).toBe(0);
    expect(host.insurerCover(1, { retention: 0, limit: 0 })).toEqual([]);

    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    alone.newGame(founded);
    expect([alone.industryBusinesses(), alone.loanMarket()]).toEqual([null, null]);
    expect(alone.businesses().profiles).toHaveLength(authority.profiles.length);
    // What they give crosses to the page as it stands: nothing in it is a function or a live part of the game.
    expect(() => structuredClone(alone.businesses())).not.toThrow();
  });

  it('gives a company of the group its own statements, and its line’s share of the month', () => {
    const b = companyBench();
    const s = b.opening();
    const [id = 0] = b.authorize(s, lineOf('processing'));
    b.form(s, id);
    b.open(s, id);
    // The bench plays without starting data, and so does this host.
    const host = createBareHost({ checkInvariants: true });
    expect(host.loadGame(b.engine.save(s)).ok).toBe(true);
    const company = b.child(s, id);
    const own = host.entityStatements(company.id, 'month');
    expect(own.balance.totalEquity).toBe(b.engine.entityStatements(s, company.id).balance.totalEquity);
    expect(host.businesses().cases.find((one) => one.id === id)?.standing).toEqual(b.view(s, id).standing);
    expect(host.profitability({ entity: company.id, dimension: 'line', span: 'month' }).health.map((row) => row.name)).toEqual(['processing']);
    // By number: a company that is not there is an error, never another's books.
    expect(() => host.entityStatements(99)).toThrow();
  });

  it('has neither in a game without them', () => {
    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    alone.newGame(founded);
    expect([alone.markets(), alone.marketCounty(1), alone.competitors(), alone.peers()]).toEqual([null, null, null, null]);
  });
});

describe('Phase 7’s screens, through the host', () => {
  const among = () => {
    const host = createBareHost({ checkInvariants: true });
    host.setStartingData(macroFixture(), undefined, industryFixture(), marketsFixture());
    return host;
  };
  const founded = request({ bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: 1, countyDeposits: 316_000_000, style: 'handsOn' });

  it('offers the opening setup: the first branch had each way, and the team the bank opens with', () => {
    const host = among();
    const setup = host.openingSetup(founded);
    expect(setup.tenures.map((entry) => entry.tenure)).toEqual(['lease', 'buy', 'build']);
    expect(setup.tenures[2]?.leadMonths ?? 0).toBeGreaterThan(setup.tenures[0]?.leadMonths ?? Infinity);
    expect(setup.tenures[1]?.property ?? 0).toBeGreaterThan(0);
    // Two executives and lenders for what a consumer bank makes; no game is left open.
    expect(setup.team.find((entry) => entry.id === 'executive')?.people).toBe(2);
    expect(setup.lenders.length).toBeGreaterThan(0);
    expect(() => host.home()).toThrow(/no game is open/);
  });

  it('opens the bank on the first branch and the platforms chosen, and projects its plan on them', () => {
    const host = among();
    const chosen = { ...founded, firstBranch: 'buy' as const, tiers: { digital: 'premium' as const } };
    const plain = host.businessPlan(founded);
    const premium = host.businessPlan(chosen);
    expect(premium.years.at(-1)?.netIncome).not.toBe(plain.years.at(-1)?.netIncome);
    host.newGame(chosen);
    expect(host.technology().platforms.map((entry) => entry.ownTier)).toEqual(['basic', 'premium', 'basic']);
    // Chosen before opening, it is in force from the first month, with nothing converted.
    host.advance({ target: { months: 1 }, stopOn: [] });
    expect(host.technology().platforms.map((entry) => [entry.tier, entry.converting])).toEqual([
      ['basic', null],
      ['premium', null],
      ['basic', null],
    ]);
    expect(host.network()?.offices[0]).toMatchObject({ main: true, tenure: 'own' });
  });

  it('reads the bank’s people, customers, satisfaction, marketing, platforms and incidents, and its figures beside its peers', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 6 }, stopOn: [] });
    expect(host.staff().total.people).toBeGreaterThan(5);
    expect(host.customers().total.customers).toBeGreaterThan(0);
    expect(host.satisfaction().scores.map((entry) => entry.id)).toEqual(['retail', 'commercial']);
    expect(host.marketing().spentYear).toBeGreaterThan(0);
    expect(host.operations().platforms.byTier.map((fees) => fees.length)).toEqual([3, 3, 3]);
    // A better tier costs more a year at the same volumes.
    const core = host.operations().platforms.byTier[0] ?? [];
    expect(core[2] ?? 0).toBeGreaterThan(core[0] ?? Infinity);
    expect(host.incidents().expectedYear).toBeGreaterThan(0);
    const kpis = host.kpis();
    expect(kpis.months).toBe(6);
    expect(kpis.own.efficiencyRatio ?? 0).toBeGreaterThan(1);
    expect(kpis.costs.ratio ?? 0).toBeGreaterThan(0);
    expect(kpis.group?.label).toBe('Under $1 billion');
    expect(kpis.industry?.group).toBe(0);
    // The player's own marketing settings, as the screens edit them.
    expect(host.submitDecisions({ marketing: { budget: 0.003 } }).result.ok).toBe(true);
    expect(host.decisions().policies.marketing.own.budget).toBe(0.003);
    expect(host.marketing().budget).not.toBe(0.003);
  });

  it('shows each office’s economics and what doing something with it would bring, leaving the game as it was', () => {
    const host = among();
    host.newGame(founded);
    host.advance({ target: { months: 12 }, stopOn: [] });
    const network = host.network();
    const main = network?.offices[0];
    expect(main).toMatchObject({ main: true, kind: 'branch' });
    expect(main?.deposits ?? 0).toBeGreaterThan(0);
    expect(main?.actions).toContain('remodel');
    expect(network?.books.premisesNet ?? 0).toBeGreaterThan(0);
    const before = host.saveGame('x').stateHash;
    const plan = host.officeActionPlan([{ office: 0, action: 'remodel' }]);
    expect(host.saveGame('x').stateHash).toBe(before);
    expect(plan?.issues).toEqual([]);
    expect(plan?.impact?.netIncome ?? 0).toBeLessThan(0);
    // Queued, it is the player's own for the coming month.
    expect(host.submitDecisions({ officeActions: [{ office: 0, action: 'remodel' }] }).result.ok).toBe(true);
    expect(host.decisions().policies.branchNetwork.queued).toEqual([{ office: 0, action: 'remodel' }]);
    const reversal = host.officeActionPlan([], { modes: { branchNetwork: 'manual' } });
    expect(reversal?.impact?.netIncome).toBeGreaterThan(0);
    expect(reversal?.impact?.changed.requestedMonths).toBe(12);
    const alone = createBareHost({ checkInvariants: true });
    alone.setStartingData(macroFixture());
    alone.newGame(founded);
    expect(alone.officeActionPlan([{ office: 0, action: 'remodel' }])).toBeNull();
    expect(alone.kpis()).toMatchObject({ group: null, industry: null });
  });
});

describe('financial reporting against closed records', () => {
  it('reconciles OAK-7 through growth and drops the oldest month from a full year', () => {
    const host = createHost({ checkInvariants: true });
    const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
    host.newGame(request());
    let played = 0;
    for (const end of [1, 6, 12, 13, 24]) {
      host.advance({ target: { months: end - played }, stopOn: [] });
      played = end;
      const saved = host.saveGame('test');
      const game = engine.load(saved.bytes);
      const span = game.summaries.slice(-12);
      const { chart, roles } = engine.catalog;
      const { ledger } = game.bank;
      const from = end - span.length;
      const totals = incomeStatement(chart, ledger, from, end - 1).totals;
      const sum = (pick: (closing: Float64Array) => number) => span.reduce((total, s) => total + pick(periodRecord(ledger, s.month).closing), 0);
      const assets = sum(c => totalAssets(engine.catalog, c));
      const loans = sum(c => grossLoans(engine.catalog, c));
      const earning = loans + sum(c => ['1120', '1210', '1310', '1315', '1320', '1325', '1630', '1632', '1640', '1810'].reduce((total, code) => total + (c[leafOf(chart, code)] as number), 0));
      const losses = entriesBetween(ledger, from, end - 1).filter(e => ['loans.chargedOff', 'loans.forgiven', 'loans.soldInDefault', 'loans.recovered'].includes(e.source));
      const net = losses.flatMap(e => e.lines).reduce((sum, line) => sum + (line.account === leafOf(chart, roles.allowance) ? line.amount : 0), 0);
      expect(net).toBe(span.reduce((total, s) => total + s.netChargeOffs, 0));
      const kpis = host.kpis();
      expect(kpis.months).toBe(span.length);
      expect(kpis.detail?.losses).toEqual({ chargedOff: net / 100, recovered: 0, net: net / 100 });
      expect(kpis.detail?.averageLoans).toBe(loans / span.length / 100);
      expect(kpis.own.chargeOffRate).toBeCloseTo(12 * net / loans, 12);
      expect(kpis.comparable.chargeOffRate).toBeCloseTo(12 * net / span.length / grossLoans(engine.catalog, ledger.balances), 12);
      expect(kpis.own.netInterestMargin).toBeCloseTo(12 * totals.netInterestIncome / earning, 12);
      expect(kpis.own.returnOnAssets).toBeCloseTo(12 * totals.netIncome / assets, 12);
      expect(kpis.costs.ratio).toBeCloseTo(12 * totals.noninterestExpense / assets, 12);
      expect(kpis.own.efficiencyRatio).toBeCloseTo(totals.noninterestExpense / (totals.netInterestIncome + totals.noninterestIncome), 12);
      const exam = playerExamFigures(engine.catalog, game, end);
      expect(exam?.returnOnAssets).toBe(kpis.own.returnOnAssets);
      const products = host.creditQuality().products;
      const expected = engine.catalog.loans.reduce((sum, product) => {
        const held = products.find(row => row.id === product.id)?.balance ?? 0;
        return sum + held * 100 * product.credit.ttcNco;
      }, 0);
      expect(exam?.chargeOffs).toBeCloseTo(12 * net / span.length / expected, 10);
      expect(host.saveGame('test').stateHash).toBe(saved.stateHash);
    }
  });

  it.each([-1, 1])('keeps a signed securities realization (%i) out of efficiency', sign => {
    const host = createHost({ checkInvariants: true });
    const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
    host.newGame(request());
    const state = engine.load(host.saveGame('test').bytes);
    const amount = money.fromDollars(20_000);
    const [dr, cr] = sign > 0 ? [engine.catalog.roles.cash, '7510'] : ['7520', engine.catalog.roles.cash];
    post(engine.catalog.chart, state.bank.ledger, { period: 0, phase: 'funding', source: 'test.sale', lines: [debit(dr, amount), credit(cr, amount)] });
    expect(host.loadGame(engine.save(state)).ok).toBe(true);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const s = host.home().history[0];
    if (!s) throw new Error('missing first close');
    const ratio = s.noninterestExpense / (s.pretaxIncome + s.provision + s.noninterestExpense - sign * 20_000);
    const closed = engine.load(host.saveGame('closed').bytes);
    const examiner = playerExamFigures(engine.catalog, closed, engine.catalog.config.exams.cycle.deNovoMonths);
    expect(examiner?.efficiency).toBeCloseTo(s.noninterestExpense / (s.pretaxIncome + s.provision + s.noninterestExpense), 10);
    expect.soft(s.efficiencyRatio).toBeCloseTo(ratio, 10);
    expect(host.kpis().own.efficiencyRatio).toBeCloseTo(ratio, 10);
  });

  it('reports a recovery when the product has no remaining balance and the month has no new losses', () => {
    const host = createHost({ checkInvariants: true });
    const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
    host.newGame(request());
    expect.soft(host.creditQuality().chargeOffRate).toBeNull();
    const game = engine.load(host.saveGame('x').bytes);
    game.bank.loans.recoveries[engine.catalog.credit.config.recoveries.toMonth] = 12345;
    expect(host.loadGame(engine.save(game)).ok).toBe(true);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const view = host.creditQuality();
    expect(view).toMatchObject({ chargedOff: 0, recovered: 123.45 });
    expect(host.kpis().detail?.losses).toEqual({ chargedOff: 0, recovered: 123.45, net: -123.45 });
    expect(host.home().credit).toMatchObject({ chargeOffsLastMonth: 0, recovered: 123.45, netChargeOffs: -123.45 });
    expect(view.chargeOffRate).toBe(host.kpis().own.chargeOffRate);
    expect.soft(view.products.reduce((sum, p) => sum + p.recovered, 0)).toBe(123.45);
    expect.soft(host.kpis().own.chargeOffRate).toBeCloseTo(-123.45 * 12 / view.loans, 12);
  });

  it('distinguishes exempt interest from book NII and separates the income drivers of a preview', () => {
    const host = createHost({ checkInvariants: true });
    const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
    host.newGame(request());
    const game = engine.load(host.saveGame('x').bytes);
    const base = engine.forecast(game, { months: 1 });
    const add = (account: string, dollars: number) => {
      const amount = money.fromDollars(dollars);
      post(engine.catalog.chart, game.bank.ledger, { period: 0, phase: 'accrual', source: 'test.income', lines: [debit(engine.catalog.roles.cash, amount), credit(account, amount)] });
    };
    add('7110', 20000);
    add('7510', 10000);
    add('4224', 5000);
    const changed = engine.forecast(game, { months: 1 });
    const impact = impactBetween(base, changed);
    expect.soft(impact).toMatchObject({ noninterestIncome: 20000, securitiesGains: 10000, driver: 'noninterestIncome' });
    expect(host.loadGame(engine.save(game)).ok).toBe(true);
    host.advance({ target: { months: 1 }, stopOn: [] });
    const s = host.home().history[0];
    if (!s) throw new Error('missing first close');
    const { federalRate } = engine.catalog.config.tax;
    const adjustment = 5000 * federalRate / (1 - federalRate);
    const kpis = host.kpis();
    expect(kpis.detail?.adjustment).toBeCloseTo(adjustment, 10);
    expect(kpis.own.netInterestMargin).toBeCloseTo(12 * (s.netInterestIncome + adjustment) / (s.loans + s.cash + s.securities), 12);
    expect(kpis.comparable.netInterestMargin).toBeCloseTo(12 * s.netInterestIncome / (s.loans + s.cash + s.securities), 12);
    expect(kpis.own.efficiencyRatio).toBeCloseTo(s.noninterestExpense / (s.netInterestIncome + adjustment + (kpis.detail?.noninterestIncome ?? 0)), 12);
    expect(impact.netInterestIncome - impact.provision + impact.noninterestIncome + impact.securitiesGains - impact.noninterestExpense - impact.incomeTax).toBeCloseTo(impact.netIncome, 8);
  });
});

it('captures one exact revision before asynchronous compression and recovers its original bytes', async () => {
  const host = createHost({ checkInvariants: true });
  host.newGame(request());
  const original = host.saveGame('then');
  const writing = host.checkpoint('then');
  host.advance({ target: { months: 1 }, stopOn: [] });
  const earlier = await writing;
  expect(earlier.revision).toBe(original.revision);
  // The browser's compressor and fflate make other bytes of the same game: what they hold is compared, header and all.
  expect(earlier.stateHash).toBe(original.stateHash);
  expect(readSaveHeader(earlier.bytes)).toEqual(readSaveHeader(original.bytes));
  const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
  expect(engine.hash(engine.load(earlier.bytes))).toBe(original.stateHash);
  expect(host.saveGame('now').revision).toBeGreaterThan(earlier.revision);
});

it('keeps a long ledger intact and hands over only calculation history', () => {
  const host = createHost({ checkInvariants: true });
  host.newGame(request());
  host.advance({ target: { months: 72 }, stopOn: [] });
  const file = host.saveGame('archive');
  const live = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
  const state = live.load(file.bytes);
  expect(state.bank.ledger.periods).toHaveLength(73);
  const packet = host.forecastSnapshot();
  expect(host.loadGame(packet)).toEqual({ ok: false, code: 'incompatible' });
  const copy = live.loadForecast(packet);
  expect(copy.bank.ledger.periods.filter(Boolean)).toHaveLength(37);
  expect(copy.bank.ledger.journal).toHaveLength(0);
  expect(live.forecast(copy, { months: 24 })).toEqual(live.forecast(state, { months: 24 }));
  expect(host.saveGame('after').stateHash).toBe(file.stateHash);
});

it('restores committed filings and group closes and continues from the exact worker revision', async () => {
  const host = createHost({ checkInvariants: true });
  const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
  host.newGame(request({ seed: 'APPLICATIONS-1' }));
  expect(host.submitDecisions({ filings: { bhc: true } }).result.ok).toBe(true);
  for (const months of [0, 2, 36]) {
    if (months) host.advance({ target: { months }, stopOn: [] });
    const pending = host.checkpoint('group');
    host.advance({ target: { months: 1 }, stopOn: [] });
    const next = host.saveGame('next');
    const committed = await pending;
    const restored = engine.load(committed.bytes);
    if (months === 36) {
      expect(restored.organization.parent).toBeTruthy();
      expect(restored.organization.parent?.review).toMatchObject({order:true,escalation:true,capacity:0});
      expect(engine.statements(restored,{scope:'consolidated'}).supervision).toEqual(restored.organization.parent?.review);
      expect(engine.statements(restored, {scope: 'parent'}).cashFlow.closing).toBe(0);
    }
    expect(host.loadGame(committed.bytes).ok).toBe(true);
    host.advance({ target: { months: 1 }, stopOn: [] });
    expect(host.saveGame('repeated').stateHash).toBe(next.stateHash);
  }
});

it('checkpoints board refusals and December decisions independently of later quarters', async () => {
  const host = createHost({ checkInvariants: true });
  const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
  host.newGame(request());
  host.advance({ target: { months: 5 }, stopOn: [] });
  const before = host.saveGame('before');
  const counter = host.submitDecisions({ creditLimit: 0.09 });
  expect(counter.result.ok).toBe(false);
  expect(counter.snapshot.revision).toBeGreaterThan(before.revision);
  const vote = host.checkpoint('counter');
  expect(host.submitDecisions({ creditLimit: 0.03, budget: { growth: 0.08, roa: 0.01, expenseRatio: 0.04 } }).result.ok).toBe(true);
  const proposal = host.checkpoint('proposal');
  host.advance({ target: { months: 4 }, stopOn: [] });
  const next = host.saveGame('next');
  const recorded = engine.load((await vote).bytes);
  expect(recorded.governance.minutes.at(-1)?.decision).toBe('counter');
  expect(recorded.governance.proposal).toBeNull();
  expect(host.loadGame((await proposal).bytes).ok).toBe(true);
  host.advance({ target: { months: 4 }, stopOn: [] });
  expect(host.saveGame('continued').stateHash).toBe(next.stateHash);
  expect(engine.load(next.bytes).governance.plans.at(-1)?.proposed).toBe(true);
});

it('keeps the exact agency mandate, pending file and renewal in committed worker checkpoints',async()=>{
  const host=createHost({checkInvariants:true});
  const engine=buildEngine({checkInvariants:true,assets:{macro:macroFixture()}});
  host.newGame(request({seed:'APPLICATIONS-1'}));
  expect(host.submitDecisions({rating:{entity:1,action:'request',authorized:true}}).result.ok).toBe(true);
  for(const months of [0,2,8]){
    if(months) host.advance({target:{months},stopOn:[]});
    const pending=host.checkpoint('coverage');
    host.advance({target:{months:1},stopOn:[]});
    const after=host.saveGame('next');
    const committed=await pending;
    const old=engine.load(committed.bytes);
    if(months===2) expect(old.ratings.bank.pending?.through).toBe(2);
    if(months===8) expect(engine.load(after.bytes).ratings.bank.events.filter(e=>e.action==='fee')).toHaveLength(2);
    expect(host.loadGame(committed.bytes).ok).toBe(true);
    host.advance({target:{months:1},stopOn:[]});
    expect(host.saveGame('same').stateHash).toBe(after.stateHash);
  }
});

it('recovers an authorized placement, the funded close and a quarterly reset from committed revisions', async () => {
  const host = createHost({ checkInvariants: true });
  const engine = buildEngine({ checkInvariants: true, assets: { macro: macroFixture() } });
  host.newGame(request({ seed: 'APPLICATIONS-1' }));
  host.advance({ target: { months: 2 }, stopOn: [] });
  const instrument = { entity: 1, action: 'issue', kind: 'sub', authorized: true,
    rate: 'floating', months: 120, amount: 100_000_000 } as const;
  expect(host.submitDecisions({ instrument }).result.ok).toBe(true);
  for (const months of [2, 3, 1]) {
    const writing = host.checkpoint('placement');
    host.advance({ target: { months }, stopOn: [] });
    const next = host.saveGame('next');
    const committed = await writing;
    const { finance } = engine.load(committed.bytes).bank;
    if (months === 2) expect(finance.orders[0]?.status).toBe('pending');
    if (months === 3) expect(finance.issues[0]?.par).toBe(instrument.amount);
    if (months === 1) expect(finance.issues[0]).toMatchObject({ nextReset: 9, accrued: 0 });
    expect(host.loadGame(committed.bytes).ok).toBe(true);
    host.advance({ target: { months }, stopOn: [] });
    expect(host.saveGame('repeated').stateHash).toBe(next.stateHash);
  }
});

it('restores an authorized private order from a committed checkpoint and isolates the preview worker', async () => {
  const live = createHost({ checkInvariants: true });
  live.newGame(request());
  const turn = { target: { months: 3 }, stopOn: [] };
  live.advance(turn);
  const price = live.common().prices.find(p => p.action === 'placement')?.quote?.price;
  if (!price) throw Error('Missing placement indication');
  const common = { action: 'placement', issuer: 1, authorized: true, settle: 5, price, shares: 120000, minimum: 1 } as const;
  const prior = live.saveGame('x');
  const worker = forecasting(live);
  const preview = worker.previewCommon(common, { months: 6 });
  expect(preview.result.ok).toBe(true);
  expect(live.saveGame('x').stateHash).toBe(prior.stateHash);
  expect(live.submitDecisions({ common }).result.ok).toBe(true);
  const saved = await live.checkpoint('x');
  const recovered = createHost({ checkInvariants: true });
  expect(recovered.loadGame(saved.bytes).ok).toBe(true);
  expect(recovered.common().orders[0]?.status).toBe('pending');
  live.advance(turn);
  recovered.advance(turn);
  expect(recovered.saveGame('x').stateHash).toEqual(live.saveGame('x').stateHash);
  expect(recovered.common().orders[0]?.status).toBe('settled');
});

it('recovers a committed venue application and its conditional clearance across worker boundaries', async () => {
  const live=createHost({checkInvariants:true});
  live.newGame(request({capital:60000000}));
  const turn={target:{months:3},stopOn:[]};
  live.advance(turn);
  const common={authorized:true,issuer:1,action:'list',tier:'otc',price:0,minimum:0,shares:0,settle:5} as const;
  const before=live.saveGame('before').stateHash;
  const preview=forecasting(live).previewCommon(common,{months:4});
  expect(preview.forecast?.common?.at(-1)?.access?.listing).toBe('otc');
  expect(live.saveGame('before').stateHash).toBe(before);
  expect(live.submitDecisions({common}).result.ok).toBe(true);
  live.advance({target:{months:2},stopOn:[]});
  const recovered=createHost({checkInvariants:true});
  expect(recovered.loadGame((await live.checkpoint('approved')).bytes).ok).toBe(true);
  expect(recovered.common().orders.at(-1)?.clearance).toBe('approved');
  live.advance(turn);
  recovered.advance(turn);
  expect(recovered.common().access.at(-1)?.listing).toBe('otc');
  expect(recovered.saveGame('after').stateHash).toBe(live.saveGame('after').stateHash);
});

it('keeps a public guidance checkpoint across an annual release, record date and meeting',async()=>{
  const live=createHost({checkInvariants:true});
  live.newGame(request({capital:60000000}));
  const half={target:{months:6},stopOn:[]};
  live.advance({target:{months:3},stopOn:[]});
  const common={authorized:true,issuer:1,action:'list',tier:'otc',price:0,minimum:0,shares:0,settle:5} as const;
  expect(live.submitDecisions({common}).result.ok).toBe(true);
  live.advance({target:{months:3},stopOn:[]});
  const disclosure={action:'issue' as const,issuer:1 as const,authorized:true as const,year:2027,ranges:{eps:[-10,10] as [number,number]}};
  const before=live.saveGame('before').stateHash;
  expect(forecasting(live).previewDisclosure(disclosure,{months:6}).forecast?.trading?.[0]?.scenario).toBe(true);
  expect(live.saveGame('before').stateHash).toBe(before);
  expect(live.submitDecisions({disclosure}).result.ok).toBe(true);
  const writing=live.checkpoint('issued');
  live.advance(half);
  const recovery=createHost({checkInvariants:true});
  expect(recovery.loadGame((await writing).bytes).ok).toBe(true);
  recovery.advance(half);
  expect(recovery.trading().meetings[0]).toMatchObject({month:10,recordDate:9});
  expect(recovery.trading().releases[0]?.through).toBe(5);
  expect(live.saveGame('after').stateHash).toEqual(recovery.saveGame('after').stateHash);
});

it('recovers an authorized split across the projection and committed workers',async()=>{
 const live=createHost({checkInvariants:true});
 live.newGame(request({capital:60000000}));
 const turn={target:{months:3},stopOn:[]};
 live.advance(turn);
 expect(live.submitDecisions({common:{authorized:true,issuer:1,action:'list',tier:'otc',price:0,shares:0,minimum:0,settle:5}}).result.ok).toBe(true);
 live.advance(turn);
 const shares=Number(live.common().current?.shares);
 const common={authorized:true,issuer:1,action:'split',price:0,shares,minimum:0,settle:8} as const;
 const worker=forecasting(live);
 expect(worker.capitalPlanning(3).baseline.months).toHaveLength(3);
 expect(worker.previewCommon(common,{months:3}).comparison?.executed).toBe(true);
 expect(live.submitDecisions({common}).result.ok).toBe(true);
 const writing=live.checkpoint('split');
 live.advance(turn);
 const recovered=createHost({checkInvariants:true});
 expect(recovered.loadGame((await writing).bytes).ok).toBe(true);
 recovered.advance(turn);
 expect(recovered.common().current?.shares).toBe(shares*2);
 expect(live.saveGame('after').stateHash).toBe(recovered.saveGame('after').stateHash);
});
