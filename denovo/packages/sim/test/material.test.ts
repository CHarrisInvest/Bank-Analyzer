import { capitalConfig, coaConfig, cohortsConfig, creditConfig, depositProducts, funnelConfig, gameConfig, industryConfig, liquidityConfig, loanProducts, macroModelConfig, marketDynamicsConfig, marketStructureConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, prepaymentConfig, regionalModelConfig, securitiesConfig, standinConfig, taxConfig, tiersConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  actOnLoans,
  borrowerName,
  buildCatalog,
  cellOf,
  createActionResults,
  createEngine,
  createLoanBook,
  defaultMaterialSettings,
  formLoans,
  gradeOf,
  LATE,
  lendingLimits,
  materialProblem,
  materialThreshold,
  money,
  packSave,
  parseSeed,
  PAYING,
  readSaveHeader,
  type BankConfig,
  type GameState,
  type MaterialLoan,
  type NewGameSetup,
} from '../src/index';
import { derivedRng } from '../src/core/rng';
import { fixtureAssets } from './macro-fixture';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const catalog = buildCatalog(config);
const $ = money.fromDollars;
const T = catalog.tiers;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const sum = (values: ArrayLike<number>) => Array.from(values).reduce((a, b) => a + b, 0);
const rngOf = (seed: string, entity = 0) => derivedRng(parseSeed(seed), 'credit', entity, 0);
const settings = defaultMaterialSettings(catalog);
const CAPITAL = $(30_000_000);

/** These tests set workouts, the loans kept one by one and the allowance by hand: the game's style would hand them to department heads. */
const ownWith =
  (engine: ReturnType<typeof createEngine>) =>
  <T extends GameState>(game: T): T => {
    engine.submitDecisions(game, { modes: { creditAdministration: 'manual', materialLoans: 'manual', allowance: 'manual' } });
    return game;
  };

describe('which loans are kept one by one', () => {
  it('keeps a loan of half a percent of capital, or $1 million if that is lower', () => {
    expect(materialThreshold(materialConfig, $(30_000_000))).toBe($(150_000));
    expect(materialThreshold(materialConfig, $(1_000_000_000))).toBe($(1_000_000));
    expect(materialThreshold(materialConfig, 0)).toBe(1);
  });

  it('lets the bank lend one borrower 15% of its capital, and less where it sets its own limit', () => {
    expect(lendingLimits(materialConfig, CAPITAL, settings)).toEqual({ legal: $(4_500_000), house: $(4_500_000) });
    expect(lendingLimits(materialConfig, CAPITAL, { ...settings, houseLimitShare: 0.5 }).house).toBe($(2_250_000));
    // Never under the lowest share the config allows, nor over the law's.
    expect(lendingLimits(materialConfig, CAPITAL, { ...settings, houseLimitShare: 0 }).house).toBe($(4_500_000) * materialConfig.lendingLimit.lowestHouseShare);
    expect(lendingLimits(materialConfig, CAPITAL, { ...settings, houseLimitShare: 3 }).house).toBe($(4_500_000));
    expect(lendingLimits(materialConfig, -5, settings)).toEqual({ legal: 0, house: 0 });
  });

  it('grades a loan from its tier and its borrower’s fortunes, and by its stage once it is behind', () => {
    const { perGrade, specialMention } = materialConfig.rating;
    const grade = (tier: number, health: number, stage = PAYING) => gradeOf(materialConfig, T, { tier, health, stage });
    expect(grade(2, 0)).toBe(2);
    expect(grade(2, perGrade)).toBe(3);
    expect(grade(2, -perGrade)).toBe(1);
    expect(grade(0, -5)).toBe(0);
    expect(grade(4, perGrade * 0.9)).toBe(4);
    expect(grade(1, specialMention)).toBe(T);
    expect(grade(1, 0, LATE.missed)).toBe(1);
    expect(grade(1, 0, LATE.days60)).toBe(T + 1);
    expect(grade(1, 0, LATE.days90)).toBe(T + 2);
  });

  it('makes up a borrower from the word lists', () => {
    const rng = rngOf('NAMES-1');
    const business = Array.from({ length: 40 }, () => borrowerName(materialConfig, rng, 1));
    for (const name of business) {
      expect(materialConfig.names.first.some((word) => name.startsWith(word)), name).toBe(true);
      expect(materialConfig.industries[1]?.kinds.some((kind) => name.includes(` ${kind} `)), name).toBe(true);
      expect(materialConfig.names.suffixes.some((suffix) => name.endsWith(suffix)), name).toBe(true);
    }
    expect(new Set(business).size).toBeGreaterThan(30);
    expect(materialConfig.property.kinds.some((kind) => borrowerName(materialConfig, rng, -1).includes(kind))).toBe(true);
  });
});

