/**
 * Catalog 20, a led credit through months that draw nothing (Phase 9 stage 26, first corrective
 * round): an economy made to follow a path (`engine.playAlong`, with and without failures), a
 * forecast and a forecast packet, with the piece the bank kept paying, at each stage of being
 * behind, and written down with its collateral awaiting sale. Invented banks only, through the
 * real month runner with invariants checked every month.
 *
 * Such a month draws no loan one by one. The piece kept stays apart from its cohort as it does in
 * the game: repaid with it while it pays, and where it is behind only what takes no draw happens
 * (thirty days late and in trouble is sixty days late a month on; collateral awaiting sale is sold
 * at its product's pace). What the participants hold follows the piece, never upward.
 */
import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { consensusPath, createDelinquencyFlows, createEngine, createLossRates, stepMaterial, type GameState } from '../src/index';
import { chargeOffLoans } from '../src/bank/loan-book';
import { cellOf, PAYING, type MaterialLoan } from '../src/bank/material';
import { held, others } from '../src/businesses/syndication-book';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { markets, setup as national } from '../bin/treasury';
import { fixtureAssets } from './macro-fixture';
import { lockTermPipeline, participantIndustry } from './syndication-funding';
import { ask, engine as plain, last as lastOf, mandate, need, openDesk, play, sign } from './syndication-fixture';

const assets = { ...fixtureAssets(), industry: participantIndustry(), markets };
const live = createEngine(bankConfig, { assets, checkInvariants: true });
const c = live.catalog;
const CUSTODY = leafOf(c.chart, '2377'), CASH = leafOf(c.chart, c.roles.cash);
const TERM = c.loans.findIndex((l) => l.id === 'ci_term');
const partner: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
const clone = (s: GameState) => live.load(live.save(s));
const go = (s: GameState, months = 1) => live.advance(s, { target: { months }, stopOn: [] });
const submit = (s: GameState, o: object) => {
  const r = live.submitDecisions(s, o as never);
  if (!r.ok) throw Error('Refused: ' + JSON.stringify([o, r]));
};
const deskOf = (s: GameState) => need(s.entityBooks?.syndications?.[0]);
const last = (s: GameState) => need(deskOf(s).history.at(-1));
const piece = (s: GameState) => need(s.bank.loans.material.loans.find((l) => l.agent === 1));
const slot = (s: GameState, l: MaterialLoan, stage: number) => Number(need(s.bank.loans.grid.late)[cellOf(s.bank.loans.grid, s.bank.loans.material, l) * LATE_SLOTS + stage]);
const cashOf = (s: GameState, m: number, source: string) => s.bank.ledger.journal.filter((e) => e.period === m && e.source === source).flatMap((e) => e.lines).filter((l) => l.account === CASH).reduce((n, l) => n + l.amount, 0);

// A bank in three invented counties with an invented economy: a partner desk, and one business term loan of four times the legal limit led.
function lead(s: GameState) {
  submit(s, { modes: { securities: 'manual' } });
  go(s);
  submit(s, { business: { month: 1, id: 1, action: 'launch', terms: partner } });
  while (need(s.businesses.cases[0]).status !== 'effective') {
    if (s.meta.monthIndex > 30) throw Error('The desk never became effective');
    if (need(s.businesses.cases[0]).status === 'expired') submit(s, { business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
    go(s);
  }
  submit(s, { entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: 500_000 }] });
  go(s);
  submit(s, { modes: { staffing: 'manual' } });
  const legal = Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n);
  lockTermPipeline(live.catalog, s, TERM);
  s.bank.loans.material.forming[TERM] = 4 * legal;
  s.bank.loans.material.pending[TERM] = 4 * legal;
  go(s);
  if (last(s).led.length !== 1) throw Error('No credit was led');
  return s;
}
const led = lead(live.newGame(national));

