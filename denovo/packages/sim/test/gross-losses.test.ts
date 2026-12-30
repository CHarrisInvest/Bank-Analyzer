/** Gross charge-offs and recoveries on the key figures (20 §2): whatever kind of loan they came of, and tied to the net and to the journal. */
import { describe, expect, it } from 'vitest';
import { engine as leasing, openLease, play, sign } from '../bin/equipment';
import { leafOf, type createEngine, type GameState } from '../src/index';
import { lossFailures, playerFigures } from '../src/game/reporting';
import { open } from './loan-live-fixture';
import { need } from './syndication-fixture';

type Engine = ReturnType<typeof createEngine>;
/** The bank makes no loans of its own but these: what it loses and gets back is theirs. */
const only = (e: Engine, keep?: string) => ({ loanOffered: Object.fromEntries(e.catalog.loans.filter((p) => p.id !== keep).map((p) => [p.id, false])), modes: { loanPricing: 'manual' } }) as const;
const losses = (e: Engine, s: GameState) => need(playerFigures(e.catalog, s, e.creditQuality(s)).detail?.losses);
/** What was charged to the allowance and what came back to it over the last twelve months, by the journal: all but the provisions. */
function journal(e: Engine, s: GameState) {
  const reserve = leafOf(e.catalog.chart, e.catalog.roles.allowance), from = s.meta.monthIndex - 12;
  const moved = s.bank.ledger.journal.filter((x) => x.period >= from && !/rovision$/.test(x.source)).flatMap((x) => x.lines).filter((x) => x.account === reserve).map((x) => x.amount);
  return { chargedOff: moved.reduce((n, x) => n + Math.max(0, x), 0) / 100, recovered: moved.reduce((n, x) => n + Math.max(0, -x), 0) / 100 };
}
/** The month just closed, alone. */
const month = (e: Engine, s: GameState) => losses(e, { ...s, summaries: s.summaries.slice(-1) });

describe('gross losses', () => {
  it('count what comes back on leases, the last of it in a month with no loss', () => {
    const s = openLease(undefined, only(leasing, 'equipment_lease'));
    play(s, 10);
    sign(s, { business: { month: s.meta.monthIndex, id: 1, action: 'runoff' } });
    let alone = 0;
    for (let i = 0; i < 42; i++) {
      play(s);
      const h = need(s.entityBooks?.leases?.[0]?.history.at(-1)), now = month(leasing, s);
      expect(now, `month ${h.month}`).toEqual({ chargedOff: h.chargeOff / 100, recovered: h.recovered / 100, net: (h.chargeOff - h.recovered) / 100 });
      expect(losses(leasing, s)).toMatchObject(journal(leasing, s));
      if (h.recovered && !h.chargeOff) alone++;
    }
    expect(alone).toBeGreaterThan(0);
  });

  it('count what comes back on a loan bought of another bank, months after it is paid off', () => {
    const x = open({ seed: 'TRADES-1' }), { s, engine } = x;
    x.submit(only(engine));
    for (let m = 0; m < 14 && !x.bought().length; m++) { x.sign(0.5); x.go(); }
    x.submit({ participationOrders: [] });
    while (need(x.bought()[0]).loan.balance > 1e9) x.go();
    // Another bank's loan is written down net of what comes back. Here $1,000 of the bank's part comes in over the months after.
    const right = need(x.bought()[0]);
    Object.assign(right.loan, { claims: [{ month: s.meta.monthIndex - 1, event: 0, parts: right.loan.shares.map(() => ({ face: 100_000 })), collected: 0 }] });
    let got = 0, alone = 0;
    while (x.bought().length) {
      x.go();
      const now = month(engine, s), posted = s.bank.ledger.journal.filter((e) => e.period === s.meta.monthIndex - 1 && e.source === 'loans.matchedService').flatMap((e) => e.lines);
      const back = posted.reduce((n, l) => n - (l.dims?.kind === 'recovered' ? l.amount : 0), 0);
      expect(now.recovered).toBe(back / 100);
      expect(now.chargedOff - now.recovered).toBeCloseTo(now.net, 9);
      expect(losses(engine, s)).toMatchObject(journal(engine, s));
      got += back;
      if (back && !now.chargedOff) { alone++; expect(now).toEqual({ chargedOff: 0, recovered: back / 100, net: -back / 100 }); }
    }
    expect(got).toBe(100_000);
    expect(alone).toBeGreaterThan(12);
    const again = engine.load(engine.save(s));
    expect(losses(engine, again)).toEqual(losses(engine, s));
  });

  it('are told by the credit records and stopped by the engine’s checks where they do not tie to the net', () => {
    const s = openLease();
    play(s, 9);
    const last = need(s.summaries.at(-1)), off = { ...s, summaries: [{ ...last, netChargeOffs: last.netChargeOffs + 1 }] };
    expect([lossFailures(s).length, lossFailures(off).length]).toEqual([0, 1]);
    expect(month(leasing, off)).toEqual(month(leasing, s));
  });
});
