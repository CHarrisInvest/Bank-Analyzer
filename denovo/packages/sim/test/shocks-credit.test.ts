import { bankConfig, coaConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import { derivedRng } from '../src/core/rng';
import { balanceLeft, lossGivenCover } from '../src/credit/model';
import {
  accrueLoanInterest, assessLoans, beginLoanMonth, buildCatalog, buildFranchiseModel, capitalize, cellOf, chargeOffLoans, checkBank, closePeriod, createLossRates, createPlayerBank, credit, debit, defaultWorkoutSettings, holdProperty,
  inForeclosure, LATE, LATE_SLOTS, ledgerBalance, loanParams, marketRatesFromMacro, materialProblem, money, openPeriod, originateLoans, post, provideForLoans, requiredAllowance, workoutProblem, type GameState, type MaterialLoan, type PlayerBank, type WorkoutPlan,
} from '../src/index';
import { PAYING } from '../src/bank/material';
import { bankDamage, damageCollateral, onRealProperty, struckBook, type BankDamage } from '../src/shocks/damage';

const catalog = buildCatalog(bankConfig);
const $ = money.fromDollars;
const P = catalog.loans.length;
const at = (id: string) => catalog.loans.findIndex((p) => p.id === id);
const [HOME, OFFICE, CI, AUTO] = [at('res_1st_fixed30'), at('cre_nonowner_office'), at('ci_term'), at('auto_direct')];
const TIER = 2;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0395, treasury5y: 0.0405, treasury10y: 0.0434, treasury30y: 0.0486 } as never);
const params = loanParams(catalog, rates);
const OWN = 0.4;

/** A bank that lent $10 million on each product in month 0. */
function lent(products: readonly number[] = [HOME, OFFICE, CI, AUTO]): PlayerBank {
  const bank = createPlayerBank(catalog, 'Test Bank');
  capitalize(catalog, bank, { commonStock: $(9_000_000), surplus: $(81_000_000), preOpeningCosts: $(1_500_000) });
  const volume = new Float64Array(P * catalog.tiers);
  for (const p of products) volume[p * catalog.tiers + TIER] = $(10_000_000);
  beginLoanMonth(catalog, bank.loans, bank.ledger, 0, true, params);
  originateLoans(catalog, bank.loans, bank.ledger, 0, volume, new Float64Array(volume.length).fill(0.06), new Float64Array(volume.length));
  provideForLoans(catalog, bank.loans, bank.ledger, 0);
  accrueLoanInterest(catalog, bank.loans, bank.ledger, 0);
  closePeriod(catalog.chart, bank.ledger);
  return bank;
}
const cell = (bank: PlayerBank, p: number) => (p * catalog.tiers + TIER) * bank.loans.grid.buckets;
const late = (bank: PlayerBank, p: number, slot: number) => need(need(bank.loans.grid.late)[cell(bank, p) * LATE_SLOTS + slot]);
/** So much of the value of buildings gone in each county, and by product where its loans are; `fall` the share that falls behind. */
const damageOf = (counties: [number, number][], destroyed: number, fall = 0): BankDamage => ({ counties: new Map(counties), destroyed: new Float64Array(P).fill(destroyed), late: new Float64Array(P).fill(fall) });
function single(bank: PlayerBank, id: number, county: number, dollars: number, over: Partial<MaterialLoan> = {}): MaterialLoan {
  const { material, grid } = bank.loans;
  const loan: MaterialLoan = { id, borrower: `Borrower ${id}`, industry: 0, county, product: OFFICE, tier: TIER, made: 0, cohort: material.quarter, lent: $(dollars), participated: 0, balance: $(dollars), stage: PAYING, health: -99, cover: 1, rating: 2, reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0.6, debtService: 1.3, share: 1, lead: '', ...over };
  material.loans.push(loan);
  material.nextId = Math.max(material.nextId, id + 1);
  if (loan.stage !== PAYING) {
    const slot = cellOf(grid, material, loan) * LATE_SLOTS + loan.stage;
    need(grid.late)[slot] = need(need(grid.late)[slot]) + loan.balance;
  }
  return loan;
}
const quiet = (bank: PlayerBank) => {
  const out = createLossRates(bank.loans.grid);
  assessLoans(catalog, bank.loans, null, out);
  return out;
};
const tied = (bank: PlayerBank) => {
  closePeriod(catalog.chart, bank.ledger);
  expect(checkBank(catalog, bank)).toEqual([]);
  expect(materialProblem(catalog, bank.loans.grid, bank.loans.material)).toBeNull();
  expect(workoutProblem(catalog, bank.loans.grid, bank.loans.workouts)).toBeNull();
};