// Only this standing needs a different draw. Let the first installment miss
// in the game so the retained file, desk and holders all close the same month.
function missedPayment() {
  const s = lead(live.newGame({ ...national, seed: 'TERM-16134' }));
  const issue = last(s), { id, made, borrower, lent, participated } = piece(s);
  const title = need(s.industry?.matched?.rights[0]).loan;
  expect(piece(s)).toMatchObject({ id: 14, made: 8, product: TERM, stage: PAYING, balance: lent });
  expect(issue.led).toEqual([{ loan: id, asked: 4 * issue.legal, retained: lent, placed: participated }]);
  expect(title.listing).toMatchObject({ month: made, borrower, lot: { material: id, agent: 1 } });
  expect(title.primary).toMatchObject({ loan: id, paying: true, balance: lent });
  expect(cashOf(s, made, 'syndications.funded')).toBe(participated);
  expect(cashOf(s, made, 'syndications.advanced')).toBe(-participated);
  expect(periodRecord(s.bank.ledger, made).closing[CUSTODY]).toBe(0);

  go(s);
  const l = piece(s), h = last(s), next = need(s.industry?.matched?.rights[0]).loan;
  const outstanding = Number(BigInt(participated) * BigInt(l.balance) / BigInt(lent));
  expect(l).toMatchObject({ id, made, borrower, stage: LATE.missed });
  expect(slot(s, l, LATE.missed)).toBeGreaterThanOrEqual(l.balance);
  expect(next.id).toBe(title.id);
  expect(next.primary).toMatchObject({ loan: id, paying: false, balance: l.balance });
  expect(next.balance).toBe(l.balance + outstanding);
  expect(h).toMatchObject({ month: made + 1, led: [], fee: 0, stock: outstanding, principal: participated - outstanding });
  expect(h.book.credits[0]).toMatchObject({ loan: id, borrower, paying: false, balance: l.balance });
  expect(h.remitted).toBe(h.collected - h.skim);
  expect(cashOf(s, h.month, 'syndications.collected')).toBe(h.collected);
  expect(cashOf(s, h.month, 'syndications.remitted')).toBe(-h.remitted);
  expect(periodRecord(s.bank.ledger, h.month).closing[CUSTODY]).toBe(0);
  return s;
}

/** The other five standings share the original game, including the path driven into trouble. */
const STAGES = (() => {
  const at = new Map<number, GameState>([[PAYING, led]]);
  at.set(LATE.missed, missedPayment());
  const s = clone(led);
  for (let k = 0; k < 40 && at.size < 6; k++) {
    piece(s).health = 30;
    go(s);
    const stage = piece(s).stage;
    if (stage !== PAYING && !at.has(stage)) at.set(stage, clone(s));
  }
  if (at.size !== 6) throw Error('The piece did not reach every stage: ' + [...at.keys()].join());
  return at;
})();
const NAMES: readonly (readonly [string, number])[] = [['paying', PAYING], ['30 days late, a missed payment', LATE.missed], ['30 days late and in trouble', LATE.troubled], ['60 days late', LATE.days60],
  ['90 days late, on nonaccrual', LATE.days90], ['written down, its collateral awaiting sale', LATE.liquidation]];

