import {beforeCards} from './pre-card-layout';
import {beforeCommunity,beforeInsurance,beforeUnderwriting,beforeSyndications,beforeSwaps,beforeTrust,beforeCorrespondent,previousBooks} from './previous-books';
import { bankConfig, cohortsConfig, depositProducts, securitiesConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arraySections,
  CodecError,
  createEngine,
  houseWaterfall,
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
import { COSTLY } from './costly-config';

const config = bankConfig;
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup = (over: Partial<NewGameSetup> = {}): NewGameSetup => ({ seed: 'GOLDEN-1', bankName: 'Golden State Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates, ...over });
const engine = createEngine(config, { checkInvariants: true });
/** A bank that burns its cash, for a game that fails. */
const costly = createEngine(COSTLY, { checkInvariants: true });
/** A waterfall of the bank's overnight lines and the sale of its securities alone: nothing sold through brokers, and nothing borrowed against what it holds to maturity. */
const LINES_ONLY = houseWaterfall(engine.catalog).map((entry) => ({ step: entry.step, use: entry.step === 'fedFunds' || entry.step === 'sellSecurities' }));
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
    const failed = costly.newGame(setup({ style: 'handsOn', countyDeposits: 50_000_000 }));
    costly.submitDecisions(failed, { orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(28_400_000) }], waterfall: LINES_ONLY });
    costly.advance(failed, { target: { months: 36 }, stopOn: [] });
    expect(failed.status).toBe('failed');
    const loaded = costly.load(costly.save(failed));
    expect(loaded).toEqual(failed);
    expect(readSaveHeader(costly.save(failed)).status).toBe('failed');
  });

  it('carries a readable header', () => {
    const state = played(7);
    const header = readSaveHeader(engine.save(state, '2026-12-05T10:00:00Z'));
    expect(header).toMatchObject({ format: 'denovo-save', saveVersion: SAVE_VERSION, bankName: 'Golden State Bank', seed: 'GOLDEN-1', monthIndex: 7, status: 'active', savedAt: '2026-12-05T10:00:00Z', stateHash: engine.hash(state) });
    expect(header.catalog.loans.slice(0, 3)).toEqual(['auto_direct', 'ci_term', 'res_1st_fixed30']);
    expect(header.catalog.loans).toEqual(catalog.loans.map((p) => p.id));
    expect(readSaveHeader(engine.save(state)).savedAt).toBeNull();
  });

  it('refuses a valid body whose header describes a different bank or status', () => {
    const state = played(3);
    const header = withoutHash(readSaveHeader(engine.save(state)));
    for (const change of [{ bankName: 'Other Bank' }, { status: 'failed' }] as const) {
      expect.soft(codeOf(() => engine.load(packSave({ ...header, ...change }, state)))).toBe('corrupt');
    }
  });

  it('requires closure to agree with the last close and the operating status', () => {
    const state = played(3);
    const header = withoutHash(readSaveHeader(engine.save(state)));
    const failure = { month: 2, reason: 'capital' };
    for (const broken of [
      { ...state, failure },
      { ...state, status: 'failed' as const, failure: null },
      { ...state, status: 'failed' as const, failure: { ...failure, month: 1 } },
      { ...state, status: 'failed' as const, failure: { ...failure, reason: 'unknown' } },
    ]) {
      const bytes = packSave({ ...header, status: broken.status }, broken);
      expect.soft(codeOf(() => engine.load(bytes))).toBe('corrupt');
    }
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
    // 2026-12-08 (Phase 6 stage 3): a flipped bit can fall where the compressor's decoder never looks (a code length of a symbol the
    // stream does not use), so that the file decodes to the very same game; damage is refused, or changes nothing of the game.
    for (const at of [bytes.length - 9, bytes.length >> 1, bytes.length - 200]) {
      const damaged = Uint8Array.from(bytes);
      damaged[at] = (damaged[at] as number) ^ 0x40;
      const code = codeOf(() => engine.load(damaged));
      if (code === 'no error') expect(engine.hash(engine.load(damaged))).toBe(engine.hash(state));
      else expect(code).toBe('corrupt');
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

  it('refuses a save of an older version, an older container, or another catalog: none is migrated before the beta', () => {
    const state = played(3);
    const bytes = engine.save(state);
    const rest = withoutHash(readSaveHeader(bytes));
    for (const saveVersion of [1, SAVE_VERSION - 1]) expect(codeOf(() => engine.load(packSave({ ...rest, saveVersion }, state)))).toBe('olderVersion');
    expect(() => engine.load(packSave({ ...rest, saveVersion: SAVE_VERSION - 1 }, state))).toThrow(/made by an earlier build/);
    // The container: the byte after the four that name the file.
    const container = (version: number) => {
      const relabelled = Uint8Array.from(bytes);
      relabelled[4] = version;
      return relabelled;
    };
    expect(bytes[4]).toBe(2);
    expect(codeOf(() => engine.load(container(1)))).toBe('olderVersion');
    expect(codeOf(() => engine.load(container(3)))).toBe('newerVersion');
    // A catalog that has gained or lost a loan product, an account or an economic series since the save was written.
    const fewer = <T,>(list: readonly T[]) => list.slice(0, -1);
    expect(codeOf(() => engine.load(packSave({ ...rest, catalog: { ...rest.catalog, loans: fewer(rest.catalog.loans) } }, state)))).toBe('incompatible');
    expect(codeOf(() => engine.load(packSave({ ...rest, catalog: { ...rest.catalog, accounts: fewer(rest.catalog.accounts) } }, state)))).toBe('incompatible');
    expect(codeOf(() => engine.load(packSave({ ...rest, catalog: { ...rest.catalog, macro: fewer(rest.catalog.macro ?? []) } }, state)))).toBe('incompatible');
    expect(engine.load(bytes)).toEqual(state);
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
// Re-pinned 2026-12-07 with wholesale deposits, fees and interchange (docs/spec/24, Phase 5 stage 4): results changed. Every bank now
// earns service charges and debit card interchange on the checking accounts its balances come to, and pays what the cards cost. The
// state gained the fee state, the fee levels, the settings for what is raised in Treasury and two accounts. With fees and cards
// switched off in the config, this game, the one of economy-game.test.ts and a third were set beside the commit before: every month's
// summary, the ledger and deposits by product the same to the cent through 120 months.
// Re-pinned 2026-12-07 with wholesale funding and the contingency plan (docs/spec/24, Phase 5 stage 5): the state changed and the
// results did not. The state gained the bank's borrowings (the Home Loan Bank and its stock, repurchase agreements, the discount
// window, federal funds sold), the settings of funding (membership, the waterfall, advances asked for, what spare cash does, the
// limits) and five accounts. This game, one run by hand, one as a commercial lender opens and the game of economy-game.test.ts were
// set beside the commit before: every month's summary, the ledger and deposits by product the same to the cent through 120 months.
// Re-pinned 2026-12-07 with securities in depth and capital all in (docs/spec/24, Phase 5 stage 6): the state changed and the results
// did not. The state gained the securities book's records (what was bought of each pool, what is frozen of securities moved to held
// to maturity, when held to maturity opens again, the month's figures), the investing rule's mix and method, the investment policy,
// capital all in, the credit spread among the market rates and six accounts. This game, one run by hand that buys an agency debenture
// to hold to maturity, one as a commercial lender opens and the game of economy-game.test.ts were set beside the commit before: every
// month's summary, alerts, the ledger and deposits by product the same to the cent through 120 months.
// Re-pinned 2026-12-07 with interest-rate risk and the loan terms Phase 4 left (docs/spec/24, Phase 5 stage 7): the state changed and the
// results did not. The state gained how each loan cohort is written (the months its payments were worked out over, a floor, the share at
// a floating rate, a prepayment penalty) and the same for loans waiting to close, the index floating shares follow, the month's
// prepayment penalties, the board's limits on interest-rate risk and where the bank stood against them, what is assumed of deposits
// without a term and how fast they have been leaving. This game, the game of economy-game.test.ts, one run by hand as a commercial
// lender and one run by department heads were set beside the commit before: every month's summary, the ledger and the alerts, but for
// the two kinds the stage adds, are the same to the cent through 120 months, and so is a forecast from the last of them.
// Re-pinned 2026-12-07 with hedges (docs/spec/24, Phase 5 stage 8): the state changed and the results did not. The state gained the
// book of hedges, the orders queued for them, the share of mortgages sold forward and what of the loans held for sale is, and eight
// accounts. This game, the game of economy-game.test.ts and one run by department heads as a commercial lender were set beside the
// commit before: every month's summary, alerts, ledger by account and deposits by product are the same to the cent through 120 months
// (the third bank fails in month 111 at both), and so is a forecast of 24 months from the end of the first two.
// Re-pinned 2026-12-08 with deposit runs (docs/spec/24, Phase 5 stage 9): the state changed and the results did not. The state gained
// the alarm among depositors, the emergency facility, and the bank's run score with its terms, its capital as last reported and the
// run under way. This game, the game of economy-game.test.ts, one as a commercial lender run by its department heads and one in the
// Chair's style were set beside the commit before: every month's summary, alerts, ledger by account and deposits by product are the
// same to the cent through 120 months (the third bank fails in month 107 at both), and so is a forecast of 24 months from the end of
// the others.
// Re-pinned 2026-12-08 with Policy and Delegated modes for the treasury (docs/spec/24, Phase 5 stage 10): results changed. The state
// gained the policies of deposit pricing, funding and interest-rate risk, the new area, and what their rules order each month. A bank
// in the Balanced style, as this one is, now prices its deposits at the middle bank of its market, joins the Home Loan Bank once it
// has borrowed overnight, lends no further than the board's limits on liquidity leave, and has swaps written to stay inside the limits
// on interest-rate risk. Four games run by hand (one with frozen rates, one with an economy, a household and a commercial lender in
// the county markets) were set beside the commit before: every month's summary, alerts and the ledger by account are the same to the
// cent through 120 months, and so is a forecast of 12 months from the end.
// Re-pinned 2026-12-08 at Phase 5's acceptance (docs/spec/24, Phase 5 stage 12): results changed. Operating costs were fitted to
// what seeded banks of like size spend (costs/opex.json, a fixed $1.45 million a year where it was $4.24 million), so every game
// spends less; and the state gained the deposit book's outflow to money market funds and the flags of two new alerts.
// Re-pinned 2026-12-08 with capital in full (docs/spec/24, Phase 6 stage 1): results changed. The bank elects the community bank
// leverage ratio and, qualifying, no longer pays for the risk-based schedule of its reports ($20,000 a year off professional fees);
// the state gained the framework's quarters of grace, the flag of the targets' alert, the bank's own capital targets, the risk-based
// ratios of each month's summary, and the buffer and what is off the balance sheet in its capital.
// Re-pinned 2026-12-08 with CAMELS and examinations (docs/spec/24, Phase 6 stage 2): results changed. The bank is examined from its
// twelfth month and pays for each exam in its month (fees on the professional line); the state gained the exam record, each month's
// net charge-offs in its summary, the other banks' ratings and exam months, and the regulation stream of the seed.
// Re-pinned 2026-12-08 with compliance programs and findings (docs/spec/24, Phase 6 stage 3): results changed. Examiners' findings
// come of every exam, and one on a compliance program costs its remediation; the state gained the programs, the findings, civil
// money penalties, two accounts and the hedges' share accounted for as hedges. The default game of `pnpm sim:run` was set beside the
// commit before by account code: the same to the cent until the report of its first exam.
// Re-pinned 2026-12-08 with enforcement and the de novo plan (docs/spec/24, Phase 6 stage 4): results changed. The projection of
// the bank as it opens, its deposits priced over the market, is its approved business plan; it outgrows the plan's band in its 17th
// month and is held to it through its third year (the same to the cent until then); the state gained the plan, the enforcement
// record, the capital directive in its capital and the other banks' actions.
// Re-pinned 2026-12-08 with the Community Reinvestment Act (docs/spec/24, Phase 6 stage 5): the state changed and the results did
// not. The state gained the bank's evaluations and the record since its last, its outreach and community development (at the
// standard, which the operating cost lines hold), and the other banks' ratings. Four games (this one, the economy's, a household
// and a commercial lender in the county markets) were set beside the commit before: every month's summary, alerts but the new
// report, change list and the ledger by account code are the same to the cent through 120 months.
// Re-pinned 2026-12-09 with applications and charters (docs/spec/24, Phase 6 stage 6): the state changed and the results did not.
// The state gained the bank's applications (pending and decided, the waiver, membership granted), the months it owed at the
// discount window short of capital, and the month a branch is approved; this game, which never joins the Home Loan Bank, was set
// beside the commit before by account code: every month's summary, alerts and the ledger are the same to the cent through 120
// months. The economy's game joins two months later than it did, its membership now an application (economy-game.test.ts).
// Re-pinned 2026-12-09 with deposit insurance, the fund and the size thresholds (docs/spec/24, Phase 6 stage 7): the state changed
// and the results did not. The state gained how the FDIC prices the bank for the quarter and its month's assessment, its assets at
// each quarter end and the thresholds it stands over, and the other banks' rates, step costs and fund. This game, priced at nine
// basis points while newly insured and five on the scorecard after, was set beside the commit before by account code: every month's
// summary and the ledger are the same to the cent through 120 months (its alerts gain the move to the scorecard in its 60th month).
// The economy's game is the same to the cent through its 75th month, then pays a problem bank's rate (economy-game.test.ts).
// Re-pinned 2026-12-09 with failure and resolution (docs/spec/24, Phase 6 stage 8): the state changed and the results did not. The
// state gained the systemic risk exception's months, a special assessment levied on the bank, and the other banks' closures, owners
// and records; neither pinned game has other banks. Both were set beside the commit before by account code: every month's summary,
// alerts and the ledger are the same to the cent through 120 months.
// Re-pinned 2026-12-09 with Policy and Delegated modes for Phase 6 (docs/spec/24, Phase 6 stage 10): the state changed and the
// results did not. The settings gained compliance as a decision area (a department head's in the Balanced style), its policy and
// the lending policy's cap on commercial real estate; the month's decisions gained the growth gate and why the compliance rule
// raised a program. Both pinned games were set beside the commit before by account code: every month's summary, alerts, change
// list and the ledger are the same to the cent through 120 months (their capital never nears their targets or the cap).
// Re-pinned 2026-12-10 with staff (docs/spec/24, Phase 7 stage 1): results changed. Salaries and benefits are built from the
// bank's people by function in place of the fixed line, what its lenders close bounds what closes in place of each office's
// capacity, and a loan officer is paid 1% of every first mortgage closed in place of the commission on one sold.
// Re-pinned 2026-12-10 with premises, vendors and the back office (docs/spec/24, Phase 7 stage 2): results changed. Every
// expense line but marketing is built from the bank's head office and offices, platforms, back office, board and what each
// person and account costs; the compliance programs and the thresholds are part people, part vendors. The state gained
// `operations` and the settings the back office's sourcing.
// Re-pinned 2026-12-11 with customers (docs/spec/24, Phase 7 stage 3): results changed. Customers are counted, their
// relationships slow attrition and soften a rate gap, primary customers spend more on their cards; the state gained
// `customers` and the term sheet a deposit relationship.
// Re-pinned 2026-12-11 with satisfaction, fees and features (docs/spec/24, Phase 7 stage 4): results changed. Two scores of
// satisfaction move how fast customers leave, how hard a rate gap speeds it, the pull on new money and loans, cross-sell,
// loans paid off and a run's severity; fees are schedules; the other banks' satisfaction is a change from the start. The
// state gained `satisfaction`, three arrays of the other banks' and the settings the fee schedules and features.
// Re-pinned 2026-12-11 with marketing and brand (docs/spec/24, Phase 7 stage 5): results changed. The marketing line, which kept a
// fit of its own, is the budget's spend; outreach and community development cost their level's share of the standard in full; the state
// gained `marketing`, two arrays of the other banks' and the settings of marketing and its creative refreshed.
// Re-pinned 2026-12-11 with technology, operational losses and incidents (docs/spec/24, Phase 7 stage 6): results changed. Each platform
// is priced at its tier and age, the bank loses a base rate to what it runs on every month and meets incidents drawn at their odds, a
// new account holds them, and examiners read a function held short and the back office; the state gained `technology` and `incidents`
// and the settings the platforms' tiers, the upgrades and the platforms to refresh.
// Re-pinned 2026-12-12 with branches and facilities (docs/spec/24, Phase 7 stage 7): results changed. The first branch's fit-out is
// bought at opening and depreciated, the head office's capitalized, software capitalized and amortized; the state gained `premises`,
// the guest its limited offices and their condition, and the settings what is done with offices and the head office.
// Re-pinned 2026-12-12 with Policy and Delegated modes for Phase 7's areas (docs/spec/24, Phase 7 stage 9): results changed from the 37th
// month. Every month's summary, alerts and the ledger by account code are the commit before's to the cent through the 36th; this bank,
// in the Balanced style and outside the county markets, has then lost money for a year past its de novo period, and the department head
// that now runs staffing runs every function but lending lean. The state gained five areas' modes and policies and what their rules carry.
describe('golden hashes', () => {
  // Re-pinned 2026-12-14 for P75.4. The new accounts, opening reserve, paired tax schedules and
  // closing rates change saved state. Treasury relief, OCI remeasurement and the release test change earnings.
  // 2026-12-15 P75.10.17–19. Treasury income on both returns and v58 tax histories
  // change the 24-month state. Capacity limits and cash settlements change later earnings.
  // 2026-12-16 8.2, v59. Only the private register changes either standalone pin.
  // 2026-12-16 8.3, v60. Only retained reporting schedules change standalone state.
  // 2026-12-16 8.5, v62. Removing governance must reproduce the v61 hash exactly.
  // Verify both earlier bodies, including every ledger period, alongside the new layout.
  // 2026-12-25 9.33, v116. With no company failing, every body of Stage 32 and before it, to the last bit. The game as it is played is pinned below.
  // 2026-12-26, Stage 34, repairs 1 and 2 (the reserve on loans one payment behind, all the interest a borrower owes; the owner, 25 December 2026):
  // the game's results change, so every hash below is set again. Each older body is now the repaired game with that stage's columns taken off: it still
  // shows that the stage added only what it says. That those bodies are the ones earlier stages shipped is proved up to Stage 33's commit, ff190407,
  // where all of them pass. Stage 34's records keep every hash as it was there, after each repair, and as it is (golden-on-stage-33.json). The game was 845a033c7f1eeedd and 4feb01eb8ba3b910 (repair 1 alone: d671ed81295b2f6e and c1d0e40571c83991).
  it('reproduces the same state from the same seed and decisions at 24 and 120 months', () => {
    const engine = createEngine({ ...config, shocks: { ...config.shocks, suppliers: { ...config.shocks.suppliers, drawn: false } } }, { checkInvariants: true });
    const state = engine.newGame(setup());
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.03, cd_12m: 0.041 }, loanPricingLevel: { ci_term: 2 }, loanStandardsLevel: { auto_direct: 4 }, cblrElected: true });
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    // 2026-12-17, v65. Empty schedules and seven unused leaves only.
    // 2026-12-17, 8.9, v66. The valuation archive alone separates v65.
    // 2026-12-17, 8.10, v67. Remove only the unused common book to verify v66.
    // 2026-12-19 9.10, v81. Only appended marketing and holding positions.
    // 2026-12-20 v96, 9.18. Remove just the unused settlement leaves to recover v95.
    // 2026-12-20 9.24, exact prior payload without three unused leaves.
    expect(engine.hash(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))))).toBe('f0cecf11ee0bf78f');
    const v95at24=beforeCorrespondent(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))));
    expect(engine.hash(v95at24)).toBe('18e6e651de629f15');
    const v65at24 = beforeCards(v95at24);
    expect(engine.hash(v65at24)).toBe('482ba005691a40f1');
    // 2026-12-18 9.5, v74. Remove only read-only attribution to reproduce v73.
    Reflect.deleteProperty(v65at24, 'management');
    expect(engine.hash(v65at24)).toBe('08d7691790b46ad2');
    // 2026-12-18 9.2, v71. Removing only the idle business register reproduces v70.
    Reflect.deleteProperty(v65at24, 'businesses');
    expect(engine.hash(v65at24)).toBe('eab7e29972afa24c');
    // 2026-12-17, 8.11, v68. Removing the empty access history reproduces v67.
    // 2026-12-17 8.12. Removing only trading must reproduce v68.
    Reflect.deleteProperty(v65at24, 'trading');
    expect(engine.hash(v65at24)).toBe('ac2d027302d4a6b3');
    Reflect.deleteProperty(v65at24, 'access');
    expect(engine.hash(v65at24)).toBe('6592211dde872d49');
    Reflect.deleteProperty(v65at24, 'common');
    expect(engine.hash(v65at24)).toBe('73c15eebfb9bc637');
    Reflect.deleteProperty(v65at24, 'valuation');
    expect(engine.hash(v65at24)).toBe('572fffe49134220e');
    const prior24 = previousBooks(v65at24);
    expect(engine.hash(prior24)).toBe('9bda7a0d8fd65996');
    // 2026-12-16 8.6, v63. Only the empty distribution schedule separates this game from v62.
    // 2026-12-17 8.7, v64. Unsolicited player coverage remains off. Reproduce v63.
    Reflect.deleteProperty(prior24, 'ratings');
    expect(engine.hash(prior24)).toBe('b9c8a82dc41049a9');
    Reflect.deleteProperty(prior24, 'distributions');
    expect(engine.hash(prior24)).toBe('fa91fb885f5f93c1');
    Reflect.deleteProperty(prior24, 'governance');
    expect(engine.hash(prior24)).toBe('901f850fa93a860c');
    Reflect.deleteProperty(prior24, 'closes');
    expect(engine.hash(prior24)).toBe('60756c286740c079');
    Reflect.deleteProperty(prior24, 'organization');
    expect(engine.hash(prior24)).toBe('aa700f8ceb763985');
    // 2026-12-21. Before the four empty customer trading columns, retain the Stage 24 pin.
    expect(engine.hash(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))))).toBe('c67c88ccd42db2d2');
    // 2026-12-21 9.26. Before the two empty syndication columns (2377, 7187), retain the Stage 25 pin.
    expect(engine.hash(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))).toBe('098078275b29302a');
    // 2026-12-24 9.28. Before the five empty underwriting columns (1350, 4227, 4228, 7188, 7189), retain the Stage 26 pin.
    expect(engine.hash(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))).toBe('8d27afc1d25e4b28');
    // 2026-12-24 9.29. Before the eleven empty insurance columns (1660, 1662, 1664, 2380, 2382, 2384, 7192, 7193, 8396, 8397, 8398), retain the Stage 28 pin.
    expect(engine.hash(beforeInsurance(beforeCommunity(state)))).toBe('0ca0711e0d541748');
    // 2026-12-25 9.30. Before the seven empty community development columns (1132, 1476, 1478, 8391, 9030, 4142, 4216), retain the Stage 29 pin.
    expect(engine.hash(beforeCommunity(state))).toBe('6724a6ae4ef23fd1');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"9cdc2ded67b7ba17"`);
    engine.submitDecisions(state, { orders: [{ kind: 'sell', classIndex: 1, share: 0.25 }], securitiesPolicy: { maturityMonths: 60 } });
    engine.advance(state, { target: { months: 96 }, stopOn: [] });
    expect(state.meta.monthIndex).toBe(120);
    expect(state.status).toBe('active');
    // 2026-12-17, v65. Empty schedules and seven unused leaves only.
    // 2026-12-17, 8.9, v66. The valuation archive alone separates v65.
    // 2026-12-17, 8.10, v67. Remove only the unused common book to verify v66.
    // 2026-12-19 9.10, v81. Only appended marketing and holding positions.
    // 2026-12-20 v96, 9.18. Remove just the unused settlement leaves to recover v95.
    // 2026-12-20 9.24, exact prior payload without three unused leaves.
    expect(engine.hash(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))))).toBe('6e02eb51404fe7e8');
    const v95at120=beforeCorrespondent(beforeTrust(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))));
    expect(engine.hash(v95at120)).toBe('dce124b03ac627f4');
    const v65at120 = beforeCards(v95at120);
    expect(engine.hash(v65at120)).toBe('b5e6b28088888277');
    // 2026-12-18 9.5, v74. Remove only read-only attribution to reproduce v73.
    Reflect.deleteProperty(v65at120, 'management');
    expect(engine.hash(v65at120)).toBe('ae24909f7f8848cc');
    // 2026-12-18 9.2, v71. Removing only the idle business register reproduces v70.
    Reflect.deleteProperty(v65at120, 'businesses');
    expect(engine.hash(v65at120)).toBe('cab19e463e8c14f3');
    // 2026-12-17, 8.11, v68. Removing the empty access history reproduces v67.
    // 2026-12-17 8.12. Removing only trading must reproduce v68.
    Reflect.deleteProperty(v65at120, 'trading');
    expect(engine.hash(v65at120)).toBe('12da377466522aab');
    Reflect.deleteProperty(v65at120, 'access');
    expect(engine.hash(v65at120)).toBe('1d578e4577431f28');
    Reflect.deleteProperty(v65at120, 'common');
    expect(engine.hash(v65at120)).toBe('0becc0c9a464943f');
    Reflect.deleteProperty(v65at120, 'valuation');
    expect(engine.hash(v65at120)).toBe('f0629e1adc67021f');
    const prior120 = previousBooks(v65at120);
    expect(engine.hash(prior120)).toBe('e9e92d85b2f3e1d9');
    // 2026-12-16 8.6, v63. Only the empty distribution schedule separates this game from v62.
    // 2026-12-17 8.7, v64. Unsolicited player coverage remains off. Reproduce v63.
    Reflect.deleteProperty(prior120, 'ratings');
    expect(engine.hash(prior120)).toBe('f554e397cf9cacd8');
    Reflect.deleteProperty(prior120, 'distributions');
    expect(engine.hash(prior120)).toBe('228c97781456beb9');
    Reflect.deleteProperty(prior120, 'governance');
    // 2026-12-16 8.5. The only other difference is the first concern letter at month 119.
    expect(prior120.alerts).toEqual([{ kind: 'organization', month: 119, policy: 'Board concern letter. Provide a corrective plan.', severity: 'amber' }]);
    prior120.alerts = prior120.alerts.filter(a => a.kind !== 'organization');
    expect(engine.hash(prior120)).toBe('ddaabb5f8b4c3486');
    Reflect.deleteProperty(prior120, 'closes');
    expect(engine.hash(prior120)).toBe('39fa57694d266e66');
    Reflect.deleteProperty(prior120, 'organization');
    expect(engine.hash(prior120)).toBe('d22ce3cc484bff33');
    // 2026-12-21. Before the four empty customer trading columns, retain the Stage 24 pin.
    expect(engine.hash(beforeSwaps(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))))).toBe('c330d0bfb4393879');
    // 2026-12-21 9.26. Before the two empty syndication columns (2377, 7187), retain the Stage 25 pin.
    expect(engine.hash(beforeSyndications(beforeUnderwriting(beforeInsurance(beforeCommunity(state)))))).toBe('aa952a9ae0f61cf9');
    // 2026-12-24 9.28. Before the five empty underwriting columns (1350, 4227, 4228, 7188, 7189), retain the Stage 26 pin.
    expect(engine.hash(beforeUnderwriting(beforeInsurance(beforeCommunity(state))))).toBe('69473f716ae66c9e');
    // 2026-12-24 9.29. Before the eleven empty insurance columns (1660, 1662, 1664, 2380, 2382, 2384, 7192, 7193, 8396, 8397, 8398), retain the Stage 28 pin.
    expect(engine.hash(beforeInsurance(beforeCommunity(state)))).toBe('1eb9f3c9bec71c2b');
    // 2026-12-25 9.30. Before the seven empty community development columns (1132, 1476, 1478, 8391, 9030, 4142, 4216), retain the Stage 29 pin.
    expect(engine.hash(beforeCommunity(state))).toBe('8a3bd9e4e185abd9');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"cdb91a8395d08767"`);
  });
  // 2026-12-25 9.33. The same game with companies that fail, as every game has: the same at 24 months, and another once a company the bank relies on has failed.
  // 2026-12-26, Stage 34, repairs 1 and 2: was 845a033c7f1eeedd and f033610a4e648451 (repair 1 alone: d671ed81295b2f6e and 16377049dbdba08f).
  it('reproduces the same game with companies that fail', () => {
    const state = played(0);
    engine.submitDecisions(state, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.03, cd_12m: 0.041 }, loanPricingLevel: { ci_term: 2 }, loanStandardsLevel: { auto_direct: 4 }, cblrElected: true });
    engine.advance(state, { target: { months: 24 }, stopOn: [] });
    expect(engine.hash(state)).toMatchInlineSnapshot(`"9cdc2ded67b7ba17"`);
    engine.submitDecisions(state, { orders: [{ kind: 'sell', classIndex: 1, share: 0.25 }], securitiesPolicy: { maturityMonths: 60 } });
    engine.advance(state, { target: { months: 96 }, stopOn: [] });
    expect(state.meta.monthIndex).toBe(120);
    expect(state.status).toBe('active');
    expect(engine.hash(state)).toMatchInlineSnapshot(`"d39e07f00d2aa7f3"`);
  });
});

