/**
 * How the other banks' businesses live (industry/businesses.ts; Phase 9 Stage 34, B4 and B5): people by the
 * quarter and what they can do between, through a boom and a bust by hand; starts at the frozen odds, by kind
 * of bank and place; and a business that loses money two years running, to its last cost.
 */
import { bankConfig, INDUSTRY_FAMILIES, type IndustryFamily } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { assets, bench, BANKS } from '../bin/industry-lines';
import { setup } from '../bin/treasury';
import { OFFICES } from './markets-fixture';
import { derivedRng, parseSeed, Rng } from '../src/core/rng';
import { businessFailures, createEngine, createIndustryBusinesses, FAMILIES, FAMILY_AT, type GameState, type IndustryContest, type IndustryModel, type IndustryState } from '../src/index';

const [ALDER, BIRCH, CEDAR, , ELM] = [0, 1, 2, 3, 4];
const { trust: TRUST, brokerageInsurance: BROKERAGE, mortgageBanking: MORTGAGE } = FAMILY_AT;
const cell = (bank: number, family: number) => bank * FAMILIES + family;
const sum = (values: Iterable<number>) => [...values].reduce((total, value) => total + value, 0);
const engine = bench();
const model = engine.industry as IndustryModel;
const config = bankConfig.industryBusinesses;
const { capacity, entry, exit } = config;
const severance = bankConfig.staffing.hiring.severanceMonths / 12;
const businesses = createIndustryBusinesses(model, { config, service: bankConfig.service, markets: engine.markets, severanceMonths: bankConfig.staffing.hiring.severanceMonths });
const C = engine.markets?.counties as number;
let opened: Uint8Array;
beforeAll(() => {
  const s = engine.newGame(setup);
  engine.advanceMonth(s);
  opened = engine.save(s);
});
const fresh = () => engine.load(opened);
const banksOf = (s: GameState) => s.industry as IndustryState;
const bookOf = (s: GameState) => banksOf(s).businesses as NonNullable<IndustryState['businesses']>;
const still = (over: Partial<IndustryContest> = {}): IndustryContest => ({ owner: Int32Array.from({ length: model.count }, (_, b) => b), incomes: null, homes: null, lending: 1, bankPart: 1, clients: 0, commissions: new Map(), homeShare: new Map(), homeShareNation: 0, ...over });
/** One month of one bank's business alone, from the pace of home lending against the opening's. */
function month(s: GameState, bank: number, pace: number, quarterEnd: boolean) {
  const [lending, bankPart] = bookOf(s).opened as unknown as [number, number];
  const fees = new Float64Array(FAMILIES);
  businesses.compete(banksOf(s), still({ lending: lending * pace, bankPart }));
  businesses.earn(banksOf(s), bank, fees);
  const cost = businesses.spend(banksOf(s), bank, fees, quarterEnd);
  return { fees, ...cost };
}
const sure = { chance: () => true } as unknown as Rng;
const never = { chance: () => false } as unknown as Rng;

