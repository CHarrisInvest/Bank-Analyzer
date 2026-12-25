/**
 * Where the other banks' fee income comes from (industry/businesses.ts; Phase 9 Stage 34, B1 to B3, B6 and
 * B8): on invented banks, every filed dollar in one place, each business by hand, the contests tied,
 * a player's desk taking from the same clients once, a closed bank's lines, the switch and saves.
 */
import { bankConfig, INDUSTRY_FAMILIES } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import { bench, BANKS, CLIENTS, switched } from '../bin/industry-lines';
import { setup } from '../bin/treasury';
import { openAgency } from '../bin/agency';
import { OFFICES } from './markets-fixture';
import { replaceYield } from '../src/businesses/demand';
import {
  businessFailures,
  costParts,
  createIndustryBusinesses,
  createIndustryCapital,
  createIndustryMonth,
  createIndustryResolution,
  createIndustryState,
  FAMILIES,
  FAMILY_AT,
  industryFailures,
  NO_CYCLE,
  type GameState,
  type IndustryContest,
  type IndustryModel,
  type IndustryState,
} from '../src/index';
import type { IndustryAccrual } from '../src/industry/month';
import { consensusPath } from '../src/macro/outlook';

const [ALDER, BIRCH, CEDAR, DOGWOOD, ELM] = [0, 1, 2, 3, 4];
const { accounts: ACCOUNTS, trust: TRUST, brokerageInsurance: BROKERAGE, mortgageBanking: MORTGAGE, trading: TRADING } = FAMILY_AT;
const M = 1e6;
const cell = (bank: number, family: number) => bank * FAMILIES + family;
const sum = (values: Iterable<number>) => [...values].reduce((total, value) => total + value, 0);

const lines: IndustryAccrual[] = [];
const engine = bench(bankConfig, { observeIndustry: (line) => { lines[line.bank] = line; } });
const model = engine.industry as IndustryModel;
const config = bankConfig.industryBusinesses;
const businesses = createIndustryBusinesses(model, { config, service: bankConfig.service, markets: engine.markets, severanceMonths: bankConfig.staffing.hiring.severanceMonths });
const C = engine.markets?.counties as number;
const banksOf = (s: GameState) => s.industry as IndustryState;
const bookOf = (s: GameState) => banksOf(s).businesses as NonNullable<IndustryState['businesses']>;
const deposits = (state: IndustryState, b: number) => sum(model.sheet.deposits.map((entry) => (entry.type === 'foreign' ? 0 : (state.sheet[b * model.sheet.count + entry.line] as number))));

/** A game one month old: its businesses stand as the first month left them. */
let opened: Uint8Array;
beforeAll(() => {
  const s = engine.newGame(setup);
  engine.advanceMonth(s);
  opened = engine.save(s);
});
const fresh = () => engine.load(opened);
const still = (over: Partial<IndustryContest> = {}): IndustryContest => ({ owner: Int32Array.from({ length: model.count }, (_, b) => b), incomes: null, homes: null, lending: 1, bankPart: 1, clients: 0, commissions: new Map(), homeShare: new Map(), homeShareNation: 0, ...over });