describe('collateral (C1)', () => {
  it('on real property loses what was destroyed and not insured; nothing else does, and never under nothing', () => {
    for (const destroyed of [0.03, 0.5, 1]) {
      const bank = lent();
      const before = Float32Array.from(need(bank.loans.grid.value));
      const covers = damageCollateral(catalog, bank.loans, damageOf([[0, destroyed]], destroyed));
      const value = need(bank.loans.grid.value);
      expect(covers.size).toBe(0);
      for (const p of [HOME, OFFICE]) expect(need(value[cell(bank, p)]) / need(before[cell(bank, p)])).toBeCloseTo(1 - OWN * destroyed, 6);
      for (const p of [CI, AUTO]) expect(value[cell(bank, p)]).toBe(before[cell(bank, p)]);
      expect(value.every((x) => x >= 0)).toBe(true);
    }
    const none = lent();
    const before = Float32Array.from(need(none.loans.grid.value));
    // A storm where the bank lends nothing.
    damageCollateral(catalog, none.loans, damageOf([[7, 1]], 0));
    expect(need(none.loans.grid.value)).toEqual(before);
  });
  it('is of the products whose collateral the config names land and buildings, every one the bank forecloses on among them', () => {
    const real = onRealProperty(catalog);
    catalog.loans.forEach((product, p) => {
      if (catalog.loanProperty[p]) expect(real[p], product.id).toBe(1);
      if (['vehicle', 'cropsLivestock', 'unsecured', 'equipment', 'marketableSecurities'].includes(product.collateral)) expect(real[p], product.id).toBe(0);
    });
  });
  it('is weighed by where the bank’s loans are, and the paying loans that fall behind with it', () => {
    const b = shockBench();
    const s = b.play(b.open(), 2);
    const guest = need(s.franchise);
    const model = buildFranchiseModel(catalog, need(b.engine.markets));
    const M = model.loanMarkets;
    // Two counties, $30 million of business loans in one and $10 million in the other.
    guest.counties = [0, 2];
    guest.branches = [1, 1]; guest.loanOffices = [0, 0]; guest.limited = [0, 0];
    guest.loans = new Array(2 * M).fill(0);
    guest.loans[need(model.marketOf[CI])] = 30e6;
    guest.loans[M + need(model.marketOf[CI])] = 10e6;
    b.strike(s, [2, 0.02], [1, 0.9]);
    const damage = need(bankDamage(catalog, model, s, 2));
    expect(damage.destroyed[CI]).toBeCloseTo(0.25 * 0.02, 12);
    expect(damage.late[CI]).toBeCloseTo(0.25 * 0.03, 12);
    // With no loans of a kind yet, by its offices.
    expect(damage.destroyed[OFFICE]).toBeCloseTo(0.5 * 0.02, 12);
    expect(damage.late[OFFICE]).toBeCloseTo(0.5 * 0.06, 12);
    s.shocks = { struck: [{ month: 2, county: 1, hazard: 'hail', damage: 0.9, value: 1 }] };
    expect(bankDamage(catalog, model, s, 2)).toBeNull();
    expect(bankDamage(catalog, model, s, 3)).toBeNull();
  });
});

const plan = (bank: PlayerBank, damage: BankDamage | null, covers = new Map<number, number>(), seed = 1n, month = 1): WorkoutPlan => ({
  settings: defaultWorkoutSettings(catalog),
  pace: { completes: new Float64Array(P), completesIn: () => 0 },
  ...(damage ? { struck: struckBook(catalog, bank.loans, damage, covers, derivedRng(seed, 'credit', 25, month)) } : {}),
});
function pass(bank: PlayerBank, damage: BankDamage | null, month = 1, covers = new Map<number, number>(), seed = 1n, troubled = bankConfig.shocks.late.troubled) {
  const met = quiet(bank);
  const course = plan(bank, damage, covers, seed, month);
  const set = course.struck ? { ...course, struck: { ...course.struck, troubled } } : course;
  beginLoanMonth(catalog, bank.loans, bank.ledger, month, false, params);
  chargeOffLoans(catalog, bank.loans, bank.ledger, month, met, derivedRng(seed, 'credit', 3, month), set);
  provideForLoans(catalog, bank.loans, bank.ledger, month, met);
  return met;
}

