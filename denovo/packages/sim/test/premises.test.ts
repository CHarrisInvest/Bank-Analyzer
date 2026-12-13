/**
 * Branches and facilities (Phase 7 stage 7; 13_costs_staffing_operations.md §6, §7;
 * 05_markets_and_geography.md §9; 21_new_game_and_onboarding.md §6): the first branch had as the new
 * game chose, offices of every kind by tenure, what is bought capitalized and depreciated, closing,
 * selling, moving, remodelling and converting an office, software capitalized, the head office as
 * the player's and crowding's turnover cost, and a branch's economics.
 */
import { bankConfig, marketDynamicsConfig, STAFFED_FUNCTIONS } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { COST_PARTS, conditionOf, createEngine, depositPremium, depreciationIn, money, officeQuote, type BankConfig, type GameState, type NewGameSetup, type Office } from '../src/index';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';
import { marketsFixture } from './markets-fixture';

const BRANCHES = STAFFED_FUNCTIONS.indexOf('branches');
const FIR = 0;
const LARCH = 1;
const MAPLE = 2;
const $ = money.fromDollars;
const config: BankConfig = { ...bankConfig, marketDynamics: marketDynamicsConfig };
const offices = config.offices;
/** A full-service branch bought: its months and what it costs at the nation's costs. */
const bought$ = offices.kinds.branch.tenures.buy as NonNullable<typeof offices.kinds.branch.tenures.buy>;
const setup: NewGameSetup = { seed: 'PREMISES-1', bankName: 'Sycamore Bank', homeState: 'CA', countyName: 'Larch', homeCounty: LARCH, countyDeposits: 316_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
const engine = createEngine(config, { checkInvariants: true, assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() } });
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
/** A ledger account's balance, cents: what is owed to the bank positive. */
const balance = (game: GameState, code: string) => game.bank.ledger.balances[engine.catalog.chart.leafByCode.get(code) as number] as number;
/** What an account saw in the last month closed, cents. */
const activity = (game: GameState, code: string) => (game.bank.ledger.periods.at(-1)?.activity[engine.catalog.chart.leafByCode.get(code) as number] as number) ?? 0;
const part = (game: GameState, id: (typeof COST_PARTS)[number]) => (game.operations.month[COST_PARTS.indexOf(id)] as number) / 100;
const played = (months: number, change?: (game: GameState) => void, more: Partial<NewGameSetup> = {}) => {
  const game = engine.newGame({ ...setup, ...more });
  // What is tested is the bank's premises: the de novo plan's gates are tested in enforcement.test.ts.
  game.plan = null;
  change?.(game);
  if (months > 0) engine.advance(game, { target: { months }, stopOn: [] });
  return game;
};
const office = (game: GameState, id: number) => game.premises.offices.find((entry) => entry.id === id) as Office;
const inCounty = (game: GameState, county: number) => {
  const guest = game.franchise;
  const S = engine.markets?.segments.length ?? 0;
  const k = guest ? guest.counties.indexOf(county) : -1;
  return k >= 0 && guest ? sum(guest.deposits.slice(k * S, (k + 1) * S)) : 0;
};

