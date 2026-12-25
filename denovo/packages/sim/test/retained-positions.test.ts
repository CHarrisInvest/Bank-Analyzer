import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { PAYING, type MaterialLoan } from '../src/bank/material';
import { saleMarket } from '../src/bank/sales';
import type { AgentEvent } from '../src/businesses/syndication-book';
import { instId } from '../src/core/ids';
import { createBookConditions } from '../src/credit/conditions';
import { lockLoanMandates, openingLoanExposure, type LoanMandates } from '../src/game/loan-mandates';
import { NO_CYCLE } from '../src/index';
import { serviceLedLoan } from '../src/industry/led-loans';
import { openLoanBids, type LoanFill, type LoanMatch } from '../src/industry/loan-bids';
import { fundLoanTrades } from '../src/industry/loan-funding';
import { marketBook } from '../src/industry/loan-market';
import type { LedRight } from '../src/industry/matched-book';
import { assumeMatchedLoan, issueMatchedLoans, matchedBalances, positionBalances } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { placeRetainedPart, serviceRetainedParts } from '../src/industry/retained-parts';
import { createIndustryState, indexRights, validRights, type IndustryRights } from '../src/industry/state';
import { LATE } from '../src/kernels/loan-grid';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE } from './syndication-fixture';

const c = engine.catalog, tier = 2, borrower = 'Mill', servicingFee = 0.0025;
const product = c.loans.findIndex(x => x.id === OFFICE);
const banks = ['Pine', 'Birch', 'Maple'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const { books, sheet } = model;
const office = books.findIndex(x => x.id === marketBook(c, product));
const ci = books.findIndex(x => x.id === 'ci');
const buyer = instId(1);
const key = books.length + office;
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };

function fill(id: number, principal: number, price = 1): LoanFill {
  return { buyer: instId(id), principal, price, consideration: Math.round(principal * price) };
}

function open(id = 7, p = product) {
  const lot = { owner: 'player' as const, agent: 1, material: id, product: p, tier, bucket: 0,
    cell: (p * c.tiers + tier) * c.credit.buckets, coupon: 0.12, remaining: 5,
    principal: 100000, partial: 60000, whole: false };
  const match: LoanMatch = {
    listing: { lot, month: 1, borrower, right: 'part', outside: false, grade: tier, monthlyLoss: 0 },
    fills: [fill(0, 20000), fill(1, 40000)], unfilled: 0,
  };
  const close = { loan: id, balance: 40000, rate: 0.12, paying: true };
  const primary = { close, servicingFee, agentFee: 0.005 };
  const loan = need(issueMatchedLoans(1, [{ match, stock: 100000, remaining: 5, primary }])[0]?.loans[0]);
  return serviceLedLoan(c.credit, loan, { id: loan.id, month: 2, begin: close, close, servicingFee, events: [] }).loan;
}

function file(loan: LedRight): MaterialLoan {
  const { loan: id, balance, paying } = need(loan.primary);
  return { id, made: 1, borrower, product: loan.listing.lot.product, tier, agent: 1, balance,
    stage: paying ? PAYING : loan.liquidating ? LATE.liquidation : LATE.missed, modified: !!loan.claims.length,
    lent: 40000, participated: 60000, share: 0.4, lead: '', industry: -1, county: 0, cohort: 0,
    health: 0, cover: 1, rating: tier, reviewed: 1, watch: false, secured: false, exit: false, loanToValue: 0, debtService: 0 };
}

function offer(loan: LedRight, month: number, fills: LoanFill[]): LoanMatch {
  const principal = fills.reduce((n, f) => n + f.principal, 0);
  const lot = { ...loan.listing.lot, principal, partial: principal };
  return { listing: { ...loan.listing, month, lot }, fills, unfilled: 0 };
}

function sell(loan = open()) {
  return placeRetainedPart(c, loan, file(loan), offer(loan, 2, [fill(1, 4000, 0.95), fill(2, 6000, 1.05)])).loan;
}