describe('loans that fall behind (C2)', () => {
  it('are the struck share of those still paying: a tenth in trouble, the rest a payment missed; nothing is charged off', () => {
    const [hit, twin] = [lent(), lent()];
    pass(hit, damageOf([[0, 0.02]], 0.02, 0.06));
    pass(twin, null);
    for (const p of [HOME, OFFICE, CI, AUTO]) {
      const paying = need(twin.loans.grid.balance[cell(twin, p)]) - Array.from({ length: LATE_SLOTS }, (_, slot) => slot).reduce((n, slot) => n + late(twin, p, slot), 0);
      const struck = Math.round(paying * 0.06);
      expect(late(hit, p, LATE.troubled) - late(twin, p, LATE.troubled)).toBe(Math.round(struck * 0.1));
      expect(late(hit, p, LATE.missed) - late(twin, p, LATE.missed)).toBe(struck - Math.round(struck * 0.1));
      expect(hit.loans.grid.balance[cell(hit, p)]).toBe(twin.loans.grid.balance[cell(twin, p)]);
      expect(hit.loans.chargedOff[p]).toBe(twin.loans.chargedOff[p]);
    }
    tied(hit);
  });
  it('catch up paying one month’s interest however long they were behind, as any loan that missed a payment does: what else they missed is never paid', () => {
    // The storm's loans alone: what the struck bank has beyond the same bank without the storm, none of them in trouble.
    const [hit, twin] = [lent([CI]), lent([CI])];
    pass(hit, damageOf([[0, 0.05]], 0, 0.075), 1, undefined, undefined, 0);
    pass(twin, null);
    const struck = late(hit, CI, LATE.missed) - late(twin, CI, LATE.missed);
    expect(struck).toBeGreaterThan($(700_000));
    expect(late(hit, CI, LATE.troubled)).toBe(late(twin, CI, LATE.troubled));
    const monthly = need(hit.loans.grid.coupon[cell(hit, CI)]) / 12;
    const program = bankConfig.workouts.programs[need(defaultWorkoutSettings(catalog).program[CI])];
    const stays = Math.round(late(hit, CI, LATE.missed) * need(program).induced);
    const back = Math.round((late(hit, CI, LATE.missed) - stays) * need(catalog.credit.lateCure[CI]));
    const loans = [hit, twin].map((bank) => bank.loans.grid.balance[cell(bank, CI)]);
    expect(loans[0]).toBe(loans[1]);
    let paid = 0;
    let missed = 0;
    for (let month = 2; month < 40; month++) {
      missed += (late(hit, CI, LATE.missed) - late(twin, CI, LATE.missed)) * monthly;
      closePeriod(catalog.chart, hit.ledger); closePeriod(catalog.chart, twin.ledger);
      pass(hit, null, month); pass(twin, null, month);
      if (month === 2 && stays === 0) expect(hit.loans.curedInterest[CI]).toBe(Math.round(back * monthly));
      paid += need(hit.loans.curedInterest[CI]) - need(twin.loans.curedInterest[CI]);
    }
    // One month's interest on each loan struck, less only what falls behind again in the ordinary way; and of all they missed that is the share that catches up in a month.
    const cure = need(catalog.credit.lateCure[CI]);
    expect(stays).toBe(0);
    expect(paid / (struck * monthly)).toBeCloseTo(1, 1);
    expect(paid / missed).toBeCloseTo(cure, 2);
    expect(cure).toBeLessThan(0.7);
    expect((missed - paid) / (struck * monthly)).toBeCloseTo(1 / cure - 1, 1);
    tied(hit);
  });
  it('go the usual way where they are in trouble, and one behind already is not struck again', () => {
    const hit = lent([CI]);
    const storm = damageOf([[0, 0.05]], 0.05, 0.075);
    pass(hit, storm);
    closePeriod(catalog.chart, hit.ledger);
    const [missed, troubled] = [late(hit, CI, LATE.missed), late(hit, CI, LATE.troubled)];
    // Struck again the month after: only of those still paying.
    pass(hit, storm, 2);
    expect(late(hit, CI, LATE.days60)).toBeGreaterThanOrEqual(troubled);
    const all = [LATE.missed, LATE.troubled, LATE.days60, LATE.days90, LATE.liquidation].reduce<number>((n, slot) => n + late(hit, CI, slot), 0);
    expect(all).toBeLessThan(2 * (missed + troubled));
    expect(all).toBeLessThanOrEqual(need(hit.loans.grid.balance[cell(hit, CI)]));
    tied(hit);
  });
  it('are not those on securities, which are called when prices fall (default 2)', () => {
    const bank = lent([CI]);
    const covers = new Map<number, number>();
    const damage = damageOf([[0, 0.05]], 0, 0.075);
    expect(struckBook(catalog, bank.loans, damage, covers, null).late[AUTO]).toBe(0.075);
    const line = { ...bank.loans, grid: { ...bank.loans.grid, securedLine: { product: AUTO } } } as never;
    const struck = struckBook(catalog, line, damage, covers, null);
    expect(struck.late[AUTO]).toBe(0);
    expect(struck.late[CI]).toBe(0.075);
    // And it is taken from the month's copy alone.
    expect(damage.late[AUTO]).toBe(0.075);
  });
  it('are not those made in the month, nor those on modified terms, nor more than there are', () => {
    const bank = lent([CI]);
    need(bank.loans.grid.modified)[cell(bank, CI)] = $(10_000_000);
    pass(bank, damageOf([[0, 1]], 1, 0.25));
    expect(late(bank, CI, LATE.missed) + late(bank, CI, LATE.troubled)).toBe(0);
  });
});