/** One month that drew nothing, checked against the piece as it stood before it. Returns what the participants hold after it. */
function checkMonth(s: GameState, before: { stage: number; balance: number; outstanding: number }) {
  const h = last(s), m = h.month, credit = need(h.book.credits[0]);
  const now = s.bank.loans.material.loans.find((l) => l.agent === 1);
  const row = need(h.rows[0]);
  // No money of anyone else's is held overnight, and what was collected is what was remitted and kept as the fee.
  expect(periodRecord(s.bank.ledger, m).closing[CUSTODY]).toBe(0);
  expect(h.remitted).toBe(h.collected - h.skim);
  expect(cashOf(s, m, 'syndications.collected')).toBe(h.collected);
  expect(cashOf(s, m, 'syndications.remitted') + h.remitted).toBe(0);
  expect(h.led).toEqual([]);
  expect(h.fee).toBe(0);
  // The desk's credit is the piece as the books hold it, and the participants hold their closing share of it, by part.
  expect(now).toBeDefined();
  if (!now) return 0;
  expect(credit.balance).toBe(now.balance);
  expect(row.outstanding).toBe(others(credit, now.balance));
  expect(row.holding).toEqual(held(credit, now.balance));
  // The record is part of its cohort where it says it is.
  if (now.stage !== PAYING) expect(slot(s, now, now.stage)).toBeGreaterThanOrEqual(now.balance);
  // Never upward, and nothing is lost that no draw lost.
  expect(now.balance).toBeLessThanOrEqual(before.balance);
  expect(row.outstanding).toBeLessThanOrEqual(before.outstanding);
  expect(row).toMatchObject({ loss: 0, forgiven: 0, inKind: 0 });
  if (before.stage === PAYING) {
    // Repaid with its cohort and paid interest through the month: it does not fall behind without a draw.
    expect(now.stage).toBe(PAYING);
    expect(row.paying).toBe(true);
    expect(row.principal).toBe(before.outstanding - row.outstanding);
    expect(row.principal).toBeGreaterThan(0);
    expect(row.interest).toBeGreaterThan(row.skim);
    expect(row.proceeds).toBe(0);
  } else if (before.stage === LATE.liquidation) {
    // Collateral is sold at the product's pace, which takes no draw: the same share of the piece and of every part.
    const rate = Number(c.credit.liquidationRate[TERM]);
    const sold = before.balance * rate < 100_000 ? before.balance : Math.round(before.balance * rate);
    expect(now.stage).toBe(LATE.liquidation);
    expect(now.balance).toBe(before.balance - sold);
    expect(row.proceeds).toBe(before.outstanding - row.outstanding);
    expect(row.proceeds).toBeGreaterThan(0);
    expect(row).toMatchObject({ principal: 0, interest: 0, skim: 0, paying: false });
    expect(h.tape.events).toEqual([{ loan: now.id, kind: 'sold', before: before.balance, amount: sold }]);
  } else {
    // Behind: it neither catches up nor is charged off, and pays nothing. In trouble at thirty days is sixty days a month on.
    expect(now.stage).toBe(before.stage === LATE.troubled ? LATE.days60 : before.stage);
    expect(now.balance).toBe(before.balance);
    expect(row).toMatchObject({ principal: 0, interest: 0, skim: 0, proceeds: 0, paying: false, outstanding: before.outstanding });
    expect(h.tape.events).toEqual([]);
    expect(h.collected).toBe(0);
  }
  return row.outstanding;
}
const standing = (s: GameState) => ({ stage: piece(s).stage, balance: piece(s).balance, outstanding: others(need(deskOf(s).book.credits[0]), piece(s).balance) });

