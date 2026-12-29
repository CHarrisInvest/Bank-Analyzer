/**
 * Catalog 20, the agent desk through the real month runner (Phase 9 stage 26), on an invented
 * bank with invariants checked every month. What the journal should hold is worked out here
 * from the books, with BigInt for every share, and compared to the cent.
 */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { createEngine, PHASES, type GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { policyInForce, retainedPieces } from '../src/businesses/syndications';
import { ask, commitment, desk, engine, last, launch, mandate, need, openDesk, play, sign, terms } from './syndication-fixture';

const c = engine.catalog, q = c.config.syndications;
const leaf = (code: string) => leafOf(c.chart, code);
const CASH = leaf(c.roles.cash), CUSTODY = leaf('2377'), FEES = leaf('7187'), SERVICING = leaf(c.roles.loanServicingFees);
const floorOf = (a: number, b: number, d: number) => Number((BigInt(a) * BigInt(b)) / BigInt(d));
/** round(amount × bps / 10,000), half away from zero, in whole numbers. */
const bpsOf = (amount: number, bps: number) => Number((BigInt(amount) * BigInt(bps) + 5000n) / 10000n);
const clone = (s: GameState) => engine.load(engine.save(s));
const entries = (s: GameState, month: number, source?: string) => s.bank.ledger.journal.filter((e) => e.period === month && (source ? e.source === source : e.source.startsWith('syndications.')));
const amounts = (s: GameState, month: number, source: string) => entries(s, month, source).flatMap((e) => e.lines.map((l) => [l.account, l.amount]));
const legalOf = (s: GameState) => Math.floor(need(s.bank.capital).totalCapital * c.config.material.lendingLimit.shareOfCapital);

// One bank, opened once: the desk is funded at month 11 and its producer joins at month 15.
const opened = openDesk();
const staffed = (() => {
  const s = clone(opened);
  sign(s, { modes: { staffing: 'manual' } });
  play(s, 3);
  return s;
})();
/** A game at month 16 that led one credit of four legal limits and seven cents in month 15, at the hold and fee given. */
function led(hold = 0.5, feeBps = 75) {
  const s = clone(staffed);
  const legal = legalOf(s), asked = 4 * legal + 7;
  sign(s, { syndications: { month: 15, id: 1, policy: { mode: 'manual', lead: true, hold, fee: feeBps / 10000 } } });
  ask(s, 'ci_term', asked);
  play(s);
  return { s, legal, asked };
}
const one = led();

describe('opening the desk', () => {
  it('takes six monthly turns after its review to build and three with a partner, and no size locks it', () => {
    const built = launch();
    play(built, 2);
    const b = need(built.businesses.cases[0]);
    // Filed in month 1; the plan review is due two months on; six turns to build after it.
    expect(b).toMatchObject({ filed: 1, earliest: 9, effective: null });
    play(built, 6);
    expect(built.meta.monthIndex).toBe(9);
    // The last blocked turn: nothing is effective and no desk exists, whatever is ordered.
    expect(need(built.businesses.cases[0]).status).toBe('building');
    expect(engine.submitDecisions(built, { entityOrders: [{ id: 1, action: 'commit', month: 9, amount: commitment(terms) }] }).ok).toBe(false);
    expect(built.entityBooks?.syndications).toBeUndefined();
    const partner = launch({ line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } });
    play(partner, 2);
    expect(need(partner.businesses.cases[0])).toMatchObject({ filed: 1, earliest: 6 });
    // $3B is advice: this bank has about a tenth of a percent of that and is not barred.
    const view = need(engine.businesses(opened).cases.find((x) => x.id === 1));
    expect(need(view.syndications)).toMatchObject({ advice: 300_000_000_000, recommended: false, dependency: { line: 'customerSwaps', active: false, lock: false } });
    expect(need(opened.businesses.cases[0]).status).toBe('effective');
  });

  it('is effective at exactly six turns after its review where the board’s consent is renewed in time, and not a turn sooner', () => {
    // Filed in month 1 and reviewed for two: months 3 to 8 are the six turns, and month 9 is the first in which it can be effective.
    const s = launch();
    play(s, 8);
    expect(s.meta.monthIndex).toBe(9);
    const b = () => need(s.businesses.cases[0]);
    expect(b()).toMatchObject({ filed: 1, earliest: 9, effective: null });
    expect(b().status).not.toBe('effective');
    // The consent signed in month 1 would be too old in month 9: renewed in month 9 itself, it does not lapse.
    expect(engine.submitDecisions(s, { business: { month: 9, id: 1, action: 'renew' } }).ok).toBe(true);
    // Still the last blocked turn while month 9 has not run: no commitment is taken.
    expect(engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: 9, amount: commitment(terms) }] }).ok).toBe(false);
    play(s);
    expect(b()).toMatchObject({ status: 'effective', effective: 9, earliest: 9 });
    expect(b().effective).toBe(Number(b().filed) + 2 + 6);
    // Authority is not a desk: nothing exists until the commitment is funded, which the first effective turn allows.
    expect(s.entityBooks?.syndications).toBeUndefined();
    sign(s, { entityOrders: [{ id: 1, action: 'commit', month: 10, amount: commitment(terms) }] });
    play(s);
    expect(desk(s)).toMatchObject({ id: 1, paid: 10, seats: 0 });
    // A month sooner the same renewal makes nothing effective: the six turns are not shortened by it.
    const early = launch();
    play(early, 7);
    expect(early.meta.monthIndex).toBe(8);
    engine.submitDecisions(early, { business: { month: 8, id: 1, action: 'renew' } });
    play(early);
    expect(need(early.businesses.cases[0])).toMatchObject({ effective: null });
    expect(need(early.businesses.cases[0]).status).not.toBe('effective');
  });

  it('exists only once its commitment is funded, hires on the usual lag and costs its platform meanwhile', () => {
    expect(desk(opened)).toMatchObject({ id: 1, paid: 11, seats: 0, expires: 180, book: { credits: [] }, history: [] });
    expect(desk(staffed).history.map((h) => [h.month, h.seats, h.reason, h.cost])).toEqual([[12, 0, 'Hiring', 900_000], [13, 0, 'Hiring', 900_000], [14, 0, 'Hiring', 900_000]]);
    // Nothing led, nothing serviced: the platform is the month's only entry and the custody account is untouched.
    expect(entries(staffed, 14).map((e) => [e.source, e.phase])).toEqual([['syndications.office', 'opex']]);
    expect(staffed.bank.ledger.balances[CUSTODY]).toBe(0);
    expect(staffed.bank.ledger.balances[FEES]).toBe(0);
  });

  it('refuses an order that is late, repeated, for no desk or against the agreement', () => {
    const s = clone(staffed);
    const policy = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } as const;
    const send = (o: object) => engine.submitDecisions(s, { syndications: o as never }).ok;
    expect(send({ month: 14, id: 1, policy })).toBe(false);
    expect(send({ month: 16, id: 1, policy })).toBe(false);
    expect(send({ month: 15, id: 2, policy })).toBe(false);
    expect(send({ month: 15, id: 1, renew: { panel: 'Another panel', expires: 240, accepted: true } })).toBe(false);
    expect(send({ month: 15, id: 1, renew: { panel: mandate.panel, expires: 180, accepted: true } })).toBe(false);
    expect(send({ month: 15, id: 1, policy })).toBe(true);
    expect(send({ month: 15, id: 1, policy })).toBe(false);
    expect(engine.submitDecisions(launch(), { syndications: { month: 1, id: 1, policy } }).ok).toBe(false);
    // The order is locked as the month opens and is in the month's change list.
    play(s);
    expect(last(s).order).toEqual({ month: 15, id: 1, policy });
    expect(s.changes.some((x) => x.month === 15 && x.control === 'business.syndications.1')).toBe(true);
    const renewed = clone(staffed);
    sign(renewed, { syndications: { month: 15, id: 1, renew: { panel: mandate.panel, expires: 240, accepted: true } } });
    play(renewed);
    expect(desk(renewed).expires).toBe(240);
    expect(last(renewed).expires).toBe(240);
  });
});