describe('what the banks filed', () => {
  it('is placed once, line by line, with the reason for each that is no business', () => {
    const say = (b: number) => businesses.placed(b).map((line) => line.family ?? line.reason);
    expect(say(ALDER)).toEqual(['accounts', 'noVolumeFiled', 'brokerageInsurance', 'mortgageBanking', 'nothingEarned', 'noColumnOfItsOwn']);
    expect(say(BIRCH)).toEqual(['accounts', 'trust', 'brokerageInsurance', 'mortgageBanking', 'trading', 'noColumnOfItsOwn']);
    expect(say(CEDAR).slice(0, 5)).toEqual(Array(5).fill('noFullYear'));
    expect(say(DOGWOOD).slice(0, 5)).toEqual(Array(5).fill('noFullYear'));
    for (let b = 0; b < model.count; b++) {
      expect(sum(businesses.placed(b).map((line) => line.filed))).toBe(sum(model.config.income.noninterestIncome.map((name) => model.column(name)[b] as number)));
      expect(sum(businesses.rates.subarray(b * FAMILIES, (b + 1) * FAMILIES)) + (businesses.rest[b] as number)).toBeCloseTo(model.rates.noninterestIncome[b] as number, 15);
    }
    // Birch filed $40 million of trust income on assets that averaged $9 billion; Alder's trust income and its loss on trading are in the rest.
    expect(businesses.rates[cell(BIRCH, TRUST)]).toBeCloseTo(40 / 9000, 15);
    expect(businesses.rest[ALDER]).toBeCloseTo((0.9 - 0.1 + 0.5) / 780, 15);
  });

  it('is what the first month earns and costs, to the last bit, beside the same game with the switch off', () => {
    const flat: IndustryAccrual[] = [];
    const off = bench(switched(false), { observeIndustry: (line) => { flat[line.bank] = line; } });
    const s = engine.newGame(setup), t = off.newGame(setup);
    engine.advanceMonth(s);
    off.advanceMonth(t);
    for (let b = 0; b < model.count; b++) for (const key of ['fees', 'expense', 'net', 'tax'] as const) expect(lines[b]?.[key]).toBe(flat[b]?.[key]);
    expect(banksOf(t).businesses).toBeUndefined();
    expect(Array.from(banksOf(s).sheet)).toEqual(Array.from(banksOf(t).sheet));
    // The filed lines at the size the bank then has, and what they cost taken out of its built costs and put beside them.
    const book = bookOf(s);
    for (let b = 0; b < model.count; b++) {
      const own = sum(book.income.subarray(b * FAMILIES, (b + 1) * FAMILIES));
      const rest = (lines[b]?.fees as number) * 12 - own;
      if (own > 0) expect(own / rest).toBeCloseTo(sum(businesses.rates.subarray(b * FAMILIES, (b + 1) * FAMILIES)) / (businesses.rest[b] as number), 9);
      if (!(own > 0)) continue;
      // The size its month was reckoned at, which is what its fees are a share of.
      const assets = ((lines[b]?.fees as number) * 12) / (model.rates.noninterestIncome[b] as number);
      const [mine, theirs] = [s, t].map((g) => { const parts = new Float64Array(3); costParts(bankConfig.industryCosts, banksOf(g), b, assets, parts); return sum(parts); }) as [number, number];
      const { paid, people } = businesses.yearly(banksOf(s), b);
      // Its posture is on the costs it is the measure of; the families' stand at what they were taken out at.
      const posture = banksOf(t).costPosture[b] as number;
      expect((mine * posture + paid + people) / (theirs * posture)).toBeCloseTo(1, 6);
    }
  });

  it('bears its usual costs only as far as the bank filed them', () => {
    const book = bookOf(fresh());
    expect(book.load[cell(BIRCH, TRUST)]).toBe(1);
    expect(book.team[cell(BIRCH, TRUST)]).toBeCloseTo((book.income[cell(BIRCH, TRUST)] as number) * config.families.trust.people, 6);
    // Elm earns $60 million on homes and filed $20 million of costs: three quarters of them, and no more, are the desk's.
    const load = book.load[cell(ELM, MORTGAGE)] as number;
    expect(load).toBeGreaterThan(0.3);
    expect(load).toBeLessThan(0.4);
    expect(book.load[cell(ELM, ACCOUNTS)]).toBe(0);
  });
});