describe('a save and the catalog it is opened on', () => {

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

});

it('checks economic assumptions before inflation, but accepts editorial changes', () => {
  const state = played(3);
  const bytes = engine.save(state);
  const wording = createEngine({ ...config, loanProducts: config.loanProducts.map(p => ({ ...p, name: p.name + ' (loan)' })) }, { checkInvariants: true });
  expect(wording.hash(wording.load(bytes))).toBe(engine.hash(state));
  expect(codeOf(() => costly.load(bytes))).toBe('incompatible');
  expect(codeOf(() => costly.load(bytes.subarray(0, bytes.length - 100)))).toBe('incompatible');
});

it('refuses a missing identity or another rule revision and distinguishes deposit sources from citations', () => {
  const state = played(1);
  const header = withoutHash(readSaveHeader(engine.save(state)));
  if (!header.identity) throw new Error('No identity');
  const { identity, ...missing } = header;
  expect(codeOf(() => engine.load(packSave(missing, state)))).toBe('incompatible');
  expect(codeOf(() => engine.load(packSave({ ...header, identity: { ...identity, rules: identity.rules + 1 } }, state)))).toBe('incompatible');
  const product = depositProducts[0];
  if (!product) throw new Error('No deposit products');
  const changed = createEngine({ ...config, depositProducts: [{ ...product, source: product.source === 'customers' ? 'publicFunds' : 'customers' }, ...depositProducts.slice(1)] }, { checkInvariants: true });
  expect(changed.identity().config).not.toBe(identity.config);
  const copy = createEngine({ ...config, tax: { ...config.tax, source: 'Editorial correction' } }, { checkInvariants: true });
  expect(copy.identity()).toEqual(identity);
});