describe('loans kept one by one (C3)', () => {
  it('are struck in their own county and nowhere else, each by its own draw, out of the pool’s part', () => {
    const bank = lent([OFFICE]);
    for (let id = 1; id <= 40; id++) single(bank, id, id % 2 ? 0 : 5, 100_000);
    // The pool is not where the storm was: only the loans of county 0 may fall behind.
    pass(bank, damageOf([[0, 1]], 0, 0));
    const twin = lent([OFFICE]);
    for (let id = 1; id <= 40; id++) single(twin, id, id % 2 ? 0 : 5, 100_000);
    pass(twin, null);
    const stages = (x: PlayerBank) => new Map(x.loans.material.loans.map((loan) => [loan.id, loan.stage]));
    const [a, c] = [stages(bank), stages(twin)];
    const fell = [...a].filter(([id, stage]) => stage !== c.get(id));
    expect(fell.length).toBeGreaterThan(1);
    expect(fell.length).toBeLessThan(13);
    for (const [id, stage] of fell) {
      expect(id % 2).toBe(1);
      expect([LATE.missed, LATE.troubled]).toContain(stage);
    }
    const slots = LATE_SLOTS;
    const total = (x: PlayerBank) => Array.from({ length: slots }, (_, slot) => late(x, OFFICE, slot)).reduce((n, v) => n + v, 0);
    expect(total(bank) - total(twin)).toBe(fell.length * $(100_000));
    tied(bank);
  });
  it('are in real trouble one in ten, and the rest a payment behind', () => {
    const bank = lent([OFFICE]);
    for (let id = 1; id <= 4000; id++) single(bank, id, 0, 2_000);
    // A quarter of a thousandfold: some thousand struck.
    pass(bank, damageOf([[0, 1]], 0, 0));
    const stages = bank.loans.material.loans.map((loan) => loan.stage);
    const [missed, troubled] = [LATE.missed, LATE.troubled].map((slot) => stages.filter((stage) => stage === slot).length);
    const struck = need(missed) + need(troubled);
    // A quarter at the most, and five standard deviations of each count.
    expect(Math.abs(struck - 1000)).toBeLessThan(5 * Math.sqrt(4000 * 0.25 * 0.75) + 4000 * need(catalog.credit.late[OFFICE]));
    expect(Math.abs(need(troubled) - 0.1 * struck)).toBeLessThan(5 * Math.sqrt(struck * 0.09));
    tied(bank);
  });
  it('lose on a default what their own collateral says, whatever became of their cohort’s', () => {
    const bank = lent([OFFICE]);
    const { grid } = bank.loans;
    const [hit, far] = [single(bank, 1, 0, 2_000_000), single(bank, 2, 5, 3_000_000)];
    const k = cell(bank, OFFICE);
    const model = catalog.credit;
    const before = need(need(grid.value)[k]);
    const loss = (worth: number) => lossGivenCover(need(model.recovery[OFFICE]), need(model.elasticity[OFFICE]), need(model.floor[OFFICE]), worth / balanceLeft(need(grid.coupon[k]), need(grid.remTerm[k]), need(need(grid.amort)[k])));
    const covers = damageCollateral(catalog, bank.loans, damageOf([[0, 0.5]], 0.1));
    // $5 million in the pool lost a tenth of the buildings behind it, $2 million half, $3 million none.
    const after = before * (1 - (OWN * (5 * 0.1 + 2 * 0.5)) / 10);
    expect(need(need(grid.value)[k])).toBeCloseTo(after, 5);
    expect(need(covers.get(1)) * loss(after)).toBeCloseTo(loss(before * (1 - OWN * 0.5)), 5);
    expect(need(covers.get(2)) * loss(after)).toBeCloseTo(loss(before), 5);
    pass(bank, damageOf([[0, 0.5]], 0.1), 1, new Map(covers));
    expect(hit.cover).toBeCloseTo(need(covers.get(1)), 12);
    expect(far.cover).toBeCloseTo(need(covers.get(2)), 12);
    expect(hit.cover).toBeGreaterThan(1);
    expect(far.cover).toBeLessThan(1);
  });
});

