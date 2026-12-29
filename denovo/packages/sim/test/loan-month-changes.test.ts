/** What the rest of the game does to the bank between the lock of a month's loan orders and their settlement: a holding company
 * settles, a business is funded, a desk that has taken over is suspended, a borrower leaves. The orders close as signed. Invented figures. */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { agent, open, parted } from './loan-live-fixture';
import { mandate, need, route as build } from './syndication-fixture';

const partner = { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } as const;
type Open = ReturnType<typeof open>;
/** Plays until the business may be funded. */
function effective(x: Open, id: number) {
  const { s } = x, status = () => need(s.businesses.cases.find(b => b.id === id)).status;
  while (status() !== 'effective') {
    expect(s.meta.monthIndex).toBeLessThan(45);
    if (status() === 'expired') x.submit({ business: { month: s.meta.monthIndex, id, action: 'renew' } });
    x.go();
  }
}
const commit = (x: Open, id: number, g: GameState) =>
  x.submit({ entityOrders: [{ id, action: 'commit', month: g.meta.monthIndex, amount: 500_000 }] }, g);
/** Plays on until the bank wins something it signs for in the same month as `also`, on a copy. */
function won(x: Open, also: (g: GameState) => void, months = 14) {
  for (let m = 0; m < months; m++, x.go()) {
    const g = x.engine.load(x.engine.save(x.s)), before = x.bought().length;
    if (!x.sign(0.3, 'none', g).length) continue;
    also(g);
    x.go(1, g);
    if (x.bought(g).length > before) {
      expect(x.engine.hash(x.engine.load(x.engine.save(g)))).toBe(x.engine.hash(g));
      return g;
    }
  }
  throw Error('Nothing won');
}

describe('under a holding company', () => {
  it('buys, on the ledger the month opened with', () => {
    const x = open();
    x.submit({ modes: { securities: 'manual' } });
    x.go(3);
    x.submit({ filings: { bhc: true } });
    while (!x.s.organization.parent) {
      expect(x.s.meta.monthIndex).toBeLessThan(20);
      x.go();
    }
    const { ledger } = x.s.bank;
    x.go();
    expect(x.s.bank.ledger).toBe(ledger);
    const g = won(x, () => undefined);
    expect(need(g.loanResults).rows.some(r => r.side === 'buy' && r.filled > 0)).toBe(true);
  });

  it('sells down a credit it leads', () => {
    const x = agent();
    x.selldown();
    x.submit({ loanActions: [], filings: { bhc: true } });
    while (!x.s.organization.parent) {
      expect(x.s.meta.monthIndex).toBeLessThan(45);
      x.go();
    }
    x.go(2);
    expect(x.led().some(r => r.loan.placements)).toBe(true);
  });
});

describe('in a month that funds or suspends a business', () => {
  it('buys as it funds its first desk', () => {
    const x = open();
    x.submit({ modes: { securities: 'manual' } });
    x.go();
    x.submit({ business: { month: 1, id: 1, action: 'launch', terms: { line: 'syndications', syndication: mandate, route: partner } } });
    effective(x, 1);
    const g = won(x, y => { commit(x, 1, y); });
    expect(g.entityBooks?.syndications).toHaveLength(1);
  });

  it('keeps the orders with the desk that locked them, whichever governs by the month’s end', () => {
    const x = agent({ route: build }), { s, engine } = x;
    x.submit({ business: { month: s.meta.monthIndex, id: 1, action: 'convert', counterparty: 'agentPartner', bankShare: 0.5, setupCents: 500_000 } });
    x.go();
    effective(x, 2);
    // The desk running off governs until the new one is funded, and is the one the orders were locked by.
    const g = won(x, y => { commit(x, 2, y); });
    expect(g.entityBooks?.syndications?.map(d => [d.id, !!d.history.at(-1)?.purchase?.outcomes])).toEqual([[1, true], [2, false]]);
    commit(x, 2, s);
    x.go();
    const h = won(x, y => {
      y.supervision.nextExam = y.meta.monthIndex + 6;
      y.supervision.reportDue = y.meta.monthIndex;
      y.supervision.lastExam = y.meta.monthIndex - 2;
      y.supervision.found.fill(5);
    });
    expect(h.businesses.cases.find(b => b.id === 2)?.status).toBe('suspended');
    expect(h.entityBooks?.syndications?.find(d => d.id === 2)?.history.at(-1)?.purchase?.outcomes).toBeDefined();
    engine.advanceMonth(h);
  });
});

/** Offers half of a loan and asks its borrower for collateral in the same month. All who are asked leave, or none does. */
function offered(leaves: number, desk: boolean) {
  const { material } = bankConfig, { actions } = material;
  const x = agent({ county: false, config: { ...bankConfig, material: { ...material, actions: { ...actions, secure: { ...actions.secure, leaves } } } } }), { s } = x;
  // Where the desk leads nothing, what is over the house's limit goes out in parts as a loan is made, and later parts are the desk's to sell.
  if (desk) x.submit({ syndications: { month: s.meta.monthIndex, id: 1, policy: { mode: 'manual', lead: false, hold: 0.5, fee: 0.005 } } });
  for (let m = 0; m < 12; m++, x.go()) {
    x.ask();
    const month = s.meta.monthIndex;
    for (const f of s.bank.loans.material.loans.filter(l => l.stage === -1 && !l.secured && !l.lead && l.agent === undefined && l.made < month && (desk ? l.share < 1 && !l.titled : l.share === 1))) {
      const t = x.engine.load(x.engine.save(s));
      x.submit({ loanActions: [{ loan: f.id, action: 'participate', share: 0.5 }, { loan: f.id, action: 'secure' }] }, t);
      x.go(1, t);
      const kept = t.bank.loans.material.loans.find(l => l.id === f.id);
      // No bank may have wanted it.
      if (kept && kept.share === f.share) continue;
      expect(!kept).toBe(leaves === 1);
      return t.changes.filter(c => c.month === month && c.to === f.borrower).map(c => c.control);
    }
  }
  throw Error('Nothing offered');
}

describe('a part offered in the month its borrower is asked for collateral', () => {
  for (const [name, desk] of [['the market', false], ['the desk', true]] as const) it('lapses, and is said to, where the borrower left before ' + name + ' could sell it', () => {
    expect(offered(1, desk)).toEqual(['loan.secure', 'loan.lapsed']);
    expect(offered(0, desk)).toEqual(['loan.secure', 'loan.participate']);
  });
});

it('refuses a save that puts a buyer’s part where its holdings are not', () => {
  const x = parted(), at = need(x.s.participantPairs).findIndex(p => p.id === x.id && p.pair >= 0);
  expect(at).toBeGreaterThanOrEqual(0);
  x.engine.load(x.engine.save(x.s));
  const bad = structuredClone(x.s);
  need(bad.participantPairs)[at] = { ...need(need(bad.participantPairs)[at]), pair: -1 };
  expect(() => x.engine.load(x.engine.save(bad))).toThrow(/loan market of the save does not hold together/);
});
