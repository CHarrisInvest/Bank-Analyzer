import { companyKey, poolsUi, poolsUiFrom, bankConfig, type AbsOrder, type BankConfig, type LeaseOrder } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { engine as leasing, openLease, play as playLease, sign as signLease } from '../bin/equipment';
import { issue, openDesk, ticket } from '../bin/securitization';
import { engine as trusts, play, sign } from '../bin/servicing';
import type { DecisionPatch, Engine, GameState, LeasesView, PoolsView } from '../src/index';

/** What the screens of equipment leasing and of securitization read (Stage 35, E6). */
const need = <T>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const leasesOf = (s: GameState) => need(leasing.familyView(s, 1)) as LeasesView, poolsOf = (s: GameState) => need(trusts.familyView(s, 1)) as PoolsView;
const why = (engine: Engine, s: GameState, patch: DecisionPatch) => { const { ok, issues } = engine.submitDecisions({ ...s }, patch); return ok ? null : need(need(issues[0]).reason); };
const lease = (s: GameState, order: Omit<LeaseOrder, 'month' | 'id'>) => why(leasing, s, { lease: { id: 1, month: s.meta.monthIndex, ...order } });
const pool = (s: GameState, order: Omit<AbsOrder, 'month' | 'id'>) => why(trusts, s, { securitization: { id: 1, month: s.meta.monthIndex, ...order } });
const book = (engine: Engine, s: GameState, line: string) => need(engine.profitability(s, { span: 'month' }).health.find((row) => row.name === line));
const copy = (engine: Engine, s: GameState) => engine.load(engine.save(s));

describe('the leases', () => {
  const s = openLease();
  playLease(s, 20);
  it('are told by the desk’s own record, and move nothing', () => {
    const hash = leasing.hash(s), view = leasesOf(s), d = need(s.entityBooks?.leases?.[0]), h = need(d.history.at(-1)), m = need(view.months.at(-1)), row = book(leasing, s, 'equipment');
    expect(leasing.hash(s)).toBe(hash);
    expect(view).toMatchObject({ winding: false, policy: d.policy, room: h.capacity, reason: '', behind: h.late, termsClosed: null });
    expect(view.ends.reduce((n, end) => n + end.invested, 0) + h.returned).toBe(h.stock);
    expect(view.ends.reduce((n, end) => n + end.residual, 0)).toBe(h.residual);
    expect(m.signed).toBeGreaterThan(0);
    // What the page has as income and as costs is what the accounts have of the line.
    expect(m.interest).toBe(row.interestIncome);
    expect(Math.abs(row.direct - (m.commission + m.people + m.running))).toBeLessThanOrEqual(2);
    expect(m.provision).toBe(row.provision);
  });
  it('are refused each order with its reason, and handed over once the desk closes', () => {
    const over = { successor: { name: companyKey('Lease servicer 1'), approved: true as const, acceptsArrears: true } }, policy = { utilization: 0.5, review: true, modify: false };
    expect(lease(s, over)).toBe(leasesOf(s).handoverClosed);
    expect(leasesOf(s).handoverClosed).toMatch(/Close it first\.$/);
    expect(lease(s, { policy })).toBeNull();
    const x = copy(leasing, s);
    signLease(x, { lease: { id: 1, month: x.meta.monthIndex, policy } });
    expect(leasesOf(x)).toMatchObject({ policy, termsClosed: 'An order of its own is signed this month already. Withdraw that one to give another.' });
    signLease(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); playLease(s);
    expect(leasesOf(s)).toMatchObject({ winding: true, handoverClosed: null });
    expect(lease(s, { policy })).toBe(leasesOf(s).termsClosed);
    expect(lease(s, { successor: { ...over.successor, acceptsArrears: false } })).toBe('Some leases are behind. The other company has to take those too.');
    signLease(s, { lease: { id: 1, month: s.meta.monthIndex, ...over } }); playLease(s);
    expect(leasesOf(s)).toMatchObject({ successor: over.successor.name, handoverClosed: 'Its leases are served by another company already.' });
    for (let month = 0; !need(leasing.businesses(s).cases[0]).standing.finished; month++) { if (month > 60) throw new Error('it never closed'); playLease(s); }
  });
});