describe('a led credit through an economy made to follow a path (I1, C10, C11)', () => {
  for (const [name, stage] of NAMES) {
    for (const options of [undefined, { failures: true }] as const) {
      it(`keeps its books with the piece ${name}${options ? ', with failures' : ''}`, () => {
        const s = clone(need(STAGES.get(stage)));
        expect(piece(s).stage).toBe(stage);
        const path = consensusPath(need(s.macro).outlook);
        // Three months on the path, one at a time, every invariant checked each month.
        for (let k = 0; k < 3; k++) {
          const before = standing(s);
          live.playAlong(s, { ...path, start: path.start + k }, 1, options);
          checkMonth(s, before);
        }
        // Every other loan record was dropped, as before; the piece's stays.
        expect(s.bank.loans.material.loans.map((l) => l.agent)).toEqual([1]);
        expect(s.bank.loans.material.agentEvents).toBeUndefined();
        // The game can be saved and reloaded, and goes on in its own economy, where loans are drawn again.
        const reloaded = clone(s);
        expect(live.hash(reloaded)).toBe(live.hash(s));
        go(s, 3);
        go(reloaded, 3);
        expect(live.hash(reloaded)).toBe(live.hash(s));
        expect(periodRecord(s.bank.ledger, s.meta.monthIndex - 1).closing[CUSTODY]).toBe(0);
        // Every cent placed is still accounted for once: repaid, brought by collateral, lost, or still held.
        const d = deskOf(s), first = need(need(d.history.find((h) => h.led.length === 1)).led[0]), credit = d.book.credits.find((x) => x.loan === first.loan);
        const paid = d.history.flatMap((h) => h.rows).filter((r) => r.loan === first.loan).reduce((n, r) => n + r.principal + r.proceeds + r.loss + r.inKind + r.forgiven, 0);
        expect(paid + (credit ? others(credit, credit.balance) : 0)).toBe(first.placed);
        live.load(live.save(s));
      });
    }
  }

  it('is the same played twice, and the same in one call as month by month', () => {
    const a = clone(need(STAGES.get(LATE.liquidation))), b = clone(a), whole = clone(a);
    const path = consensusPath(need(a.macro).outlook);
    for (let k = 0; k < 3; k++) {
      live.playAlong(a, { ...path, start: path.start + k }, 1);
      live.playAlong(b, { ...path, start: path.start + k }, 1);
    }
    live.playAlong(whole, path, 3);
    expect(live.hash(b)).toBe(live.hash(a));
    expect(deskOf(whole).history.slice(-3).map((h) => [h.month, h.proceeds, h.stock])).toEqual(deskOf(a).history.slice(-3).map((h) => [h.month, h.proceeds, h.stock]));
  });
});

describe('a led credit in a forecast (C10)', () => {
  for (const [name, stage] of NAMES) {
    it(`projects the piece ${name} without moving the participants' share upward, the same from a packet`, () => {
      const s = clone(need(STAGES.get(stage))), hash = live.hash(s);
      const direct = live.forecast(s, { months: 12 });
      expect(live.hash(s)).toBe(hash);
      // A packet carries the piece wherever it stands, and gives what the game gives.
      expect(live.forecast(live.loadForecast(live.forecastPacket(s)), { months: 12 })).toEqual(direct);
      const rows = direct.businesses.map((m) => need(need(m.find((x) => x.id === 1)).syndications));
      expect(rows).toHaveLength(12);
      let before = standing(s);
      for (const h of rows) {
        const row = need(h.rows[0]), credit = need(h.book.credits[0]);
        expect(row.outstanding).toBe(others(credit, credit.balance));
        expect(row.outstanding).toBeLessThanOrEqual(before.outstanding);
        expect(row).toMatchObject({ loss: 0, forgiven: 0, inKind: 0 });
        expect(h.remitted).toBe(h.collected - h.skim);
        if (before.stage === PAYING) expect(row).toMatchObject({ paying: true, proceeds: 0, principal: before.outstanding - row.outstanding });
        else if (before.stage === LATE.liquidation) expect(row).toMatchObject({ paying: false, principal: 0, interest: 0, proceeds: before.outstanding - row.outstanding });
        // Behind, the piece is held where it stands for the whole projection: no cure and no loss is projected, and none is paid.
        else expect(row).toMatchObject({ paying: false, principal: 0, interest: 0, proceeds: 0, outstanding: before.outstanding });
        before = { stage: before.stage, balance: credit.balance, outstanding: row.outstanding };
      }
      if (stage === PAYING || stage === LATE.liquidation) expect(before.outstanding).toBeLessThan(standing(s).outstanding);
    });
  }

  it('says in the guidance what a forecast does with a credit that is behind', () => {
    const told = need(need(live.businesses(led).cases.find((x) => x.id === 1)).syndications).guidance;
    expect(told).toMatch(/Forecasts lead no new credit and buy only what is already signed\./);
    expect(told).toMatch(/A led credit that pays is projected repaid with its cohort\. One that is behind is held where it stands: a forecast projects neither its cure nor its loss, and sells only collateral already awaiting sale\./);
  });

  it('projects a paying credit close to what the game then does (no longer short by its cohort’s arrears)', () => {
    // The stand-in bank has no economy of its own, so the game differs from its forecast by its draws alone.
    const s = openDesk();
    sign(s, { modes: { staffing: 'manual' } });
    play(s, 3);
    ask(s, 'ci_term', 4 * Number((BigInt(need(s.bank.capital).totalCapital) * 15n) / 100n));
    play(s);
    const id = need(lastOf(s).led[0]).loan;
    const projected = plain.forecast(s, { months: 24 }).businesses.map((m) => need(need(need(m.find((x) => x.id === 1)).syndications).rows.find((r) => r.loan === id)));
    const played = Array.from({ length: 24 }, () => {
      play(s);
      return need(lastOf(s).rows.find((r) => r.loan === id));
    });
    // The piece paid throughout in the game, so the two can be compared month by month.
    expect(played.every((r) => r.paying)).toBe(true);
    played.forEach((r, k) => {
      const f = need(projected[k]);
      // Before the correction the projection was 1.3% to 1.6% under the game through 24 months, and 28% over in the first month's principal.
      expect(Math.abs(f.outstanding / r.outstanding - 1)).toBeLessThan(k < 12 ? 0.001 : 0.005);
      expect(Math.abs(f.principal / r.principal - 1)).toBeLessThan(0.01);
    });
  });
});