describe('the first branch', () => {
  it('is leased and fitted out unless the new game says otherwise: its fit-out capitalized at opening and depreciated over the lease', () => {
    const game = engine.newGame(setup);
    const fitOut = $(offices.kinds.branch.tenures.lease.fitOut);
    expect(game.setup.firstBranch).toBe('lease');
    expect(game.premises.offices).toEqual([{ id: 0, county: LARCH, kind: 'branch', tenure: 'lease', opened: 0, leaseEnds: offices.leaseMonths, freshened: 0, remodelDone: -1, closes: -1, main: true, modularUntil: -1 }]);
    // The fixture's counties carry no price of housing: every one builds at the nation's cost.
    expect(balance(game, '1510')).toBe(fitOut);
    expect(game.premises.assets).toEqual([{ owner: 0, kind: 'fitOut', cost: fitOut, accumulated: 0, life: offices.lives.fitOut, from: 0, bought: 0 }]);
    // Its cash is what was raised less what was spent before opening and the fit-out: the fit-out is no expense.
    expect(balance(game, '1120')).toBe($(30_000_000) - $(1_500_000) - fitOut);
    engine.advanceMonth(game);
    expect(-balance(game, '1520')).toBe(Math.round(fitOut / offices.lives.fitOut));
    expect(part(game, 'depreciation')).toBeCloseTo(Math.round(fitOut / offices.lives.fitOut) / 100, 2);
  });

  it('bought: no rent, its land never depreciated, its building over decades and its taxes and upkeep paid', () => {
    const leased = played(1);
    const bought = played(1, undefined, { firstBranch: 'buy' });
    const terms = bought$;
    const property = $(terms.property ?? 0);
    const land = Math.round(property * (terms.landShare ?? 0));
    expect(bought.premises.offices[0]).toMatchObject({ tenure: 'own', leaseEnds: -1 });
    expect(bought.premises.assets.map((asset) => [asset.kind, asset.cost])).toEqual([['land', land], ['building', property - land], ['fitOut', $(terms.fitOut)]]);
    expect(balance(bought, '1510')).toBe(property + $(terms.fitOut));
    expect(-balance(bought, '1520')).toBe(Math.round((property - land) / offices.lives.building) + Math.round($(terms.fitOut) / offices.lives.fitOut));
    // A month without the rent, and with a twelfth of its building's carrying costs.
    const rent = (bankConfig.operations.offices.branch.squareFeet * bankConfig.operations.space.branchRent) / 12;
    expect(part(leased, 'offices') - part(bought, 'offices')).toBeCloseTo(rent * 1.03 ** (0 / 12), 0);
    expect(part(bought, 'carrying')).toBeCloseTo(((terms.property ?? 0) * offices.ownedCarrying) / 12, 0);
  });

  it('built: the bank opens in a modular building until it is done, and its depreciation begins then', () => {
    const terms = offices.kinds.branch.tenures.build;
    const game = played(1, undefined, { firstBranch: 'build' });
    expect(game.premises.offices[0]).toMatchObject({ tenure: 'own', modularUntil: terms?.leadMonths });
    expect(part(game, 'depreciation')).toBe(0);
    expect(part(game, 'carrying')).toBeGreaterThan(offices.modular.monthly);
    engine.advance(game, { target: { months: terms?.leadMonths ?? 12 }, stopOn: [] });
    expect(game.premises.offices[0]?.modularUntil).toBe(-1);
    expect(part(game, 'depreciation')).toBeGreaterThan(0);
    expect(() => engine.newGame({ ...setup, firstBranch: 'rent' as never })).toThrow(/first branch/);
  });
});