describe('the issues of loans', () => {
  const s = openDesk();
  it('are drawn from lots told with why the rest cannot go in', () => {
    const view = poolsOf(s), auto = need(view.stock.find((one) => one.product === 'auto_direct'));
    expect(view).toMatchObject({ issueClosed: null, trustee: 'trustee', expires: 180, deals: [] });
    for (const lot of auto.lots) expect(lot.eligible === 0).toBe(lot.excluded !== '');
    // The most of a lot goes in, and no cent more.
    const lot = need(auto.lots.find((one) => one.eligible > 0 && one.tier === 0)), order = ticket(s), of = (amount: number) => ({ issue: { ...order, picks: [{ tier: lot.tier, vintage: lot.made, amount }] } });
    expect(pool(s, of(lot.eligible))).toBeNull();
    expect(pool(s, of(lot.eligible + 1))).toMatch(/^The bank does not hold these loans free to be sold/);
    expect(pool(s, { issue: { ...order, trustee: 'other' } })).toBe('The issue has to name the trustee of its agreement.');
    expect(pool(s, { issue: { ...ticket(s, 'res_1st_fixed30'), servicing: 'retained' } })).toMatch(/mortgage servicing business/);
  });
  it.each(['sale', 'funding'] as const)('are told note by note, and add up to the accounts: %s', (way) => {
    const x = copy(trusts, s), closed = issue(x, way === 'sale' ? ticket(x) : { ...ticket(x), isolated: false, fundInstead: true }), z = need(closed.placed).result, first = need(poolsOf(x).months.at(-1)), sold = book(trusts, x, 'securitization');
    expect(first).toMatchObject({ sold: need(closed.placed).tape.t.amount, raised: z.proceeds, gain: z.gain, issue: z.cost, failed: 0 });
    expect(Math.abs(sold.pretax + sold.allocated + sold.overhead - sold.ftp - (first.gain + first.borrowed - first.issue - first.people - first.running))).toBeLessThanOrEqual(2);
    expect(need(poolsOf(x).deals[0])).toMatchObject({ sold: way === 'sale', paid: null, grade: 'AAA' });
    play(x);
    const view = poolsOf(x), deal = need(view.deals[0]), m = need(view.months.at(-1)), { flow } = need(need(x.entityBooks?.trusts?.[0]?.history.at(-1)).receipts[0]);
    expect(deal.notes.map((n) => [n.interest, n.principal, n.loss])).toEqual(flow.out.map((n) => [n.interest, n.principal, n.loss]));
    // What the loans paid is what the notes and the collector got.
    const paid = need(deal.paid), down = deal.notes.reduce((n, note) => n + note.interest + note.principal, 0);
    expect(paid.interest + paid.due + paid.early + paid.recovered).toBe(down + paid.fee);
    expect(deal.notes.reduce((n, note) => n + note.face, 0)).toBe(deal.left);
    const row = book(trusts, x, 'securitization');
    expect(Math.abs(row.pretax + row.allocated + row.overhead - row.ftp - (m.kept + m.marks + m.fees + m.borrowed - m.people - m.running - m.handling))).toBeLessThanOrEqual(2);
    expect(m.borrowed === 0).toBe(way === 'sale');
  });
  it('fail for a reason the month ahead tells before they are signed, at the cost it tells', () => {
    const x = copy(trusts, s), bad = { ...ticket(x), limit: 0.01 }, order = { securitization: { id: 1, month: x.meta.monthIndex, issue: bad } }, ahead = need(trusts.monthAhead(x, 1, order).month?.securitization);
    expect(ahead).toMatchObject({ reason: 'Investor declined' });
    expect(ahead.failed).toBe(bankConfig.securitization.legal + bankConfig.securitization.rating);
    const done = issue(x, bad);
    expect([done.reason, done.failed]).toEqual([ahead.reason, ahead.failed]);
    expect(need(poolsOf(x).months.at(-1)).failed).toBe(ahead.failed);
  });
  it('are handed to another company to collect once the desk closes, and pay to the last', () => {
    const x = copy(trusts, s), over = { successor: { name: companyKey('Loan servicer 1'), verified: true as const, acceptsArrears: true } };
    issue(x, ticket(x));
    expect(pool(x, over)).toBe(poolsOf(x).handoverClosed);
    sign(x, { business: { id: 1, month: x.meta.monthIndex, action: 'runoff' } }); play(x);
    expect(poolsOf(x)).toMatchObject({ winding: true, handoverClosed: null, termsClosed: 'It is winding down, and sells nothing more.' });
    sign(x, { securitization: { id: 1, month: x.meta.monthIndex, ...over } }); play(x);
    expect(poolsOf(x)).toMatchObject({ successor: over.successor.name, handoverClosed: 'Another company collects its loans already.' });
    expect(need(poolsOf(x).deals[0]).collects).toBe(false);
    for (let month = 0; !need(trusts.businesses(x).cases[0]).standing.finished; month++) { if (month > 70) throw new Error('it never closed'); play(x); }
  });
});

describe('their words', () => {
  it('follow the figures of the config', () => {
    const { equipment, securitization } = bankConfig, changed: BankConfig = { ...bankConfig, equipment: { ...equipment, cure: 0.3 }, securitization: { ...securitization, maxRetention: 0.6, weakShare: 0.3 } }, [was, now] = [JSON.stringify(poolsUi), JSON.stringify(poolsUiFrom(changed))];
    for (const [before, after] of [['About 25% of those behind', 'About 30% of those behind'], ['With 50% or more it still', 'With 60% or more it still'], ['no more than 35% of the issue', 'no more than 30% of the issue']] as const) { expect(was).toContain(before); expect(now).toContain(after); expect(now).not.toContain(before); }
    expect(was).not.toMatch(/\{[a-z]+:|·|→|\bcents\b/);
  });
});
