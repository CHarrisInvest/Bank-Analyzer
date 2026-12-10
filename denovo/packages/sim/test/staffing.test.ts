/**
 * Staffing (13_costs_staffing_operations.md §2; appendix B §9.1): what each function's work calls
 * for, worked by hand; lenders kept by kind of loan and hired for what is ready to close; pay by
 * role, size and place; and in a game, the opening team, hiring lags, people leaving where there
 * are too many, postures, a hiring freeze, lenders held, January's raise, what lenders can close
 * and the loan officers' commission.
 */
import { bankConfig, STAFF_FUNCTIONS, STAFFED_FUNCTIONS, staffingConfig, type StaffedFunction } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  commissionOn,
  countyWageIndex,
  createEngine,
  createStaffState,
  depositAccountCount,
  januaryRaise,
  leafOf,
  lendingCapacityOf,
  marketRatesFromMacro,
  money,
  periodRecord,
  requiredLenders,
  requiredStaff,
  rolePay,
  staffStateProblem,
  type GameState,
  type MarketAssets,
  type NewGameSetup,
  type StaffVolumes,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'STAFF-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const fn = (id: StaffedFunction) => STAFFED_FUNCTIONS.indexOf(id);
const family = (id: string) => catalog.families.indexOf(id as (typeof catalog.families)[number]);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((total, value) => total + value, 0);
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1]): GameState => {
  const state = engine.newGame(setup);
  if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};

describe('what the work calls for', () => {
  /** A bank of $200 million: $60 million of home loans and $30 million of consumer loans, 10,000 deposit accounts, one branch, two mortgage officers and a consumer lender. */
  const volumes: StaffVolumes = { assets: 200_000_000, loans: Float64Array.from(catalog.families, (f) => (f === 'residential' ? 60_000_000 : f === 'consumer' ? 30_000_000 : 0)), depositAccounts: 10_000, branches: 1, loanOffices: 0, lendsIn: catalog.families.map((f) => f === 'residential' || f === 'consumer') };
  const lenders = Float64Array.from(catalog.families, (f) => (f === 'residential' ? 2 : f === 'consumer' ? 1 : 0));

  it('reads each function from the bank’s size and books, worked by hand', () => {
    const need = requiredStaff(staffingConfig, volumes, lenders);
    // Two executives, and one more for each doubling of assets past $100 million; finance half a post and 0.006 for each $1 million of assets.
    expect(need[fn('executive')]).toBeCloseTo(3, 12);
    expect(need[fn('finance')]).toBeCloseTo(0.5 + 0.006 * 200, 12);
    // Risk and compliance: 0.0005 a $1 million of risk officers; the compliance programs' people come as the work the rest of the bank adds (below).
    expect(need[fn('riskCompliance')]).toBeCloseTo(0.1, 12);
    // What the programs, the thresholds and the back office run in-house add to a function is added to its work, and support's share reads it.
    const extra = new Float64Array(need.length);
    extra[fn('riskCompliance')] = 1.5;
    const more = requiredStaff(staffingConfig, { ...volumes, extra }, lenders);
    expect(more[fn('riskCompliance')]).toBeCloseTo(1.6, 12);
    expect((more[fn('support')] as number) - (need[fn('support')] as number)).toBeCloseTo(1.5 * (staffingConfig.functions.support.ofOthers ?? 0), 12);
    // Credit administration: 0.5 + 0.006 a $1 million of home loans + 0.012 of consumer loans.
    expect(need[fn('creditAdministration')]).toBeCloseTo(0.5 + 0.36 + 0.36, 12);
    // Operations and servicing: 1 + 0.12 a thousand accounts + 0.01 and 0.03 a $1 million of home and consumer loans.
    expect(need[fn('operations')]).toBeCloseTo(1 + 1.2 + 0.6 + 0.9, 12);
    // A branch's three, and 0.25 a thousand accounts.
    expect(need[fn('branches')]).toBeCloseTo(3 + 2.5, 12);
    expect(need[fn('technology')]).toBeCloseTo(0.5 + 0.2 + 0.4, 12);
    // Support: a quarter of a post and 6% of everyone else, lenders among them.
    const others = 3 + 3 + 1.7 + 0.1 + 1.22 + 3.7 + 5.5 + 1.1;
    expect(need[fn('support')]).toBeCloseTo(0.25 + 0.06 * others, 12);
  });

  it('adds a layer of executives for each doubling of assets past $100 million', () => {
    const need = requiredStaff(staffingConfig, { ...volumes, assets: 800_000_000 }, lenders);
    expect(need[fn('executive')]).toBeCloseTo(2 + 3, 12);
    expect(requiredStaff(staffingConfig, { ...volumes, assets: 50_000_000 }, lenders)[fn('executive')]).toBe(2);
  });

  it('keeps lenders for each kind of loan the bank makes, and hires for what is ready to close', () => {
    const withOffice = { ...volumes, loanOffices: 1 };
    // $3.06 million of home loans ready to close a month: three mortgage officers at $1.2 million each and 85% busy.
    const asked = Float64Array.from(catalog.families, (f) => (f === 'residential' ? $(3_060_000) : 0));
    const need = requiredLenders(catalog, withOffice, asked, 1);
    expect(need[family('residential')]).toBeCloseTo(3, 9);
    // Nothing asked of consumer lending: those its head office, branch and loan office keep.
    expect(need[family('consumer')]).toBeCloseTo(0.5 + 0.5 + 0.5, 12);
    // None for a kind of loan it does not make.
    expect(need[family('commercial')]).toBe(0);
    // In dollars of its opening: prices 2% higher, a lender closes 2% more of today's dollars.
    expect(requiredLenders(catalog, withOffice, asked, 1.02)[family('residential')]).toBeCloseTo(3 / 1.02, 9);
  });
});