it('keeps policy guidance edits compatible but checks the policy calculation', () => {
  const changed = structuredClone(config);
  const appetite = changed.policies.lending.appetites[0];
  if (!appetite) throw Error('Missing appetite');
  appetite.what += ' Revised wording.';
  const edited = createEngine(changed, { checkInvariants: true });
  expect(edited.identity()).toEqual(engine.identity());
  appetite.perTightening += 0.1;
  expect(createEngine(changed, { checkInvariants: true }).identity()).not.toEqual(engine.identity());
});

it('keeps display copy compatible while gate criteria and economic inputs still identify the game', () => {
  const edited = structuredClone(config);
  const gate = edited.loanProducts.find(p => p.gates?.length)?.gates?.[0];
  const approval = edited.programs.approvals[0];
  if (!gate || !approval) throw Error('Missing product approval');
  gate.message += ' See Programs.';
  approval.agency += ' (agency)';
  edited.marketing.channels.tv.unit += ' (spot)';
  const same = createEngine(edited, { checkInvariants: true });
  const saved = played(1);
  expect(same.identity()).toEqual(engine.identity());
  expect(same.hash(same.load(engine.save(saved)))).toBe(engine.hash(saved));
  edited.marketing.channels.tv.costPerAccount++;
  expect(createEngine(edited, { checkInvariants: true }).identity()).not.toEqual(engine.identity());
  edited.marketing.channels.tv.costPerAccount--;
  const other = edited.programs.approvals.find(a => a.id !== gate.value);
  if (!other) throw Error('Missing alternative approval');
  gate.value = other.id;
  expect(createEngine(edited, { checkInvariants: true }).identity()).not.toEqual(engine.identity());
});

it('keeps marker destinations private and rejects reordered, inherited or overlapping layout markers',()=>{
  const bytes=new Uint8Array(16);
  for(const json of ['{"$array":["constructor",0,1]}','{"$array":["f64",8,1]}','[{"$array":["f64",0,1]},{"$array":["f64",0,1]}]']){
    expect(()=>decodeTree(json,bytes,[])).toThrow(CodecError);
  }
  const source={nested:[{a:new Float64Array([2]),b:new Float64Array([3])}],plain:{value:7}};
  const x=encodeTree(source);
  const copy=decodeTree(x.json,x.binary) as typeof source;
  expect(copy).toEqual(source);
  expect(copy.nested[0]?.a.buffer).not.toBe(copy.nested[0]?.b.buffer);
  source.plain.value++;
  expect(copy.plain.value).toBe(7);
  expect(encodeTree(source).json).not.toEqual(x.json);
});