describe('people by the quarter', () => {
  it('in a boom do so much more than usual, and are hired a tenth a quarter until they can do it all', () => {
    const s = fresh(), book = bookOf(s), at = cell(ELM, MORTGAGE), { payout, people } = config.families.mortgageBanking;
    const load = book.load[at] as number, team = book.team[at] as number;
    expect(team).toBeCloseTo((book.income[at] as number) * people * load, 6);
    // Its clients move a little with everyone's, month by month: its usual month is what the contest leaves it.
    const usual = () => (book.income[at] as number) / 12;
    let expected = team;
    for (let quarter = 0; quarter < 6; quarter++) {
      for (let m = 0; m < 3; m++) {
        const { fees, paid, people: staff } = month(s, ELM, 1.5, m === 2);
        // Half as much again is asked; its people can do 15% over what they are there for.
        const able = (expected / (12 * people * load)) * (1 + capacity.overtime);
        expect(fees[MORTGAGE]).toBeCloseTo(Math.min(usual() * 1.5, able), 3);
        expect(paid).toBeCloseTo((fees[MORTGAGE] as number) * payout * load, 6);
        const after = m === 2 ? Math.min(expected * (1 + capacity.hire), usual() * 1.5 * 12 * people * load) : expected;
        expect(staff).toBeCloseTo(expected / 12 + Math.max(0, expected - after) * severance, 5);
        expected = after;
      }
      expect(book.team[at]).toBeCloseTo(expected, 3);
    }
    // Five quarters of hiring reach it.
    expect(expected / team).toBeCloseTo(1.5, 1);
    expect(expected).toBeCloseTo(usual() * 1.5 * 12 * people * load, 3);
  });

  it('in a bust stay to the quarter’s end while income and what is paid away fall at once, and then go a tenth a quarter, with severance', () => {
    const s = fresh(), book = bookOf(s), at = cell(ELM, MORTGAGE), { payout, people: each } = config.families.mortgageBanking;
    const load = book.load[at] as number, usual = () => (book.income[at] as number) / 12;
    let team = book.team[at] as number;
    const before = team;
    for (let quarter = 0; quarter < 8; quarter++) {
      for (let m = 0; m < 3; m++) {
        const { fees, paid, people } = month(s, ELM, 0.5, m === 2);
        expect(fees[MORTGAGE]).toBeCloseTo(usual() * 0.5, 3);
        expect(paid).toBeCloseTo(usual() * 0.5 * payout * load, 6);
        const after = m === 2 ? Math.max(team * (1 - capacity.cut), usual() * 0.5 * 12 * each * load) : team;
        expect(people).toBeCloseTo(team / 12 + (team - after) * severance, 5);
        team = after;
      }
      expect(book.team[at]).toBeCloseTo(team, 5);
    }
    // Seven quarters of cuts reach half.
    expect(team / before).toBeCloseTo(0.5, 2);
  });

  it('follow pay: a raise is paid at once and calls for no more people', () => {
    const s = fresh(), book = bookOf(s), at = cell(BIRCH, TRUST), team = book.team[at] as number;
    const plain = month(s, BIRCH, 1, false).people;
    banksOf(s).costIndex[0] = (banksOf(s).costIndex[0] as number) * 1.05;
    expect(month(s, BIRCH, 1, false).people).toBeCloseTo(plain * 1.05, 5);
    month(s, BIRCH, 1, true);
    expect(book.team[at]).toBeCloseTo(team / 1.05, -2);
  });
});