describe('pay', () => {
  it('is a role’s salary and loading, rising with the bank’s size within the bounds', () => {
    const { loading } = staffingConfig.pay;
    expect(rolePay(staffingConfig, 'teller', 1_000_000_000)).toBeCloseTo(42_000 * loading, 6);
    expect(rolePay(staffingConfig, 'teller', 100_000_000)).toBeCloseTo(42_000 * loading * Math.pow(0.1, 0.085), 6);
    // Executives rise faster with size, and a small bank's are held to the lowest bound.
    expect(rolePay(staffingConfig, 'executive', 1_000_000_000)).toBeCloseTo(350_000 * loading, 6);
    expect(rolePay(staffingConfig, 'executive', 50_000_000)).toBeCloseTo(350_000 * loading * Math.pow(0.05, 0.3), 6);
    expect(rolePay(staffingConfig, 'executive', 20_000_000)).toBeCloseTo(350_000 * loading * staffingConfig.pay.lowest, 6);
    expect(() => rolePay(staffingConfig, 'astronaut', 1)).toThrow(RangeError);
  });

  it('is set by where people work: a county’s pay per employee against the nation’s', () => {
    const wages = { payroll: Float64Array.of(200, 100, 300, 0), employment: Float64Array.of(4, 4, 2, 0) };
    const assets = { wages } as unknown as MarketAssets;
    // The nation pays 600 / 10 = 60 an employee.
    expect(countyWageIndex(staffingConfig, assets, 0)).toBeCloseTo(Math.sqrt(50 / 60), 12);
    expect(countyWageIndex(staffingConfig, assets, 1)).toBe(staffingConfig.wageIndex.lowest);
    expect(countyWageIndex(staffingConfig, assets, 2)).toBe(staffingConfig.wageIndex.highest);
    expect(countyWageIndex(staffingConfig, assets, 3)).toBe(1);
    expect(countyWageIndex(staffingConfig, null, 0)).toBe(1);
  });

  it('is raised each January, by the frozen rate where the economy is frozen', () => {
    const state = played(0);
    expect(januaryRaise(catalog, state)).toBe(staffingConfig.raises.frozen);
    // July 2026 opens the game: the first January is the game's seventh month.
    const game = played(7);
    expect(game.staff.payIndex).toBeCloseTo(1 + staffingConfig.raises.frozen, 12);
  });
});

