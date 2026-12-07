import { capitalConfig, coaConfig, cohortsConfig, macroModelConfig, outlookConfig, regionalModelConfig, industryConfig, marketStructureConfig, marketDynamicsConfig, depositProducts, gameConfig, newGameConfig, liquidityConfig, loanProducts, officesConfig, opexConfig, playerDefaults, securitiesConfig, standinConfig, taxConfig, creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, tiersConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arraySections,
  CodecError,
  createEngine,
  decodeSave,
  decodeTree,
  encodeTree,
  equityRollForward,
  fingerprint,
  journalFrom,
  marketRatesFromMacro,
  money,
  packSave,
  postingsOf,
  readSaveHeader,
  regroupBytes,
  SAVE_VERSION,
  SaveError,
  type BankConfig,
  type GameState,
  type NewGameSetup,
} from '../src/index';

const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
const engine = createEngine(config, { checkInvariants: true });
const { catalog } = engine;
const played = (months: number, over: Partial<NewGameSetup> = {}): GameState => {
  const state = engine.newGame(setup(over));
  if (months > 0) engine.advance(state, { target: { months }, stopOn: [] });
  return state;
};
const withoutHash = (header: ReturnType<typeof readSaveHeader>) => {
  const rest: Partial<typeof header> = { ...header };
  delete rest.stateHash;
  return rest as Omit<typeof header, 'stateHash'>;
};
const codeOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof SaveError ? error.code : String(error);
  }
  return 'no error';
};

describe('fingerprint', () => {
  it('is stable, and changes with any byte, the order of bytes, or the length', () => {
    expect(fingerprint(new Uint8Array(0))).toMatchInlineSnapshot(`"ebb6c2283cd6e3f3"`);
    expect(fingerprint(Uint8Array.of(1, 2, 3, 4, 5, 6, 7))).toMatchInlineSnapshot(`"2cf53aa41e1b37e1"`);
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 200 }), fc.nat(), fc.integer({ min: 1, max: 255 }), (bytes, at, flip) => {
        const changed = Uint8Array.from(bytes);
        const i = at % bytes.length;
        changed[i] = (changed[i] as number) ^ flip;
        expect(fingerprint(changed)).not.toBe(fingerprint(bytes));
        expect(fingerprint(Uint8Array.of(...bytes, 0))).not.toBe(fingerprint(bytes));
      }),
    );
  });
});

describe('tree codec', () => {
  it('brings every value back bit for bit', () => {
    const tree = {
      text: 'Ünïcode ✓',
      n: 0.1 + 0.2,
      big: Number.MAX_SAFE_INTEGER,
      flags: [true, false, null],
      nested: { f64: Float64Array.of(1.5, -0, NaN, Infinity, 5e-324), f32: Float32Array.of(0.0525, -1), u8: Uint8Array.of(0, 255), empty: new Float64Array(0), list: [{ a: Int32Array.of(-7) }] },
    };
    const { json, binary } = encodeTree(tree);
    const back = decodeTree(json, binary) as typeof tree;
    expect(back).toEqual(tree);
    expect(Object.is(back.nested.f64[1], -0)).toBe(true);
    expect(back.nested.f64).toBeInstanceOf(Float64Array);
    expect(back.nested.f32).toBeInstanceOf(Float32Array);
    expect(encodeTree(back)).toEqual({ json, binary });
  });

  it('regroups the bytes of every array for the file and puts them back exactly', () => {
    const tree = { a: Float64Array.of(1.5, -2.25, 1e300, 5e-324), list: [{ b: Float32Array.of(0.0525, -1, 3) }, { c: Uint8Array.of(9, 8, 7) }], d: Int32Array.of(-7, 7), none: new Float64Array(0) };
    const { json, binary } = encodeTree(tree);
    const sections = arraySections(json);
    expect(sections).toEqual([{ offset: 0, length: 4, bytesEach: 8 }, { offset: 32, length: 3, bytesEach: 4 }, { offset: 48, length: 3, bytesEach: 1 }, { offset: 56, length: 2, bytesEach: 4 }, { offset: 64, length: 0, bytesEach: 8 }]);
    const packed = regroupBytes(binary, sections, false);
    expect(packed).toHaveLength(binary.length);
    expect(packed).not.toEqual(binary);
    // The first bytes of the four numbers come first, then their second bytes: 1.5 and -2.25 end in the same six zero bytes.
    expect(Array.from(packed.subarray(0, 8))).toEqual([binary[0], binary[8], binary[16], binary[24], binary[1], binary[9], binary[17], binary[25]]);
    // Single bytes are left as they lie.
    expect(Array.from(packed.subarray(48, 51))).toEqual([9, 8, 7]);
    expect(regroupBytes(packed, sections, true)).toEqual(binary);
    expect(decodeTree(json, regroupBytes(packed, sections, true))).toEqual(tree);
    expect(() => regroupBytes(binary.subarray(0, 20), sections, false)).toThrow(/past the end/);
    expect(() => arraySections('{"x":{"$array":["f64",0]}}')).toThrow(CodecError);
  });

  it('drops absent optional fields and refuses what it cannot hold', () => {
    expect(decodeTree(...(Object.values(encodeTree({ a: 1, b: undefined })) as [string, Uint8Array]))).toEqual({ a: 1 });
    expect(() => encodeTree({ rate: NaN })).toThrow(/state.rate is NaN/);
    expect(() => encodeTree({ when: new Map() })).toThrow(CodecError);
    expect(() => encodeTree({ $array: 1 })).toThrow(/reserved key/);
    expect(() => decodeTree('{"x":{"$array":["f64",0,4]}}', new Uint8Array(8))).toThrow(/past the end/);
    expect(() => decodeTree('{"x":{"$array":["f99",0,1]}}', new Uint8Array(8))).toThrow(CodecError);
    expect(() => decodeTree('{nope', new Uint8Array(0))).toThrow(CodecError);
  });
});