function step(loan: LedRight, balance: number, paying: boolean, events: AgentEvent[] = [], prepaid = 0) {
  const begin = need(loan.primary), month = loan.month + 1;
  const before = begin.balance - (events[0]?.kind === 'forgiven' ? events[0].amount : 0);
  return serviceRetainedParts(c, loan, { month, begin, id: loan.id, close: { ...begin, balance, paying },
    servicingFee, events, runoff: { loan: begin.loan, month, before, afterScheduled: before, after: before - prepaid } });
}

// Assemble a prior close on the fixture banks, moving the actual carrying
// value from cash. The ordinary grid stays unchanged.
function panel(loan: LedRight, extra: IndustryRights['rights'] = [], book = office) {
  const s = createIndustryState(model, rates), runner = createIndustryMonth(model, parts);
  const runs = need(runner.runs);
  const rights = [{ loan, book }, ...extra];
  const loans = rights.flatMap(x => x.loan.primary?.balance ? [file(x.loan)] : []);
  const positions = indexRights(model, s, rights);
  for (const [k, row] of Object.entries(positions)) {
    const base = Math.floor(Number(k) / books.length) * sheet.count;
    const line = base + need(books[Number(k) % books.length]).line;
    row.ordinary = Number(s.sheet[line]);
    const carried = (row.face + row.basis) / 100;
    s.sheet[line] = row.ordinary + carried;
    s.sheet[base + sheet.cash] = Number(s.sheet[base + sheet.cash]) - carried;
  }
  s.matched = { rights, positions };
  const month = loan.month + 1;
  s.creditMonths = month;
  const input = { month, mode: 'game' as const, rates, market: saleMarket(c, 0, 0),
    conditions: createBookConditions(c.credit), material: { loans }, player: { cash: 1e9, principal: 1e9, perBorrower: 1e9 } };
  const lock = (prior?: LoanMandates) =>
    need(lockLoanMandates(c, model, s, runs, { ...input, ...(prior && { prior }) }));
  const exposure = () => openingLoanExposure(month, input.material, rights);
  return { s, rights, loans, positions, lock, exposure, runner, runs, month };
}