describe('a month without draws, at the loan book (inactive equivalence)', () => {
  const s = clone(need(STAGES.get(LATE.days60)));
  const { grid, material } = s.bank.loans;
  it('steps only the pieces of led credits, and draws nothing for them', () => {
    const own: MaterialLoan = { ...piece(s), id: 999, agent: undefined as never, stage: PAYING, balance: 1, lent: 1, participated: 0, share: 1 };
    delete (own as { agent?: number }).agent;
    const book = { ...material, loans: [{ ...piece(s) }, own] };
    const copy = { ...grid, balance: Float64Array.from(grid.balance), late: Float64Array.from(need(grid.late)) };
    const rates = createLossRates(grid);
    rates.hazard.fill(1);
    stepMaterial(c, copy, book, rates, createDelinquencyFlows(c.loans.length), s.meta.monthIndex, null);
    // With every loan certain to fall behind by a draw, neither moves: the piece because nothing is drawn, the bank's own record because it is not stepped at all.
    expect(book.loans.map((l) => [l.id, l.stage, l.balance, l.health])).toEqual([[piece(s).id, LATE.days60, piece(s).balance, piece(s).health], [999, PAYING, 1, own.health]]);
    expect(Array.from(copy.late)).toEqual(Array.from(need(grid.late)));
  });

  it('leaves a book with no led credit exactly as it was stepped before', () => {
    // The same book twice: once with a record that is not a led piece, once with no record. Without draws both are stepped as one pool.
    const a = clone(s), b = clone(s);
    const record = piece(a);
    delete record.agent;
    a.bank.loans.material.loans = [record];
    b.bank.loans.material.loans = [];
    chargeOffLoans(c, a.bank.loans, a.bank.ledger, a.meta.monthIndex);
    chargeOffLoans(c, b.bank.loans, b.bank.ledger, b.meta.monthIndex);
    expect(Array.from(a.bank.loans.grid.balance)).toEqual(Array.from(b.bank.loans.grid.balance));
    expect(Array.from(need(a.bank.loans.grid.late))).toEqual(Array.from(need(b.bank.loans.grid.late)));
    // The record is left as it was: such a month never drew a loan that is not a led piece.
    expect(a.bank.loans.material.loans.map((l) => [l.stage, l.balance])).toEqual([[LATE.days60, piece(s).balance]]);
  });
});
