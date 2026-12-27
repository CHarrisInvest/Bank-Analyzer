import { bankConfig, homeUi, type ControlMode } from '@denovo/config';
import { createEngine, credit, debit, money, post, type Engine, type GameState } from '@denovo/sim';
import { formatMoney, formatMoneyFull } from '@denovo/ui';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { briefing } from '../src/engine/corporate';
import { answerKey, companyLines, minuteText, modeRows, waitingOf } from '../src/home-words';
import { rowsOf as listOf } from '../src/screens/businesses/ActiveBusinesses';
import { WaitsForYou, YourBusinesses } from '../src/screens/Home';
import { BUSINESS_GAMES, marketAssets, type BusinessGame } from './business-games';
import { booked, copyOf, firstTable, gamesOf, go, monthText, nowOf, words } from './figure-table';
import { closingGame } from './closing-game';

/**
 * Home and Delegation: what each business earned, what falls due and when, what one that closes owes, and who decides, each beside the
 * books, the contracts and Reports (Stage 35, G2; the full review's finding on figures no test held). The words are tested where
 * they are written: here the figures, the dates and the modes.
 */
let play: Awaited<ReturnType<typeof gamesOf>>;
beforeAll(async () => { play = await gamesOf(); });

describe('what each business earned', () => {
  it.each<BusinessGame>(['desks', 'served', 'insured', 'suspended', 'ended', 'fiduciary'])('is on Home what Reports has of its line, over the last month and the last twelve: %s', (name) => {
    const { engine, game: s } = play(name);
    let tied = 0;
    for (let k = 0; k < 2; k++) {
      const result = (span: 'month' | 'trailing') => {
        const view = engine.performance(s, { cut: 'line', span, books: 'company' });
        if (view.why !== null) throw new Error('no results');
        // Reports' lines add up to the net income of the company's own books: what is set beside Home is held by the ledger.
        const months = span === 'month' ? 1 : 12, to = s.meta.monthIndex - 1;
        expect(view.rows.reduce((sum, row) => sum + row.figures.net, 0)).toBe(engine.statements(s, { scope: 'company', span, to, shareDate: to }).income.totals.netIncome);
        expect(view.to - view.from + 1).toBeLessThanOrEqual(months);
        // And each line that is a company of its own by itself: what it brought in is what its own books have earned, what it cost at the least what they have
        // spent, and what is left is that less its part of the common costs and of the tax.
        for (const { line, figures: f } of view.rows) {
          const mine = s.businesses.cases.filter((one) => one.terms.line === line), child = mine.length === 1 ? s.entityBooks?.children.find((one) => one.scope === mine[0]?.id) : undefined;
          if (!child) continue;
          const own = child.ledger.periods.slice(-Math.min(months, view.to - view.from + 1)), of = (...codes: string[]) => own.reduce((sum, period) => sum + booked(engine, period.activity, ...codes), 0);
          expect([line, f.interestIncome - f.interestExpense + f.fees + f.gains + 0]).toEqual([line, 0 - of('4', '5', '7')]);
          expect(f.direct).toBeGreaterThanOrEqual(of('8'));
          expect(f.net).toBe(f.revenue - f.provision - f.direct - f.allocated - f.overhead - f.tax);
          tied++;
        }
        return new Map(view.rows.map((row) => [String((row as { line?: string }).line ?? row.key), row.figures.net / 100]));
      };
      const [month, year] = [result('month'), result('trailing')], view = engine.businesses(s), rows = firstTable(<YourBusinesses view={view} results={engine.lineResults(s)} now={nowOf(s)} />), alive = view.cases.filter((one) => !one.standing.finished);
      expect(rows).toHaveLength(alive.length);
      let told = 0;
      alive.forEach((one, i) => {
        const cells = need(rows[i]), [a, b] = [month.get(one.terms.line), year.get(one.terms.line)];
        if (a === undefined || one.standing.host !== null || !one.standing.opened) return;
        expect([one.terms.line, cells[2], cells[3]]).toEqual([one.terms.line, formatMoney(a), formatMoney(Number(b))]);
        told++;
      });
      expect(told).toBeGreaterThan(0);
      go(engine, s);
    }
    // The businesses of two of the games are desks of the bank's own, with no books apart.
    expect(tied > 0).toBe(name !== 'fiduciary' && name !== 'ended');
  }, 30_000);
});