describe('leading a credit', () => {
  const { s, legal, asked } = one;
  const h = need(desk(s).history.find((x) => x.month === 15));
  const retained = Math.floor(legal / 2), placed = asked - retained;

  it('keeps the hold out of the legal limit and places the rest with the panel at closing', () => {
    expect(h).toMatchObject({ reason: '', seats: 1, capacity: 4, slots: 4, legal, house: legal });
    expect(h.led).toEqual([{ loan: h.led[0]?.loan, asked, retained, placed }]);
    // The panel was cleared before the loan was booked: its room is the config's, in ordinary markets.
    expect(h.room).toBe(Math.min(q.panel.members * q.panel.ticket, Math.floor(q.panel.monthly / h.stress)));
    expect(h.stress).toBeGreaterThanOrEqual(1);
    const credit = need(h.book.credits[0]);
    expect(credit).toMatchObject({ asked, retained, placed, balance: retained, paying: true, opened: 15 });
    const n = Math.ceil(placed / q.panel.ticket);
    expect(credit.parts.map((x) => x.member)).toEqual(Array.from({ length: n }, (_, j) => j + 1));
    expect(credit.parts.reduce((a, x) => a + x.original, 0)).toBe(placed);
    expect(Math.max(...credit.parts.map((x) => x.original)) - Math.min(...credit.parts.map((x) => x.original))).toBeLessThanOrEqual(1);
  });

  it('earns the agent fee once, on what was placed and not on the piece kept', () => {
    // 75 bp of what was placed, to the cent.
    const fee = bpsOf(placed, 75);
    expect(h.fee).toBe(fee);
    expect(h.partner).toBe(0);
    expect(fee).toBeLessThan(bpsOf(asked, 75));
    expect(amounts(s, 15, 'syndications.agentFee')).toEqual([[CASH, fee], [FEES, -fee]]);
    expect(periodRecord(s.bank.ledger, 15).activity[FEES]).toBe(-fee);
    const later = clone(s);
    play(later, 4);
    // No second fee in any later month: the year's fee income is the one fee.
    for (let m = 16; m < 20; m++) {
      expect(entries(later, m, 'syndications.agentFee')).toEqual([]);
      expect(periodRecord(later.bank.ledger, m).activity[FEES]).toBe(0);
    }
    expect(desk(later).history.reduce((a, x) => a + x.fee, 0)).toBe(fee);
  });

  it('passes the participants’ funding through the agent and holds nobody’s money at the close', () => {
    expect(amounts(s, 15, 'syndications.funded')).toEqual([[CASH, placed], [CUSTODY, -placed]]);
    expect(amounts(s, 15, 'syndications.advanced')).toEqual([[CUSTODY, placed], [CASH, -placed]]);
    expect(periodRecord(s.bank.ledger, 15).closing[CUSTODY]).toBe(0);
    // Cash moved by the desk in the month: the fee in, the office out. Nothing else.
    const cash = entries(s, 15).flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((a, l) => a + l.amount, 0);
    expect(cash).toBe(h.fee - h.cost);
    expect(h.cost).toBe(q.staff + q.platform);
  });

  it('settles after the month’s loans, credit and costs and before funding, on open books', () => {
    const month = s.bank.ledger.journal.filter((e) => e.period === 15);
    expect(PHASES.indexOf('opex')).toBeLessThan(PHASES.indexOf('corporate'));
    expect(PHASES.indexOf('corporate')).toBeLessThan(PHASES.indexOf('funding'));
    expect(entries(s, 15).map((e) => [e.source, e.phase])).toEqual([
      ['syndications.office', 'opex'], ['syndications.funded', 'corporate'], ['syndications.advanced', 'corporate'], ['syndications.agentFee', 'corporate']]);
    const at = (source: string) => month.findIndex((e) => e.source === source);
    const first = (phase: string) => month.findIndex((e) => e.phase === phase);
    expect(first('originations')).toBeGreaterThanOrEqual(0);
    expect(first('originations')).toBeLessThan(at('syndications.agentFee'));
    expect(first('accrual')).toBeLessThan(at('syndications.office'));
    for (const after of ['funding', 'tax']) if (first(after) >= 0) expect(first(after)).toBeGreaterThan(at('syndications.agentFee'));
  });

  it('keeps the piece on the bank’s book with its own balance, allowance, capital weight and use of the legal limit', () => {
    const loan = need(s.bank.loans.material.loans.find((x) => x.agent === 1));
    expect(loan).toMatchObject({ id: h.led[0]?.loan, lent: retained, participated: placed, balance: retained, made: 15, lead: '' });
    const [piece, ...rest] = retainedPieces(c, s, 1);
    expect(rest).toEqual([]);
    const p = loan.product, grid = s.bank.loans.grid, per = grid.tiers * grid.buckets;
    let owed = 0;
    for (let cell = p * per; cell < (p + 1) * per; cell++) owed += Number(grid.balance[cell]);
    const allowance = Number(s.bank.loans.allowance[p]);
    // Its share of the product's allowance, by its share of what the product is owed.
    expect(need(piece).acl).toBe(Math.round((allowance * retained) / owed));
    expect(need(piece).acl).toBeGreaterThan(0);
    // The limit it is measured against is today's, on capital as last reported; it closed at half the limit of its day.
    const today = legalOf(s);
    expect(need(piece)).toMatchObject({ balance: retained, weight: Number(c.loanRiskWeight[p]), rwa: retained * Number(c.loanRiskWeight[p]), legal: today, placed, kept: retained });
    // About half the legal limit is in use; what was placed is no part of it.
    expect(need(piece).use).toBe(retained / today);
    expect(retained * 2).toBeLessThanOrEqual(legal);
    expect(need(piece).balance).toBeLessThanOrEqual(today);
    // The bank's capital weighs the product's loans, the piece among them, at the same weight.
    const item = need(need(s.bank.capital).items.find((x) => x.id === 'loan:' + c.loans[p]?.id));
    expect(item.weight).toBe(need(piece).weight);
    expect(item.exposure).toBeGreaterThanOrEqual(retained);
    expect(owed).toBeGreaterThanOrEqual(retained);
    // A second led credit of the same product a month on: together the two carry exactly their joint share of the allowance.
    const two = clone(s);
    ask(two, 'ci_term', 3 * legalOf(two));
    play(two);
    const pieces = retainedPieces(c, two, 1);
    expect(pieces).toHaveLength(2);
    let all = 0;
    for (let cell = p * per; cell < (p + 1) * per; cell++) all += Number(two.bank.loans.grid.balance[cell]);
    const reserve = Number(two.bank.loans.allowance[p]), kept = pieces.reduce((a, x) => a + x.balance, 0);
    expect(pieces.reduce((a, x) => a + x.acl, 0)).toBe(Math.round((reserve * kept) / all));
    for (const x of pieces) expect(Math.abs(x.acl - (reserve * x.balance) / all)).toBeLessThanOrEqual(1);
    expect(pieces.reduce((a, x) => a + x.rwa, 0)).toBe(kept * Number(c.loanRiskWeight[p]));
    expect(kept).toBeLessThanOrEqual(all);
    for (const x of pieces) expect(x.balance).toBeLessThanOrEqual(x.legal);
  });

  it('accepts a credit whose agent’s share is the legal limit and makes only the old overline a cent above', () => {
    const at = (extra: number) => {
      const g = clone(staffed), limit = legalOf(g);
      sign(g, { syndications: { month: 15, id: 1, policy: { mode: 'manual', lead: true, hold: 1, fee: 0.005 } } });
      ask(g, 'ci_term', 10 * limit + extra);
      play(g);
      return { g, limit, row: last(g) };
    };
    const fits = at(0);
    expect(fits.row.led).toEqual([{ loan: fits.row.led[0]?.loan, asked: 10 * fits.limit, retained: fits.limit, placed: 9 * fits.limit }]);
    expect(need(fits.g.bank.loans.material.loans.find((x) => x.agent === 1)).balance).toBe(fits.limit);
    const over = at(1);
    expect(over.row.led).toEqual([]);
    expect(over.row.fee).toBe(0);
    expect(over.g.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
    // The bank still makes the loan the old way, at its limit, with no fee: nothing above the limit is kept.
    expect(over.g.bank.loans.material.loans.some((x) => x.made === 15 && x.lent === over.limit && x.participated === 9 * over.limit + 1)).toBe(true);
  });

  it('leads nothing the panel cannot take whole, and nothing while paused', () => {
    // An invented smaller panel, $10,000,000.00 a month: the credit it takes whole, and one a cent larger.
    const small = createEngine({ ...bankConfig, syndications: { ...q, panel: { ...q.panel, ticket: 100_000_000, monthly: 1_000_000_000 } } }, { checkInvariants: true });
    const limit = legalOf(staffed);
    const withRest = (rest: number) => {
      const g = clone(staffed);
      sign(g, { syndications: { month: 15, id: 1, policy: { mode: 'manual', lead: true, hold: 1, fee: 0.005 } } });
      ask(g, 'ci_term', limit + rest);
      small.advance(g, { target: { months: 1 }, stopOn: [] });
      return last(g);
    };
    expect(withRest(1_000_000_000)).toMatchObject({ room: 1_000_000_000, placed: 1_000_000_000, led: [{ retained: limit, placed: 1_000_000_000 }] });
    expect(withRest(1_000_000_000).book.credits[0]?.parts).toHaveLength(10);
    expect(withRest(1_000_000_001)).toMatchObject({ room: 1_000_000_000, placed: 0, led: [] });
    const paused = clone(staffed);
    sign(paused, { syndications: { month: 15, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } });
    ask(paused, 'ci_term', 4 * limit);
    play(paused);
    expect(last(paused)).toMatchObject({ reason: 'Paused', capacity: 0, slots: 0, room: 0, led: [], fee: 0 });
  });

  it('pays the partner its share of the fee on the partner route, and nothing else changes', () => {
    const t = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } } as const;
    const g = openDesk(t);
    sign(g, { modes: { staffing: 'manual' } });
    // A partner brings its people at once: the desk leads in its first month.
    const limit = legalOf(g), month = g.meta.monthIndex, size = 4 * limit;
    sign(g, { syndications: { month, id: 1, policy: { mode: 'manual', lead: true, hold: 0.5, fee: 0.01 } } });
    ask(g, 'ci_term', size);
    play(g);
    const row = last(g), sold = size - Math.floor(limit / 2);
    expect(row.placed).toBe(sold);
    expect(row.fee).toBe(bpsOf(sold, 100));
    expect(row.partner).toBe(Math.round(row.fee * 0.4));
    expect(amounts(g, month, 'syndications.agentFee')).toEqual([[CASH, row.fee - row.partner], [FEES, -row.fee], [FEES, row.partner]]);
    expect(periodRecord(g.bank.ledger, month).activity[FEES]).toBe(-(row.fee - row.partner));
  });
});