describe('the allowance (C5)', () => {
  it('is what the model makes of the collateral and the loans behind as they now stand, no more', () => {
    const bank = lent();
    const covers = damageCollateral(catalog, bank.loans, damageOf([[0, 0.1]], 0.1));
    const opened = need(bank.loans.allowance[OFFICE]);
    const met = pass(bank, damageOf([[0, 0.1]], 0.1, 0.25), 1, new Map(covers));
    const [loans, unfunded] = [new Float64Array(P), new Float64Array(P)];
    requiredAllowance(catalog, bank.loans, loans, unfunded, met);
    for (const p of [HOME, OFFICE, CI, AUTO]) expect(Math.abs(need(bank.loans.allowance[p]) - need(loans[p]))).toBeLessThan(1 + 1e-4 * need(loans[p]));
    // What it was, less what was charged off, plus what came back and what was provided.
    expect(need(bank.loans.allowance[OFFICE])).toBe(opened - need(bank.loans.chargedOff[OFFICE]) + need(bank.loans.recovered[OFFICE]) + need(bank.loans.provision[OFFICE]));
    const twin = lent();
    pass(twin, null);
    for (const p of [HOME, OFFICE]) expect(need(bank.loans.allowance[p])).toBeGreaterThan(need(twin.loans.allowance[p]));
    tied(bank);
  });
});