describe('making loans one at a time', () => {
  /** A month in which `amounts` of each product named closed, in the middle tier. */
  const closing = (amounts: Record<string, number>) => {
    const volume = new Float64Array(catalog.loans.length * T);
    for (const [id, amount] of Object.entries(amounts)) volume[at(id) * T + 2] = amount;
    return { volume, risk: new Float64Array(volume.length) };
  };
  const form = (amounts: Record<string, number>, over: { seed?: string; capital?: number; spare?: number; settings?: typeof settings; months?: number } = {}) => {
    const book = createLoanBook(catalog).material;
    const lent: number[] = [];
    for (let month = 0; month < (over.months ?? 1); month++) {
      const month_ = closing(amounts);
      formLoans(catalog, book, month_, over.capital ?? CAPITAL, over.settings ?? settings, undefined, { counties: [7], weights: [1] }, over.spare ?? $(50_000_000), month, derivedRng(parseSeed(over.seed ?? 'FORM-1'), 'credit', 2, month));
      lent.push(sum(month_.volume));
    }
    return { book, lent };
  };

  it('leaves a product lent as a pool as it closed', () => {
    const month = closing({ auto_direct: $(700_000) });
    const book = createLoanBook(catalog).material;
    formLoans(catalog, book, month, CAPITAL, settings, undefined, { counties: [], weights: [] }, 0, 0, rngOf('FORM-0', 2));
    expect(month.volume[at('auto_direct') * T + 2]).toBe($(700_000));
    expect(book.loans).toEqual([]);
    expect(sum(book.pending)).toBe(0);
  });

  it('lends what closed as whole loans, the rest waiting to make up the next, and keeps the large ones one by one', () => {
    const closed = $(900_000);
    const months = 36;
    const { book, lent } = form({ cre_owner_occ: closed }, { months });
    const p = at('cre_owner_occ');
    // Every dollar that closed is lent, sold to another bank at closing, or waiting; no month lends a part of a loan.
    expect(sum(lent) + book.month.participated + book.month.overLimit).toBeLessThanOrEqual(closed * months - (book.pending[p] as number) + 1);
    expect(Math.abs(book.pending[p] as number)).toBeLessThan($(8_000_000));
    expect(lent.some((amount) => amount === 0)).toBe(true);
    expect(lent.some((amount) => amount > closed)).toBe(true);
    // The loans kept one by one: at least the threshold, no more than the bank's limit, each with a borrower in the bank's county.
    expect(book.loans.length).toBeGreaterThan(10);
    const threshold = materialThreshold(materialConfig, CAPITAL);
    const { house } = lendingLimits(materialConfig, CAPITAL, settings);
    for (const loan of book.loans) {
      expect(loan.lent).toBeGreaterThanOrEqual(threshold);
      expect(loan.lent).toBeLessThanOrEqual(house);
      expect(loan.balance).toBe(loan.lent);
      expect(loan).toMatchObject({ product: p, tier: 2, county: 7, stage: PAYING, industry: -1, cover: 1, watch: false, exit: false });
      expect(loan.debtService).toBeGreaterThan(1);
      expect(loan.loanToValue).toBeGreaterThan(0.5);
    }
    expect(new Set(book.loans.map((loan) => loan.id)).size).toBe(book.loans.length);
    // Sizes spread about the product's median.
    const sizes = book.loans.map((loan) => loan.lent + loan.participated).sort((a, b) => a - b);
    expect(sizes[0]).toBeLessThan($(materialConfig.sizes.cre_owner_occ?.median ?? 0));
    expect(sizes.at(-1)).toBeGreaterThan($(materialConfig.sizes.cre_owner_occ?.median ?? 0));
    // The same draws make the same loans; other draws, others.
    expect(form({ cre_owner_occ: closed }, { months }).book.loans).toEqual(book.loans);
    expect(form({ cre_owner_occ: closed }, { months, seed: 'FORM-2' }).book.loans).not.toEqual(book.loans);
  });

  it('holds a loan to the bank’s limit: the rest is sold to other banks at closing, or the borrower is turned away', () => {
    // A bank of $4 million of capital may lend one borrower $600,000; hotel loans come at several million.
    const small = $(4_000_000);
    const { house } = lendingLimits(materialConfig, small, settings);
    const sold = form({ cre_nonowner_hotel: $(3_000_000) }, { capital: small, months: 24 });
    expect(sold.book.month.participated).toBeGreaterThan(0);
    expect(sold.book.month.overLimit).toBe(0);
    expect(sold.book.loans.length).toBeGreaterThan(3);
    for (const loan of sold.book.loans) expect(loan.lent).toBeLessThanOrEqual(house);
    expect(sold.book.loans.some((loan) => loan.participated > 0 && loan.lent === house)).toBe(true);
    const refused = form({ cre_nonowner_hotel: $(3_000_000) }, { capital: small, months: 24, settings: { ...settings, participate: false } });
    expect(refused.book.loans.every((loan) => loan.participated === 0 && loan.lent <= house)).toBe(true);
    expect(sum(refused.lent)).toBeLessThan(sum(sold.lent));
    // A bank's own limit below the law's holds the same way.
    const tight = form({ cre_owner_occ: $(900_000) }, { months: 24, settings: { ...settings, houseLimitShare: 0.1 } });
    for (const loan of tight.book.loans) expect(loan.lent).toBeLessThanOrEqual($(450_000));
    expect(tight.book.loans.some((loan) => loan.participated > 0)).toBe(true);
  });

  it('lends ahead of its closings only with cash to spare', () => {
    // With no cash beyond the month's closings, no month lends more than closed in it: a larger loan waits for the cash.
    const { lent } = form({ cre_owner_occ: $(600_000) }, { months: 24, spare: 0 });
    for (const amount of lent) expect(amount).toBeLessThanOrEqual($(600_000));
    // With cash to spare a loan is made once more than half of it has closed, out of what closed before or ahead of what will.
    const ahead = form({ cre_owner_occ: $(600_000) }, { months: 24 });
    expect(ahead.lent.some((amount) => amount > $(600_000))).toBe(true);
    expect(sum(ahead.lent)).toBeGreaterThan(sum(lent));
  });

  it('keeps no more than the most the config allows, the largest', () => {
    const few = buildCatalog({ ...config, material: { ...materialConfig, threshold: { ...materialConfig.threshold, most: 5 } } });
    const book = createLoanBook(few).material;
    for (let month = 0; month < 24; month++) formLoans(few, book, closing({ cre_owner_occ: $(2_000_000) }), CAPITAL, settings, undefined, { counties: [], weights: [] }, $(50_000_000), month, derivedRng(parseSeed('FORM-3'), 'credit', 2, month));
    expect(book.loans).toHaveLength(5);
    expect(book.loans.every((loan) => loan.county === -1)).toBe(true);
  });
});