describe('staff in a game', () => {
  it('hires the opening team whole in the first month, and pays it from the salaries line', () => {
    const state = played(1);
    const { staff } = state;
    STAFFED_FUNCTIONS.forEach((_, k) => expect(staff.headcount[k]).toBeCloseTo(staff.required[k] as number, 9));
    // Nothing was ready to close before the bank opened: each kind of loan it makes has the lenders its head office and branch keep.
    catalog.families.forEach((id, f) => expect(staff.lenders[f]).toBeCloseTo((staff.requiredLenders[f] as number) > 0 ? staffingConfig.lenders.fixed[id] + staffingConfig.lenders.perBranch[id] : 0, 9));
    const salaries = bankConfig.opex.lines.find((line) => line.id === staffingConfig.line)?.account ?? '';
    const activity = periodRecord(state.bank.ledger, 0).activity[leafOf(catalog.chart, salaries)] as number;
    expect(activity).toBe(staff.month.pay + staff.month.commission + staff.month.severance);
    expect(staff.month.pay).toBeGreaterThan(0);
    // What its lenders can close: a lender's month for each of them.
    const can = lendingCapacityOf(catalog, state);
    catalog.families.forEach((id, f) => expect(can[f]).toBeCloseTo((staff.lenders[f] as number) * staffingConfig.lenders.closesPerMonth[id] * 100, 6));
  });

  it('fills a gap at the hiring pace, and reaches a leaner posture as people leave', () => {
    const state = played(3);
    const before = Float64Array.from(state.staff.headcount);
    expect(engine.submitDecisions(state, { staffing: { postures: { branches: 'lean' } } }).ok).toBe(true);
    engine.advanceMonth(state);
    const k = fn('branches');
    const target = (state.staff.required[k] as number) * staffingConfig.postures.lean;
    // Ten points under: within the margin past which staff are cut, so a month sees 1.5% leave and none let go.
    expect(state.staff.headcount[k]).toBeCloseTo(Math.max(target, (before[k] as number) * (1 - staffingConfig.hiring.turnover)), 9);
    expect(state.staff.month.severance).toBe(0);
    for (let i = 0; i < 12; i++) engine.advanceMonth(state);
    expect(state.staff.headcount[k]).toBeLessThan((state.staff.required[k] as number) * 0.95);
    // A generous posture is hired toward at half the gap a month.
    expect(engine.submitDecisions(state, { staffing: { postures: { branches: 'generous' } } }).ok).toBe(true);
    const was = state.staff.headcount[k] as number;
    engine.advanceMonth(state);
    const wanted = (state.staff.required[k] as number) * staffingConfig.postures.generous;
    expect(state.staff.headcount[k]).toBeCloseTo(was + (wanted - was) / staffingConfig.hiring.staffMonths, 9);
  });

  it('hires no one under a freeze', () => {
    const state = played(1, { staffing: { hiringFreeze: true, postures: { finance: 'generous' } } });
    const was = state.staff.headcount[fn('finance')] as number;
    for (let i = 0; i < 3; i++) engine.advanceMonth(state);
    expect(state.staff.headcount[fn('finance')]).toBe(was);
    expect(state.staff.month.hired).toBe(0);
  });

  it('holds the lenders the player names, cutting at once with severance', () => {
    const state = played(2);
    const r = family('residential');
    expect(engine.submitDecisions(state, { staffing: { lenders: { residential: 4 } } }).ok).toBe(true);
    engine.advanceMonth(state);
    expect(state.staff.lenders[r]).toBeLessThan(4);
    for (let i = 0; i < 12; i++) engine.advanceMonth(state);
    expect(state.staff.lenders[r]).toBeCloseTo(4, 1);
    expect(engine.submitDecisions(state, { staffing: { lenders: { residential: 1 } } }).ok).toBe(true);
    engine.advanceMonth(state);
    expect(state.staff.lenders[r]).toBe(1);
    expect(state.staff.month.cut).toBeGreaterThan(2.9);
    expect(state.staff.month.severance).toBeGreaterThan(0);
    // Back to the rule.
    expect(engine.submitDecisions(state, { staffing: { lenders: { residential: null } } }).ok).toBe(true);
    expect(state.settings.staffing.lenders[r]).toBe(-1);
  });

  it('refuses what it does not know', () => {
    const state = played(0);
    expect(engine.submitDecisions(state, { staffing: { postures: { finance: 'frantic' } } } as never).ok).toBe(false);
    expect(engine.submitDecisions(state, { staffing: { postures: { treasury: 'lean' } } } as never).ok).toBe(false);
    expect(engine.submitDecisions(state, { staffing: { lenders: { residential: 2.5 } } }).ok).toBe(false);
    expect(engine.submitDecisions(state, { staffing: { lenders: { yachts: 2 } } } as never).ok).toBe(false);
  });

  it('pays the loan officers 1% of every first mortgage its own lenders close', () => {
    const T = catalog.tiers;
    const closed = new Float64Array(catalog.loans.length * T);
    const home = catalog.loans.findIndex((p) => p.id === 'res_1st_fixed30');
    const line = catalog.loans.findIndex((p) => p.id === 'heloc');
    const auto = catalog.loans.findIndex((p) => p.id === 'auto_direct');
    closed[home * T] = $(1_000_000);
    closed[line * T] = $(500_000);
    closed[auto * T + 2] = $(700_000);
    // Only the first mortgage pays a commission; what the bank has the money for is what closes.
    expect(commissionOn(catalog, closed, 1)).toBeCloseTo($(10_000), 6);
    expect(commissionOn(catalog, closed, 0.5)).toBeCloseTo($(5_000), 6);
    // In a game: the month's commissions as its mortgages close.
    const state = played(6);
    expect(state.staff.month.commission).toBeGreaterThan(0);
  });

  it('counts deposit accounts at each kind of depositor’s average balance', () => {
    const state = played(12);
    const view = engine.deposits(state);
    expect(depositAccountCount(catalog, state)).toBeCloseTo(view.segments.filter((segment) => catalog.depositSegments.find((s) => s.id === segment.id)?.market).reduce((total, segment) => total + segment.balance / segment.averageBalance, 0), 3);
  });

  it('is read by a view that ties to the books', () => {
    const state = played(13);
    const view = engine.staff(state);
    expect(view.functions.map((entry) => entry.id)).toEqual([...STAFF_FUNCTIONS]);
    expect(view.total.people).toBeCloseTo(sum(state.staff.headcount) + sum(state.staff.lenders), 9);
    // A year's pay, a twelfth of it the month's.
    expect(view.total.annual / 12).toBeCloseTo(state.staff.month.pay / 100, 0);
    // Reading it changes nothing.
    const hash = engine.hash(state);
    engine.staff(state);
    expect(engine.hash(state)).toBe(hash);
  });

  it('refuses a saved record of another shape', () => {
    expect(staffStateProblem(catalog, createStaffState(catalog))).toBeNull();
    expect(staffStateProblem(catalog, { ...createStaffState(catalog), headcount: new Float64Array(2) })).not.toBeNull();
    expect(staffStateProblem(catalog, { ...createStaffState(catalog), payIndex: 0 })).not.toBeNull();
    expect(staffStateProblem(catalog, undefined)).not.toBeNull();
  });
});
