import { bankConfig, homeUi, type ControlMode } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { formatMoney, formatMoneyFull } from '@denovo/ui';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { briefing } from '../src/engine/corporate';
import { answerKey, companyLines, minuteText, modeRows, waitingOf } from '../src/home-words';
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
    for (let k = 0; k < 2; k++) {
      const result = (span: 'month' | 'trailing') => {
        const view = engine.performance(s, { cut: 'line', span, books: 'company' });
        if (view.why !== null) throw new Error('no results');
        // Reports' lines add up to the net income of the company's own books: what is set beside Home is held by the ledger.
        const months = span === 'month' ? 1 : 12, to = s.meta.monthIndex - 1;
        expect(view.rows.reduce((sum, row) => sum + row.figures.net, 0)).toBe(engine.statements(s, { scope: 'company', span, to, shareDate: to }).income.totals.netIncome);
        expect(view.to - view.from + 1).toBeLessThanOrEqual(months);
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
  }, 30_000);
});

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
