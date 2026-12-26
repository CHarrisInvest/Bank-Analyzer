import { bankConfig, companyKey, filesUi, filesUiFrom, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import * as abl from '../bin/abl';
import * as ndfi from '../bin/ndfi';
import * as warehouse from '../bin/warehouse';
import type { DecisionPatch, FileAct, FilesView, GameState } from '../src/index';

/** What the screens of the three desks that lend against collateral read (Stage 35, E5). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const DESKS = { ndfi, abl, warehouse } as const;
type Pool = keyof typeof DESKS;
const POOLS: readonly Pool[] = ['ndfi', 'abl', 'warehouse'];
const viewOf = (pool: Pool, s: GameState) => need(DESKS[pool].engine.familyView(s, 1)) as FilesView;
const last = (s: GameState) => need(s.entityBooks?.services?.desks[0]?.history.at(-1));
const patchOf = (pool: Pool, s: GameState, notices: readonly object[], more: object = {}): DecisionPatch => ({ service: { month: s.meta.monthIndex, lines: [{ id: 1, policy: viewOf(pool, s).policy, [pool]: { notices, ...more } }] } }) as DecisionPatch;
const why = (pool: Pool, s: GameState, patch: DecisionPatch) => { const { ok, issues } = DESKS[pool].engine.submitDecisions({ ...s }, patch); return ok ? null : need(need(issues[0]).reason); };
const act = (view: FilesView, kind: FileAct) => view.files.flatMap((f) => f.acts.filter((one) => one.act === kind).map((one) => ({ ...one, id: f.id })));
const order = (pool: Pool, s: GameState, notices: readonly object[], more: object = {}) => { DESKS[pool].sign(s, patchOf(pool, s, notices, more)); DESKS[pool].play(s); };
const at = (pool: Pool, months: number) => { const s = DESKS[pool].opening(); DESKS[pool].play(s, months); return s; };

describe.each(POOLS)('the lines of a desk that lends against collateral: %s', (pool) => {
  const s = at(pool, pool === 'abl' ? 18 : 8), { engine, line } = DESKS[pool];
  it('are told by its own record, and move nothing', () => {
    const hash = engine.hash(s), view = viewOf(pool, s), h = last(s), x = need(h[pool]), m = need(view.months.at(-1)), sum = (f: (row: FilesView['files'][number]) => number) => view.files.reduce((n, row) => n + f(row), 0);
    expect(engine.hash(s)).toBe(hash);
    expect(view.files).toHaveLength(x.stock);
    expect(view.files.length).toBeGreaterThan(1);
    expect(view).toMatchObject({ pool, winding: false, closed: null, successor: null, promised: x.commitment, single: x.input.single });
    expect([sum((f) => f.drawn), sum((f) => f.waiting), sum((f) => f.carried), sum((f) => f.short)]).toEqual([x.balance, x.pending, x.base, x.deficiency]);
    expect(m).toMatchObject({ customers: h.stock, drawn: x.balance, interest: x.interest, earned: x.earned, provision: need(h.reserves).provision });
    // Every cost of the line in the accounts is in one of the page's lines, and none twice; and so is its income.
    const book = need(engine.profitability(s, { span: 'month' }).health.find((row) => row.name === line));
    expect(Math.abs(book.direct - (m.payroll + m.payout + m.running))).toBeLessThanOrEqual(2);
    expect(Math.abs(book.interestIncome - (m.interest + m.earned))).toBeLessThanOrEqual(2);
  });

  it('are refused each order with its reason, and handed over once it closes', () => {
    const [first] = viewOf(pool, s).files, { id, expires } = need(first), hand = { successor: { name: companyKey('Successor bank 1'), accepted: true, consent: true } };
    expect(expires).toBeGreaterThan(s.meta.monthIndex);
    expect(why(pool, s, patchOf(pool, s, [{ id, status: 'renew' }]))).toBe('A line can be renewed only in the month it ends.');
    expect(why(pool, s, patchOf(pool, s, [{ id: 9_999, status: 'renew' }]))).toBe('The business has no such borrower.');
    expect(why(pool, s, patchOf(pool, s, [{ id, status: 'discharge', verified: true, failedAt: 3 }]))).toMatch(/failed/);
    expect(why(pool, s, patchOf(pool, s, [], hand))).toBe(viewOf(pool, s).handoverClosed);
    const x = engine.load(engine.save(s));
    DESKS[pool].sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } });
    expect(viewOf(pool, x).closed).toMatch(/closed this month/);
    DESKS[pool].play(x);
    expect(viewOf(pool, x)).toMatchObject({ winding: true, handoverClosed: null });
    DESKS[pool].sign(x, patchOf(pool, x, [], hand));
    expect(why(pool, x, patchOf(pool, x, [], hand))).toBe(viewOf(pool, x).closed);
    DESKS[pool].play(x);
    expect(viewOf(pool, x)).toMatchObject({ successor: companyKey('Successor bank 1'), handoverClosed: 'Its service is handed over already.' });
  });

  it('take every order that is open, as it is made out', () => {
    const x = engine.load(engine.save(s)), seen = new Set<FileAct>();
    const failing = need(viewOf(pool, x).files.find((f) => f.drawn > 0)).id;
    order(pool, x, [{ id: failing, status: 'failed' }]);
    for (let month = 0; month < 40; month++) {
      const view = viewOf(pool, x);
      for (const kind of ['renew', 'repay', 'audit', 'call', 'sell', 'release'] as const) {
        const open = act(view, kind);
        if (open.length === 0) continue;
        seen.add(kind);
        expect(why(pool, x, patchOf(pool, x, open.map((one) => one.notice))), kind).toBeNull();
      }
      // Lines are renewed as they end, so that the desk stays at work.
      const renewals = act(view, 'renew');
      if (renewals.length > 0) order(pool, x, renewals.map((one) => one.notice));
      else DESKS[pool].play(x);
    }
    expect([...seen]).toEqual(expect.arrayContaining({ ndfi: ['renew', 'call', 'sell'], abl: ['audit', 'renew', 'sell', 'release'], warehouse: ['renew'] }[pool]));
  });
});

describe('a borrower that failed', () => {
  it.each(['ndfi', 'abl'] as const)('is sold for what such loans usually bring, once, and its line is then gone: %s', (pool) => {
    const s = at(pool, pool === 'abl' ? 18 : 8), { id, drawn } = need(viewOf(pool, s).files.find((f) => f.drawn > 0));
    order(pool, s, [{ id, status: 'failed' }]);
    const row = need(viewOf(pool, s).files.find((f) => f.id === id)), sale = need(row.acts.find((one) => one.act === 'sell'));
    expect(row).toMatchObject({ failed: s.meta.monthIndex - 1, claim: drawn });
    const lgd = need(DESKS[pool].engine.catalog.loans.find((p) => p.id === (pool === 'abl' ? 'abl' : 'ndfi_fund_finance'))).credit.lgd;
    expect(sale.sum).toBe(Math.round(drawn * (1 - lgd)));
    order(pool, s, row.acts.filter((one) => one.act === 'sell').map((one) => one.notice));
    const recovered = need(viewOf(pool, s).months.at(-1)).recovered;
    expect(recovered).toBeGreaterThan(0);
    expect(recovered).toBeLessThanOrEqual(need(sale.sum));
    const after = viewOf(pool, s).files.find((f) => f.id === id);
    if (after) {
      // A draw it had asked for stands until it is released.
      expect(after).toMatchObject({ claim: 0 });
      order(pool, s, need(after).acts.map((one) => one.notice));
      expect(viewOf(pool, s).files.find((f) => f.id === id)).toBeUndefined();
    }
  });
});

describe('a desk that closes with a failed borrower', () => {
  it.each(POOLS)('is done once what that borrower left is sold and its draw released, by the orders the page has: %s', (pool) => {
    const s = at(pool, pool === 'abl' ? 18 : 8), { engine } = DESKS[pool], finished = (x: GameState) => need(engine.businesses(x).cases[0]).standing.finished;
    order(pool, s, [{ id: need(viewOf(pool, s).files.find((f) => f.drawn > 0)).id, status: 'failed' }]);
    DESKS[pool].sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    DESKS[pool].play(s);
    const left = engine.load(engine.save(s));
    for (let month = 0; !finished(s); month++) {
      if (month > 50) throw new Error('it never closed');
      const settling = [...act(viewOf(pool, s), 'sell'), ...act(viewOf(pool, s), 'release')], once = settling.filter((one, i) => settling.findIndex((other) => other.id === one.id) === i);
      if (once.length > 0) order(pool, s, once.map((one) => one.notice)); else DESKS[pool].play(s);
    }
    // Without them it stands open for good, and the page still has the order; a mortgage company's home loans the game sells itself.
    DESKS[pool].play(left, 50);
    expect(finished(left)).toBe(pool === 'warehouse');
    if (pool !== 'warehouse') expect(act(viewOf(pool, left), 'sell').length + act(viewOf(pool, left), 'release').length).toBeGreaterThan(0);
  });
});

describe('a borrower that has drawn more than its collateral carries', () => {
  it('repays the shortfall when it is asked to', () => {
    const s = at('abl', 18), { id } = need(viewOf('abl', s).files.find((f) => f.drawn > 0));
    // Its bills turn out to be disputed: they carry nothing until that is put right.
    order('abl', s, [{ id, status: 'review', collateral: 'disputed' }]);
    const row = need(viewOf('abl', s).files.find((f) => f.id === id)), alone = abl.engine.load(abl.engine.save(s)), shortOf = (x: GameState) => need(viewOf('abl', x).files.find((f) => f.id === id)).short;
    expect(row).toMatchObject({ carried: 0, short: row.drawn });
    expect(row.short).toBeGreaterThan(0);
    order('abl', s, row.acts.filter((one) => one.act === 'repay').map((one) => one.notice)); abl.play(alone);
    expect(shortOf(alone)).toBe(row.short);
    expect(shortOf(s)).toBe(0);
  });
  it('is not asked again for what its investors were called on for', () => {
    const s = at('ndfi', 8);
    let short = 0;
    for (let month = 0; month < 40; month++) {
      const view = viewOf('ndfi', s), renewals = act(view, 'renew');
      for (const f of view.files) if (f.short > 0) { short++; expect(f.acts.some((one) => one.act === 'repay')).toBe(f.short > f.called); }
      if (renewals.length > 0) order('ndfi', s, renewals.map((one) => one.notice)); else ndfi.play(s);
    }
    expect(short).toBeGreaterThan(0);
  });
});

describe('their words', () => {
  it('follow the figures of the config', () => {
    const changed: BankConfig = { ...bankConfig, abl: { ...bankConfig.abl, usage: 0.5 }, ndfi: { ...bankConfig.ndfi, auditEvery: 9 }, warehouse: { ...bankConfig.warehouse, days: [15, 25], chargeAfter: 5 } }, [was, now] = [JSON.stringify(filesUi), JSON.stringify(filesUiFrom(changed))];
    for (const [before, after] of [['draws about 65% of its line', 'draws about 50% of its line'], ['looked at every six months', 'looked at every nine months'], ['after three months behind', 'after five months behind']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
    expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});