describe('a business started', () => {
  // By county the banks' offices, each drive-through a part of one; and the second county's third of the pools for each of its own against the nation's.
  const { fullService, limited } = bankConfig.markets.offices;
  const weigh = (type: number) => (fullService.includes(type) ? 1 : limited.includes(type) ? bankConfig.marketDynamics.entrant.limitedOfficeWeight : 0);
  const [first, second, third] = [0, 1, 2].map((c) => sum(OFFICES.filter(([, county]) => county === c).map(([, , type]) => weigh(type))) + (c === 1 ? 1 : 0)) as [number, number, number];
  const rich = (1 / 3 / second) * (first + second + third);
  const chance = (s: GameState, bank: number, family: IndustryFamily) => businesses.odds(banksOf(s), bank, family);

  it('comes at odds of how common it is among banks of its size, and to no bank that is barred, has it or cannot show a year', () => {
    const s = fresh(), state = banksOf(s);
    // Of the two smaller banks with a year of filings one files brokerage and insurance. Elm's county has a third of the nation's households and premiums and, with four offices and a drive-through of the banks' nine, close to its share of them.
    expect(chance(s, ELM, 'brokerageInsurance')).toBeCloseTo(entry.pace * 0.5 * rich, 12);
    // No bank of its size has a trust business by its filings; Alder's own trust income is in the rest, and it cannot start what it has.
    expect(chance(s, ELM, 'trust')).toBe(0);
    expect(chance(s, ALDER, 'trust')).toBe(0);
    expect(chance(s, ELM, 'mortgageBanking')).toBe(0);
    expect(chance(s, CEDAR, 'brokerageInsurance')).toBe(0);
    expect(chance(s, ELM, 'accounts')).toBe(0);
    expect(chance(s, ELM, 'trading')).toBe(0);
    const bars: [keyof IndustryState, number, number][] = [['category', 1, 0], ['enforcement', 1, 0], ['marketed', 3, -1], ['closed', 3, -1]];
    for (const [key, set, back] of bars) {
      (state[key] as Int32Array)[ELM] = set;
      expect(chance(s, ELM, 'brokerageInsurance'), key).toBe(0);
      businesses.review(state, { draw: () => sure });
      expect(bookOf(s).ramp[cell(ELM, BROKERAGE)], key).toBe(0);
      (state[key] as Int32Array)[ELM] = back;
    }
    expect(chance(s, ELM, 'brokerageInsurance')).toBeGreaterThan(0);
  });

  it('is drawn at those odds, once a year at most', () => {
    const rng = new Rng([1, 2, 3, 4]), s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(ELM, BROKERAGE);
    let started = 0;
    const years = 20_000;
    for (let i = 0; i < years; i++) {
      businesses.review(state, { draw: () => rng });
      if ((book.ramp[at] as number) === 0) continue;
      started += 1;
      for (const list of [book.ramp, book.team, book.load]) list[at] = 0;
    }
    const p = entry.pace * 0.5 * rich;
    expect(Math.abs(started / years - p)).toBeLessThan(4 * Math.sqrt((p * (1 - p)) / years));
  });

  it('is likelier where its counties are rich in it for each office there, between a half and twice', () => {
    const with_ = (factors: readonly number[]) => {
      const markets = engine.markets;
      if (!markets) throw Error('Missing markets');
      const { loanTam } = markets.assets, columns = loanTam.table.columns;
      const scaled = (name: string) => Float64Array.from({ length: C }, (_, c) => (columns[name]?.[c] as number) * (factors[c] as number));
      const other = { ...markets, assets: { ...markets.assets, loanTam: { ...loanTam, table: { ...loanTam.table, columns: { ...columns, wealth: scaled('wealth'), insurance: scaled('insurance') } } } } };
      return createIndustryBusinesses(model, { config, service: bankConfig.service, markets: other, severanceMonths: 3 }).odds(banksOf(fresh()), ELM, 'brokerageInsurance');
    };
    // Elm's is the second county.
    expect(with_([1, 0.01, 1])).toBeCloseTo(entry.pace * 0.5 * entry.poor, 12);
    expect(with_([0.01, 1, 0.01])).toBeCloseTo(entry.pace * 0.5 * entry.rich, 12);
    expect(with_([1, 1, 1])).toBeCloseTo(entry.pace * 0.5 * rich, 12);
  });

  it('opens with half its people and no client, wins an equal part of its size each month from everyone, and ties', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(ELM, BROKERAGE);
    businesses.review(state, { draw: (bank) => (bank === ELM ? sure : never) });
    expect([book.ramp[at], book.load[at], book.stock[at]]).toEqual([entry.ramp, 1, 0]);
    const assets = () => sum(model.sheet.assetSign.map((sign, line) => sign * (state.sheet[ELM * model.sheet.count + line] as number)));
    // The one bank of its size in the business earns $0.4 million on $780 million.
    const size = (0.4 / 780) * assets();
    expect(book.team[at]).toBeCloseTo(size * config.families.brokerageInsurance.people * entry.team, 6);
    const total = () => sum(BANKS.map((_, b) => book.stock[cell(b, BROKERAGE)] as number)) + sum(book.outside.subarray(C + 1, 2 * (C + 1)));
    const before = total();
    let contribution = 0;
    for (let m = 0; m < entry.ramp; m++) {
      const { fees, paid, people } = month(s, ELM, 1, m % 3 === 2);
      if (m < 6) contribution += (fees[BROKERAGE] as number) - paid - people;
      expect(total()).toBeCloseTo(before, 3);
      if (m === 0) expect(book.income[at]).toBeCloseTo(size / entry.ramp, 6);
    }
    expect(contribution).toBeLessThan(0);
    expect(book.ramp[at]).toBe(0);
    // What it has won is its standing, twenty-four equal parts, with which it holds its own from here on.
    expect(book.standing[at]).toBeCloseTo(size, 3);
    for (let m = 0; m < 120; m++) businesses.compete(state, still());
    expect(book.income[at]).toBeGreaterThan(size * 0.8);
    // Some of its clients have moved on meanwhile, as everyone's do; none is on its list who is not on somebody's.
    expect(book.income[at]).toBeGreaterThan(size * 0.8);
    expect(book.income[at]).toBeLessThanOrEqual(size);
    expect(businessFailures(model, config, state)).toEqual([]);
  });
});

