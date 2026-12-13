/**
 * Premises, vendors and the back office (13_costs_staffing_operations.md §3, §4, §6, §7; appendix B
 * §9.2-§9.3): the price of space by county, an office's year, the board's fees, the back office
 * bought or run in-house, worked by hand; and in a game, the head office leased with room to grow
 * and more as its people fill it, crowding, the platforms paid by account and application, the
 * month's costs tying to the ledger, a function brought in-house and the record kept in a save.
 */
import { BACK_OFFICE_FUNCTIONS, bankConfig, operationsConfig, STAFFED_FUNCTIONS, type BankConfig, type StaffedFunction } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  backOfficeQuality,
  boardFees,
  COST_PARTS,
  createEngine,
  createOperationsState,
  crowding,
  depositAccountCount,
  functionPay,
  inHousePeople,
  marketRatesFromMacro,
  money,
  officeYear,
  operationsStateProblem,
  operationsStaff,
  outsourcedFee,
  spaceIndex,
  type GameState,
  type MarketAssets,
  type NewGameSetup,
} from '../src/index';

const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'OPS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, style: 'handsOn' };
const engine = createEngine(bankConfig, { checkInvariants: true });
const { catalog } = engine;
const config = operationsConfig;
const part = (game: GameState, id: (typeof COST_PARTS)[number]) => (game.operations.month[COST_PARTS.indexOf(id)] as number) / 100;
const played = (months: number, patch?: Parameters<typeof engine.submitDecisions>[1], over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame({ ...setup, ...over });
  if (patch) expect(engine.submitDecisions(state, patch).ok).toBe(true);
  for (let i = 0; i < months; i++) engine.advanceMonth(state);
  return state;
};

describe('what space costs, and the board', () => {
  /** Three counties: housing at the nation's price, at twice it, and at a third of it. */
  const assets = { housing: Float64Array.from([1, 2, 1 / 3]) } as unknown as MarketAssets;

  it('prices space by a county’s price of housing to the exponent, within the bounds', () => {
    expect(spaceIndex(config, assets, 0)).toBe(1);
    expect(spaceIndex(config, assets, 1)).toBeCloseTo(2 ** config.space.exponent, 12);
    expect(spaceIndex(config, assets, 2)).toBe(Math.max(config.space.lowest, (1 / 3) ** config.space.exponent));
    // No county figures, or no county: the nation's price.
    expect(spaceIndex(config, null, 1)).toBe(1);
    expect(spaceIndex(config, assets, null)).toBe(1);
  });

  it('runs a branch at its rent, upkeep and ATM, and what else it spends', () => {
    const { branch, lpo } = config.offices;
    expect(officeYear(config, assets, 1, 'branch')).toEqual({ premises: expect.closeTo(branch.squareFeet * config.space.branchRent * 2 ** config.space.exponent + branch.operating + branch.atms * config.atm, 6), other: branch.other });
    expect(officeYear(config, assets, 0, 'lpo')).toEqual({ premises: lpo.squareFeet * config.space.officeRent + lpo.operating, other: lpo.other });
  });

  it('pays a board of seven, one more for each doubling past its size, each by the bank’s size', () => {
    const { board } = config;
    expect(boardFees(config, 10_000_000)).toBeCloseTo(board.directors * board.fee * board.lowest, 6);
    expect(boardFees(config, 100_000_000)).toBeCloseTo(board.directors * board.fee * Math.max(board.lowest, 0.1 ** board.elasticity), 6);
    expect(boardFees(config, board.reference)).toBeCloseTo((board.directors + 1) * board.fee, 6);
    expect(boardFees(config, 4 * board.reference)).toBeCloseTo((board.directors + 3) * board.fee * 2, 6);
    expect(boardFees(config, 1e13)).toBeCloseTo(board.most * board.fee * (1e13 / board.reference) ** board.elasticity, 0);
  });
});