describe('the list of businesses', () => {
  it.each<BusinessGame>(['desks', 'served', 'collateral'])('has of each its last month, the change from the month before, its last twelve and the path of them, in dollars: %s', (name) => {
    const { engine, game: s } = play(name), nets: ReadonlyMap<string, number>[] = [];
    let moved = 0;
    for (let k = 0; k < 4; k++) {
      const view = engine.performance(s, { cut: 'line', span: 'month', books: 'company' }), year = engine.performance(s, { cut: 'line', span: 'trailing', books: 'company' });
      if (view.why !== null || year.why !== null) throw new Error('no results');
      const of = (rows: typeof view.rows) => new Map(rows.map((row) => [String((row as { line?: string }).line ?? row.key), row.figures.net / 100]));
      nets.push(of(view.rows));
      const businesses = engine.businesses(s), alive = businesses.cases.filter((one) => !one.standing.finished), list = listOf(businesses, engine.deskTerms(s), engine.lineResults(s), nowOf(s));
      expect(list).toHaveLength(alive.length);
      alive.forEach((one, i) => {
        const [last, before] = [nets.at(-1)?.get(one.terms.line), nets.at(-2)?.get(one.terms.line)], row = need(list[i]);
        if (last === undefined || one.standing.host !== null || !one.standing.opened) return;
        expect([row.month, row.year, row.path.at(-1)]).toEqual([last, of(year.rows).get(one.terms.line), last]);
        if (before === undefined) return;
        expect([row.trend, row.path.at(-2)]).toEqual([last - before, before]);
        if (Math.abs(last - before) > 1) moved++;
      });
      go(engine, s);
    }
    expect(moved).toBeGreaterThan(0);
  }, 30_000);
});

describe('the sums of the company’s own dealings', () => {
  it('are told in dollars and cents: what a rating cost, and what the Federal Reserve asks for the bank', () => {
    const { engine, game: s } = play('atWork'), told = () => companyLines(briefing(s) as never, nowOf(s)).map((line) => line.says);
    expect(engine.submitDecisions(s, { rating: { action: 'request', entity: 1, authorized: true } }).ok).toBe(true);
    const fees = () => s.ratings.bank.events.filter((one) => one.action === 'fee');
    for (let k = 0; fees().length === 0; k++) { if (k > 13) throw new Error('no rating was paid for'); go(engine, s); }
    const paid = need(fees()[0]);
    expect(paid.cents).toBeGreaterThan(0);
    expect(told().filter((says) => says.includes(formatMoneyFull(paid.cents / 100)))).toHaveLength(1);
    // The review's own record of what it asks, in cents.
    // A rating of the holding company's is told as its own.
    const { engine: other, game: h } = play('group');
    expect(other.submitDecisions(h, { rating: { action: 'request', entity: 2, authorized: true } }).ok).toBe(true);
    for (let k = 0; !h.ratings.parent.events.some((one) => one.action === 'fee'); k++) { if (k > 13) throw new Error('no rating was paid for'); go(other, h); }
    expect(companyLines(briefing(h) as never, nowOf(h)).map((line) => line.says).filter((says) => says.includes('holding company paid'))).toHaveLength(1);
    const { game: g } = play('group'), review = need(need(g.organization.parent).review);
    (review as { request: unknown }).request = { bank: 1, opened: g.meta.monthIndex - 1, due: g.meta.monthIndex + 2, need: 123_456_789, response: null, amount: 0, decides: null, status: 'requested' };
    expect(companyLines(briefing(g) as never, nowOf(g)).map((line) => line.says).find((says) => says.includes(monthText(g.meta.monthIndex + 2)))).toContain('$1,234,567.89');
  }, 30_000);
});