describe('a kind of bank', () => {
  const M = 1e6;
  /** Small banks alike but for what they file: eleven that the FDIC counts as consumer lenders, ten as mortgage lenders, eleven more of another kind, and none of them with an office. */
  const plain = BANKS[ELM]?.values ?? {};
  const small = (name: string, extra: Record<string, number> = {}) => ({ name, values: { ...plain, incMortgageBanking: 0, ...extra } });
  const trust = { incFiduciary: 1 * M };
  const kinds = [
    ...Array.from({ length: 11 }, (_, i) => ({ spec: 6, clients: i < 2 ? 200 * M : 0, bank: small(`Consumer ${i}`, i < 4 ? trust : i < 7 ? { incMortgageBanking: 2 * M } : {}) })),
    ...Array.from({ length: 10 }, (_, i) => ({ spec: 5, clients: i < 9 ? 300 * M : 0, bank: small(`Mortgage ${i}`, i < 9 ? trust : {}) })),
    ...Array.from({ length: 11 }, (_, i) => ({ spec: 7, clients: 0, bank: small(`Other ${i}`, i < 2 ? trust : {}) })),
  ];
  const many = [...BANKS.slice(0, 4), ...kinds.map((entry) => entry.bank)];
  const at = (index: number) => 4 + index;
  const world = () => {
    const given = assets(false, many, [...Array(4).fill(0), ...kinds.map((entry) => entry.clients)]);
    kinds.forEach((entry, i) => Object.assign(given.industry.banks.banks[at(i)] as object, { specGroup: entry.spec }));
    const peopled = createEngine(bankConfig, { checkInvariants: true, assets: given });
    const s = peopled.newGame(setup);
    peopled.advanceMonth(s);
    const own = createIndustryBusinesses(peopled.industry as IndustryModel, { config, service: bankConfig.service, markets: peopled.markets, severanceMonths: 3 });
    return { s, own, state: banksOf(s), book: bookOf(s) };
  };
  // Alder is of their size too, with a year of filings and a trust line without a balance.
  const ofSize = kinds.length + 1;

  it('speaks where more than ten banks are of it, and counts all that file the line, with client assets or without', () => {
    const { own, state } = world();
    // Four of the eleven consumer lenders file trust income, two of them without what it is earned on; three file mortgage banking.
    expect(own.odds(state, at(10), 'trust')).toBeCloseTo((entry.pace * 4) / 11, 12);
    expect(own.odds(state, at(10), 'mortgageBanking')).toBeCloseTo((entry.pace * 3) / 11, 12);
    // None of those two that file it in the third kind can say what it earns: their share counts, and the size is their size group's.
    expect(own.odds(state, at(31), 'trust')).toBeCloseTo((entry.pace * 2) / 11, 12);
    // Ten are too few to be a kind: nine of ten file it, and their size group speaks for the tenth.
    expect(own.odds(state, at(20), 'trust')).toBeCloseTo((entry.pace * (4 + 9 + 2 + 1)) / ofSize, 12);
  });

  it('starts one business in a January, though it could two', () => {
    const { own, state, book } = world();
    own.review(state, { draw: (bank) => (bank === at(10) || bank === at(31) ? sure : never) });
    const begun = (bank: number) => INDUSTRY_FAMILIES.filter((_, k) => (book.ramp[cell(bank, k)] as number) > 0);
    expect(begun(at(10))).toEqual(['trust']);
    // The next January it may start the other.
    own.review(state, { draw: (bank) => (bank === at(10) ? sure : never) });
    expect(begun(at(10))).toEqual(['trust', 'mortgageBanking']);
    // It earns on a dollar of client assets what its kind does: a save that says otherwise is refused.
    const twin = world();
    twin.own.review(twin.state, { draw: (bank) => (bank === at(10) ? sure : never) });
    twin.own.compete(twin.state, still({ owner: Int32Array.from({ length: many.length }, (_, b) => b) }));
    for (let b = 0; b < many.length; b++) twin.own.spend(twin.state, b, new Float64Array(FAMILIES), false);
    twin.state.costIndex[3] = 7;
    const when = { expected: true, months: 7, januaries: 1, sinceJanuary: 1, failuresKept: 100 }, its = cell(at(10), TRUST);
    expect(twin.own.problem(twin.state, when)).toBeNull();
    twin.book.income[its] = (twin.book.income[its] as number) * 1.001;
    expect(twin.own.problem(twin.state, when)).toMatch(/not valid/);
    // Where its own kind cannot say, a business is of the size its size group's are.
    expect(begun(at(31))).toEqual(['trust']);
    expect(book.goal[cell(at(31), TRUST)]).toBeGreaterThan(0);
  });
});