describe('a month of each business', () => {
  /** Birch's month by hand, from the state before it. */
  it('earns on its own volume, and no longer on the bank’s size', () => {
    const s = fresh();
    const [before, held] = [structuredClone(bookOf(s)), deposits(banksOf(s), BIRCH)];
    expect(before.stock[cell(BIRCH, ACCOUNTS)]).toBeCloseTo(held, 3);
    expect(before.stock[cell(BIRCH, TRUST)]).toBe(CLIENTS[BIRCH]);
    engine.advanceMonth(s);
    const now = deposits(banksOf(s), BIRCH);
    const family = lines[BIRCH]?.business?.fees as readonly number[];
    const [i, a] = [before.income, bookOf(s).income];
    expect(family[ACCOUNTS]).toBeCloseTo(((i[cell(BIRCH, ACCOUNTS)] as number) * (held + now)) / 2 / held / 12, 4);
    // A year of it is at the same charge for each dollar, on what is held now.
    expect((a[cell(BIRCH, ACCOUNTS)] as number) / now).toBeCloseTo((i[cell(BIRCH, ACCOUNTS)] as number) / held, 12);
    expect(now).not.toBe(held);
    expect(family[TRUST]).toBeCloseTo((a[cell(BIRCH, TRUST)] as number) / 12, 6);
    // Its trading book has not moved, and neither has what it earns on it.
    expect(family[TRADING]).toBe((i[cell(BIRCH, TRADING)] as number) / 12);
    // Fees are the five and the rest; the rest is its filed share of assets still.
    const assets = lines[BIRCH]?.assets as number;
    expect((lines[BIRCH]?.fees as number) - sum(family)).toBeCloseTo(((businesses.rest[BIRCH] as number) * assets) / 12, -4);
    // Paid away with the month's income, people at the pay of the day.
    const b = lines[BIRCH]?.business;
    expect(b?.paid).toBeCloseTo(sum(INDUSTRY_FAMILIES.map((id, k) => (family[k] as number) * config.families[id].payout)), 6);
    expect(b?.people).toBeCloseTo(sum(before.team.subarray(cell(BIRCH, 0), cell(BIRCH, FAMILIES))) / 12, 6);
  });

  it('is over with the last deposit, and the save holds no trace of it', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(ALDER, ACCOUNTS);
    for (const { line } of model.sheet.deposits) state.sheet[ALDER * model.sheet.count + line] = 0;
    // Half a month's charges, on the average of what there was and nothing.
    const fees = new Float64Array(FAMILIES), usual = (book.income[at] as number) / 12;
    businesses.earn(state, ALDER, fees);
    expect(fees[ACCOUNTS]).toBeCloseTo(usual / 2, 6);
    expect([book.stock[at], book.income[at], book.load[at]]).toEqual([0, 0, 0]);
    expect(businesses.problem(state, { expected: true, months: 1, januaries: 0, sinceJanuary: 0, failuresKept: 100 })).toBeNull();
  });

  it('takes the place of the filed slice: $60 less $20 and $50 for it is $90', () => {
    expect(replaceYield(60, 100, 0.2, 50)).toBe(90);
    // The same with a business of the bank's own: Birch's trust line fallen from its filed level by half takes half the line and nothing else.
    const s = fresh(), t = fresh();
    for (const list of ['stock', 'income'] as const) bookOf(t)[list][cell(BIRCH, TRUST)] = (bookOf(t)[list][cell(BIRCH, TRUST)] as number) / 2;
    const out = new Float64Array(FAMILIES);
    const whole = businesses.earn(banksOf(s), BIRCH, out);
    const line = out[TRUST] as number;
    expect(whole - businesses.earn(banksOf(t), BIRCH, out)).toBeCloseTo(line / 2, 6);
  });

  it('wins trust clients nationally by how it is liked, and what it wins the outside advisers lose', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s);
    const moves = 0.12 / 12, held = book.stock[cell(BIRCH, TRUST)] as number, others = book.outside[C] as number;
    // The pool gives the banks a tenth of the nation's clients.
    expect(others / held).toBeCloseTo(9, 9);
    state.satisfaction[BIRCH] = 10;
    state.brand[BIRCH] = 0.1;
    const like = 1 + Math.fround(10) / 100 + Math.fround(0.1);
    const income = book.income[cell(BIRCH, TRUST)] as number;
    businesses.compete(state, still({ incomes: [0.12, 0.12, 0.12] }));
    const grown = 1.01, all = (held + others) * grown;
    const expected = held * grown * (1 - moves) + (moves * all * held * like) / (held * like + others);
    expect(book.stock[cell(BIRCH, TRUST)]).toBeCloseTo(expected, 2);
    expect(expected).toBeGreaterThan(held * grown);
    expect((book.stock[cell(BIRCH, TRUST)] as number) + (book.outside[C] as number)).toBeCloseTo(all, 2);
    // Its standing and the others' have grown as the nation has, and only so.
    expect(book.standing[cell(BIRCH, TRUST)]).toBeCloseTo(held * grown, 2);
    expect(book.beside[C]).toBeCloseTo(others * grown, 2);
    // It charges what it did for each dollar.
    expect(book.income[cell(BIRCH, TRUST)]).toBeCloseTo((income * expected) / held, 4);
  });

  it('gains so much and no more from being liked, however long it is', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), at = cell(BIRCH, TRUST);
    const held = book.stock[at] as number, others = book.outside[C] as number;
    state.brand[BIRCH] = 0.25;
    for (let month = 0; month < 1200; month++) businesses.compete(state, still());
    // Its clients come to the share that its standing and a quarter more draws, and stay there.
    expect((book.stock[at] as number) / held).toBeCloseTo((1.25 * (held + others)) / (1.25 * held + others), 4);
    expect(book.standing[at]).toBe(held);
  });

  it('contests brokerage and home lending county by county, and every county ties', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s);
    const total = (family: number, j: number) => sum(BANKS.map((_, b) => book.stock[cell(b, family)] as number)) + sum(book.outside.subarray(j * (C + 1), (j + 1) * (C + 1)));
    const before = [total(BROKERAGE, 1), total(MORTGAGE, 2)];
    state.satisfaction[ALDER] = -20;
    const alder = book.stock[cell(ALDER, BROKERAGE)] as number, birch = book.stock[cell(BIRCH, BROKERAGE)] as number;
    businesses.compete(state, still());
    expect(total(BROKERAGE, 1)).toBeCloseTo(before[0] as number, 4);
    expect(total(MORTGAGE, 2)).toBeCloseTo(before[1] as number, 4);
    expect(book.stock[cell(ALDER, BROKERAGE)]).toBeLessThan(alder);
    expect(book.stock[cell(BIRCH, BROKERAGE)]).toBeGreaterThan(birch);
  });

  it('follows home lending in its own counties and in the nation, the player’s part gone', () => {
    const s = fresh(), state = banksOf(s), out = new Float64Array(FAMILIES);
    const usual = (b: number) => (bookOf(s).income[cell(b, MORTGAGE)] as number) / 12;
    const share = new Map([[0, 0.25]]);
    const at = bookOf(s).opened;
    businesses.compete(state, still({ lending: (at[0] as number) * 0.5, bankPart: at[1] as number, homeShare: share, homeShareNation: 0.1 }));
    businesses.earn(state, ELM, out);
    // Elm holds no home loans, so nothing says where it lends: in the nation, at half the pace and less the player's tenth.
    expect(out[MORTGAGE]).toBeCloseTo(usual(ELM) * 0.5 * 0.9, 3);
    businesses.earn(state, ALDER, out);
    // Alder's three offices are two in the first county, which lends 4,000 of the 5,500 its two counties do, and one and a drive-through in the second.
    const [first, second] = [2 * 4000, (1 + bankConfig.marketDynamics.entrant.limitedOfficeWeight) * 1500];
    expect(out[MORTGAGE]).toBeCloseTo(usual(ALDER) * 0.5 * (1 - (0.25 * first) / (first + second)), 3);
  });

  it('leaves a bank short of capital with the clients who do not move', () => {
    const s = fresh(), state = banksOf(s), held = bookOf(s).stock[cell(BIRCH, TRUST)] as number;
    state.category[BIRCH] = 1;
    businesses.compete(state, still());
    expect(bookOf(s).stock[cell(BIRCH, TRUST)]).toBeCloseTo(held * (1 - 0.12 / 12), 3);
  });
});