describe('the back office', () => {
  const volumes = { assets: 2_000_000_000, loans: 1_400_000_000, employees: 300 };

  it('buys a function for a fee, or runs it with people of one of the bank’s functions, worked by hand', () => {
    const audit = config.backOffice.internalAudit;
    expect(outsourcedFee(config, 'internalAudit', 2e9, 1.4e9, 300, 1)).toBeCloseTo(audit.outsourced.fixed + (audit.outsourced.perAssets ?? 0) * 2e9, 6);
    expect(inHousePeople(config, 'internalAudit', volumes)).toBeCloseTo(audit.inHouse.fixed + (audit.inHouse.perAssets ?? 0) * 2000, 12);
    const payroll = config.backOffice.payroll;
    expect(outsourcedFee(config, 'payroll', 2e9, 1.4e9, 300, 1.1)).toBeCloseTo((payroll.outsourced.perEmployee ?? 0) * 300 * 1.1, 6);
    expect(inHousePeople(config, 'payroll', volumes)).toBeCloseTo(payroll.inHouse.fixed + (payroll.inHouse.perHundredEmployees ?? 0) * 3, 12);
    const review = config.backOffice.loanReview;
    expect(inHousePeople(config, 'loanReview', volumes)).toBeCloseTo(review.inHouse.fixed + (review.inHouse.perLoans ?? 0) * 1400, 12);
  });

  it('is cheaper bought while the bank is small and run in-house once it is large', () => {
    for (const fn of BACK_OFFICE_FUNCTIONS) {
      const entry = config.backOffice[fn].inHouse;
      const inHouse = (assets: number, employees: number) => inHousePeople(config, fn, { assets, loans: 0.7 * assets, employees }) * functionPay(bankConfig.staffing, entry.function, assets) + entry.tools;
      const bought = (assets: number, employees: number) => outsourcedFee(config, fn, assets, 0.7 * assets, employees, 1);
      expect([fn, bought(100e6, 15) < inHouse(100e6, 15)]).toEqual([fn, true]);
      expect([fn, bought(20e9, 2000) > inHouse(20e9, 2000)]).toEqual([fn, true]);
    }
  });

  it('is done as well as a vendor does it, or as well as the bank’s size and people let it', () => {
    const entry = config.backOffice.internalAudit;
    expect(backOfficeQuality(config, 'internalAudit', 'outsourced', 1e8)).toBe(entry.outsourced.quality);
    expect(backOfficeQuality(config, 'internalAudit', 'inHouse', entry.inHouse.quality.from)).toBeCloseTo(entry.inHouse.quality.lowest, 12);
    expect(backOfficeQuality(config, 'internalAudit', 'inHouse', entry.inHouse.quality.to * 10)).toBeCloseTo(entry.inHouse.quality.highest, 12);
    // Short of people, it is done less well.
    expect(backOfficeQuality(config, 'internalAudit', 'inHouse', entry.inHouse.quality.to, 0.5)).toBeCloseTo(entry.inHouse.quality.highest * 0.5, 12);
  });
});