describe('a business still growing', () => {
  it('keeps the people it opened with however little it earns yet', () => {
    const s = fresh(), book = bookOf(s), at = cell(ELM, BROKERAGE);
    businesses.review(banksOf(s), { draw: (bank) => (bank === ELM ? sure : never) });
    const first = book.team[at] as number;
    for (let m = 0; m < 6; m++) {
      const { people } = month(s, ELM, 1, m % 3 === 2);
      expect(people).toBeGreaterThan(0);
      expect(book.team[at]).toBe(first);
    }
  });

  it('grows to the size it was started for, whoever buys it on the way', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(ELM, BROKERAGE), into = cell(BIRCH, BROKERAGE);
    // Birch, twenty times Elm's size, is given no such business of its own.
    for (const list of [book.stock, book.income, book.standing, book.load, book.team]) list[into] = 0;
    businesses.review(state, { draw: (bank) => (bank === ELM ? sure : never) });
    const goal = book.goal[at] as number, first = book.team[at] as number;
    for (let m = 0; m < 6; m++) month(s, ELM, 1, m % 3 === 2);
    businesses.assume(state, ELM, BIRCH, true, 1, s.markets?.owner ?? null);
    expect([book.goal[into], book.ramp[into], book.goal[at]]).toEqual([goal, entry.ramp - 6, 0]);
    for (let m = 6; m < entry.ramp; m++) month(s, BIRCH, 1, m % 3 === 2);
    expect([book.goal[into], book.ramp[into]]).toEqual([0, 0]);
    expect(book.income[into]).toBeGreaterThan(goal * 0.8);
    expect(book.income[into]).toBeLessThanOrEqual(goal * 1.0001);
    expect(book.team[into]).toBeLessThan(first * 2);
  });

  it('is judged on no calendar year of its growth, played through the game', () => {
    // A business that opens with all its people and pays them nearly all it earns: it loses money in both years of its growth, and after.
    const { brokerageInsurance } = config.families;
    const dear = { ...bankConfig, industryBusinesses: { ...config, families: { ...config.families, brokerageInsurance: { ...brokerageInsurance, payout: 0.35, people: 0.64 } }, entry: { ...entry, pace: 1, team: 1 } } };
    const played = bench(dear), s = played.newGame(setup), at = cell(ELM, BROKERAGE);
    let began = -1, counted = -1, lost = 0;
    for (let m = 0; m < 60 && counted < 0; m++) {
      const before = bookOf(s)?.ramp[at] as number;
      played.advanceMonth(s);
      const book = bookOf(s);
      if (began < 0 && (book.ramp[at] as number) > 0) began = m;
      if (before > 0) {
        expect(book.earned[at]).toBe(0);
        // The second year too: less comes in than is paid away and to its people.
        if (before <= 12) lost += (book.income[at] as number) * 0.65 - (book.team[at] as number) * (banksOf(s).costIndex[0] as number);
      }
      if ((book.losing[at] as number) > 0) counted = m;
    }
    expect(began % 12).toBe(6);
    expect(lost).toBeLessThan(0);
    // Twenty-four months of growth, then a whole year of its own, and the January after that is the first that can count one against it.
    if (counted >= 0) expect(counted - began).toBeGreaterThanOrEqual(36);
    expect(bookOf(s).ramp[at]).toBe(0);
  }, 60_000);

  it('was drawn on a generator of its own, a million past the bank’s number', () => {
    const eager = { ...bankConfig, industryBusinesses: { ...config, entry: { ...entry, pace: 1 } } }, played = bench(eager);
    const own = createIndustryBusinesses(played.industry as IndustryModel, { config: eager.industryBusinesses, service: bankConfig.service, markets: played.markets, severanceMonths: 3 });
    const begun: boolean[] = [];
    for (let i = 0; i < 10; i++) {
      const seed = `JANUARY-${i}`, s = played.newGame({ ...setup, seed });
      played.advance(s, { target: { months: 6 }, stopOn: [] });
      const chance = own.odds(banksOf(s), ELM, 'brokerageInsurance');
      expect(chance).toBeGreaterThan(0.2);
      expect(chance).toBeLessThan(0.8);
      played.advanceMonth(s);
      const now = (bookOf(s).ramp[cell(ELM, BROKERAGE)] as number) > 0;
      expect(now, seed).toBe(derivedRng(parseSeed(seed), 'agents', 1_000_000 + ELM, 6).uniform() < chance);
      begun.push(now);
    }
    expect(new Set(begun).size).toBe(2);
  }, 60_000);
});