describe('what the player’s desks win', () => {
  it('comes off the banks and the outside providers once, in their shares', () => {
    const s = fresh(), t = fresh();
    const [a, b] = [bookOf(s), bookOf(t)];
    businesses.compete(banksOf(s), still());
    businesses.compete(banksOf(t), still({ clients: 100 * M, commissions: new Map([[0, 50_000]]) }));
    const lost = (family: number, j: number) => [sum(BANKS.map((_, k) => (a.stock[cell(k, family)] as number) - (b.stock[cell(k, family)] as number))), sum(a.outside.subarray(j * (C + 1), (j + 1) * (C + 1))) - sum(b.outside.subarray(j * (C + 1), (j + 1) * (C + 1)))] as const;
    const [banks, outside] = lost(TRUST, 0);
    expect(banks).toBeCloseTo(10 * M, 1);
    expect(outside).toBeCloseTo(90 * M, 1);
    const [offices, firms] = lost(BROKERAGE, 1);
    expect(offices).toBeCloseTo(5_000, 4);
    expect(firms).toBeCloseTo(45_000, 4);
    // Clients who leave the player go back the same way.
    businesses.compete(banksOf(t), still({ clients: -100 * M }));
    businesses.compete(banksOf(s), still());
    expect(b.stock[cell(BIRCH, TRUST)]).toBeCloseTo(a.stock[cell(BIRCH, TRUST)] as number, -3);
  });

  it('is what an agency at work wins in its county, month by month, through the engine', () => {
    const s = openAgency(undefined, undefined, undefined, engine);
    let won = 0;
    for (let month = 0; month < 6; month++) {
      const before = structuredClone(bookOf(s));
      const pools = () => s.entityBooks?.services?.markets.filter((p) => p.pool === 'insurance') ?? [];
      const held = new Map(pools().map((p) => [p.county, sum(p.awards.map((w) => w.stock))]));
      engine.advanceMonth(s);
      // Commissions a year on a unit of premium, and the counties' growth of incomes this month.
      const unit = (bankConfig.service.pools.insurance.fee * 12) / 100;
      const growth = (c: number) => (s.regional ? (s.regional.growth[c] as number) / 12 : 0);
      const j = C + 1;
      let grown = 0;
      for (let b = 0; b < model.count; b++) grown += before.stock[cell(b, BROKERAGE)] as number;
      for (let place = 0; place < C + 1; place++) grown += before.outside[j + place] as number;
      let taken = 0;
      for (const p of pools()) taken += (sum(p.awards.map((w) => w.stock)) - (held.get(p.county) ?? 0) * (1 + growth(p.county))) * unit;
      won += taken;
      const after = sum(BANKS.map((_, b) => bookOf(s).stock[cell(b, BROKERAGE)] as number)) + sum(bookOf(s).outside.subarray(j, 2 * j));
      // What everyone else holds is what they held, grown with the counties, less what the desk took. Growth differs by county, so it is held between the least and the most.
      const rates = Array.from({ length: C }, (_, c) => growth(c));
      expect(after + taken).toBeGreaterThanOrEqual(grown * (1 + Math.min(...rates, 0)) - 1);
      expect(after + taken).toBeLessThanOrEqual(grown * (1 + Math.max(...rates, 0)) + 1);
    }
    expect(won).toBeGreaterThan(0);
    expect(businessFailures(model, config, banksOf(s))).toEqual([]);
  }, 60_000);
});

