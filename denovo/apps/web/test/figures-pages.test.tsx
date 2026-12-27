import { bankConfig } from '@denovo/config';
import { decisionsView, type Engine, type GameState } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { expect, it, vi } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { UnderwritingPanels } from '../src/screens/businesses/family/capital-markets';
import { short } from '../src/screens/businesses/family/rows';
import { MaterialLoansScreen } from '../src/screens/MaterialLoans';
import { ParticipationsScreen } from '../src/screens/Participations';
import type { BusinessGame } from './business-games';
import { booked, gamesOf, go, nowOf, words } from './figure-table';
import { loanGame } from './loan-games';

/**
 * Whole pages as they are drawn, with the engine behind them: the limits of the bank on Material loans and Participations and those of
 * a dealer on its own page, each beside the sum written here (Stage 35, F2; the recheck's finding that no test read these pages).
 */
/** An answer that is there at once: a page drawn to a string runs no effect, so what it asks of the engine is answered as it is drawn. */
interface Now { readonly now: unknown; readonly then: (next: (value: unknown) => unknown) => Now }
const now = (value: unknown): Now => ({ now: value, then: (next) => now(next(value)) });
let playing: { readonly engine: Engine; readonly game: GameState };
const answer = (name: string, args: readonly unknown[]): unknown => {
  const { engine, game } = playing;
  return name === 'decisions' ? decisionsView(engine.catalog, game, engine.policySignals(game)) : (engine as unknown as Record<string, (s: GameState, ...more: readonly unknown[]) => unknown>)[name]?.(game, ...args);
};
vi.mock('../src/state/use-view', () => ({ useView: (ask: (client: unknown) => Now) => ask(new Proxy({}, { get: (_, name: string) => (...args: unknown[]) => now(answer(name, args)) })).now }));

const LAW = 0.15, { house } = bankConfig.policies.materialLoans, { defaultHouseShare } = bankConfig.material.lendingLimit;
it('Material loans and Participations tell the bank’s own limit and the law’s, each under its own name, whoever sets them', async () => {
  const { engine, game: s } = playing = await loanGame();
  const check = (own: number) => {
    const legal = Math.floor(need(s.bank.capital).totalCapital * LAW), mine = Math.floor(legal * own), material = words(<MaterialLoansScreen />), parts = words(<ParticipationsScreen />);
    if (own < 1) expect(formatMoney(mine / 100)).not.toBe(formatMoney(legal / 100));
    expect(material).toContain(`The law’s limit on one borrower ${formatMoney(legal / 100)} The bank’s own limit on one borrower ${formatMoney(mine / 100)} `);
    expect(parts).toContain(`The bank’s own limit on one borrower ${formatMoney(mine / 100)} (the law allows ${formatMoney(legal / 100)})`);
    // One name for one figure: the control that sets it has the name of the figure.
    expect(material).not.toMatch(/limit on one loan/);
    return material;
  };
  check(defaultHouseShare);
  expect(engine.submitDecisions(s, { modes: { materialLoans: 'manual' }, material: { houseLimitShare: 0.4 } }).ok).toBe(true);
  const kept = s.bank.loans.material.loans.reduce((sum, one) => sum + one.balance, 0);
  expect(check(0.4)).toMatch(new RegExp(`Loans kept one by one ${String(s.bank.loans.material.loans.length)}, owing ${formatMoney(kept / 100).replace(/[$.]/g, '\\$&')} `));
  // Its own share is kept while a department head decides, and is not what is in force.
  expect(engine.submitDecisions(s, { modes: { materialLoans: 'delegated' } }).ok).toBe(true);
  expect(check(house.houseLimitShare)).toContain(`The bank’s own limit on one borrower ${String(Math.round(house.houseLimitShare * 100))}% of the legal limit`);
}, 60_000);

it('Participations tells of each part on offer the most the bank may buy of it: all of it, or as much as its own limit on one borrower allows', async () => {
  const { engine, game: s } = playing = await loanGame(), seen = new Set<boolean>();
  for (let k = 0; k < 30 && seen.size < 2; k++) {
    const { offers } = s.programs.participations;
    for (const own of [1, 0.4]) {
      engine.submitDecisions(s, { modes: { materialLoans: 'manual' }, material: { houseLimitShare: own } });
      const mine = Math.floor(Math.floor(need(s.bank.capital).totalCapital * LAW) * own), text = words(<ParticipationsScreen />);
      for (const one of engine.participations(s).offers) {
        const { amount } = need(offers.find((x) => x.id === one.id)), most = Math.min(amount, mine);
        expect(one.most).toBe(most / 100);
        if (amount > mine) expect(text).toContain(`The bank’s limit on one borrower allows ${formatMoney(mine / 100)}`);
        seen.add(amount > mine);
      }
    }
    go(engine, s);
  }
  expect(seen.size).toBe(2);
}, 60_000);

it.each<[BusinessGame, 'capitalMarkets' | 'investmentBank']>([['mandates', 'capitalMarkets'], ['dealerCompany', 'capitalMarkets'], ['bankers', 'investmentBank']])('a dealer’s own page tells the most of one issue, the most of all and what it holds, each as itself: %s', async (name, key) => {
  const { engine, game: s } = playing = (await gamesOf())(name), { limits } = bankConfig[key];
  let held = 0;
  for (let k = 0; k < 4; k++) {
    const child = s.entityBooks?.children.find((one) => one.scope === 1), own = child ? booked(engine, child.ledger.balances, '1', '2') : need(s.bank.capital).totalCapital, book = need(need(s.entityBooks?.underwriters?.[0]).history.at(-1)).book.reduce((sum, one) => sum + one.value, 0);
    const view = engine.businesses(s), text = words(<UnderwritingPanels view={view} business={need(view.cases[0])} now={nowOf(s)} />);
    expect(text).toContain(`One issue ${short(Math.max(0, Math.floor(own * limits.issue)))} At most, on ${short(own)} of ${child ? 'the company’s own equity' : 'the bank’s total capital'}.`);
    expect(text).toContain(`All it may hold ${short(Math.max(0, Math.floor(own * limits.total)))} Bonds and shares not sold yet: ${short(book)}.`);
    held = Math.max(held, book);
    go(engine, s);
  }
  if (name === 'mandates') expect(held).toBeGreaterThan(0);
}, 60_000);