it('dividends, shares and debt signed for are told with their own sum and month', async () => {
  const { setup } = await import('../../../packages/sim/bin/servicing'), engine = createEngine(bankConfig, { checkInvariants: true }), s = engine.newGame(setup), { chart, roles } = engine.catalog, dollars = money.fromDollars, told = () => companyLines(briefing(s) as never, nowOf(s)).map((line) => line.says);
  engine.submitDecisions(s, { modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 });
  post(chart, s.bank.ledger, { period: 0, phase: 'accrual', source: 'fixture.revenue', lines: [debit(roles.cash, dollars(10e6)), credit(roles.serviceCharges, dollars(10e6))] });
  go(engine, s, 3);
  const settle = s.meta.monthIndex + 2;
  expect(engine.submitDecisions(s, { dividend: { action: 'special', entity: 1, authorized: true, amount: 10_000_123, declare: s.meta.monthIndex, lag: 0, seekExcess: false } }).ok).toBe(true);
  expect(engine.submitDecisions(s, { common: { action: 'placement', authorized: true, issuer: 1, shares: 50_000, price: need(engine.common(s).prices.find((one) => one.action === 'placement')?.quote).price, minimum: 1, settle } }).ok).toBe(true);
  expect(told().filter((says) => says.includes('order of shares'))).toEqual([expect.stringContaining(monthText(settle))]);
  go(engine, s);
  const lines = told().filter((says) => says.includes('a dividend of'));
  expect(lines.length).toBeGreaterThan(0);
  for (const says of lines) expect(says).toMatch(new RegExp(`^${monthText(s.meta.monthIndex - 1)}: a dividend of \\$100,001\\.23 by the bank `));
  // One of shares and one of debt do not go together: the debt is signed once the shares are sold.
  while (s.common.orders.some((one) => one.status === 'pending')) go(engine, s);
  expect(engine.submitDecisions(s, { instrument: { action: 'issue', entity: 1, authorized: true, kind: 'sub', rate: 'hybrid', months: 120, amount: 765_000_000, callable: false, minimum: 100 } }).ok).toBe(true);
  expect(told().filter((says) => says.includes('order of debt'))).toEqual([expect.stringContaining('$7,650,000')]);
}, 30_000);

describe('the dates on Home', () => {
  /** Every date of a contract, wherever its terms keep it. */
  const ends = (terms: unknown): number[] => (terms && typeof terms === 'object' ? Object.entries(terms).flatMap(([key, value]) => (typeof value === 'number' ? (/^(expires|appointmentEnd)$/.test(key) ? [value] : []) : ends(value))) : []);
  /** Of each business by its own record: a proposal's answers, an approval's end and opening, the first end of what it works under. */
  const due = (s: GameState): (readonly [number, number])[] => s.businesses.cases.flatMap((b): (readonly [number, number])[] => {
    const now = s.meta.monthIndex, first = Math.min(...ends(b.terms));
    if (b.status === 'queued') return [[b.id, now]];
    if (b.status === 'review') return b.reviews.filter((one) => one.granted === null).map((one) => [b.id, one.due] as const);
    if (b.status === 'building') { const opens = need(b.earliest); return [...(b.consent + bankConfig.governance.expires <= opens ? [[b.id, opens] as const] : []), [b.id, opens]]; }
    return (b.status === 'effective' || b.status === 'suspended') && Number.isFinite(first) && first > now ? [[b.id, first]] : [];
  });
  const sorted = (xs: readonly (readonly [number, number])[]) => xs.toSorted((a, b) => a[1] - b[1] || a[0] - b[0]);
  it.each<BusinessGame>(['atWork', 'proposing', 'group', 'desks', 'partnered', 'providerDown', 'processing', 'ended', 'answering', 'suspended', 'windingDown', 'owing', 'refused', 'payments', 'licensed', 'collateral', 'served', 'insured'])('are each month something ends, opens or is answered in, by the business’s own record: %s', (name) => {
    const { engine, game: s } = play(name);
    for (let k = 0; k < 2; k++) {
      const { dates } = waitingOf(engine.businesses(s)), want = due(s);
      expect(dates.map((one) => [one.id, one.month])).toEqual(sorted(want));
      const text = words(<WaitsForYou view={engine.businesses(s)} now={nowOf(s)} />);
      for (const one of dates.slice(0, 5)) expect(text).toContain(`${monthText(one.month)}. ${one.name}: `);
      go(engine, s);
    }
  }, 30_000);
  it('have a renewal no more once an order for the same business is signed, whichever it is', async () => {
    const { engine, game: s } = BUSINESS_GAMES.expired(await marketAssets(), true), { id } = need(s.businesses.cases.at(-1)), renewals = (x: GameState) => waitingOf(engine.businesses(x)).dates.filter((one) => one.what === homeUi.waits.renewal).map((one) => [one.id, one.month]);
    expect(renewals(s)).toEqual([[id, s.meta.monthIndex]]);
    for (const action of ['renew', 'cancel'] as const) {
      const game = copyOf(engine, s);
      expect(engine.submitDecisions(game, { business: { id, month: s.meta.monthIndex, action } })).toMatchObject({ ok: true });
      expect([action, renewals(game)]).toEqual([action, []]);
    }
  });
});