describe('servicing the participants’ parts', () => {
  it('collects and remits principal and interest each month, keeps the servicing fee once and ends at nothing held', () => {
    const s = clone(one.s);
    const credit = need(desk(s).book.credits[0]);
    const { retained, placed, loan } = credit;
    let balance = retained, rate = credit.rate, repaid = 0;
    for (let m = 16; m < 22; m++) {
      play(s);
      const row = need(last(s).rows[0]);
      const now = need(s.bank.loans.material.loans.find((x) => x.id === loan)).balance;
      const before = floorOf(placed, balance, retained), after = floorOf(placed, now, retained);
      // Their share of what the borrower repaid, their interest on the average held, and the agent's quarter point on top of it.
      const skim = Math.round(((before + after) / 24) * c.config.sales.participations.servicingFee), interest = Math.round(((before + after) / 24) * rate) + skim;
      expect(row).toMatchObject({ principal: before - after, interest, skim, outstanding: after, balance: now, loss: 0, proceeds: 0, inKind: 0, forgiven: 0 });
      expect(now).toBeLessThan(balance);
      const collected = before - after + interest;
      expect(amounts(s, m, 'syndications.collected')).toEqual([[CASH, collected], [CUSTODY, -collected]]);
      expect(amounts(s, m, 'syndications.remitted')).toEqual([[CUSTODY, collected - skim], [CASH, -(collected - skim)]]);
      expect(amounts(s, m, 'syndications.servicing')).toEqual([[CUSTODY, skim], [SERVICING, -skim]]);
      expect(row.remitted.reduce((a, x) => a + x, 0)).toBe(collected - skim);
      expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
      // The old product-level skim charges only overlines no desk leads: never this credit a second time.
      const out = new Map<number, number>();
      for (const x of s.bank.loans.material.loans) if (x.agent === undefined && x.lead === '' && x.stage === -1 && x.share > 0 && x.share < 1) out.set(x.product, (out.get(x.product) ?? 0) + (x.balance * (1 - x.share)) / x.share);
      const old = [...out.values()].reduce((a, v) => a + Math.round((v * c.config.sales.participations.servicingFee) / 12), 0);
      expect(Array.from(s.bank.loans.sales.month.servicingFees).reduce((a, v) => a + v, 0)).toBe(old);
      expect(periodRecord(s.bank.ledger, m).activity[SERVICING]).toBe(-(old + skim));
      repaid += before - after;
      balance = now;
      rate = row.rate;
    }
    expect(repaid).toBe(placed - floorOf(placed, balance, retained));
    expect(last(s).stock).toBe(floorOf(placed, balance, retained));
    expect(last(s).cost).toBe(q.staff + q.platform + q.administer);
  });

  it('pays the participants off in full, once, when the borrower leaves', () => {
    const s = clone(one.s);
    const credit = need(desk(s).book.credits[0]);
    // An invented certainty: every borrower asked for more collateral takes the loan elsewhere.
    const sure = createEngine({ ...bankConfig, material: { ...bankConfig.material, actions: { ...bankConfig.material.actions, secure: { ...bankConfig.material.actions.secure, leaves: 1 } } } }, { checkInvariants: true });
    sign(s, { modes: { materialLoans: 'manual' }, loanActions: [{ loan: credit.loan, action: 'secure' }] });
    sure.advance(s, { target: { months: 1 }, stopOn: [] });
    const row = need(last(s).rows[0]);
    const skim = Math.round((credit.placed / 24) * c.config.sales.participations.servicingFee), interest = Math.round((credit.placed / 24) * credit.rate) + skim;
    expect(row).toMatchObject({ principal: credit.placed, outstanding: 0, balance: 0, interest, skim, loss: 0 });
    expect(row.remitted.reduce((a, x) => a + x, 0)).toBe(credit.placed + interest - skim);
    expect(row.holding.every((x) => x === 0)).toBe(true);
    expect(desk(s).book.credits).toEqual([]);
    expect(s.bank.loans.material.loans.some((x) => x.agent !== undefined)).toBe(false);
    expect(amounts(s, 16, 'syndications.collected')).toEqual([[CASH, credit.placed + interest], [CUSTODY, -(credit.placed + interest)]]);
    expect(periodRecord(s.bank.ledger, 16).closing[CUSTODY]).toBe(0);
    // Nothing more is collected or remitted for it afterwards.
    play(s, 2);
    expect(desk(s).history.slice(-2).map((x) => [x.rows.length, x.collected, x.remitted, x.stock])).toEqual([[0, 0, 0, 0], [0, 0, 0, 0]]);
  });

  it('shares a default in proportion through write-down and liquidation, every cent placed accounted for once', () => {
    const s = clone(one.s);
    const credit = need(desk(s).book.credits[0]);
    const { retained, placed, loan } = credit;
    // An invented borrower in certain trouble; the credit model then takes its own course, draw by draw.
    need(s.bank.loans.material.loans.find((x) => x.id === loan)).health = 30;
    const totals = { principal: 0, interest: 0, proceeds: 0, loss: 0, forgiven: 0, inKind: 0, skim: 0 };
    let balance = retained, months = 0, bankLoss = 0;
    while (desk(s).book.credits.length > 0) {
      // Collateral is sold a ninth a month, the last $9,000 in one piece: about four years.
      if (++months > 90) throw Error('The credit never resolved');
      const piece = need(s.bank.loans.material.loans.find((x) => x.id === loan));
      piece.health = Math.max(piece.health, 30);
      play(s);
      const h = last(s), row = need(h.rows[0]), m = h.month;
      // Replay the piece's month from its events with exact shares, independently of the desk.
      let at = balance, held = floorOf(placed, at, retained);
      const mine = { principal: 0, proceeds: 0, loss: 0, forgiven: 0, inKind: 0 };
      const to = (next: number, kind: keyof typeof mine) => {
        const then = floorOf(placed, next, retained);
        mine[kind] += held - then;
        held = then;
        at = next;
      };
      for (const e of h.tape.events) {
        if (e.before < at) to(e.before, 'principal');
        expect(e.before).toBe(at);
        if (e.kind === 'charged') bankLoss += e.amount;
        if (e.kind !== 'cured') to(e.before - e.amount, e.kind === 'charged' ? 'loss' : e.kind === 'sold' ? 'proceeds' : e.kind === 'taken' ? 'inKind' : 'forgiven');
      }
      const now = s.bank.loans.material.loans.find((x) => x.id === loan)?.balance ?? 0;
      if (now < at) to(now, 'principal');
      expect(row).toMatchObject({ ...mine, outstanding: held, balance: now });
      const collected = row.principal + row.interest + row.proceeds;
      expect(entries(s, m, 'syndications.collected').flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((a, l) => a + l.amount, 0)).toBe(collected);
      expect(entries(s, m, 'syndications.remitted').flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((a, l) => a + l.amount, 0) + collected - row.skim).toBe(0);
      expect(row.remitted.reduce((a, x) => a + x, 0)).toBe(collected - row.skim);
      expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
      expect(row.skim).toBeLessThanOrEqual(row.interest);
      for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += row[key];
      balance = now;
    }
    // It was written down, and the participants bore their share of that and no more.
    expect(bankLoss).toBeGreaterThan(0);
    expect(totals.loss).toBeGreaterThan(0);
    expect(totals.principal + totals.proceeds + totals.loss + totals.forgiven + totals.inKind).toBe(placed);
    const exact = (BigInt(bankLoss) * BigInt(placed)) / BigInt(retained);
    expect(Math.abs(totals.loss - Number(exact))).toBeLessThanOrEqual(desk(s).history.reduce((a, x) => a + x.tape.events.filter((e) => e.kind === 'charged').length, 0));
    expect(s.bank.loans.material.loans.some((x) => x.id === loan)).toBe(false);
    expect(s.bank.ledger.balances[CUSTODY]).toBe(0);
  });
});