describe('offices of every kind', () => {
  it('are had as chosen and capitalized as they are committed to: an ATM site and a loan production office at once, a branch once approved', () => {
    const plain = played(0);
    const game = played(0);
    expect(engine.submitDecisions(game, { offices: [{ county: FIR, kind: 'branch', tenure: 'buy' }, { county: FIR, kind: 'inStore' }, { county: MAPLE, kind: 'lpo' }, { county: LARCH, kind: 'atm' }] })).toEqual({ ok: true, issues: [] });
    // An in-store branch is leased: it cannot be built.
    expect(engine.submitDecisions(played(0), { offices: [{ county: FIR, kind: 'inStore', tenure: 'build' }] }).issues).toEqual([{ control: 'offices.0.tenure', code: 'unknown' }]);
    engine.advanceMonth(game);
    engine.advanceMonth(plain);
    expect(game.franchise?.opening.map((entry) => [entry.id, entry.kind, entry.tenure, entry.approved])).toEqual([[1, 'branch', 'buy', -1], [2, 'inStore', 'lease', -1], [3, 'lpo', 'lease', 0], [4, 'atm', 'lease', 0]]);
    expect(balance(game, '1510') - balance(plain, '1510')).toBe($(offices.kinds.lpo.tenures.lease.fitOut + offices.kinds.atm.tenures.lease.fitOut));
    // The fit-outs are no expense: the month costs no more than the new state, the application and what the loan office and the ATM site add to the month's costs.
    engine.advance(game, { target: { months: 2 }, stopOn: [] });
    const buy = bought$;
    const grown = 1.03 ** (2 / 12);
    const committed = game.premises.assets.filter((asset) => asset.owner === 1 || asset.owner === 2).reduce((total, asset) => total + asset.cost, 0);
    expect(committed).toBeCloseTo($(((buy.property ?? 0) + buy.fitOut + offices.kinds.inStore.tenures.lease.fitOut) * grown), -3);
    // They open in their months: limited offices counted apart from branches in the bank's place in its counties.
    engine.advance(game, { target: { months: 6 }, stopOn: [] });
    expect(game.premises.offices.map((entry) => [entry.id, entry.kind, entry.tenure])).toEqual([[0, 'branch', 'lease'], [1, 'branch', 'own'], [2, 'inStore', 'lease'], [3, 'lpo', 'lease'], [4, 'atm', 'lease']]);
    expect(game.franchise).toMatchObject({ counties: [FIR, LARCH, MAPLE], branches: [1, 1, 0], limited: [1, 0, 0], loanOffices: [0, 0, 1], condition: [1, 1, 1] });
    expect(inCounty(game, FIR)).toBeGreaterThan(0);
    const view = engine.network(game);
    expect(view).toMatchObject({ branches: 2, limited: 1, loanOffices: 1, atms: 1 });
    expect(view?.offices.find((row) => row.id === 4)?.actions).toEqual(['close']);
    expect(view?.offices.find((row) => row.id === 3)?.actions).toEqual(['close', 'relocate', 'remodel', 'convert']);
    // The bank's main office is never closed or sold.
    expect(view?.offices.find((row) => row.id === 0)?.actions).toEqual(['relocate', 'remodel']);
  });
});

