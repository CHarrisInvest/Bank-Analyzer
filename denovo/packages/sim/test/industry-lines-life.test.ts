/**
 * How the other banks' businesses live (industry/businesses.ts; Phase 9 Stage 34, B4 and B5): people by the
 * quarter and what they can do between, through a boom and a bust by hand; starts at the frozen odds, by kind
 * of bank and place; and a business that loses money two years running, to its last cost.
 */
import { bankConfig, INDUSTRY_FAMILIES, type IndustryFamily } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { bench, BANKS } from '../bin/industry-lines';
import { setup } from '../bin/treasury';
import { OFFICES } from './markets-fixture';
import { Rng } from '../src/core/rng';
import { businessFailures, createIndustryBusinesses, FAMILIES, FAMILY_AT, type GameState, type IndustryContest, type IndustryModel, type IndustryState } from '../src/index';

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