describe('a bank that is closed', () => {
  const resolution = createIndustryResolution(model, engine.markets, { config: bankConfig.resolution, capital: createIndustryCapital(model, bankConfig.capital), loans: bankConfig.loanProducts, costs: bankConfig.industryCosts, businesses });
  const total = (s: GameState, family: number) => sum(BANKS.map((_, b) => bookOf(s).income[cell(b, family)] as number));

  it('hands every business to the buyer of the whole bank, once, with its people and what they cost', () => {
    const s = fresh(), state = banksOf(s), before = structuredClone(bookOf(s));
    const spent = [ALDER, BIRCH].map((b) => businesses.yearly(state, b)).reduce((n, x) => n + x.paid + x.people, 0);
    businesses.assume(state, ALDER, BIRCH, true, 1, s.markets?.owner ?? null);
    for (let k = 0; k < FAMILIES; k++) {
      expect(total(s, k)).toBeCloseTo(sum(BANKS.map((_, b) => before.income[cell(b, k)] as number)), 6);
      expect(bookOf(s).income[cell(ALDER, k)]).toBe(0);
    }
    const now = businesses.yearly(state, BIRCH);
    expect(now.paid + now.people).toBeCloseTo(spent, 6);
    expect(Array.from(bookOf(s).outside)).toEqual(Array.from(before.outside));
  });

  it('leaves its counties to the buyer: what he took over grows where the failed bank had its offices', () => {
    const s = fresh(), state = banksOf(s), book = bookOf(s), { fullService, limited } = bankConfig.markets.offices;
    const offices = [ALDER, BIRCH].map((b) => [0, 1, 2].map((c) => sum(OFFICES.filter(([bank, county]) => bank === b && county === c).map(([, , type]) => (fullService.includes(type) ? 1 : limited.includes(type) ? bankConfig.marketDynamics.entrant.limitedOfficeWeight : 0)))));
    const owner = Int32Array.from({ length: model.count }, (_, b) => (b === ALDER ? BIRCH : b));
    businesses.assume(state, ALDER, BIRCH, true, 1, s.markets?.owner ?? null);
    const held = book.stock[cell(BIRCH, BROKERAGE)] as number;
    // Only the second county grows, by a hundredth in the month, and Birch had no office of its own there.
    businesses.compete(state, still({ owner, incomes: [0, 0.12, 0] }));
    const there = (offices[0]?.[1] as number) + (offices[1]?.[1] as number);
    expect(offices[1]?.[1]).toBe(0);
    // To some dollars of some $23,000: spread over other counties, his clients and their agents now move a little.
    expect(book.stock[cell(BIRCH, BROKERAGE)]).toBeCloseTo(held * (1 + (0.01 * there) / sum(offices.flat())), -2);
  });

  it('gives the buyer of its deposits the accounts that came along, and its other clients go to others', () => {
    const s = fresh(), before = structuredClone(bookOf(s));
    businesses.assume(banksOf(s), BIRCH, ALDER, false, 0.8, s.markets?.owner ?? null);
    const book = bookOf(s);
    expect(book.income[cell(ALDER, ACCOUNTS)]).toBeCloseTo((before.income[cell(ALDER, ACCOUNTS)] as number) + 0.8 * (before.income[cell(BIRCH, ACCOUNTS)] as number), 6);
    expect(book.income[cell(ALDER, TRUST)]).toBe(0);
    expect(book.outside[C]).toBeCloseTo((before.outside[C] as number) + (before.stock[cell(BIRCH, TRUST)] as number), 3);
    const places = C + 1, beside = (b: typeof book) => sum(b.outside.subarray(places, 2 * places));
    expect(beside(book) - beside(before)).toBeCloseTo(before.stock[cell(BIRCH, BROKERAGE)] as number, 4);
    expect(sum(book.income.subarray(cell(BIRCH, 0), cell(BIRCH, FAMILIES)))).toBe(0);
  });

  it('ends its businesses in a payoff, and two that fail in one month leave the books tied', () => {
    const s = fresh(), state = banksOf(s), L = model.sheet.count;
    state.camels.fill(2);
    // Alder and Elm lose their capital in the same month.
    for (const b of [ALDER, ELM]) {
      const equity = sum(model.sheet.equity.map((line) => state.sheet[b * L + line] as number));
      const at = b * L + model.sheet.retainedEarnings;
      state.sheet[at] = (state.sheet[at] as number) - equity - 1 * M;
      const line = model.sheet.columns.indexOf('otherAssets');
      const cash = b * L + model.sheet.cash;
      state.sheet[cash] = (state.sheet[cash] as number) - equity - 1 * M;
      expect(line).toBeGreaterThan(0);
      if ((state.sheet[cash] as number) < 0) {
        const plug = b * L + model.sheet.plugBorrowing;
        state.sheet[plug] = (state.sheet[plug] as number) - (state.sheet[cash] as number);
        state.sheet[cash] = 0;
      }
    }
    const before = [0, 1, 2, 3, 4].map((k) => total(s, k));
    const { closed } = resolution.step(state, s.markets ?? null, { month: 1, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null, fund: true, quarterEnd: false, playerUninsured: 0 });
    expect(closed.map((entry) => entry.bank)).toEqual([ALDER, ELM]);
    expect(businessFailures(model, config, state)).toEqual([]);
    expect(industryFailures(model, state)).toEqual([]);
    const whole = closed.every((entry) => entry.kind === 'wholeBank');
    for (let k = 0; k < FAMILIES; k++) {
      if (whole) expect(total(s, k)).toBeCloseTo(before[k] as number, 3);
      else expect(total(s, k)).toBeLessThanOrEqual((before[k] as number) + 1e-6);
    }
    for (const b of [ALDER, ELM]) expect(sum(bookOf(s).team.subarray(cell(b, 0), cell(b, FAMILIES)))).toBe(0);
  });
});