describe('property the bank has taken (C4)', () => {
  const hold = (bank: PlayerBank, product: number, dollars: number, worth: number) => {
    const book = bank.loans.workouts;
    book.cost[product] = $(dollars); book.carrying[product] = $(dollars); book.value[product] = $(worth);
    const id = book.nextId++;
    book.properties.push({ id, name: 'Alder Supply', product, county: 0, taken: 0, cost: $(dollars), carrying: $(dollars), value: $(worth), disposition: -1 });
    book.properties.push({ id: book.nextId++, name: 'Birch Supply', product, county: 5, taken: 0, cost: $(dollars), carrying: $(dollars), value: $(worth), disposition: -1 });
    post(catalog.chart, bank.ledger, { period: openPeriod(bank.ledger), phase: 'credit', source: 'test.propertyTaken', lines: [debit(coaConfig.roles.otherRealEstateOwned, money.cents($(3 * dollars))), credit(catalog.roles.cash, money.cents($(3 * dollars)))] });
    return book;
  };
  const month = (bank: PlayerBank, period: number) => {
    beginLoanMonth(catalog, bank.loans, bank.ledger, period, false, params);
    holdProperty(catalog, bank.loans.grid, bank.loans.workouts, bank.ledger, period, new Float64Array(P), defaultWorkoutSettings(catalog), [], { uniform: () => 1 } as never);
  };
  it('is written down once for what no insurer pays: the pool by where its loans are, each other by its own county', () => {
    const bank = lent([OFFICE]);
    const book = hold(bank, OFFICE, 1_000_000, 1_000_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    damageCollateral(catalog, bank.loans, damageOf([[0, 0.5]], 0.25));
    expect(book.value[OFFICE]).toBe($(900_000));
    expect(book.properties.map((x) => x.value)).toEqual([$(800_000), $(1_000_000)]);
    month(bank, 1);
    expect(book.held.writtenDown[OFFICE]).toBe($(300_000));
    expect(ledgerBalance(catalog, bank.ledger, coaConfig.roles.otherRealEstateGains)).toBe($(300_000) + need(book.held.sold[OFFICE]) - need(book.held.proceeds[OFFICE]));
    tied(bank);
    const carried = need(book.carrying[OFFICE]) + book.properties.reduce((n, x) => n + x.carrying, 0);
    month(bank, 2);
    // Nothing more is written down for it the month after.
    expect(book.held.writtenDown[OFFICE]).toBe(0);
    expect(need(book.carrying[OFFICE]) + book.properties.reduce((n, x) => n + x.carrying, 0)).toBe(carried - need(book.held.sold[OFFICE]));
    tied(bank);
  });
  it('carried under its worth loses that room first', () => {
    const bank = lent([OFFICE]);
    const book = hold(bank, OFFICE, 1_000_000, 1_500_000);
    beginLoanMonth(catalog, bank.loans, bank.ledger, 1, false, params);
    damageCollateral(catalog, bank.loans, damageOf([[0, 0.5]], 0.25));
    month(bank, 1);
    expect(book.properties.map((x) => x.value)).toEqual([$(1_200_000), $(1_500_000)]);
    expect(book.held.writtenDown[OFFICE]).toBe(0);
  });
  it('behind loans in foreclosure falls too, a loan of its own by its own county', () => {
    const bank = lent([OFFICE]);
    const { grid, workouts } = bank.loans;
    need(grid.late)[cell(bank, OFFICE) * LATE_SLOTS + LATE.liquidation] = $(1_000_000);
    single(bank, 1, 0, 1_000_000, { stage: LATE.liquidation });
    workouts.foreclosing[OFFICE] = $(2_000_000);
    expect(inForeclosure(catalog, grid, new Float64Array(P))[OFFICE]).toBe($(2_000_000));
    damageCollateral(catalog, bank.loans, damageOf([[0, 0.5]], 0.1));
    expect(workouts.foreclosing[OFFICE]).toBe($(2_000_000 * (1 - (OWN * (0.1 + 0.5)) / 2)));
  });
});

it('a loan or a property of its own in a county where the bank is not is struck with that county, and nothing else of the bank’s is', () => {
  const b = shockBench();
  const s = b.play(b.open(), 2);
  const franchise = buildFranchiseModel(catalog, need(b.engine.markets));
  s.shocks = { struck: [{ month: 2, county: 2, hazard: 'hurricane', damage: 0.2, value: 1e9 }] };
  expect(need(s.franchise).counties).toEqual([0]);
  expect(bankDamage(catalog, franchise, s, 2)).toBeNull();
  const struck = () => {
    const found = need(bankDamage(catalog, franchise, s, 2));
    expect([...found.counties]).toEqual([[2, 0.2]]);
    expect([found.destroyed, found.late].every((list) => list.every((x) => x === 0))).toBe(true);
  };
  const { loans } = s.bank;
  loans.material.loans.push({ county: 2 } as MaterialLoan);
  struck();
  loans.material.loans.pop();
  expect(bankDamage(catalog, franchise, s, 2)).toBeNull();
  loans.workouts.properties.push({ county: 2 } as (typeof loans.workouts.properties)[number]);
  struck();
});
it('in the game a storm reaches the bank’s own loans in the month it strikes, and ties', () => {
  const b = shockBench();
  const [hit, twin] = [b.play(b.open(), 18), b.play(b.open(), 18)];
  b.strike(hit, [0, 0.1]);
  b.play(hit); b.play(twin);
  const behind = (s: GameState) => need(s.bank.loans.grid.late).reduce((n, x) => n + x, 0);
  const last = (s: GameState) => need(s.summaries.at(-1));
  expect((behind(hit) - behind(twin)) / last(twin).loans).toBeGreaterThan(0.1);
  expect((behind(hit) - behind(twin)) / last(twin).loans).toBeLessThan(0.3);
  expect(last(hit).provision).toBeGreaterThan(last(twin).provision);
  // Nothing charged off for it in the month: loans go stage by stage.
  expect(last(hit).netChargeOffs).toBeLessThan(last(twin).netChargeOffs + 0.001 * last(twin).loans);
  b.play(hit, 24);
  expect(hit.status).toBe('active');
}, 60_000);