describe('premises and vendors in a game', () => {
  it('leases its head office as it opens, with room for its people to grow, and pays every part from its line', () => {
    const game = played(1);
    const hq = config.headquarters;
    const { atHead, seats } = game.operations;
    expect(atHead).toBeGreaterThan(5);
    expect(seats).toBe(Math.max(hq.minSeats, Math.ceil(atHead * (1 + hq.room))));
    expect(game.operations.leases).toEqual([]);
    expect(crowding(config, game)).toBe(0);
    // A bank outside the county markets keeps one branch, in its home county (at the nation's price where there is none).
    expect(part(game, 'headOffice')).toBeCloseTo((seats * hq.squareFeetPerSeat * config.space.officeRent) / 12, 1);
    expect(part(game, 'offices')).toBeCloseTo((config.offices.branch.squareFeet * config.space.branchRent + config.offices.branch.operating) / 12, 1);
    expect(part(game, 'atms')).toBeCloseTo(config.atm / 12, 1);
    // The core: its fixed fee and a fee for each deposit account, a month.
    const tier = engine.catalog.config.technology.opening.core;
    const accounts = depositAccountCount(catalog, game, game.staff.prices);
    expect(part(game, 'core')).toBeCloseTo(config.platforms.core[tier].monthly + config.platforms.core[tier].perUnit * accounts, 1);
    // A loan origination platform for each kind of loan the bank's lenders make.
    const kinds = catalog.families.filter((_, f) => (game.staff.lenders[f] as number) > 0).length;
    expect(part(game, 'origination')).toBeGreaterThanOrEqual(kinds * config.platforms.origination[tier].monthly - 0.01);
    // The month's posting carries every part to its line, and the lines carry nothing of their own but marketing.
    const activity = game.bank.ledger.periods.at(-1)?.activity as ArrayLike<number>;
    const at = (code: string) => (activity[catalog.chart.leafByCode.get(code) as number] as number) / 100;
    const sumOf = (ids: readonly (typeof COST_PARTS)[number][]) => ids.reduce((total, id) => total + part(game, id), 0);
    expect(at('8210')).toBeCloseTo(sumOf(['headOffice', 'depreciation', 'offices', 'carrying', 'atms', 'equipment']), 1);
    expect(at('8310')).toBeGreaterThan(sumOf(['core', 'digital', 'origination']));
    expect(at('8390')).toBeGreaterThan(sumOf(['board', 'insurance', 'people', 'accounts', 'officeOther']) - 0.01);
    // Read back by the view.
    const view = engine.operations(game);
    expect(view.annual).toBeCloseTo(COST_PARTS.reduce((total, id) => total + part(game, id) * 12, 0), 4);
    expect(view.headOffice).toMatchObject({ seats, people: atHead, crowding: 0, spaceIndex: 1 });
    expect(view.backOffice.map((entry) => [entry.id, entry.sourcing])).toEqual(BACK_OFFICE_FUNCTIONS.map((id) => [id, 'outsourced']));
  });

  it('leases more once its people fill the head office, its fit-out bought at once and ready months later; crowded, its functions need more people and lose them faster', () => {
    const game = played(2);
    const twin = engine.load(engine.save(game));
    const hq = config.headquarters;
    // Pretend the head office is small for its people: a fifth over its seats.
    game.operations.seats = game.operations.atHead / 1.2;
    engine.advanceMonth(game);
    engine.advanceMonth(twin);
    const lease = game.operations.leases[0];
    expect(lease).toBeDefined();
    expect(lease?.ready).toBe(2 + hq.leadMonths);
    // Its fit-out capitalized, depreciated over the lease from the month it is ready (Phase 7 stage 7).
    const fitOut = (lease?.seats ?? 0) * hq.squareFeetPerSeat * hq.fitOut * (1 + bankConfig.opex.annualGrowth) ** (2 / 12);
    expect(game.premises.assets.find((asset) => asset.owner === -1)).toMatchObject({ kind: 'fitOut', cost: expect.closeTo(fitOut * 100, -1), from: 2 + hq.leadMonths });
    // People leave a crowded head office faster, each replaced at a share of a year's pay.
    expect(part(game, 'turnover')).toBeGreaterThan(0);
    expect(part(twin, 'turnover')).toBe(0);
    // Crowded by a fifth as the month opened: the head office's functions need a tenth more people than its twin's; the branch's no more.
    const branches = STAFFED_FUNCTIONS.indexOf('branches');
    const finance = STAFFED_FUNCTIONS.indexOf('finance');
    expect((game.staff.required[finance] as number) / (twin.staff.required[finance] as number)).toBeCloseTo(1 + hq.crowding.productivity * 0.2, 9);
    expect(game.staff.required[branches]).toBe(twin.staff.required[branches]);
    expect(twin.operations.leases).toEqual([]);
    // Once ready, the seats are the head office's.
    for (let i = 0; i < hq.leadMonths; i++) engine.advanceMonth(game);
    expect(game.operations.leases).toEqual([]);
    expect(game.operations.seats).toBeGreaterThanOrEqual(game.operations.atHead);
  });

  it('staffs a function brought in-house, stops its fee, and lists the change', () => {
    const bought = played(2);
    const brought = engine.load(engine.save(bought));
    expect(engine.submitDecisions(brought, { backOffice: { internalAudit: 'inHouse' } }).ok).toBe(true);
    const turn = engine.advanceMonth(brought);
    engine.advanceMonth(bought);
    expect(turn.changes.filter((change) => change.control.startsWith('backOffice.')).map((change) => [change.control, change.from, change.to, change.area])).toEqual([['backOffice.internalAudit', 'outsourced', 'inHouse', 'technology']]);
    const risk = STAFFED_FUNCTIONS.indexOf('riskCompliance' satisfies StaffedFunction);
    // Its people are what the function's work is asked for, and are hired as posts fill.
    const people = inHousePeople(config, 'internalAudit', { assets: brought.staff.assets, loans: 0, employees: 0 });
    expect((brought.staff.required[risk] as number) - (bought.staff.required[risk] as number)).toBeGreaterThan(people * 0.95);
    expect(brought.staff.headcount[risk] as number).toBeGreaterThan(bought.staff.headcount[risk] as number);
    // The vendor's fee stops; what is bought beside the people is paid.
    const view = engine.operations(brought);
    expect(view.backOffice.find((entry) => entry.id === 'internalAudit')).toMatchObject({ sourcing: 'inHouse', ownSourcing: 'inHouse', annual: expect.closeTo(config.backOffice.internalAudit.inHouse.tools * (1 + bankConfig.opex.annualGrowth) ** (3 / 12), 0) });
    expect(part(brought, 'backOffice')).toBeLessThan(part(bought, 'backOffice'));
    expect(engine.submitDecisions(brought, { backOffice: { nothing: 'inHouse' } as never }).issues).toEqual([{ control: 'backOffice.nothing', code: 'unknown' }]);
    expect(engine.submitDecisions(brought, { backOffice: { payroll: 'elsewhere' } as never }).issues).toEqual([{ control: 'backOffice.payroll', code: 'unknown' }]);
  });

  it('asks the risk and compliance function for the programs’ people, more at a higher level', () => {
    const game = played(1);
    const decided = game.decisions ?? game.settings;
    const standard = operationsStaff(catalog, game, decided, 1, { assets: 3e7, loans: 0, employees: 0 });
    const higher = operationsStaff(catalog, game, { ...decided, compliancePrograms: { ...decided.compliancePrograms, bsaAml: 1.5 } }, 1, { assets: 3e7, loans: 0, employees: 0 });
    const risk = STAFFED_FUNCTIONS.indexOf('riskCompliance');
    expect(standard[risk]).toBeGreaterThan(0.5);
    expect((higher[risk] as number) - (standard[risk] as number)).toBeCloseTo((0.5 * bankConfig.compliance.programs.bsaAml.staffShare * bankConfig.compliance.programs.bsaAml.fixed) / functionPay(bankConfig.staffing, 'riskCompliance', 3e7), 2);
  });

  it('is kept in a save, and a record of another shape is refused', () => {
    const game = played(3);
    const reopened = engine.load(engine.save(game));
    expect(reopened.operations).toEqual(game.operations);
    expect(engine.hash(reopened)).toBe(engine.hash(game));
    expect(operationsStateProblem(createOperationsState())).toBeNull();
    expect(operationsStateProblem({ ...createOperationsState(), month: new Float64Array(3) })).toMatch(/another set/);
    expect(operationsStateProblem({ ...createOperationsState(), leases: [{ seats: -1, ready: 3, owned: false }] })).toMatch(/not valid/);
    expect(operationsStateProblem(undefined)).toMatch(/no record/);
  });

  it('builds every line from what the bank runs on and does, marketing since stage 5', () => {
    const lines = bankConfig.opex.lines.filter((line) => line.annualFixed > 0 || Object.keys(line.perDollar).length > 0).map((line) => line.id);
    expect(lines).toEqual([]);
    const plain: BankConfig = bankConfig;
    expect(plain.operations).toBe(operationsConfig);
  });
});