describe('the switch, replays and saves', () => {
  it('off, no bank has a business and its fees are its filed share of assets', () => {
    const flat: IndustryAccrual[] = [];
    const off = bench(switched(false), { observeIndustry: (line) => { flat[line.bank] = line; } });
    const s = off.newGame(setup);
    off.advance(s, { target: { months: 5 }, stopOn: [] });
    expect(banksOf(s).businesses).toBeUndefined();
    expect(off.industryBusinesses(s)).toBeNull();
    // A game of the other build is refused either way.
    expect(() => engine.load(off.save(s))).toThrow();
    expect(() => off.load(opened)).toThrow();
  });

  it('in a replay of the banks’ past every bank earns its filed share of assets, whatever the switch says', () => {
    const rates = fresh().rates;
    const month = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: bankConfig.capital, loans: bankConfig.loanProducts, costs: bankConfig.industryCosts, businesses: { config, service: bankConfig.service, markets: engine.markets, severanceMonths: bankConfig.staffing.hiring.severanceMonths } }, (line) => { lines[line.bank] = line; });
    const plain = createIndustryMonth(model, { runs: bankConfig.runs, borrowing: bankConfig.borrowing, capital: bankConfig.capital, loans: bankConfig.loanProducts, costs: bankConfig.industryCosts });
    const [a, b] = [createIndustryState(model, rates), createIndustryState(model, rates)];
    for (let i = 0; i < 4; i++) for (const [run, state] of [[month, a], [plain, b]] as const) {
      run.decide(state, rates, undefined, null, false);
      run.resolve(state, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: i === 2 });
    }
    expect(a.businesses).toBeUndefined();
    expect(Array.from(a.results)).toEqual(Array.from(b.results));
    expect(Array.from(a.sheet)).toEqual(Array.from(b.sheet));
    expect(lines[BIRCH]?.business).toBeUndefined();
  });

  it('a month on a given economy earns the filed yield and leaves accounts and trading at what the bank holds', () => {
    const s = fresh();
    if (!s.macro) throw Error('Missing economy');
    engine.playAlong(s, consensusPath(s.macro.outlook), 2);
    expect(lines[BIRCH]?.business).toBeUndefined();
    expect(businessFailures(model, config, banksOf(s))).toEqual([]);
    expect(bookOf(s).stock[cell(BIRCH, ACCOUNTS)]).toBeCloseTo(deposits(banksOf(s), BIRCH), 0);
    // And the game goes on from there with its businesses.
    engine.advanceMonth(s);
    expect(lines[BIRCH]?.business?.fees).toHaveLength(FAMILIES);
  });

  it('loads what it saved and plays on the same, and refuses an altered record', () => {
    const s = fresh();
    engine.advance(s, { target: { months: 3 }, stopOn: [] });
    const t = engine.load(engine.save(s));
    engine.advance(s, { target: { months: 3 }, stopOn: [] });
    engine.advance(t, { target: { months: 3 }, stopOn: [] });
    expect(engine.hash(t)).toBe(engine.hash(s));
    const spoiled: ((g: GameState) => void)[] = [
      (g) => { delete banksOf(g).businesses; },
      (g) => { bookOf(g).stock[cell(BIRCH, ACCOUNTS)] = 1; },
      (g) => { bookOf(g).stock[cell(BIRCH, TRADING)] = 1; },
      (g) => { bookOf(g).stock[cell(BIRCH, TRUST)] = 0; },
      (g) => { bookOf(g).income[cell(BIRCH, TRUST)] = -1; },
      (g) => { bookOf(g).income[cell(BIRCH, TRUST)] = Number.NaN; },
      (g) => { bookOf(g).load[cell(BIRCH, TRUST)] = 2; },
      (g) => { bookOf(g).team = new Float64Array(3); },
      (g) => { bookOf(g).outside = bookOf(g).outside.slice(1); },
      (g) => { bookOf(g).standing[0] = -1; },
      (g) => { bookOf(g).beside = bookOf(g).beside.slice(1); },
      (g) => { bookOf(g).opened[0] = 0; },
      (g) => { Object.assign(bookOf(g), { more: 1 }); },
      // Income without its clients, or clients without what they pay.
      (g) => { bookOf(g).income[cell(BIRCH, BROKERAGE)] = (bookOf(g).income[cell(BIRCH, BROKERAGE)] as number) * 1.01; },
      (g) => { bookOf(g).stock[cell(ELM, MORTGAGE)] = (bookOf(g).stock[cell(ELM, MORTGAGE)] as number) * 0.9; },
      // A business nobody filed, started or bought.
      (g) => { const b = bookOf(g); for (const list of [b.stock, b.income, b.standing]) list[cell(ALDER, TRUST)] = 1 * M; },
      (g) => { const b = bookOf(g); for (const list of [b.stock, b.income, b.standing]) list[cell(ELM, BROKERAGE)] = 1 * M; },
      (g) => { const b = bookOf(g); b.stock[cell(ELM, ACCOUNTS)] = deposits(banksOf(g), ELM); b.income[cell(ELM, ACCOUNTS)] = 1; },
      (g) => { bookOf(g).standing[cell(BIRCH, ACCOUNTS)] = 1; },
      (g) => { bookOf(g).standing[cell(BIRCH, TRADING)] = 1; },
      (g) => { bookOf(g).standing[cell(BIRCH, TRUST)] = 0; },
      // The same with its share of the costs and its people all in order.
      (g) => { const b = bookOf(g), at = cell(ELM, BROKERAGE); for (const list of [b.stock, b.income, b.standing]) list[at] = 1 * M; b.load[at] = 1; b.team[at] = 1; },
      // Trust and trading that earn twice what the filing gave on a dollar, or a tenth.
      (g) => { bookOf(g).income[cell(BIRCH, TRUST)] = 2 * (bookOf(g).income[cell(BIRCH, TRUST)] as number); },
      (g) => { bookOf(g).income[cell(BIRCH, TRADING)] = 2 * (bookOf(g).income[cell(BIRCH, TRADING)] as number); },
      (g) => { bookOf(g).income[cell(BIRCH, TRUST)] = (bookOf(g).income[cell(BIRCH, TRUST)] as number) / 10; },
      (g) => { bookOf(g).goal[cell(BIRCH, TRUST)] = 1; },
      // One bank's business gone, and all of them.
      (g) => { const b = bookOf(g); for (const list of [b.stock, b.income, b.standing, b.load, b.team, b.earned]) list[cell(BIRCH, BROKERAGE)] = 0; },
      (g) => { const b = bookOf(g); for (const list of [b.stock, b.income, b.standing, b.load, b.team, b.earned]) list.fill(0); },
      (g) => { bookOf(g).outside.fill(0); },
      (g) => { bookOf(g).beside.fill(0); },
      // Its share of the usual costs is one for all it filed, with people where people are due.
      (g) => { bookOf(g).load[cell(BIRCH, TRUST)] = 0.5; },
      (g) => { bookOf(g).team[cell(BIRCH, TRUST)] = 0; },
      (g) => { bookOf(g).team[cell(BIRCH, ACCOUNTS)] = 1; },
      (g) => { bookOf(g).earned[cell(BIRCH, ACCOUNTS)] = 1; },
      (g) => { bookOf(g).opened[0] = 5; },
      (g) => { bookOf(g).opened[1] = 5; },
      (g) => { bookOf(g).opened[2] = 2; },
    ];
    spoiled.forEach((spoil, i) => {
      const g = engine.load(engine.save(s));
      spoil(g);
      const saved = engine.save(g);
      expect(() => engine.load(saved), String(i)).toThrow();
    });
  }, 60_000);

  it('knows a business bought with a failed bank from one that came from nowhere', () => {
    const s = fresh(), state = banksOf(s), when = { expected: true, months: 1, januaries: 0, sinceJanuary: 0, failuresKept: 100 };
    expect(businesses.problem(state, when)).toBeNull();
    // Elm filed home lending alone. It takes Alder over whole, brokerage and accounts with it.
    businesses.assume(state, ALDER, ELM, true, 1, s.markets?.owner ?? null);
    state.closed[ALDER] = 0;
    expect(businesses.problem(state, when)).toMatch(/not valid/);
    const failure = { month: 0, bank: ALDER, reason: 'capital', kind: 'wholeBank', buyer: ELM, lossShare: false, systemic: false, marketedMonths: 0, bids: 1, assets: 0, deposits: 0, uninsured: 0, cost: 0, payoffCost: 0 } as const;
    state.failures = [failure];
    expect(businesses.problem(state, when)).toBeNull();
    // With the deposits alone only the accounts can have come.
    state.failures = [{ ...failure, kind: 'allDeposits' }];
    expect(businesses.problem(state, when)).toMatch(/not valid/);
  });

  it('says where the banks’ fees come from now', () => {
    const view = engine.industryBusinesses(fresh());
    expect(view?.families.map((row) => [row.family, row.banks])).toEqual([['accounts', 2], ['trust', 1], ['brokerageInsurance', 2], ['mortgageBanking', 3], ['trading', 1]]);
    expect(view?.restFiled).toEqual({ noColumnOfItsOwn: 17.5 * M, noFullYear: 0, nothingEarned: -0.1 * M, noVolumeFiled: 0.9 * M });
    expect(view?.families[1]?.share).toBeCloseTo(0.1, 9);
  });
});