describe('save and load', () => {
  it('round-trips a game exactly, and both copies play on identically', () => {
    const state = played(30);
    const bytes = engine.save(state, '2026-12-05T10:00:00Z');
    const loaded = engine.load(bytes);
    expect(loaded).toEqual(state);
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    // Saving the loaded game gives the same file.
    expect(engine.save(loaded, '2026-12-05T10:00:00Z')).toEqual(bytes);

    engine.submitDecisions(state, { depositOffsetVsMarket: 0.002 });
    engine.submitDecisions(loaded, { depositOffsetVsMarket: 0.002 });
    engine.advance(state, { target: { months: 30 }, stopOn: [] });
    engine.advance(loaded, { target: { months: 30 }, stopOn: [] });
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    expect(loaded.summaries).toEqual(state.summaries);
  });

  it('round-trips a new game, a game with queued trades, and a failed one', () => {
    const fresh = played(0);
    engine.submitDecisions(fresh, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(28_400_000) }], modes: { securities: 'manual' } });
    expect(engine.load(engine.save(fresh))).toEqual(fresh);
    const failed = played(0, { style: 'handsOn', countyDeposits: 50_000_000 });
    engine.submitDecisions(failed, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(28_400_000) }] });
    engine.advance(failed, { target: { months: 36 }, stopOn: [] });
    expect(failed.status).toBe('failed');
    const loaded = engine.load(engine.save(failed));
    expect(loaded).toEqual(failed);
    expect(readSaveHeader(engine.save(failed)).status).toBe('failed');
  });

  it('carries a readable header', () => {
    const state = played(7);
    const header = readSaveHeader(engine.save(state, '2026-12-05T10:00:00Z'));
    expect(header).toMatchObject({ format: 'denovo-save', saveVersion: SAVE_VERSION, bankName: 'Golden State Bank', seed: 'GOLDEN-1', monthIndex: 7, status: 'active', savedAt: '2026-12-05T10:00:00Z', stateHash: engine.hash(state) });
    expect(header.catalog.loans.slice(0, 3)).toEqual(['auto_direct', 'ci_term', 'res_1st_fixed30']);
    expect(header.catalog.loans).toEqual(catalog.loans.map((p) => p.id));
    expect(readSaveHeader(engine.save(state)).savedAt).toBeNull();
  });

  it('stays small: ten years in well under a megabyte', () => {
    const bytes = engine.save(played(120));
    expect(bytes.length).toBeLessThan(400_000);
  });

  it('refuses files that are not saves, are damaged, or come from another catalog or a newer game', () => {
    const state = played(3);
    const bytes = engine.save(state);
    expect(codeOf(() => engine.load(new Uint8Array(20)))).toBe('notASave');
    expect(codeOf(() => engine.load(Uint8Array.of(1, 2, 3)))).toBe('notASave');
    expect(codeOf(() => engine.load(bytes.subarray(0, bytes.length - 40)))).toBe('corrupt');
    expect(codeOf(() => engine.load(bytes.subarray(0, 30)))).toBe('corrupt');
    for (const at of [bytes.length - 9, bytes.length >> 1, bytes.length - 200]) {
      const damaged = Uint8Array.from(bytes);
      damaged[at] = (damaged[at] as number) ^ 0x40;
      expect(codeOf(() => engine.load(damaged))).toBe('corrupt');
    }
    const header = readSaveHeader(bytes);
    const rest = withoutHash(header);
    expect(codeOf(() => engine.load(packSave({ ...rest, saveVersion: SAVE_VERSION + 1 }, state)))).toBe('newerVersion');
    expect(codeOf(() => engine.load(packSave({ ...rest, catalog: { ...rest.catalog, loans: ['ci_term'] } }, state)))).toBe('incompatible');
    // A state whose books do not tie is not accepted, even with a valid hash.
    const tampered = structuredClone(state);
    tampered.bank.deposits.balance[0] = (tampered.bank.deposits.balance[0] as number) + 100;
    expect(codeOf(() => engine.load(packSave(rest, tampered)))).toBe('corrupt');
    expect(codeOf(() => engine.load(packSave(rest, { meta: state.meta })))).toBe('corrupt');
  });

  it('opens a file of the first container, whose arrays were compressed as they lay, to the same game', () => {
    const state = played(6);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const plain = packSave(rest, state, 1);
    const regrouped = packSave(rest, state);
    expect(plain[4]).toBe(1);
    expect(regrouped[4]).toBe(2);
    // The hash is of the state, not of how the file packs it.
    expect(readSaveHeader(plain).stateHash).toBe(readSaveHeader(regrouped).stateHash);
    expect(engine.hash(engine.load(plain))).toBe(engine.hash(state));
    expect(engine.hash(engine.load(regrouped))).toBe(engine.hash(state));
    expect(codeOf(() => engine.load(packSave(rest, state, 3)))).toBe('newerVersion');
    // A plain file labelled as regrouped, or the other way round, does not pass for the game.
    const mislabelled = Uint8Array.from(plain);
    mislabelled[4] = 2;
    expect(codeOf(() => engine.load(mislabelled))).toBe('corrupt');
  });

  it('opens a version 1 save, which had no founding record or product list', () => {
    // Run by hand: a version 1 save does not say where automated pricing stood, so a game priced by policy picks that up afresh.
    const state = played(3, { style: 'handsOn' });
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const { setup: now, settings, decisions, automation: _automation, ...others } = structuredClone(state);
    void _automation;
    const strip = <T extends { loanOffered: unknown; depositOffered: unknown }>(value: T) => {
      const { loanOffered: _loans, depositOffered: _deposits, ...kept } = value;
      void _loans;
      void _deposits;
      return Object.fromEntries(Object.entries(kept).filter(([key]) => !['loanOpens', 'offices', 'fundingBand', 'loanPricingMoves', 'takenOver'].includes(key)));
    };
    const old = { ...others, setup: { bankName: now.bankName, homeState: now.homeState, countyDeposits: now.countyDeposits }, settings: strip(settings), decisions: decisions && strip(decisions) };
    const loaded = engine.load(packSave({ ...rest, saveVersion: 1 }, old));
    expect(loaded.setup).toEqual({ bankName: 'Golden State Bank', homeState: 'CA', countyName: '', homeCounty: null, countyDeposits: 2_000_000_000, charter: 'stateNonmember', charterNumber: 0, businessModel: null, volatility: 'historical' });
    expect(loaded).toEqual({ ...state, setup: loaded.setup });
    // It plays on exactly as the game it came from.
    engine.advance(state, { target: { months: 6 }, stopOn: [] });
    engine.advance(loaded, { target: { months: 6 }, stopOn: [] });
    expect(loaded.summaries).toEqual(state.summaries);
  });

  it('opens a version 14 save, whose loans did not keep the rate each was made at', () => {
    const state = played(7);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const { firstCoupon: _first, ...grid } = state.bank.loans.grid;
    const { matured: _matured, ...flows } = state.bank.loans.flows;
    void _first;
    void _matured;
    const loaded = engine.load(packSave({ ...rest, saveVersion: 14 }, { ...state, bank: { ...state.bank, loans: { ...state.bank.loans, grid, flows } } }));
    // None of these loans has had its rate set again, so what each cohort pays is what it was made at: the game is the one played natively.
    expect(engine.hash(loaded)).toBe(engine.hash(state));
    expect(Array.from(loaded.bank.loans.grid.firstCoupon ?? [])).toEqual(Array.from(state.bank.loans.grid.coupon));
    expect(Array.from(loaded.bank.loans.flows.matured)).toEqual(Array.from(state.bank.loans.flows.matured, () => 0));
  });

  it('opens a version 16 save, which had no credit model', () => {
    const state = played(7);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const { value: _value, risk: _risk, severity: _severity, ...grid } = state.bank.loans.grid;
    const { credit: _credit, ...others } = state;
    void [_value, _risk, _severity, _credit];
    const loaded = engine.load(packSave({ ...rest, saveVersion: 16 }, { ...others, bank: { ...state.bank, loans: { ...state.bank.loans, grid } } }));
    // Its loans are taken as made on ordinary terms, with collateral worth what it was: where there is a balance, and only there.
    const held = Array.from(state.bank.loans.grid.balance, (balance) => (balance !== 0 ? 1 : 0));
    expect(Array.from(loaded.bank.loans.grid.value ?? [])).toEqual(held);
    expect(Array.from(loaded.bank.loans.grid.severity ?? [])).toEqual(held);
    expect(Array.from(loaded.bank.loans.grid.risk ?? [])).toEqual(held.map(() => 0));
    expect(loaded.credit).toEqual({ factor: catalog.credit.pdModels.map(() => 0), area: null, local: catalog.loans.map(() => 0) });
    // It is laid out as a game of today is, and plays on.
    expect(Object.keys(loaded)).toEqual(Object.keys(state));
    expect(Object.keys(loaded.bank.loans.grid)).toEqual(Object.keys(state.bank.loans.grid));
    engine.advance(loaded, { target: { months: 6 }, stopOn: [] });
    expect(loaded.status).toBe('active');
  });

  it('opens a version 17 save, whose loans were never behind and whose allowance had no forecast', () => {
    const state = played(7);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const { late: _late, made: _made, lost: _lost, ...grid } = state.bank.loans.grid;
    const { recovered: _a, liquidated: _b, curedInterest: _c, provisionUnfunded: _d, allowanceBegin: _e, unfunded: _f, recoveries: _g, vintages: _h, ...held } = state.bank.loans;
    // Nothing is in foreclosure where no loan was ever behind: what today's game reckons of that collateral goes with the stages.
    const loans = { ...held, workouts: { ...held.workouts, foreclosing: held.workouts.foreclosing.map(() => 0) } };
    const { allowance: _i, ...settings } = state.settings;
    const { allowance: _j, ...decisions } = state.decisions as NonNullable<GameState['decisions']>;
    void [_late, _made, _lost, _a, _b, _c, _d, _e, _f, _g, _h, _i, _j];
    // As the version before had it: every loan paying, and the allowance moved only by the provision and by net charge-offs.
    const before = Float64Array.from(loans.allowance, (held, p) => held - (loans.provision[p] as number) + (loans.chargedOff[p] as number));
    const loaded = engine.load(packSave({ ...rest, saveVersion: 17 }, { ...state, bank: { ...state.bank, loans: { ...loans, grid } }, settings, decisions }));
    expect(Array.from(loaded.bank.loans.grid.late ?? [1]).every((amount) => amount === 0)).toBe(true);
    expect(Array.from(loaded.bank.loans.grid.made ?? [])).toEqual(Array.from(state.bank.loans.grid.balance));
    expect(Array.from(loaded.bank.loans.grid.lost ?? [1]).every((amount) => amount === 0)).toBe(true);
    expect(Array.from(loaded.bank.loans.allowanceBegin)).toEqual(Array.from(before));
    expect(loaded.settings.allowance).toEqual({ overlay: 0, adverseWeight: 0, severelyAdverseWeight: 0 });
    expect(loaded.decisions?.allowance).toEqual(loaded.settings.allowance);
    // It is laid out as a game of today is, and plays on with every invariant.
    expect(Object.keys(loaded.bank.loans)).toEqual(Object.keys(state.bank.loans));
    expect(Object.keys(loaded.bank.loans.grid)).toEqual(Object.keys(state.bank.loans.grid));
    expect(Object.keys(loaded.settings)).toEqual(Object.keys(state.settings));
    engine.advance(loaded, { target: { months: 6 }, stopOn: [] });
    expect(loaded.status).toBe('active');
  });

  it('migrates one version at a time and refuses versions it has no path from', () => {
    const state = played(3);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    expect(codeOf(() => decodeSave(catalog, packSave({ ...rest, saveVersion: 0 }, state)))).toBe('noMigration');
    const steps: number[] = [];
    const migrated = decodeSave(catalog, packSave({ ...rest, saveVersion: SAVE_VERSION - 2 }, state), {
      [SAVE_VERSION - 2]: (tree) => (steps.push(SAVE_VERSION - 2), tree),
      [SAVE_VERSION - 1]: (tree) => (steps.push(SAVE_VERSION - 1), tree),
    });
    expect(steps).toEqual([SAVE_VERSION - 2, SAVE_VERSION - 1]);
    expect(migrated).toEqual(state);
  });
});

