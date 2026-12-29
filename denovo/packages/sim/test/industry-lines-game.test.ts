/**
 * The other banks' businesses through the whole month of a game (game/contest.ts, businesses/demand.ts,
 * industry/month.ts, resolution.ts; Phase 9 Stage 34, B2 to B6): what the engine hands the contest, reckoned
 * here from the state alone; the player's wealth desk, agency and home loans; a month's costs by hand; a bank
 * closed, a business started and one wound down with nobody's hand but the engine's.
 */
import { bankConfig, CRA_RATINGS, INDUSTRY_FAMILIES, PLATFORM_TIERS, PLATFORMS, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { bench, BANKS } from '../bin/industry-lines';
import { openAgency } from '../bin/agency';
import { setup } from '../bin/treasury';
import { advice, team } from '../bin/wealth';
import { exposure } from '../src/businesses/powers';
import { exp } from '../src/core/dmath';
import { demandInputs } from '../src/game/credit';
import { costParts, createIndustryBusinesses, createIndustryCosts, FAMILIES, FAMILY_AT, industryCostsView, type GameState, type IndustryContest, type IndustryModel, type IndustryState } from '../src/index';
import type { IndustryAccrual } from '../src/industry/month';

const [ALDER, BIRCH, , , ELM] = [0, 1, 2, 3, 4];
const { trust: TRUST, brokerageInsurance: BROKERAGE, mortgageBanking: MORTGAGE } = FAMILY_AT;
const cell = (bank: number, family: number) => bank * FAMILIES + family;
const sum = (values: Iterable<number>) => [...values].reduce((total, value) => total + value, 0);
const C = 3;
const banksOf = (s: GameState) => s.industry as IndustryState;
const bookOf = (s: GameState) => banksOf(s).businesses as NonNullable<IndustryState['businesses']>;
type Engine = ReturnType<typeof bench>;
const businessesOf = (engine: Engine) => createIndustryBusinesses(engine.industry as IndustryModel, { config: bankConfig.industryBusinesses, service: bankConfig.service, markets: engine.markets, severanceMonths: bankConfig.staffing.hiring.severanceMonths });

/** What the month just played should have told the banks, from the game before it and after it. */
function told(engine: Engine, before: GameState, s: GameState): IndustryContest {
  const at = (series: number) => Array.from({ length: C }, (_, c) => (s.regional ? (s.regional.growth[series * C + c] as number) : 0));
  // The counties' series as the regional economy keeps them: incomes first, home prices second, people fourth.
  const [incomes, prices, people] = [at(0), at(1), at(3)] as [number[], number[], number[]];
  const { demand, nonbank } = bankConfig.marketDynamics.loans;
  const read = demandInputs(engine.catalog, s.macro as NonNullable<GameState['macro']>);
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const answers = demand.markets.mortgage;
  const lending = clamp(exp((answers?.outputGap ?? 0) * read.outputGap + (answers?.housePrices ?? 0) * (read.housePrices - demand.normalGrowth.housePrices) + (answers?.rateRise ?? 0) * read.rateRise), demand.lowest, demand.highest);
  const pull = clamp(exp((nonbank.markets.mortgage?.rateFall ?? 0) * read.rateFall), nonbank.lowest, nonbank.highest);
  // Three quarters of the counties' home loans are other lenders', and they lend a fifth of what is owed in a year (markets-fixture.ts).
  const flows = [4000e6, 1500e6, 6000e6].map((owed) => owed * 0.2);
  const season = answers?.seasonal?.[engine.calendar.monthOfYear(before.meta.monthIndex) - 1] ?? 1;
  const month = flows.map((flow, c) => {
    const start = engine.regional?.start.population[c] ?? 1;
    const homes = s.regional ? ((s.regional.housePriceIndex[c] as number) / 100) * ((s.regional.population[c] as number) / start) : 1;
    return ((flow * homes * lending) / (bookOf(before).opened[0] as number)) * season / 12;
  });
  const guest = s.franchise as NonNullable<GameState['franchise']>;
  const M = engine.markets?.loanMarkets.length as number;
  const mortgage = engine.markets?.loanMarkets.findIndex((market) => market.id === 'mortgage') as number;
  const mine = guest.counties.map((c, k) => [c, guest.lending[k * M + mortgage] as number] as const);
  const won = (pool: string, each: number) => new Map((s.entityBooks?.services?.markets ?? []).filter((p) => p.pool === pool).map((p) => {
    const was = before.entityBooks?.services?.markets.find((q) => q.pool === pool && q.county === p.county)?.awards ?? [];
    return [p.county, (sum(p.awards.map((w) => w.stock)) - sum(was.map((w) => w.stock)) * (1 + (incomes[p.county] as number) / 12)) * each] as const;
  }));
  const { wealth, insurance } = bankConfig.service.pools;
  return {
    owner: s.markets?.owner ?? [], incomes, homes: prices.map((value, c) => value + (people[c] as number)), lending, bankPart: 1 / (0.25 + 0.75 * pull),
    clients: sum(won('wealth', wealth.unit).values()), commissions: won('insurance', (insurance.fee * 12) / 100),
    homeShare: new Map(mine.filter(([, lent]) => lent > 0).map(([c, lent]) => [c, lent / (month[c] as number)])), homeShareNation: sum(mine.map(([, lent]) => lent)) / sum(month),
  };
}

/** Plays a month and reckons the banks' side of it again beside the engine, on a copy of the month before. */
function reckon(engine: Engine, s: GameState, lines: readonly IndustryAccrual[]): IndustryContest {
  const model = engine.industry as IndustryModel, own = businessesOf(engine);
  const before = engine.load(engine.save(s)), quarterEnd = engine.calendar.isQuarterEnd(before.meta.monthIndex);
  engine.advanceMonth(s);
  const contest = told(engine, before, s), copy = banksOf(before), now = banksOf(s);
  // Set as the month began, before the contest: marketing, pay and the costs' posture. And accounts are earned on the month's closing deposits.
  copy.brand = now.brand;
  copy.costIndex = now.costIndex;
  own.compete(copy, contest);
  copy.sheet = now.sheet;
  const costs = createIndustryCosts(model, bankConfig.industryCosts);
  for (let b = 0; b < model.count; b++) {
    if ((now.closed[b] as number) >= 0) continue;
    const fees = new Float64Array(FAMILIES), line = lines[b] as IndustryAccrual;
    own.earn(copy, b, fees);
    const { paid, people } = own.spend(copy, b, fees, quarterEnd);
    for (let k = 0; k < FAMILIES; k++) {
      expect(line.business?.fees[k], `${b} ${INDUSTRY_FAMILIES[k]}`).toBeCloseTo(fees[k] as number, 3);
      const got = bookOf(s), want = bookOf(before);
      for (const list of ['stock', 'standing', 'team'] as const) expect(Math.abs((got[list][cell(b, k)] as number) - (want[list][cell(b, k)] as number)), `${list} ${b} ${INDUSTRY_FAMILIES[k]}`).toBeLessThan(1e-9 * (want[list][cell(b, k)] as number) + 1e-6);
    }
    // The month's costs by hand: what is built at the size its rest was reckoned at, and beside it what the families paid away and their people.
    const assets = ((line.fees - sum(fees)) * 12) / (own.rest[b] as number);
    const parts = new Float64Array(3);
    costParts(bankConfig.industryCosts, now, b, assets, parts);
    const built = sum(parts) * (now.costPosture[b] as number) + (now.marketingRate[b] as number) * assets;
    // Deposit insurance adds what its rate has moved since the start, on the base the month was assessed on.
    const rate = copy.assessmentRate[b] as number, insurance = rate > 0 ? (now.assessed[b] as number) * (1 - (copy.assessmentStart[b] as number) / rate) : 0;
    const steps = (copy.stepYearly[b] as number) / 12 + (copy.stepDue[b] as number);
    expect(now.special[0]).toBe(0);
    if (rate > 0) expect(Math.abs(line.expense - (built / 12 + paid + people + insurance + steps)), `costs of ${b}`).toBeLessThan(1);
    expect(line.business?.people).toBeCloseTo(people, 3);
    expect(costs.yearly(now, b, assets)).toBeCloseTo(built, 2);
  }
  return contest;
}
function watched(config: BankConfig = bankConfig, regional = true) {
  const lines: IndustryAccrual[] = [];
  return { lines, engine: bench(config, { observeIndustry: (line) => { lines[line.bank] = line; } }, regional) };
}

describe('what the markets tell the banks', () => {
  it('is the counties’ incomes, homes and people, the pace and season of home lending, and the player’s part of it', () => {
    const { engine, lines } = watched();
    const s = engine.newGame(setup);
    engine.advanceMonth(s);
    let lent = 0;
    const seasons = new Set<number>(), paces = new Set<number>();
    for (let month = 1; month < 9; month++) {
      const contest = reckon(engine, s, lines);
      lent = Math.max(lent, contest.homeShareNation);
      seasons.add(engine.calendar.monthOfYear(month as never));
      paces.add(contest.lending);
      // Nothing here stands still, or an error in it would not show.
      expect(contest.lending).not.toBe(bookOf(s).opened[0]);
      expect(contest.incomes?.[0]).not.toBe(contest.homes?.[0]);
      const people = s.regional?.growth[3 * C] as number;
      expect(people).not.toBe(0);
    }
    expect(lent).toBeGreaterThan(0);
    expect(paces.size).toBeGreaterThan(4);
    expect(seasons.size).toBe(8);
  }, 60_000);

  it('is how hard other lenders press where the mortgage rate has fallen', () => {
    const { engine, lines } = watched();
    const s = engine.newGame(setup);
    engine.advanceMonth(s);
    // A year ago the rate stood two points higher.
    const macro = s.macro as NonNullable<GameState['macro']>, { layout } = engine.catalog.macro;
    for (let i = layout.at.mortgage30y; i < macro.history.length; i += layout.count) macro.history[i] = (macro.history[i] as number) + 0.02;
    const contest = reckon(engine, s, lines);
    expect(contest.bankPart).toBeLessThan(0.95);
  });
});

describe('the player’s desks, through the engine', () => {
  it('a private bank’s clients come off trust, in dollars of what they own', () => {
    const { engine, lines } = watched();
    const s = engine.newGame({ ...setup, charter: 'national' });
    const play = (months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
    const sign = (patch: Parameters<Engine['submitDecisions']>[1]) => { const answer = engine.submitDecisions(s, patch); if (!answer.ok) throw Error(JSON.stringify([answer, s.businesses.events.at(-1)])); };
    play();
    s.supervision.ratings.fill(1);
    s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
    s.supervision.nextExam = 200;
    s.supervision.reportDue = -1;
    s.technology.tiers[PLATFORMS.indexOf('digital')] = PLATFORM_TIERS.indexOf('standard');
    sign({ business: { action: 'launch', terms: { line: 'privateBanking', wealth: advice, route: team }, id: 1, month: s.meta.monthIndex } });
    play();
    const filed = s.businesses.cases.at(-1);
    if (!filed?.earliest) throw Error('Not filed');
    play(filed.earliest - s.meta.monthIndex);
    if (s.meta.monthIndex >= filed.consent + 8) sign({ business: { action: 'renew', id: 1, month: s.meta.monthIndex } });
    play();
    if (s.meta.monthIndex < 11) play(11 - s.meta.monthIndex);
    // The player's own hand on staffing: a department head holds a desk's intake while the bank loses money.
    sign({ modes: { staffing: 'manual' } });
    sign({ entityOrders: [{ action: 'commit', id: 1, month: s.meta.monthIndex, amount: exposure(team) }] });
    play();
    let clients = 0;
    for (let month = 0; month < 18 && clients < 1e6; month++) clients += reckon(engine, s, lines).clients;
    // Some relationships of a quarter of a million dollars each.
    expect(clients).toBeGreaterThan(250_000);
  }, 60_000);

  it('an agency’s clients come off the county’s banks and agents, and go back to them when it closes, to the dollar', () => {
    const { engine, lines } = watched();
    const s = openAgency(undefined, undefined, undefined, engine);
    let won = 0;
    for (let month = 0; month < 18 && won < 20_000; month++) won += sum(reckon(engine, s, lines).commissions.values());
    expect(won).toBeGreaterThan(5_000);
    const closed = engine.submitDecisions(s, { business: { action: 'runoff', id: 1, month: s.meta.monthIndex } });
    expect(closed.ok).toBe(true);
    let back = 0;
    for (let month = 0; month < 3; month++) back += sum(reckon(engine, s, lines).commissions.values());
    expect(back).toBeLessThan(0);
  }, 60_000);

  it('come off a county’s own agents where no bank filed the business, and go back to them alone', () => {
    const { engine } = watched();
    const s = engine.newGame(setup), own = businessesOf(engine);
    engine.advanceMonth(s);
    const state = banksOf(s), book = bookOf(s), place = C + 1 + 1;
    // Nobody's: the second county's banks have no such business. Its agents hold all the county pays, $300 a year on each of its 10,000 units.
    for (const list of [book.stock, book.income, book.standing, book.team, book.load]) for (const b of BANKS.keys()) list[cell(b, BROKERAGE)] = 0;
    for (const j of [0, 1, 2]) book.outside[C + 1 + j] = 0;
    own.settle(state, { owner: s.markets?.owner ?? [], incomes: null, homes: null, lending: 1, bankPart: 1, clients: 0, commissions: new Map(), homeShare: new Map(), homeShareNation: 0 });
    expect(book.outside[place]).toBeCloseTo(3_000_000, 6);
    const month = (commissions: number) => own.compete(state, { owner: s.markets?.owner ?? [], incomes: null, homes: null, lending: 1, bankPart: 1, clients: 0, commissions: new Map([[1, commissions]]), homeShare: new Map(), homeShareNation: 0 });
    for (let i = 0; i < 6; i++) month(30_000);
    expect(book.outside[place]).toBeCloseTo(3_000_000 - 180_000, 6);
    for (let i = 0; i < 6; i++) month(-30_000);
    expect(book.outside[place]).toBeCloseTo(3_000_000, 6);
    expect(sum(book.stock.filter((_, at) => at % FAMILIES === BROKERAGE))).toBe(0);
  });

  it('find in every county at the opening at least what the county pays: the banks’ part of the pool, and the agents’', () => {
    const { engine } = watched();
    const s = engine.newGame(setup);
    engine.advanceMonth(s);
    // Birch filed far more than a tenth of what the first and the third pay, $3 million each: the agents hold nine tenths of it. In the second Alder filed less than that tenth.
    for (const c of [0, 2]) expect(bookOf(s).outside[C + 1 + c]).toBeCloseTo(2_700_000, 4);
    const limited = bankConfig.marketDynamics.entrant.limitedOfficeWeight, there = (1 + limited) / (3 + limited);
    expect(there * (bookOf(s).stock[cell(ALDER, BROKERAGE)] as number)).toBeLessThan(300_000);
    expect(bookOf(s).outside[C + 1 + 1]).toBeCloseTo(3_000_000 - there * (bookOf(s).stock[cell(ALDER, BROKERAGE)] as number), 4);
  });
});

describe('a bank closed, through the engine', () => {
  it('leaves its businesses to its buyer, with their standing and their share of the costs, and what is his grows as his places do', () => {
    const { engine, lines } = watched();
    const model = engine.industry as IndustryModel, L = model.sheet.count;
    const s = engine.newGame(setup);
    engine.advance(s, { target: { months: 2 }, stopOn: [] });
    const state = banksOf(s);
    const lose = (b: number) => {
      const lost = sum(model.sheet.equity.map((line) => state.sheet[b * L + line] as number)) + 20e6;
      const [earned, cash, plug] = [model.sheet.retainedEarnings, model.sheet.cash, model.sheet.plugBorrowing].map((line) => b * L + line) as [number, number, number];
      state.sheet[earned] = (state.sheet[earned] as number) - lost;
      state.sheet[cash] = (state.sheet[cash] as number) - lost;
      if ((state.sheet[cash] as number) < 0) {
        state.sheet[plug] = (state.sheet[plug] as number) - (state.sheet[cash] as number);
        state.sheet[cash] = 0;
      }
    };
    lose(ELM);
    const before = structuredClone(bookOf(s));
    engine.advanceMonth(s);
    const failure = banksOf(s).failures.at(-1);
    expect([failure?.bank, failure?.kind]).toEqual([ELM, 'wholeBank']);
    const buyer = failure?.buyer as number, book = bookOf(s);
    expect([ALDER, BIRCH]).toContain(buyer);
    const at = cell(buyer, MORTGAGE), from = cell(ELM, MORTGAGE);
    expect(sum(INDUSTRY_FAMILIES.map((_, k) => book.income[cell(ELM, k)] as number))).toBe(0);
    // The two standings together, but for a month's growth; the buyer's stock is of both; and its share of the usual costs lies between, by income.
    expect((book.standing[at] as number) / ((before.standing[at] as number) + (before.standing[from] as number))).toBeCloseTo(1, 1);
    const blend = ((before.load[at] as number) * (before.income[at] as number) + (before.load[from] as number) * (before.income[from] as number)) / ((before.income[at] as number) + (before.income[from] as number));
    expect(book.load[at]).toBeCloseTo(blend, 3);
    expect(blend).toBeLessThan((before.load[at] as number) - 0.1);
    // The books of the buyer load, and the next months are reckoned on his offices and Elm's together.
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    for (let month = 0; month < 3; month++) reckon(engine, s, lines);
  }, 60_000);

  it('stops the game where a closed bank still has a business', () => {
    const { engine } = watched();
    const model = engine.industry as IndustryModel;
    const s = engine.newGame(setup);
    engine.advanceMonth(s);
    // Dogwood, which has no business of its own, given one that earns on nothing.
    bookOf(s).income[cell(3, TRUST)] = 1;
    expect(model.count).toBe(5);
    expect(() => engine.advanceMonth(s)).toThrow(/earns on nothing/);
  });
});

describe('the read model of the banks’ costs', () => {
  it('counts what their businesses pay their people and pay away', () => {
    const { engine } = watched();
    const model = engine.industry as IndustryModel, costs = createIndustryCosts(model, bankConfig.industryCosts), own = businessesOf(engine);
    const s = engine.newGame(setup);
    engine.advance(s, { target: { months: 2 }, stopOn: [] });
    const whole = engine.industryCosts(s), plain = industryCostsView(model, bankConfig.industryCosts, costs, banksOf(s));
    const each = BANKS.map((_, b) => own.yearly(banksOf(s), b));
    expect((whole?.salaries ?? 0) - plain.salaries).toBeCloseTo(sum(each.map((x) => x.people)), 3);
    expect((whole?.other ?? 0) - plain.other).toBeCloseTo(sum(each.map((x) => x.paid)), 3);
    expect(sum(each.map((x) => x.people))).toBeGreaterThan(1e6);
  });
});

describe('January, through the engine', () => {
  it('starts a business and closes one after two years of losses, and every month of it loads', () => {
    // As eager as can be: a bank starts whatever its kind has in its first January or two.
    const eager = { ...bankConfig, industryBusinesses: { ...bankConfig.industryBusinesses, entry: { ...bankConfig.industryBusinesses.entry, pace: 1 } } };
    const { engine } = watched(eager, false);
    const s = engine.newGame(setup), at = cell(BIRCH, TRUST);
    let begun = -1, wound = -1;
    for (let month = 0; month < 45; month++) {
      // Birch's trust business loses whatever it earned as each year ends.
      if (month % 12 === 6 && (bookOf(s).closing[at] as number) === 0) bookOf(s).earned[at] = -1;
      engine.advanceMonth(s);
      if (begun < 0 && (bookOf(s).ramp[cell(ELM, BROKERAGE)] as number) > 0) begun = month;
      if (wound < 0 && (bookOf(s).closing[at] as number) > 0) wound = month;
      if (month % 4 === 2 || month === wound || month === begun || month === wound + 11) engine.load(engine.save(s));
    }
    // Seven, nineteen, thirty-one: the first January judges nobody, and the third closes it, gone a year on.
    expect(wound).toBe(30);
    expect([bookOf(s).stock[at], bookOf(s).team[at], bookOf(s).closing[at]]).toEqual([0, 0, 0]);
    expect(begun % 12).toBe(6);
    expect(bookOf(s).stock[cell(ELM, BROKERAGE)]).toBeGreaterThan(0);
  }, 90_000);
});