describe('a bank sold with its businesses', () => {
  type State = 'none' | 'standing' | 'losing' | 'growing' | 'closing';
  /** Month 31, just after the third January: every state a business can be in. Alder filed brokerage; Elm can have started it. */
  const when = { expected: true, months: 31, januaries: 3, sinceJanuary: 1, failuresKept: 100 };
  function put(s: GameState, bank: number, as: State) {
    const book = bookOf(s), at = cell(bank, BROKERAGE);
    const lists = [book.stock, book.income, book.standing, book.load, book.team, book.goal, book.ramp, book.closing, book.losing, book.earned];
    if (as === 'none') for (const list of lists) list[at] = 0;
    else if (bank === ELM) {
      for (const list of [book.stock, book.income, book.standing]) list[at] = 100_000;
      book.load[at] = 1;
      book.team[at] = 25_000;
    }
    if (as === 'growing') [book.goal[at], book.ramp[at]] = [200_000, entry.ramp - 13];
    if (as === 'standing') book.earned[at] = 1_000;
    if (as === 'losing') [book.losing[at], book.earned[at]] = [1, -1_000];
    if (as === 'closing') [book.losing[at], book.closing[at], book.earned[at]] = [exit.years, exit.months - 1, -1_000];
  }
  const sold = (failed: number, buyer: number, kind: 'wholeBank' | 'allDeposits') => ({ month: 30, bank: failed, reason: 'capital', kind, buyer, lossShare: false, systemic: false, marketedMonths: 0, bids: 1, assets: 0, deposits: 0, uninsured: 0, cost: 0, payoffCost: 0 }) as const;
  const states: readonly State[] = ['none', 'standing', 'losing', 'growing', 'closing'];
  // One a bank filed it never has to grow.
  const pairs = [[ELM, ALDER], [ALDER, ELM]].flatMap(([buyer, failed]) => states.flatMap((own) => states.filter((theirs) => !(buyer === ALDER ? own : theirs).startsWith('grow')).flatMap((theirs) => (['wholeBank', 'allDeposits'] as const).map((kind) => [buyer as number, own, failed as number, theirs, kind] as const))));

  it.each(pairs)('to bank %i, its own %s, from bank %i, whose is %s, %s: what is written loads', (buyer, own, failed, theirs, kind) => {
    const s = fresh(), state = banksOf(s), book = bookOf(s);
    state.costIndex[3] = when.months;
    book.opened[2] = when.januaries;
    put(s, buyer, own);
    put(s, failed, theirs);
    expect(businesses.problem(state, when)).toBeNull();
    const earned = [buyer, failed].map((b) => book.earned[cell(b, BROKERAGE)] as number) as [number, number];
    businesses.assume(state, failed, buyer, kind === 'wholeBank', 0.9, s.markets?.owner ?? null);
    state.closed[failed] = 30;
    state.failures = [sold(failed, buyer, kind)];
    expect(businesses.problem(state, when)).toBeNull();
    const at = cell(buyer, BROKERAGE);
    const goesOnAs = own !== 'none' || kind === 'allDeposits' ? own : theirs;
    expect([(book.ramp[at] as number) > 0, (book.closing[at] as number) > 0, book.losing[at]]).toEqual([goesOnAs === 'growing', goesOnAs === 'closing', goesOnAs === 'closing' ? 2 : goesOnAs === 'losing' ? 1 : 0]);
    // The year's earnings come along with the business, but not to one still growing.
    expect(book.earned[at]).toBe(goesOnAs === 'growing' ? 0 : earned[0] + (kind === 'wholeBank' ? earned[1] : 0));
    // And a month on, the calendar with it, they load still.
    month(s, buyer, 1, true);
    state.costIndex[3] = when.months + 1;
    expect(businesses.problem(state, { ...when, months: when.months + 1, sinceJanuary: when.sinceJanuary + 1 })).toBeNull();
  });

  it('has nobody left in a wind-down where nothing was asked at a quarter’s end, and still loads; at its size it may not', () => {
    const left = (as: State) => {
      const s = fresh(), state = banksOf(s);
      state.costIndex[3] = when.months;
      bookOf(s).opened[2] = when.januaries;
      put(s, ELM, as);
      bookOf(s).team[cell(ELM, BROKERAGE)] = 0;
      return businesses.problem(state, when);
    };
    expect(left('closing')).toBeNull();
    expect(left('standing')).toMatch(/not valid/);
  });

  it('through the engine, to a bank still growing the same business: every save loads, and its first whole year is the first judged', () => {
    const eager = { ...bankConfig, industryBusinesses: { ...config, entry: { ...entry, pace: 1 } } }, played = bench(eager), L = model.sheet.count;
    let bought = 0;
    for (let i = 0; i < 6 && bought < 2; i++) {
      const s = played.newGame({ ...setup, seed: `SALE-${i}` }), at = cell(ELM, BROKERAGE);
      played.advance(s, { target: { months: 9 }, stopOn: [] });
      if (!((bookOf(s).ramp[at] as number) > 0)) continue;
      const state = banksOf(s), equity = (b: number) => sum(model.sheet.equity.map((line) => state.sheet[b * L + line] as number));
      const add = (b: number, amount: number) => {
        for (const line of [model.sheet.retainedEarnings, model.sheet.cash]) state.sheet[b * L + line] = (state.sheet[b * L + line] as number) + amount;
        const cash = b * L + model.sheet.cash, plug = b * L + model.sheet.plugBorrowing;
        if ((state.sheet[cash] as number) < 0) { state.sheet[plug] = (state.sheet[plug] as number) - (state.sheet[cash] as number); state.sheet[cash] = 0; }
      };
      // Elm made large enough to buy, Birch barred by an action, and Alder's capital gone.
      add(ELM, 1_500e6);
      state.enforcement[BIRCH] = 5;
      state.camels.fill(2, ELM * 7, ELM * 7 + 7);
      add(ALDER, -equity(ALDER) - 20e6);
      played.advanceMonth(s);
      const failure = banksOf(s).failures.at(-1);
      if (failure?.bank !== ALDER || failure.buyer !== ELM || failure.kind !== 'wholeBank') continue;
      bought += 1;
      expect(bookOf(s).ramp[at]).toBeGreaterThan(0);
      expect(bookOf(s).earned[at]).toBe(0);
      let judged = -1;
      // To the January after its first whole year at full size.
      while (s.meta.monthIndex < 44) {
        expect(played.hash(played.load(played.save(s)))).toBe(played.hash(s));
        // Nothing is counted while it grows; and it loses money in every month of its own.
        if (s.meta.monthIndex <= 30) expect(bookOf(s).earned[at]).toBe(0);
        else bookOf(s).earned[at] = -1e9;
        played.advanceMonth(s);
        if (judged < 0 && (bookOf(s).losing[at] as number) > 0) judged = s.meta.monthIndex - 1;
      }
      // Started in the seventh month, at its size after the thirtieth; the January of month 30 judges nothing, that of month 42 the first year.
      expect(judged).toBe(42);
    }
    expect(bought).toBeGreaterThan(0);
  }, 90_000);
});