describe('what the bank does about a loan', () => {
  /** A book with one loan of each of three stages in the grid, and their records. */
  const withLoans = () => {
    const loans = createLoanBook(catalog);
    const { grid, material } = loans;
    const make = (id: number, product: string, balance: number, stage: number, more: Partial<MaterialLoan> = {}): MaterialLoan => {
      const loan: MaterialLoan = { id, borrower: `Borrower ${id}`, industry: 0, county: -1, product: at(product), tier: 2, made: 0, cohort: 0, lent: balance, participated: 0, balance, stage, health: 0, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0, debtService: 1.4, share: 1, lead: '', ...more };
      const cell = cellOf(grid, material, loan);
      grid.balance[cell] = (grid.balance[cell] as number) + balance;
      if (stage !== PAYING && grid.late) grid.late[cell * 5 + stage] = (grid.late[cell * 5 + stage] as number) + balance;
      material.loans.push(loan);
      return loan;
    };
    return { loans, grid, material, make };
  };

  it('reviews by its program, and a loan on watch every quarter', () => {
    const { grid, material, make } = withLoans();
    const plain = make(1, 'ci_term', $(500_000), PAYING, { health: materialConfig.rating.perGrade * 1.6 });
    const watched = make(2, 'ci_term', $(400_000), PAYING, { watch: true, health: materialConfig.rating.specialMention + 0.1 });
    const annual = { ...settings, program: materialConfig.review.programs.findIndex((program) => program.id === 'annual') };
    const none = { ...settings, program: materialConfig.review.programs.findIndex((program) => program.id === 'none') };
    // Three months on: only the loan on watch is due.
    let done = actOnLoans(catalog, grid, material, annual, [], 3, null, createActionResults(catalog.loans.length));
    expect(done.reviews).toBe(1);
    expect([plain.rating, plain.reviewed, watched.rating, watched.reviewed]).toEqual([2, 0, T, 3]);
    // Its review put it among the criticized, which is news; a grade that stays where it was, or worsens among the passing grades, is not.
    expect(done.downgraded).toBe($(400_000));
    // A year on: both. Its file now shows what the year did to the first.
    done = actOnLoans(catalog, grid, material, annual, [], 12, null, createActionResults(catalog.loans.length));
    expect(done.reviews).toBe(2);
    expect([plain.rating, plain.reviewed]).toEqual([4, 12]);
    expect(done.downgraded).toBe(0);
    // With no program a loan is reviewed when asked, and a loan on watch still every quarter.
    done = actOnLoans(catalog, grid, material, none, [{ loan: 1, action: 'review' }], 15, null, createActionResults(catalog.loans.length));
    expect(done.reviews).toBe(2);
    expect(material.month.reviews).toBe(2);
  });

  it('watches, secures, restructures, sells and lets go', () => {
    const { grid, material, make } = withLoans();
    const paying = make(1, 'ci_term', $(500_000), PAYING);
    const behind = make(2, 'ci_term', $(300_000), LATE.days60, { health: 0.4 });
    const weak = make(3, 'cre_owner_occ', $(800_000), PAYING, { health: materialConfig.rating.specialMention + 0.2 });
    const cell = cellOf(grid, material, behind);
    const out = createActionResults(catalog.loans.length);
    actOnLoans(catalog, grid, material, settings, [{ loan: 1, action: 'watch' }, { loan: 1, action: 'exitAtMaturity' }, { loan: 2, action: 'restructure' }, { loan: 3, action: 'secure' }, { loan: 99, action: 'sell' }], 1, null, out);
    expect(paying).toMatchObject({ watch: true, exit: true });
    // Restructured: current again, marked, and likelier to fail than before.
    expect(behind).toMatchObject({ stage: PAYING, modified: true, reviewed: 1 });
    expect(behind.health).toBeCloseTo(0.4 + (workoutsConfig.programs.find((program) => program.id === workoutsConfig.singleLoanProgram)?.health ?? 0), 12);
    expect(grid.late?.[cell * 5 + LATE.days60]).toBe(0);
    expect(grid.balance[cell]).toBe($(800_000));
    // Secured (no draw here, so the borrower stays): safer, and less lost on a default.
    expect(weak).toMatchObject({ secured: true, cover: materialConfig.actions.secure.loss });
    expect(weak.health).toBeCloseTo(materialConfig.rating.specialMention + 0.2 + materialConfig.actions.secure.health, 12);
    // Asked twice, nothing more happens; a loan that pays cannot be restructured.
    actOnLoans(catalog, grid, material, settings, [{ loan: 3, action: 'secure' }, { loan: 1, action: 'restructure' }, { loan: 1, action: 'unwatch' }, { loan: 1, action: 'renewAtMaturity' }], 2, null, out);
    expect(weak.cover).toBe(materialConfig.actions.secure.loss);
    expect(paying).toMatchObject({ stage: PAYING, modified: false, watch: false, exit: false });
    // Sold: a buyer pays for what the loan is, which for this one is special mention whatever its file says.
    expect(weak.rating).toBe(2);
    const before = grid.balance[cellOf(grid, material, weak)] as number;
    const weakCell = cellOf(grid, material, weak);
    actOnLoans(catalog, grid, material, settings, [{ loan: 3, action: 'sell' }], 3, null, out);
    const grade = gradeOf(materialConfig, T, { tier: 2, health: materialConfig.rating.specialMention + 0.2 + materialConfig.actions.secure.health, stage: PAYING });
    expect(out.sold[at('cre_owner_occ')]).toBe($(800_000));
    expect(out.proceeds[at('cre_owner_occ')]).toBe(Math.round($(800_000) * (1 - (materialConfig.actions.sale.discount[grade] as number))));
    expect(grid.balance[weakCell]).toBe(before - $(800_000));
    expect(material.loans.map((loan) => loan.id)).toEqual([1, 2]);
    expect(materialProblem(catalog, grid, material)).toBeNull();
  });

  it('loses some borrowers who are asked for more collateral', () => {
    let left = 0;
    for (let i = 0; i < 200; i++) {
      const { grid, material, make } = withLoans();
      make(1, 'ci_term', $(500_000), PAYING);
      const out = actOnLoans(catalog, grid, material, settings, [{ loan: 1, action: 'secure' }], 1, derivedRng(parseSeed('SECURE'), 'credit', 4, i), createActionResults(catalog.loans.length));
      if (material.loans.length === 0) {
        left += 1;
        expect(out.left[at('ci_term')]).toBe($(500_000));
        expect(sum(grid.balance)).toBe(0);
      }
    }
    expect(left / 200).toBeGreaterThan(materialConfig.actions.secure.leaves * 0.5);
    expect(left / 200).toBeLessThan(materialConfig.actions.secure.leaves * 1.7);
  });

  it('says when a record does not agree with its cohort', () => {
    const { grid, material, make } = withLoans();
    const loan = make(1, 'ci_term', $(500_000), PAYING);
    expect(materialProblem(catalog, grid, material)).toBeNull();
    grid.balance[cellOf(grid, material, loan)] = $(400_000);
    expect(materialProblem(catalog, grid, material)).toMatch(/kept one by one are 50000000 cents of a ci_term cohort that has 40000000 paying/);
  });
});

