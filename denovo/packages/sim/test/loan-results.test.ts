/** What the player is told of the loan market (07 §§10–11, 15): what became
 * of each order it signed and why, what it holds and has sold, and the
 * worked example of `pnpm sim:run --loan-market-example`. */
import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { example, history } from '../bin/loan-market';
import { engine as noBanks, setup } from '../bin/servicing';
import { need } from './syndication-fixture';
import { agent, buyer, open } from './loan-live-fixture';

const { diligence } = bankConfig.programs.participations;
/** The month's result of the first order of a kind, once one is signed. */
function outcome(x: ReturnType<typeof open>, side: 'buy' | 'sell') {
  return need(need(x.engine.loanMarket(x.s)).results.find(r => r.side === side));
}
const lines = (x: ReturnType<typeof open>) => x.s.changes.map(e => `${e.control}: ${String(e.to)}`);

describe('what became of an order', () => {
  it('to buy, filled: what was paid is on the bank’s ledger, and the title beside it', () => {
    const x = buyer(), view = need(x.engine.loanMarket(x.s)), row = outcome(x, 'buy'), title = need(view.held[0]);
    expect(row.reason).toBe('filled');
    expect(row.cash).toBeCloseTo(-x.posted('loans.matchedPurchase', x.cash) / 100, 6);
    expect(title).toMatchObject({ own: row.filled, since: x.s.meta.monthIndex - 1, serviced: false, behind: false, receiver: 0, toCollect: 0 });
    expect(title.basis).toBeCloseTo(row.cash - row.filled, 6);
    expect(lines(x).filter(l => l.startsWith('participation.'))).toHaveLength(view.results.length);
    // Nothing of it in a month in which nothing was signed.
    x.submit({ participationOrders: [] });
    x.go();
    expect(x.s.loanResults).toBeUndefined();
    expect(need(x.engine.loanMarket(x.s)).held).toHaveLength(view.held.length);
  });

  it('to buy, short of cash, says so and has a line in the month’s list', () => {
    const x = open({ config: { ...bankConfig, programs: { ...bankConfig.programs, participations: { ...bankConfig.programs.participations,
      diligence: diligence.map(d => ({ ...d, cost: 1e8 })) } } } });
    while (!x.sign(0.5, 'standard').length) { x.submit({ participationOrders: [] }); x.go(); }
    x.go();
    expect(outcome(x, 'buy')).toMatchObject({ reason: 'unfunded', filled: 0, cash: 0, look: 0, price: null });
    expect(lines(x).some(l => l.startsWith('participation.unfunded: '))).toBe(true);
  });

  it('to buy, walked away from, says what the look cost', () => {
    const { lemons } = bankConfig.programs.participations;
    const x = open({ config: { ...bankConfig, programs: { ...bankConfig.programs, participations: { ...bankConfig.programs.participations,
      lemons: { ...lemons, share: 1 }, diligence: diligence.map(d => ({ ...d, catches: 1 })) } } } });
    for (let m = 0; m < 14 && !x.s.loanResults?.rows.some(r => r.reason === 'declined'); m++) { x.sign(0.5, 'standard'); x.go(); }
    const row = need(need(x.engine.loanMarket(x.s)).results.find(r => r.reason === 'declined'));
    expect(row.look).toBe(need(diligence.find(d => d.id === 'standard')).cost);
    expect(row).toMatchObject({ filled: 0, cash: 0 });
  });

  it('to sell a pool: too small to list at first, then what banks and investors took and paid', () => {
    const x = open(), p = x.c.loans.findIndex(l => l.id === 'ci_term');
    let banks = 0;
    x.go(4);
    x.submit({ poolSales: [{ product: 'ci_term', kind: 'paying', share: 0.3 }] });
    x.go();
    expect(x.s.loanResults?.rows).toMatchObject([{ product: p, asked: 0, filled: 0, reason: 'notListed' }]);
    expect(lines(x)).toContain(`sale.tooSmall.ci_term: ${bankConfig.loanMarket.smallestPlayerCents}`);
    x.submit({ poolSales: [] });
    x.go(3);
    for (let k = 0; k < 4; k++) {
      x.submit({ poolSales: [{ product: 'ci_term', kind: 'paying', share: 0.3 }] });
      x.go();
      const row = need(x.s.loanResults?.rows[0]), month = x.s.meta.monthIndex - 1;
      const titled = x.sold().filter(r => r.loan.listing.month === month).flatMap(r => r.loan.shares).reduce((n, y) => n + y.face, 0);
      expect(row.filled).toBeGreaterThan(0);
      expect(row.asked).toBeGreaterThanOrEqual(row.filled);
      expect(row.banks).toBe(titled);
      expect(row.cash).toBe(x.posted('loans.poolSold', x.cash, month));
      expect(lines(x)).toContain(`sale.paying.ci_term: ${row.filled}`);
      banks += row.banks;
    }
    expect(banks).toBeGreaterThan(0);
    expect(need(x.engine.loanMarket(x.s)).sold.every(t => !t.serviced && t.own === 0)).toBe(true);
  });

  it('to sell a part no bank has room for, says no bank took it', () => {
    const x = open({ config: { ...bankConfig, loanMarket: { ...bankConfig.loanMarket, cashShare: 1e-9 } } });
    x.go(4);
    const file = need(x.s.bank.loans.material.loans.find(f => f.stage === -1 && f.share === 1 && !f.modified && f.made < 4));
    x.submit({ loanActions: [{ loan: file.id, action: 'participate', share: 0.4 }] });
    x.go();
    expect(outcome(x, 'sell')).toMatchObject({ reason: 'noBuyer', filled: 0, borrower: file.borrower });
    expect(lines(x)).toContain(`loan.unsold: ${file.borrower}`);
  });

  it('shows the credits the player leads as serviced, with what others hold and what is behind', () => {
    const x = agent(), { after: { loan } } = x.selldown();
    const row = need(need(x.engine.loanMarket(x.s)).sold.find(t => t.id === loan.id));
    expect(row.serviced).toBe(true);
    expect(row.own).toBe(Number(loan.primary?.balance) / 100);
    expect(row.own + row.banks + row.receiver).toBeCloseTo(row.balance, 6);
  });

  it('is null where there are no other banks', () => {
    expect(noBanks.loanMarket(noBanks.newGame({ ...setup }))).toBeNull();
  });
});

it('follows the worked example from the tape to its discharge, both books tying', () => {
  const { trade, months, discharged } = example();
  expect(trade.onTheBanksLedger).toBe(-trade.paid);
  expect(trade.sellersMonth?.received).toBe(trade.paid);
  expect(discharged).toMatchObject({ principal: trade.principal, everyPenny: true, ties: true });
  expect(months.at(-1)).toMatchObject({ owed: 0, others: 0 });
});

it('keeps a title no longer than its loan: over ten years most have gone, and none is kept spent', () => {
  const { rows } = history(10), last = need(rows.at(-1));
  expect(last).toMatchObject({ year: 10, status: 'active' });
  expect(rows.every(r => r.spent === 0)).toBe(true);
  expect(Math.max(...rows.map(r => r.titles))).toBeGreaterThan(last.titles);
  expect(last.made).toBeGreaterThan(2 * last.titles);
  expect(last.ofThemTitles).toBeLessThan(last.saveBytes / 50);
});