describe('what is done with an office', () => {
  /** A second branch in the home county, open and gathering deposits. */
  const withSecond = (months: number) =>
    played(months, (game) => {
      engine.submitDecisions(game, { offices: [{ county: LARCH, kind: 'branch' }] });
    });

  it('closes it on notice: its lease bought out, its people let go, a share of its customers to the county’s other banks', () => {
    const game = withSecond(12);
    expect(engine.submitDecisions(game, { officeActions: [{ office: 0, action: 'close' }] }).issues).toEqual([{ control: 'officeActions.0', code: 'notAllowed' }]);
    expect(engine.submitDecisions(game, { officeActions: [{ office: 1, action: 'close' }] }).ok).toBe(true);
    engine.advanceMonth(game);
    expect(office(game, 1).closes).toBe(12 + offices.closing.noticeMonths);
    // Nothing more is asked of an office under notice.
    expect(engine.submitDecisions(game, { officeActions: [{ office: 1, action: 'remodel' }] }).issues).toEqual([{ control: 'officeActions.0', code: 'notAllowed' }]);
    engine.advance(game, { target: { months: offices.closing.noticeMonths - 1 }, stopOn: [] });
    const county = inCounty(game, LARCH);
    const branches = game.staff.headcount[BRANCHES] as number;
    const leaseLeft = (office(game, 1).leaseEnds - (12 + offices.closing.noticeMonths)) as number;
    const turn = engine.advanceMonth(game);
    expect(turn.changes.some((change) => change.control === 'office.closed.branch')).toBe(true);
    expect(game.premises.offices.map((entry) => entry.id)).toEqual([0]);
    expect(game.premises.past).toMatchObject([{ id: 1, county: LARCH, kind: 'branch', how: 'closed' }]);
    expect(game.franchise?.branches).toEqual([1]);
    // Its lease bought out at half the rent still owed.
    const rent = (bankConfig.operations.offices.branch.squareFeet * bankConfig.operations.space.branchRent * 1.03 ** (15 / 12)) / 12;
    expect(game.premises.month.buyouts / 100).toBeCloseTo(leaseLeft * rent * offices.closing.leaseBuyout, -1);
    // Its fit-out written off: what is left of it in the books lost.
    expect(game.premises.month.gains).toBeLessThan(0);
    expect(game.premises.assets.some((asset) => asset.owner === 1)).toBe(false);
    // With the main office in the county, a tenth of a quarter of its deposits leave the bank; its people go, with severance.
    expect(game.premises.month.lost).toBeGreaterThan(0.25 * offices.closing.depositLoss * offices.closing.nearby * county);
    expect(game.premises.month.lost).toBeLessThan(0.75 * offices.closing.depositLoss * offices.closing.nearby * county);
    expect(game.staff.headcount[BRANCHES]).toBeLessThan(branches);
  });

  it('sells a branch with its deposits to the largest bank in its county, for a premium', () => {
    const game = withSecond(12);
    const S = engine.markets?.segments.length ?? 0;
    const held = (g: GameState) => sum(Array.from(g.bank.deposits.balance)) / 100;
    const before = held(game);
    const county = inCounty(game, LARCH);
    const staff = game.staff.headcount[BRANCHES] as number;

    expect(engine.submitDecisions(game, { officeActions: [{ office: 1, action: 'sell' }] }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes.some((change) => change.control === 'office.sold.branch')).toBe(true);
    expect(game.premises.offices.map((entry) => entry.id)).toEqual([0]);
    // Half its county's deposits go (its two branches share them), at a premium within 2% and 8%.
    const sold = game.premises.month.sold;
    expect(sold / county).toBeGreaterThan(0.45);
    expect(sold / county).toBeLessThan(0.55);
    expect(held(game)).toBeLessThan(before - 0.4 * county);
    const premium = game.premises.month.premiums / 100;
    expect(premium / sold).toBeGreaterThan(offices.sale.lowest * offices.sale.certificateShare);
    expect(premium / sold).toBeLessThanOrEqual(offices.sale.highest);
    expect(depositPremium(engine.catalog, game.rates.fedFunds, false)).toBeGreaterThanOrEqual(offices.sale.lowest);
    // The premium is a gain on the sale: income in the month.
    expect(-activity(game, '7180') / 100).toBeCloseTo(premium, 2);
    // The buyer takes its people: half the branches' own, none of them paid severance (others whose work went with its accounts may be).
    expect(game.staff.headcount[BRANCHES]).toBeLessThan(0.75 * staff);
    expect(S).toBeGreaterThan(0);
  });

  it('moves an office to another site in its county, and remodels one', () => {
    const game = played(130);
    // After ten years an office is worth a little less to customers each year, until it is remodelled.
    expect(conditionOf(offices, office(game, 0), game.meta.monthIndex)).toBeLessThan(1);
    expect(game.franchise?.condition[0]).toBeLessThan(1);
    expect(engine.submitDecisions(game, { officeActions: [{ office: 0, action: 'remodel' }] }).ok).toBe(true);
    engine.advanceMonth(game);
    expect(office(game, 0).remodelDone).toBe(130 + offices.remodel.months);
    engine.advance(game, { target: { months: offices.remodel.months }, stopOn: [] });
    expect(office(game, 0)).toMatchObject({ remodelDone: -1, freshened: 130 + offices.remodel.months });
    expect(game.franchise?.condition[0]).toBe(1);

    const moving = withSecond(12);
    expect(engine.submitDecisions(moving, { officeActions: [{ office: 0, action: 'relocate', tenure: 'buy' }] }).ok).toBe(true);
    engine.advanceMonth(moving);
    expect(moving.franchise?.opening).toMatchObject([{ id: 2, county: LARCH, kind: 'branch', tenure: 'buy', replaces: 0 }]);
    engine.advance(moving, { target: { months: offices.kinds.branch.tenures.buy?.leadMonths ?? 6 }, stopOn: [] });
    expect(moving.premises.offices.map((entry) => [entry.id, entry.tenure, entry.main])).toEqual([[1, 'lease', false], [2, 'own', true]]);
    expect(moving.premises.past).toMatchObject([{ id: 0, how: 'relocated' }]);
  });

  it('converts a loan production office to a branch, once the regulator approves it', () => {
    const game = played(4, (made) => {
      engine.submitDecisions(made, { offices: [{ county: FIR, kind: 'lpo' }] });
    });
    expect(game.franchise).toMatchObject({ loanOffices: [1, 0] });
    expect(engine.submitDecisions(game, { officeActions: [{ office: 1, action: 'convert' }] }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    expect(turn.changes.some((change) => change.control === 'application.applied.branch')).toBe(true);
    engine.advance(game, { target: { months: offices.conversion.months }, stopOn: [] });
    expect(game.premises.offices.map((entry) => [entry.id, entry.kind])).toEqual([[0, 'branch'], [2, 'branch']]);
    expect(game.franchise).toMatchObject({ branches: [1, 1], loanOffices: [0, 0] });
    expect(game.premises.past).toMatchObject([{ id: 1, kind: 'lpo', how: 'converted' }]);
  });
});

describe('software', () => {
  it('is capitalized as it is ordered and amortized from the month it is live; a conversion stopped is written off', () => {
    // Technology is taken by hand in both, or a department head would keep the tier in force (2026-12-12: Phase 7 stage 9).
    const game = played(2, (g) => engine.submitDecisions(g, { modes: { technology: 'manual' } }));
    const plain = played(2, (g) => engine.submitDecisions(g, { modes: { technology: 'manual' } }));
    engine.submitDecisions(game, { platformTiers: { digital: 'standard' } });
    engine.advanceMonth(game);
    engine.advanceMonth(plain);
    const cost = game.technology.due;
    expect(cost).toBeGreaterThan(0);
    expect(balance(game, '1530')).toBe(cost);
    expect(game.premises.assets.find((asset) => asset.kind === 'software')).toMatchObject({ cost, accumulated: 0, from: game.technology.ready[1] });
    expect(part(game, 'amortization')).toBe(0);
    // Set back before it is live: the conversion stops, and what it cost is written off to data processing.
    engine.submitDecisions(game, { platformTiers: { digital: 'basic' } });
    engine.advanceMonth(game);
    expect(balance(game, '1530')).toBe(0);
    expect(game.premises.assets.some((asset) => asset.kind === 'software')).toBe(false);
    // An upgrade is amortized over five years once live.
    const upgraded = played(2, (g) => engine.submitDecisions(g, { modes: { technology: 'manual' } }));
    engine.submitDecisions(upgraded, { upgrades: { [config.technology.upgrades[0]?.id ?? '']: true } });
    engine.advance(upgraded, { target: { months: (config.technology.upgrades[0]?.months ?? 1) + 1 }, stopOn: [] });
    const asset = upgraded.premises.assets.find((entry) => entry.kind === 'software');
    expect(asset?.accumulated).toBeGreaterThan(0);
    expect(depreciationIn(asset as NonNullable<typeof asset>, upgraded.meta.monthIndex)).toBe(Math.round((asset?.cost ?? 0) / offices.lives.software));
    expect(activity(plain, '8310')).toBeGreaterThan(0);
  });
});

describe('the head office', () => {
  it('grows as its people do, or only as ordered: leased, bought or built; crowded, it loses people faster', () => {
    const game = played(3);
    const people = game.operations.atHead;
    // Held: space is ordered by the player alone; and crowded, people are replaced at a cost.
    expect(engine.submitDecisions(game, { headOffice: 'hold', headOfficeOrders: [{ tenure: 'buy', seats: 10 }] }).ok).toBe(true);
    expect(engine.submitDecisions(game, { headOfficeOrders: [{ tenure: 'buy', seats: 0 }] }).issues).toEqual([{ control: 'headOfficeOrders.0.seats', code: 'outOfRange', min: 1, max: 5000 }]);
    game.operations.seats = Math.floor(people / 1.2);
    const bought = balance(game, '1510');
    const turn = engine.advanceMonth(game);
    expect(turn.changes.some((change) => change.control === 'headOffice.buy' && change.to === 10)).toBe(true);
    expect(game.operations.leases).toEqual([{ seats: 10, ready: 3 + bankConfig.operations.headquarters.own.buy.leadMonths, owned: true }]);
    expect(balance(game, '1510')).toBeGreaterThan(bought);
    expect(part(game, 'turnover')).toBeGreaterThan(0);
    engine.advance(game, { target: { months: bankConfig.operations.headquarters.own.buy.leadMonths }, stopOn: [] });
    expect(game.operations.owned).toBe(10);
    expect(game.operations.leases).toEqual([]);
    // Owned seats pay no rent: the head office's rent is its leased seats'.
    expect(part(game, 'headOffice')).toBeCloseTo((game.operations.seats * bankConfig.operations.headquarters.squareFeetPerSeat * bankConfig.operations.space.officeRent * 1.03 ** (game.meta.monthIndex / 12 - 1 / 12)) / 12, -1);
  });
});

describe('a branch’s economics', () => {
  it('breaks a leased full-service branch even at $40 to $70 million of deposits at mid-cycle margins, at the nation’s price of space (13 §7.2)', () => {
    const game = played(24);
    const quote = officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, game, FIR, 'branch');
    const economics = quote.economics;
    expect(economics?.breakEvenMidCycle).toBeGreaterThan(40_000_000);
    expect(economics?.breakEvenMidCycle).toBeLessThan(70_000_000);
    // Each way of having it compared: building takes longest, leasing costs least at once.
    expect(quote.tenures.map((entry) => entry.tenure)).toEqual(['lease', 'buy', 'build']);
    const [lease, buy, build] = quote.tenures;
    expect(build?.leadMonths).toBeGreaterThan(buy?.leadMonths ?? 0);
    expect(lease?.fitOut).toBeLessThan((buy?.fitOut ?? 0) + (buy?.property ?? 0));
    for (const entry of quote.tenures) expect(Number.isFinite(entry.presentCost) && entry.presentCost > 0).toBe(true);
    // A loan production office takes no deposits and breaks even on none.
    expect(officeQuote(engine.catalog, engine.markets as NonNullable<typeof engine.markets>, game, FIR, 'lpo').economics).toBeNull();
    // The table: each office's deposits, what they earn over their transfer price, its costs and what is left.
    const row = engine.network(game)?.offices[0];
    expect(row?.deposits).toBeGreaterThan(0);
    expect(row?.margin).toBeGreaterThan(0);
    expect(row?.contribution).toBeCloseTo((row?.margin ?? 0) + (row?.fees ?? 0) - (row?.staff ?? 0) - (row?.occupancy ?? 0) - (row?.accountCosts ?? 0), 6);
  });
});

describe('saving', () => {
  it('keeps the offices, what is under way and the books of the premises', () => {
    const game = played(3, (made) => {
      engine.submitDecisions(made, { offices: [{ county: FIR, kind: 'limited', tenure: 'build' }, { county: LARCH, kind: 'atm' }], headOffice: 'hold' });
    });
    engine.submitDecisions(game, { officeActions: [{ office: 2, action: 'close' }] });
    const opened = engine.load(engine.save(game));
    expect(opened.premises).toEqual(game.premises);
    expect(opened.settings.officeActions).toEqual([{ office: 2, action: 'close' }]);
    engine.advance(game, { target: { months: 12 }, stopOn: [] });
    engine.advance(opened, { target: { months: 12 }, stopOn: [] });
    expect(engine.hash(opened)).toBe(engine.hash(game));
    const broken = structuredClone(game);
    (broken.premises.assets[0] as { accumulated: number }).accumulated = -1;
    expect(() => engine.load(engine.save(broken))).toThrow(/offices/);
  });
});