describe('a business that loses money', () => {
  it('two calendar years running is wound down over a year, its clients gone to others, to its last cost', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(BIRCH, TRUST);
    const january = (earned: number) => { book.earned[at] = earned; businesses.review(state, { draw: () => never }); return [book.losing[at], book.closing[at]]; };
    // The half year before the first January is no year.
    expect(january(-1)).toEqual([0, 0]);
    expect(january(-1)).toEqual([1, 0]);
    // A year that earns begins the count again.
    expect(january(1)).toEqual([0, 0]);
    expect(january(-1)).toEqual([1, 0]);
    expect(january(-1)).toEqual([exit.years, exit.months]);
    expect(book.earned[at]).toBe(0);
    const total = () => (book.stock[at] as number) + (book.outside[C] as number);
    const [before, stock, team] = [total(), book.stock[at] as number, book.team[at] as number];
    const others = sum(book.team.subarray(cell(BIRCH, 0), cell(BIRCH, FAMILIES))) - team;
    let staff = 0;
    for (let m = 0; m < exit.months; m++) {
      expect(book.stock[at]).toBeCloseTo((stock * (exit.months - m)) / exit.months, 0);
      // Quarters of the year in which the others' people stand as they are.
      staff += month(s, BIRCH, 1, false).people;
      expect(total()).toBeCloseTo(before, 0);
    }
    // Paid to the last month, with no review between, and then every post is severed.
    expect(staff).toBeCloseTo(team + team * severance + others, 0);
    for (const list of [book.stock, book.income, book.load, book.team, book.ramp, book.closing, book.losing, book.earned]) expect(list[at]).toBe(0);
    // Its people are paid for no longer, and it may not start again what it filed.
    expect(month(s, BIRCH, 1, false).people).toBeCloseTo(others / 12, 3);
    expect(businesses.odds(state, BIRCH, 'trust')).toBe(0);
  });

  it('lets its people go as its clients do where a quarter ends, and draws no client meanwhile', () => {
    const s = fresh(), book = bookOf(s), at = cell(BIRCH, TRUST), team = book.team[at] as number;
    book.closing[at] = exit.months;
    for (let m = 0; m < 3; m++) month(s, BIRCH, 1, m === 2);
    // A quarter of its clients are gone, and a quarter of its people with them: more than the tenth of a review.
    expect(book.team[at]).toBeCloseTo(team * 0.75, 0);
  });

  it('is not judged while it grows', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(ELM, BROKERAGE);
    businesses.review(state, { draw: (bank) => (bank === ELM ? sure : never) });
    for (let i = 0; i < 3; i++) { book.earned[at] = -1; businesses.review(state, { draw: () => never }); }
    expect([book.losing[at], book.closing[at], book.earned[at]]).toEqual([0, 0, 0]);
  });

  it('goes to a buyer as it stands: closing, or half grown', () => {
    const s = fresh(), book = bookOf(s), at = cell(BIRCH, TRUST);
    book.closing[at] = 5;
    businesses.assume(banksOf(s), BIRCH, ALDER, true, 1, s.markets?.owner ?? null);
    expect(book.closing[cell(ALDER, TRUST)]).toBe(5);
    expect(book.closing[at]).toBe(0);
    // Half grown, in the hands of a bank whose kind has none, it stops growing and its books hold.
    const t = fresh(), half = bookOf(t), its = cell(ALDER, TRUST);
    half.ramp[cell(BIRCH, TRUST)] = 6;
    businesses.assume(banksOf(t), BIRCH, ALDER, true, 1, t.markets?.owner ?? null);
    expect(half.ramp[its]).toBe(6);
    month(t, ALDER, 1, true);
    expect(Number.isFinite(half.stock[its]) && Number.isFinite(half.income[its])).toBe(true);
    expect([half.ramp[its], Number.isFinite(half.team[its])]).toEqual([5, true]);
    // Joined to a business of the buyer's own it goes on as that does.
    expect(book.closing[cell(ALDER, BROKERAGE)]).toBe(0);
  });
});