describe('the desk’s standing, modes and saves', () => {
  it('keeps the player’s values by hand, holds a policy inside the house’s bounds and gives a department head the house’s own', () => {
    const s = clone(staffed);
    const wide = { lead: true, hold: 0.03, fee: 0.03 } as const;
    expect(policyInForce(c, s, { ...wide, mode: 'manual' })).toEqual({ ...wide, mode: 'manual' });
    expect(policyInForce(c, s, { ...wide, mode: 'policy' })).toEqual({ mode: 'policy', lead: true, hold: q.hold.least, fee: q.fees[2] });
    expect(policyInForce(c, s, { mode: 'policy', lead: true, hold: 0.7, fee: 0.001 })).toMatchObject({ hold: 0.7, fee: q.fees[0] });
    expect(policyInForce(c, s, { ...wide, mode: 'delegated' })).toEqual({ mode: 'delegated', lead: true, hold: q.hold.standard, fee: q.fees[1] });
    const weak = { ...s, bank: { ...s.bank, capital: { ...need(s.bank.capital), wellCapitalized: false } } };
    expect(policyInForce(c, weak, { ...wide, mode: 'delegated' }).lead).toBe(false);
    expect(policyInForce(c, weak, { ...wide, mode: 'manual' }).lead).toBe(true);
    // The style's switch reaches the desk; an exited desk keeps what it had.
    expect(desk(opened).policy.mode).toBe('delegated');
    expect(desk(staffed).policy.mode).toBe('manual');
    sign(s, { modes: { staffing: 'policy' } });
    expect(desk(s).policy.mode).toBe('policy');
  });

  it('stops leading when the agreement runs out and goes on servicing what it leads', () => {
    const short = openDesk({ ...terms, syndication: { ...mandate, expires: 17 } });
    sign(short, { modes: { staffing: 'manual' } });
    play(short, 3);
    const limit = legalOf(short);
    ask(short, 'ci_term', 4 * limit);
    play(short);
    expect(last(short).led).toHaveLength(1);
    play(short);
    // Month 17: the agreement has run out. Leading stops; the credit is still serviced.
    ask(short, 'ci_term', 4 * limit);
    play(short);
    const row = last(short);
    expect(row).toMatchObject({ month: 17, reason: 'suspended', capacity: 0, led: [] });
    expect(need(short.businesses.cases[0]).status).toBe('suspended');
    expect(row.rows).toHaveLength(1);
    expect(need(row.rows[0]).principal).toBeGreaterThan(0);
    expect(short.bank.loans.material.loans.filter((x) => x.agent !== undefined)).toHaveLength(1);
  });

  it('saves, reloads and continues identically, and refuses a close that does not follow from its books', () => {
    const s = clone(one.s);
    play(s, 2);
    const bytes = engine.save(s), twin = engine.load(bytes);
    expect(engine.hash(twin)).toBe(engine.hash(s));
    play(s, 3);
    play(twin, 3);
    expect(engine.hash(twin)).toBe(engine.hash(s));
    const broken = (change: (g: GameState) => void) => () => {
      const g = engine.load(bytes);
      change(g);
      engine.load(engine.save(g));
    };
    expect(broken(() => undefined)).not.toThrow();
    expect(broken((g) => { last(g).fee += 1; })).toThrow();
    const row = (g: GameState) => need(last(g).rows[0]) as { principal: number; skim: number };
    expect(broken((g) => { row(g).principal += 1; })).toThrow();
    expect(broken((g) => { row(g).skim -= 1; })).toThrow();
    expect(broken((g) => { last(g).cost -= 1; })).toThrow();
    expect(broken((g) => { need(desk(g).book.credits[0]).balance -= 1; })).toThrow();
    expect(broken((g) => { Reflect.deleteProperty(need(g.bank.loans.material.loans.find((x) => x.agent === 1)), 'agent'); })).toThrow();
    expect(broken((g) => { need(g.bank.loans.material.loans.find((x) => x.agent === 1)).agent = 2; })).toThrow();
    expect(broken((g) => { g.bank.loans.material.agentEvents = []; })).toThrow();
    expect(broken((g) => { desk(g).seats = 2; })).toThrow();
    expect(broken((g) => { g.bank.ledger.balances[CUSTODY] = 1; g.bank.ledger.balances[CASH] = Number(g.bank.ledger.balances[CASH]) + 1; })).toThrow();
  });

  it('shows the line its own fees and costs in every closed span, with nothing plugged and the credit left with the loan product', () => {
    const s = clone(one.s);
    play(s, 2);
    const closes = desk(s).history;
    for (const span of ['month', 'quarter', 'ytd', 'trailing'] as const) for (const method of ['revenue', 'rwa'] as const) {
      const report = engine.profitability(s, { span, method });
      const line = need(report.health.find((x) => x.name === 'syndications'));
      const months = new Set(line.monthly.map((x) => x.month));
      const rows = closes.filter((x) => months.has(x.month));
      // Agent fee and servicing fee as earned; people, platform and administration as paid.
      expect(line.fees).toBe(rows.reduce((a, x) => a + x.fee - x.partner + x.skim, 0));
      // The signed platform commitment was expensed once, in the month it was funded.
      expect(line.direct).toBe(rows.reduce((a, x) => a + x.cost, 0) + (months.has(desk(s).paid) ? commitment(terms) : 0));
      expect(line).toMatchObject({ interestIncome: 0, provision: 0, rwa: 0, ftp: 0 });
      expect(report.totals.ftp).toBe(0);
      expect(need(report.syndications).map((x) => x.month)).toEqual(rows.map((x) => x.month));
    }
    // The month the credit closed carries the one agent fee.
    const month = need(engine.profitability(s, { span: 'quarter', method: 'revenue' }).health.find((x) => x.name === 'syndications')).monthly;
    expect(month.map((x) => x.fees)).toEqual(closes.slice(-3).map((x) => x.fee + x.skim));
  });

  it('forecasts through the same engine without leading, drawing or changing the game', () => {
    const s = clone(one.s);
    const before = engine.hash(s);
    const ahead = engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 });
    expect(engine.hash(s)).toBe(before);
    expect(ahead.businesses).toHaveLength(3);
    // Nothing is led in a forecast: the credit there is runs off and no fee is projected.
    for (const month of ahead.businesses) expect(month.find((x) => x.id === 1)?.syndications).toMatchObject({ led: [], fee: 0, placed: 0 });
    const preview = engine.previewSyndications(s, { month: 16, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } }, { months: 2 });
    expect(preview.result.ok).toBe(true);
    expect(engine.hash(s)).toBe(before);
    expect(engine.previewSyndications(s, { month: 15, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } }, { months: 2 })).toMatchObject({ result: { ok: false }, forecast: null });
  });
});