describe('loans kept one by one in a game', () => {
  const engine = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const own = ownWith(engine);
  const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'LARGE-1', bankName: 'Cedar Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), ...over });
  const played = (months: number, over: Partial<NewGameSetup> = {}) => {
    const game = own(engine.newGame(setup(over)));
    engine.advance(game, { target: { months }, stopOn: [] });
    return game;
  };
  const records = (game: GameState) => game.bank.loans.material.loans;

  it('makes the bank’s business loans one at a time, keeps the large ones, and repays them with their cohorts', () => {
    const game = played(36);
    const loans = records(game);
    expect(loans.length).toBeGreaterThan(5);
    expect(loans.every((loan) => loan.product === at('ci_term'))).toBe(true);
    // Older loans have paid down; none owes more than it was lent.
    for (const loan of loans) expect(loan.balance).toBeLessThanOrEqual(loan.lent);
    expect(loans.some((loan) => loan.made < 12 && loan.stage === PAYING && loan.balance < loan.lent * 0.8)).toBe(true);
    // Every invariant held every month, the records' place in their cohorts among them; and a consumer bank keeps none.
    expect(materialProblem(catalog, game.bank.loans.grid, game.bank.loans.material)).toBeNull();
    expect(records(played(24, { businessModel: 'consumer' }))).toEqual([]);
    // The same seed makes the same borrowers.
    expect(records(played(36))).toEqual(loans);
    expect(records(played(36, { seed: 'LARGE-2' })).map((loan) => loan.borrower)).not.toEqual(loans.map((loan) => loan.borrower));
  });

  it('charges off a large loan as one loan, and tells the player', () => {
    // Ten years of a business lender: some of its loans go bad, each as a whole.
    const game = own(engine.newGame(setup({ seed: 'LARGE-3' })));
    const kinds = new Set<string>();
    let charged = 0;
    let stages = new Set<number>();
    for (let month = 0; month < 120 && game.status === 'active'; month++) {
      const turn = engine.advanceMonth(game);
      for (const alert of turn.alerts) {
        kinds.add(alert.kind);
        if (alert.kind === 'largeLoanChargedOff') charged += alert.amount ?? 0;
      }
      stages = new Set([...stages, ...records(game).map((loan) => loan.stage)]);
    }
    expect(kinds.has('largeLoanBehind')).toBe(true);
    expect(kinds.has('largeLoanChargedOff')).toBe(true);
    // Its department head reviews every loan each year: a review that puts one among the criticized is told too.
    expect(kinds.has('largeLoanDowngraded')).toBe(true);
    expect(charged).toBeGreaterThan($(50_000));
    expect(stages.has(LATE.missed) || stages.has(LATE.days60)).toBe(true);
  });

  it('tells the player when borrowers asked for more collateral take their loans elsewhere', () => {
    const game = played(30);
    const paying = records(game).filter((loan) => loan.stage === PAYING);
    expect(paying.length).toBeGreaterThan(5);
    expect(engine.submitDecisions(game, { loanActions: paying.map((loan) => ({ loan: loan.id, action: 'secure' as const })) }).ok).toBe(true);
    const turn = engine.advanceMonth(game);
    const left = game.bank.loans.material.month.left;
    expect(left).toBeGreaterThan(0);
    expect(turn.alerts.filter((alert) => alert.kind === 'largeLoanLeft')).toEqual([{ kind: 'largeLoanLeft', severity: 'amber', month: 30, amount: left }]);
  });

  it('takes the settings and the actions as decisions, and shows the loans as their files have them', () => {
    const game = played(30);
    const refused = (patch: Parameters<typeof engine.submitDecisions>[1]) => engine.submitDecisions(game, patch).issues.map((issue) => `${issue.control}:${issue.code}`);
    expect(refused({ material: { program: 'weekly' } })).toEqual(['material.program:unknown']);
    expect(refused({ material: { houseLimitShare: 0.01 } })).toEqual(['material.houseLimitShare:outOfRange']);
    expect(refused({ loanActions: [{ loan: 0, action: 'review' }] })).toEqual(['loanActions.0.loan:unknown']);
    expect(refused({ loanActions: [{ loan: 1, action: 'forgive' as never }] })).toEqual(['loanActions.0.action:unknown']);
    const view = engine.materialLoans(game);
    expect(view.loans).toHaveLength(records(game).length);
    expect(view.legalLimit).toBeCloseTo(((game.bank.capital?.totalCapital ?? 0) * materialConfig.lendingLimit.shareOfCapital) / 100, 0);
    expect(view.houseLimit).toBe(view.legalLimit);
    expect(view.settings).toEqual({ program: materialConfig.review.defaultProgram, houseLimitShare: 1, participate: true });
    expect(view.total).toBeCloseTo(sum(records(game).map((loan) => loan.balance)) / 100, 2);
    expect(sum(view.byGrade.map((grade) => grade.loans))).toBe(view.loans.length);
    expect(sum(view.byKind.map((kind) => kind.share))).toBeCloseTo(1, 9);
    const first = view.loans.find((loan) => loan.stage === 'paying');
    if (!first) throw new Error('no paying loan');
    expect(first).toMatchObject({ product: 'ci_term', family: 'commercial', queued: [], dueInMonths: null });
    expect(first.actions).toEqual(['review', 'watch', 'secure', 'sell']);
    expect(first.rate).toBeGreaterThan(0.03);
    expect(materialConfig.industries.some((industry) => industry.label === first.kind)).toBe(true);

    // Sell it, put another on watch, and review every quarter with a lower limit: done when the month is played, and listed.
    const other = view.loans.find((loan) => loan.id !== first.id && loan.stage === 'paying');
    if (!other) throw new Error('no second loan');
    expect(engine.submitDecisions(game, { material: { program: 'quarterly', houseLimitShare: 0.5, participate: false }, loanActions: [{ loan: first.id, action: 'sell' }, { loan: other.id, action: 'watch' }] }).ok).toBe(true);
    expect(engine.materialLoans(game).loans.find((loan) => loan.id === first.id)?.queued).toEqual(['sell']);
    const loansBefore = game.summaries.at(-1)?.loans ?? 0;
    const turn = engine.advanceMonth(game);
    const listed = turn.changes.filter((change) => change.control.startsWith('loan.') || change.control.startsWith('material.')).map((change) => [change.control, change.to]);
    expect(listed).toEqual(expect.arrayContaining([['loan.sell', first.borrower], ['loan.watch', other.borrower], ['material.houseLimitShare', 0.5], ['material.participate', false], ['material.program', 'Every loan each quarter']]));
    expect(records(game).some((loan) => loan.id === first.id)).toBe(false);
    expect(records(game).find((loan) => loan.id === other.id)?.watch).toBe(true);
    expect(game.settings.loanActions).toEqual([]);
    expect(engine.materialLoans(game).houseLimit).toBeCloseTo(engine.materialLoans(game).legalLimit * 0.5, 0);
    // The sale took the loan off the books at a small loss, and the quarter's reviews were paid for.
    const account = (code: string) => game.bank.ledger.periods.at(-1)?.activity[catalog.chart.leafByCode.get(code) as number] as number;
    expect(account(coaConfig.roles.loanSaleGains)).toBeGreaterThan(0);
    expect(account(coaConfig.roles.loanSaleGains)).toBeLessThan(first.balance * 100 * 0.2);
    expect(account(coaConfig.roles.loanReview)).toBeGreaterThanOrEqual($(materialConfig.review.cost));
    expect(game.summaries.at(-1)?.loans ?? 0).toBeLessThan(loansBefore + $(5_000_000));
    expect(engine.materialLoans(game).month.reviews).toBeGreaterThan(0);
  });

  it('forecasts without drawing, and leaves the game’s loans as they are', () => {
    const game = played(30);
    const before = structuredClone(records(game));
    const hash = engine.hash(game);
    const forecast = engine.forecast(game, { months: 12 });
    expect(forecast.months).toHaveLength(12);
    expect(records(game)).toEqual(before);
    expect(engine.hash(game)).toBe(hash);
    // The same forecast every time: nothing in it is drawn.
    expect(engine.forecast(game, { months: 12 }).months).toEqual(forecast.months);
  });

  it('saves the loans with the game, and opens a version 21 save, which kept none', () => {
    const state = played(30);
    const loaded = engine.load(engine.save(state));
    expect(records(loaded)).toEqual(records(state));
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    engine.advanceMonth(loaded);
    engine.advanceMonth(state);
    expect(engine.hash(loaded)).toBe(engine.hash(state));

    const { stateHash: _hash, ...rest } = readSaveHeader(engine.save(state));
    const { material: _a, ...loans } = state.bank.loans;
    const { material: _b, loanActions: _c, ...settings_ } = state.settings;
    const { material: _d, loanActions: _e, ...decisions } = state.decisions as NonNullable<GameState['decisions']>;
    void [_hash, _a, _b, _c, _d, _e];
    const old = engine.load(packSave({ ...rest, saveVersion: 21 }, { ...state, bank: { ...state.bank, loans }, settings: settings_, decisions } as unknown as GameState));
    expect(records(old)).toEqual([]);
    expect(old.settings.material).toEqual(defaultMaterialSettings(catalog));
    expect(Object.keys(old.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(old.settings)).toEqual(Object.keys(state.settings));
    // Every loan it holds is a loan of its cohort; the loans it makes from here are kept one by one.
    engine.advance(old, { target: { months: 12 }, stopOn: [] });
    expect(old.status).toBe('active');
    expect(records(old).length).toBeGreaterThan(0);
  });
});