describe('through the game', () => {
  it('Januaries come and go with every invariant held, saved and loaded in the middle', () => {
    const s = fresh();
    engine.advance(s, { target: { months: 5 }, stopOn: [] });
    // One growing, put there on January's eve as the engine's own January would: the game plays on, saves and loads the same.
    const book = bookOf(s);
    businesses.review(banksOf(s), { draw: (bank) => (bank === ELM ? sure : never) });
    book.opened[2] = 0;
    engine.advanceMonth(s);
    expect(book.opened[2]).toBe(1);
    const t = engine.load(engine.save(s));
    engine.advance(s, { target: { months: 6 }, stopOn: [] });
    engine.advance(t, { target: { months: 6 }, stopOn: [] });
    expect(engine.hash(t)).toBe(engine.hash(s));
    expect(bookOf(s).income[cell(ELM, BROKERAGE)]).toBeGreaterThan(0);
    const view = engine.industryBusinesses(s);
    expect(view?.families.map((row) => [row.starting, row.closing])).toEqual(INDUSTRY_FAMILIES.map((id) => [id === 'brokerageInsurance' ? 1 : 0, 0]));
    const spoiled: ((b: typeof book) => void)[] = [
      (b) => { b.ramp[cell(ELM, BROKERAGE)] = entry.ramp + 1; },
      (b) => { b.closing[cell(BIRCH, TRUST)] = exit.months + 1; },
      (b) => { b.closing[cell(ELM, BROKERAGE)] = 1; },
      (b) => { b.losing[cell(CEDAR, TRUST)] = 1; },
      (b) => { b.ramp[cell(BIRCH, 0)] = 1; },
      (b) => { b.earned[cell(CEDAR, TRUST)] = 1; },
      (b) => { b.opened[2] = 0.5; },
      (b) => { b.opened[2] = 0; },
      (b) => { b.ramp[cell(ELM, BROKERAGE)] = 5; },
      (b) => { b.load[cell(ELM, BROKERAGE)] = 0.5; },
      // A year of losses before there has been one, and a wind-down without them.
      (b) => { b.losing[cell(BIRCH, TRUST)] = 1; },
      (b) => { b.closing[cell(BIRCH, TRUST)] = 11; },
    ];
    spoiled.forEach((spoil, i) => {
      const g = engine.load(engine.save(s));
      spoil(bookOf(g));
      const saved = engine.save(g);
      expect(() => engine.load(saved), String(i)).toThrow();
    });
  }, 60_000);
});