describe('retained positions at close and at the next lock', () => {
  it('keeps the ordinary position path and combines exact borrower names across products and dated purchases', () => {
    const before = open(), split = sell(before);
    expect(positionBalances(before)).toEqual(matchedBalances(before));
    const business = open(8, c.loans.findIndex(p => p.id === 'ci_term'));
    const { s, positions, lock, exposure } = panel(split, [{ book: ci, loan: business }]);
    expect(validRights(model, s)).toBe(true);
    expect(positions[office]).toMatchObject({ face: 20000, basis: 0 });
    expect(positions[key]).toEqual({ ordinary: 50e6, face: 44000, basis: -200 });
    expect(positions[key + books.length]).toMatchObject({ face: 6000, basis: 300 });
    expect(positions[books.length + ci]).toEqual({ ordinary: 200e6, face: 40000, basis: 0 });
    expect(s.sheet[sheet.count + need(books[office]).line]).toBe(50000438);
    expect(exposure()).toEqual([40000, 84000, 6000, 70000].map((principal, i) =>
      ({ principal, borrower, buyer: i === 3 ? 'player' : i })));
    expect(lock().attempt().room.exposure).toEqual(exposure());
    need(positions[key]).basis++;
    expect(validRights(model, s)).toBe(false);
    expect(() => lock()).toThrow();
  });

  it('leaves a released whole and its premium in their product while a tiny retained balance runs off', () => {
    const split = sell(), one = step(split, 1, true, [], 29999);
    // 1 retained, floor(1 / 3) later and floor(1.5 × 1) original,
    // the original odd cent going to the second holder.
    expect(positionBalances(one.loan)).toEqual([1, 0, 1, 0, 0]);
    const p = c.loans.findIndex(x => x.id === 'ci_term');
    const lot = { owner: 'player' as const, product: p, tier, cell: (p * c.tiers + tier) * c.credit.buckets,
      bucket: 0, coupon: 0.12, remaining: 5, whole: true, principal: 2000, partial: 0 };
    const match: LoanMatch = { listing: { lot, month: 3, right: 'whole', borrower, monthlyLoss: 0, outside: false },
      fills: [fill(1, 2000, 1.05)], unfilled: 0 };
    const whole = need(issueMatchedLoans(3, [{ match, remaining: 5, stock: 2000 }])[0]?.loans[0]);
    const mixed = panel(one.loan, [{ book: ci, loan: whole }]);
    expect(mixed.positions[office]).toMatchObject({ face: 0, basis: 0 });
    expect(mixed.positions[key]).toMatchObject({ face: 1, basis: 0 });
    expect(mixed.positions[key + books.length]).toMatchObject({ face: 0, basis: 0 });
    expect(mixed.positions[books.length + ci]).toMatchObject({ face: 2000, basis: 100 });
    expect(mixed.lock().attempt().room.exposure).toEqual([
      { buyer, borrower, principal: 2001 }, { buyer: 'player', borrower, principal: 1 },
    ]);
    const outside = panel(assumeMatchedLoan(one.loan, buyer, 'outside'));
    expect(outside.positions[key]).toBeUndefined();
    expect(outside.exposure()).toEqual([{ buyer: 'player', borrower, principal: 1 }]);
  });

  it('uses gross face in CRE mix and spends each scarce cent once on a second sale to the same bank', () => {
    const split = sell(), start = panel(split);
    const quarter = start.lock(), opening = quarter.attempt().room;
    const bank = need(opening.plans.find(x => x.bank === buyer));
    // Filed weight 50/650. Move a quarter toward 105% of that share
    // of $650,000,440, starting at $50,000,440 gross (not $50,000,438).
    expect(bank.orders.find(x => x.book === office)?.buy).toBe(62489888);
    const capital = start.runs.capital.measure(start.s, buyer).totalCapital;
    const limit = capital * q.credit.concentration.commercialRealEstate.ofCapital;
    expect(bank.creRoom).toBe(Math.floor((limit - 50000440) * 100));
    const next = step(split, 30000, true).loan;
    const adjacent = panel(next);
    const prior = quarter.close(opening);
    const exact = { ...bank, perBorrower: 54000, principal: 10000, creRoom: 10000, cash: 10500,
      orders: [{ book: office, product, cre: true, buy: 10000, sell: 0 }] };
    const lock = adjacent.lock({ ...prior, plans: [exact] });
    const attempt = lock.attempt();
    const bids = openLoanBids(c, model, adjacent.s, adjacent.runs, attempt);
    const desk = need(bids.banks.get(buyer)), order = need(desk.room.orders[0]);
    const bid = { buyer, desk, order, price: 1.05 };
    expect(bids.limit(bid, borrower, 10001)).toEqual({ withinLimit: 10000, principal: 10000 });
    const match = offer(next, 4, [fill(1, 10000, 1.05)]);
    bids.reserve(bid, borrower, 10000, 10500);
    bids.used.add('4:lot:player:loan:7');
    const remaining = bids.remaining();
    const after = lock.close(remaining, { matches: [match] });
    expect(after.plans[0]).toMatchObject({ cash: 0, principal: 0, creRoom: 0, orders: [{ buy: 0 }] });
    expect(remaining.exposure?.find(x => x.buyer === 'player')?.principal).toBe(30000);
    const serviced = step(next, 30000, true).loan;
    const sold = placeRetainedPart(c, serviced, file(serviced), match).loan;
    const final = panel(sold);
    expect(final.lock(after).attempt().room).toMatchObject({ plans: after.plans, exposure: [
      { buyer: 0, principal: 20000 }, { buyer: 1, principal: 54000 },
      { buyer: 2, principal: 6000 }, { buyer: 'player', principal: 20000 },
    ] });
    expect(final.positions[key]).toMatchObject({ face: 54000, basis: 400 });
    expect(() => lock.close({ ...remaining, exposure: final.exposure() }, { matches: [match] })).toThrow();
    for (const change of [{ perBorrower: 53999 }, { creRoom: 9999 }, { cash: 10499 }, { principal: 9999 },
      { orders: [{ ...need(exact.orders[0]), buy: 9999 }] }]) {
      const limited = adjacent.lock({ month: 3, plans: [{ ...exact, ...change }] });
      expect(() => limited.close(remaining, { matches: [match] })).toThrow();
    }
  });

  it('keeps late and charged positions until collateral leaves and respects assumption without merging slots', () => {
    const assumed = assumeMatchedLoan(sell(), instId(2), buyer);
    const missed = step(assumed, 30000, false);
    expect(panel(missed.loan).positions[key]).toMatchObject({ face: 50000, basis: 100 });
    const cure = step(missed.loan, 30000, true,
      [{ loan: 7, kind: 'cured', before: 30000, amount: 0, months: 1, monthly: 0.01 }]);
    expect(panel(cure.loan).positions[key]).toMatchObject({ face: 50000, basis: 67 });
    const cut = step(missed.loan, 15000, false, [{ loan: 7, kind: 'charged', before: 30000, amount: 15000 }]);
    const held = panel(cut.loan);
    expect(held.positions[key]).toMatchObject({ face: 25000, basis: 50 });
    expect(held.lock().attempt().room.exposure.map(x => x.principal)).toEqual([10000, 25000, 15000]);
    expect(() => placeRetainedPart(c, cut.loan, file(cut.loan), offer(cut.loan, 4, [fill(1, 1)]))).toThrow();
    const end = step(cut.loan, 0, false, [{ loan: 7, kind: 'taken', before: 15000, amount: 15000 }]);
    expect(end.closed).toBe(true);
    expect(end.desk.row.inKind).toBe(35000);
    expect(panel(end.loan).exposure()).toEqual([]);
    expect(indexRights(model, held.s, [])).toEqual({});
  });

  it('preserves a frozen workout claim and its successor without charging principal room through final collection', () => {
    const missed = step(sell(), 30000, false);
    const written = step(missed.loan, 22500, true,
      [{ loan: 7, kind: 'forgiven', before: 30000, amount: 7500, back: 2250 }]);
    const close = panel(written.loan);
    expect(close.exposure().map(x => x.principal)).toEqual([15000, 33000, 4500, 22500]);
    expect(close.positions[key]).toMatchObject({ face: 33000, basis: -100 });
    const end = step(written.loan, 0, false, [], 22500);
    let loan = assumeMatchedLoan(end.loan, instId(2), buyer), collected = 0;
    for (let age = 1; age < 24; age++) {
      const state = panel(loan);
      expect(validRights(model, state.s)).toBe(true);
      expect(state.positions[key]).toEqual({ ordinary: 50e6, face: 0, basis: 0 });
      expect(state.lock().attempt().room.exposure).toEqual([]);
      const service = step(loan, 0, false);
      expect(service.closed).toBe(age === 23);
      for (const row of service.rows) if (row.owner === buyer) collected += row.recovered;
      loan = service.loan;
    }
    expect(collected).toBe(3750);
    expect(loan.claims).toEqual([]);
    expect(positionBalances(loan)).toEqual([0, 0, 0, 0, 0]);
    expect(indexRights(model, close.s, [])).toEqual({});
  });

  it('rechecks the opening name and book limits before a failed delivery, leaving the earlier purchase in place', () => {
    const split = sell();
    const { runner, s, lock, month, positions } = panel(split);
    const opening = lock().attempt().room;
    const bank = need(opening.plans.find(x => x.bank === buyer));
    const plan = { ...bank, perBorrower: 54000, creRoom: 10000 };
    const match = offer(split, month, [fill(1, 10000, 1.05)]);
    const order = { catalog: c, month, claims: new Map(), receipts: [],
      deliveries: [{ match, stock: 30000, remaining: 3 }] };
    runner.decide(s, rates);
    const tick = runner.open(s, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
      loanOriginations: new Float64Array(model.count * books.length) });
    tick.accrue(s);
    const refused = { bank: buyer, side: 'buy', stage: 'before', reason: 'failed' } as const;
    const attempt = (p = plan, exposure = opening.exposure) =>
      fundLoanTrades(model, s, tick, order, { plans: [p], exposure }, [refused]);
    expect(() => attempt({ ...plan, perBorrower: 53999 })).toThrow();
    expect(() => attempt({ ...plan, creRoom: 9999 })).toThrow();
    expect(() => attempt(plan, opening.exposure.map(r => r.buyer === buyer ? { ...r, principal: 43800 } : r))).toThrow();
    expect(attempt()).toEqual({ funded: false, refusals: [refused] });
    expect(positions[key]).toMatchObject({ face: 44000, basis: -200 });
    tick.discard();
  });

  it('distinguishes intrinsic ownership and history from catalog limits and material records', () => {
    const split = sell(), { s, lock, loans } = panel(split);
    const sale = need(split.placements?.[0]);
    const { primary, placements, ...ordinary } = split;
    expect(primary?.balance).toBe(30000);
    expect(placements).toHaveLength(1);
    const bad: LedRight[] = [
      { ...ordinary, placements: need(placements) }, ordinary, { ...split, placements: [] },
      { ...split, liquidating: true },
      { ...split, balance: 99999 }, { ...split, remaining: 5 }, { ...split, placements: [{ ...sale, first: 2 }] },
      { ...split, placements: [{ ...sale, whole: 99999 }] }, { ...split, placements: [{ ...sale, ticket: 'wrong' }] },
      { ...split, shares: split.shares.map((x, i) => i === 1 ? { ...x, owner: 'player' as const } : x) },
      { ...split, shares: split.shares.map((x, i) => i === 3 ? { ...x, cost: x.cost + 1 } : x) },
      { ...split, shares: split.shares.map((x, i) => i === 4 ? { ...x, basis: x.basis - 1 } : x) },
      { ...split, shares: split.shares.map((x, i) => i === 4 ? { ...x, basis: 0.1 } : x) },
    ];
    for (const loan of bad) expect(() => indexRights(model, s, [{ loan, book: office }])).toThrow();
    const otherDate = { ...split, id: '0:lot:player:loan:7:part', remaining: 3, listing: { ...split.listing, month: 0 } };
    expect(() => indexRights(model, s, [{ loan: split, book: office }, { loan: otherDate, book: office }])).toThrow();
    expect(() => matchedBalances(split)).toThrow();
    const begin = need(split.primary);
    expect(() => serviceLedLoan(c.credit, split, { id: split.id, month: 3, begin, close: begin,
      events: [], servicingFee })).toThrow();
    const high = { ...split, shares: split.shares.map((x, i) =>
      i === 4 ? { ...x, price: 1.06, cost: 6360, basis: 360 } : x) };
    const excessive = panel(high);
    expect(validRights(model, excessive.s)).toBe(true);
    expect(() => excessive.lock()).toThrow();
    expect(() => panel(split, [], ci).lock()).toThrow();
    need(loans[0]).balance++;
    expect(() => lock()).toThrow();
    need(loans[0]).balance--;
    need(loans[0]).stage = LATE.missed;
    expect(() => lock()).toThrow();
    s.closed[1] = 2;
    expect(validRights(model, s)).toBe(false);
  });

  it('rejects an unfrozen claim or a one-cent advance of the collection cursor', () => {
    const miss = step(sell(), 30000, false);
    const write = step(miss.loan, 22500, true, [{ loan: 7, kind: 'forgiven', before: 30000, amount: 7500, back: 2250 }]);
    const loan = step(write.loan, 0, false, [], 22500).loan;
    const note = need(loan.claims[0]);
    const changed = note.parts.map((x, i) => ({ face: x.face + (i === 1 ? 1 : i === 2 ? -1 : 0) }));
    for (const patch of [{ month: 2 }, { event: 1 }, { parts: changed }, { collected: 2250 },
      { reduction: { before: 30000, after: 30000 } }]) {
      expect(() => positionBalances({ ...loan, claims: [{ ...note, ...patch }] })).toThrow();
    }
    const early = panel({ ...loan, claims: [{ ...note, collected: 1 }] });
    expect(() => early.lock()).toThrow();
  });
});