describe('what a closing company owes', () => {
  it('is on Home what its books have as unpaid, and one thing from month to month whatever the sum', async () => {
    const { engine, game: s, id } = closingGame(await marketAssets(true), 'short'), keys = new Set<string>(), sums = new Set<number>();
    for (let k = 0; k < 4; k++) {
      const owed = 0 - booked(engine, need(s.entityBooks?.children.find((one) => one.scope === id)).ledger.balances, bankConfig.coa.roles.accruedExpenses), mine = waitingOf(engine.businesses(s)).answers.filter((one) => one.id === id && one.closing);
      if (owed > 0) { expect(mine).toHaveLength(1); expect(need(mine[0]).what).toContain(formatMoneyFull(owed / 100, { cents: false })); sums.add(owed); }
      for (const one of mine) keys.add(answerKey(one));
      go(engine, s);
    }
    expect([keys.size, sums.size > 0]).toEqual([1, true]);
  }, 30_000);
});

describe('the board’s minutes', () => {
  it('tell a proposal that was withdrawn as that, and never as one it agreed to that stands', () => {
    const { engine, game: s } = play('atWork'), file = (filings: object) => expect(engine.submitDecisions(s, { filings } as never)).toMatchObject({ ok: true });
    file({ bhc: true });
    file({ bhc: false });
    const mine = s.governance.minutes.filter((one) => one.month === s.meta.monthIndex && one.withdrawn), [vote] = mine;
    expect(need(vote).accepted).toBe(true);
    const { proposal: { kind }, decision, reason, accepted } = need(vote), of = (withdrawn: boolean) => minuteText({ kind, decision, reason, accepted, withdrawn }).slice(1);
    expect(of(true)).not.toBe(of(false));
    go(engine, s);
    const told = companyLines(briefing(s) as never, nowOf(s)).map((line) => line.says);
    expect([told.some((says) => says.includes(of(true))), told.some((says) => says.includes(of(false)))]).toEqual([true, false]);
  });
});

describe('who decides', () => {
  /** The mode each desk keeps in its own books, by the business's number. */
  const kept = (s: GameState) => { const found = new Map<number, ControlMode>(); const visit = (x: unknown, depth: number) => { if (depth > 4 || !x || typeof x !== 'object' || ArrayBuffer.isView(x)) return; const one = x as { id?: number; policy?: { mode?: ControlMode } }; if (typeof one.id === 'number' && one.policy?.mode) found.set(one.id, one.policy.mode); else for (const value of Object.values(x)) visit(value, depth + 1); }; visit(s.entityBooks, 0); return found; };
  const rowsOf = (engine: Engine, s: GameState) => modeRows(engine.businesses(s), engine.deskTerms(s), {}, s.settings.modes, s.settings.modes.staffing);
  it.each<BusinessGame>(['desks', 'insured', 'partnered', 'collateral', 'lenders', 'suspended', 'windingDown', 'served'])('is on Delegation the mode each desk keeps in its own books, before and after it is changed: %s', (name) => {
    const { engine, game: s } = play(name);
    const check = () => {
      const books = kept(s), rows = rowsOf(engine, s);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) { if (row.area !== null) expect(row).toMatchObject({ saved: null, why: expect.stringContaining(({ manual: 'Manual', policy: 'Policy', delegated: 'Delegated' })[s.settings.modes[row.area]]) as string }); else if (row.saved !== null) expect([row.name, row.saved]).toEqual([row.name, books.get(row.id)]); }
      return rows.filter((row) => row.saved !== null);
    };
    const [first] = check().filter((row) => row.why === null);
    if (!first) return;
    const to = first.saved === 'policy' ? 'manual' : 'policy', { patch } = engine.changeTerms(s, [first.id], { mode: to });
    expect(engine.submitDecisions(s, need(patch))).toMatchObject({ ok: true });
    go(engine, s);
    check();
    expect(kept(s).get(first.id)).toBe(to);
  }, 30_000);
});