describe('journal retention', () => {
  it('keeps two years of postings and every month of statements', () => {
    const state = played(60);
    const { ledger } = state.bank;
    expect(journalFrom(ledger)).toBe(36);
    expect(ledger.journal[0]?.id).toBe(ledger.journalOffset);
    expect(ledger.periods.length).toBe(61);
    expect(postingsOf(catalog.chart, ledger, '1120', 59, 59).length).toBeGreaterThan(5);
    expect(postingsOf(catalog.chart, ledger, '1120', 0, 10)).toEqual([]);
    // The statement of changes in equity still adds up over the whole life of the bank.
    const roll = equityRollForward(catalog.chart, ledger, 0, 59);
    roll.accounts.forEach((_, c) => {
      const moves = roll.rows.slice(0, -1).reduce((a, r) => a + (r.amounts[c] as number), 0);
      expect(roll.rows[roll.rows.length - 1]?.amounts[c]).toBe(moves);
    });
  });
});

// Re-pinned 2026-12-05 with the review of Phase 1 (docs/spec/24, "Review of Phases 0 and 1"): securities and
// certificates now earn interest for their whole term, the quarterly tax payment is made ahead of the funding step,
// and overnight borrowing covers its own interest. Results changed; the layout of the state did not.
// Re-pinned again 2026-12-05 with the regional economy (docs/spec/24, Phase 2): the state gained a `regional`
// field, empty in these games. Results did not change: without the field the hashes are the ones pinned before.
// Re-pinned 2026-12-05 with the other banks (docs/spec/24, Phase 3): the state gained an `industry` field, empty in
// these games. Results did not change: hashed without the field, both games gave the hashes pinned before.
// Re-pinned again the same day with the county markets: a `markets` field, empty here, and the same check made.
// And again with the bank's own place in the markets: a `franchise` field and the home county's position, both empty here; same check.
// And with offices to open: an empty list in the settings and in the month's decisions; hashed without them both games gave the hashes pinned before.
// Re-pinned 2026-12-05 with pricing by policy (docs/spec/24, Phase 3): results changed. This game leaves loan pricing to a policy, which now
// answers to the bank's funding. Games run entirely by hand were checked against the code before and are unchanged to the bit.
// Re-pinned 2026-12-06 with loan repricing (docs/spec/24, Phase 4 stage 1): the bank's loan grid gained the rate each cohort was made at
// (`firstCoupon`) and its month the balloons paid off (`flows.matured`). Results did not change: none of these loans resets or comes due,
// and hashed without the two fields both games gave the hashes pinned before.
// Re-pinned 2026-12-06 with the loan catalog (docs/spec/24, Phase 4 stage 2): results changed. A loan's fee is no longer income when the loan
// is made: it is carried as not yet earned and comes into interest income over the loan's life. The state also gained the fees not yet
// earned by product, and for each of the catalog's 34 loan products its cohorts, its settings and whether the bank is adding it.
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
// Re-pinned 2026-12-06 with loan sales, guaranteed lending, lending partners and participations (docs/spec/24, Phase 4 stage 9): results
// changed a little. The bank is now paid for servicing the parts of its loans that other banks took because they were over its own limit
// (the first in month 34 of the game below, $53; to month 33 its ledger is what it was to the cent). The state also gained five loan
// products, the loans held for sale, the approvals, the partner programs and the parts of loans on offer, and the settings for them.
// Re-pinned 2026-12-07 with policies and department heads for lending and credit (docs/spec/24, Phase 4 stage 10): results changed. In
// these games loan pricing follows a policy, which now tightens credit standards when loans fall behind and holds pricing to a floor
// on return; mortgages are sold by a rule; and department heads run workouts (on a program, which now costs staff time and keeps some
// borrowers behind) and the loans kept one by one. The state gained the modes of four areas, the policies and what they carry. A game
// run entirely by hand was checked against the commit before: its ledger is what it was to the cent through 60 months.
describe('golden hashes', () => {
  it('reproduces the same state from the same seed and decisions at 24 and 120 months', () => {
    const state = played(0);
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.03, cd_12m: 0.041 }, loanPricingLevel: { ci_term: 2 }, loanStandardsLevel: { auto_direct: 4 }, cblrElected: true });
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    expect(engine.hash(state)).toMatchInlineSnapshot(`"0da9cd80c0bb9050"`);
    engine.submitDecisions(state, { orders: [{ kind: 'sell', classIndex: 1, share: 0.25 }], securitiesPolicy: { maturityMonths: 60 } });
    engine.advance(state, { target: { months: 96 }, stopOn: [] });
    expect(state.meta.monthIndex).toBe(120);
    expect(state.status).toBe('active');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"70c6115a0538538f"`);
  });
});

describe('a save and the catalog it is opened on', () => {
  it('opens a game saved when the catalog had fewer loan products and accounts, and plays it on unchanged', () => {
    // The catalog as it was: three loan products, and a chart without the accounts of the others or the groups only they fill.
    const three = loanProducts.slice(0, 3);
    const gone = new Set(loanProducts.slice(3).map((p) => p.ledger.balance));
    const kept = coaConfig.accounts.filter((account) => !gone.has(account.code));
    const accounts = kept.filter((account) => account.callReport !== undefined || account.class !== undefined || kept.some((other) => other.code !== account.code && other.code.startsWith(account.code)));
    const models = { consumer: { ...newGameConfig.businessModels.consumer, loans: ['auto_direct', 'res_1st_fixed30'] }, commercial: { ...newGameConfig.businessModels.commercial, loans: ['ci_term'] } };
    const older = createEngine({ ...config, loanProducts: three, coa: { ...coaConfig, accounts }, newGame: { ...newGameConfig, businessModels: models } }, { checkInvariants: true });
    expect(older.catalog.chart.leaves.length).toBeLessThan(catalog.chart.leaves.length);
    const was = older.newGame(setup());
    older.advance(was, { target: { months: 7 }, stopOn: [] });
    const opened = engine.load(older.save(was));
    // Every balance is where its account now sits; the loan book has room for every product and holds what it held.
    for (const account of older.catalog.chart.leaves) expect(opened.bank.ledger.balances[catalog.chart.leafByCode.get(account.code) as number]).toBe(was.bank.ledger.balances[account.leaf]);
    expect(opened.bank.loans.grid.products).toBe(catalog.loans.length);
    expect(Array.from(opened.bank.loans.grid.balance.subarray(0, was.bank.loans.grid.cells))).toEqual(Array.from(was.bank.loans.grid.balance));
    expect(opened.bank.loans.grid.balance.subarray(was.bank.loans.grid.cells).every((held) => held === 0)).toBe(true);
    // It offers what it offered, and none of the products that have come since.
    expect(opened.settings.loanOffered).toEqual(catalog.loans.map((_, i) => i < 3));
    expect(opened.settings.loanPricingLevel).toHaveLength(catalog.loans.length);
    expect(opened.decisions?.loanOpens).toEqual(catalog.loans.map(() => -1));
    // Statements of the months already played read as they did.
    expect(opened.bank.ledger.periods.at(-1)?.netIncome).toBe(was.bank.ledger.periods.at(-1)?.netIncome);
    // And it plays on exactly as the game it came from.
    older.advance(was, { target: { months: 8 }, stopOn: [] });
    engine.advance(opened, { target: { months: 8 }, stopOn: [] });
    expect(opened.summaries).toEqual(was.summaries);
    // A catalog that has lost a product, or an account, cannot open what was saved with it.
    expect(codeOf(() => older.load(engine.save(played(2))))).toBe('incompatible');
  });

  it('refuses a save whose products have changed shape, though their names have not', () => {
    const bytes = engine.save(played(4));
    const reshaped = (over: Partial<BankConfig>) => createEngine({ ...config, ...over }, { checkInvariants: true });
    const longerCd = reshaped({ depositProducts: depositProducts.map((p) => (p.id === 'cd_3m' ? { ...p, termMonths: 4 } : p)) });
    expect(codeOf(() => longerCd.load(bytes))).toBe('incompatible');
    const longerNotes = reshaped({ securities: { ...securitiesConfig, classes: securitiesConfig.classes.map((c) => (c.id === 'ust_note' ? { ...c, maxMaturityMonths: 180 } : c)) } });
    expect(codeOf(() => longerNotes.load(bytes))).toBe('incompatible');
    const moreVintages = reshaped({ cohorts: { ...cohortsConfig, playerVintageQuarters: cohortsConfig.playerVintageQuarters + 1 } });
    expect(codeOf(() => moreVintages.load(bytes))).toBe('incompatible');
    // Fewer vintages than the longest balloon needs is no catalog at all.
    expect(() => reshaped({ cohorts: { ...cohortsConfig, playerVintageQuarters: cohortsConfig.playerVintageQuarters - 1 } })).toThrow(/a balloon at 120 months is beyond the 39 quarters/);
    expect(engine.load(bytes).meta.monthIndex).toBe(4);
  });

  it('refuses a state whose parts disagree with each other or with the header', () => {
    const state = played(3);
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    expect(codeOf(() => engine.load(packSave({ ...rest, monthIndex: 9 }, state)))).toBe('corrupt');
    expect(codeOf(() => engine.load(packSave({ ...rest, seed: 'OTHER' }, state)))).toBe('corrupt');
    const ahead = structuredClone(state);
    ahead.meta.monthIndex = (ahead.meta.monthIndex + 1) as typeof ahead.meta.monthIndex;
    expect(codeOf(() => engine.load(packSave({ ...rest, monthIndex: 4 }, ahead)))).toBe('corrupt');
    const short = structuredClone(state);
    short.settings.depositRates.pop();
    expect(codeOf(() => engine.load(packSave(rest, short)))).toBe('corrupt');
  });

  it('gives a migrated version 1 save the same fingerprint as the game played natively', () => {
    const state = played(3, { style: 'handsOn' });
    const rest = withoutHash(readSaveHeader(engine.save(state)));
    const added = ['loanOffered', 'depositOffered', 'loanOpens', 'offices', 'fundingBand', 'loanPricingMoves', 'takenOver'];
    const without = (value: object) => Object.fromEntries(Object.entries(value).filter(([key]) => !added.includes(key)));
    // The same game as version 1 wrote it, part for part in the same order.
    const old = Object.fromEntries(
      Object.entries(structuredClone(state)).filter(([key]) => key !== 'automation').map(([key, value]) => {
        if (key === 'setup') return [key, { bankName: state.setup.bankName, homeState: state.setup.homeState, countyDeposits: state.setup.countyDeposits }];
        if (key === 'settings' || (key === 'decisions' && value)) return [key, without(value as object)];
        return [key, value];
      }),
    );
    const loaded = engine.load(packSave({ ...rest, saveVersion: 1 }, old));
    // The founding record differs (a version 1 game had none); everything else is laid out identically.
    expect(engine.hash({ ...loaded, setup: state.setup })).toBe(engine.hash(state));
  });
});
