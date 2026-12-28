import { MANAGEMENT_STYLES, type ManagementStyle } from '@denovo/config';
import type { DecisionPatch } from '@denovo/sim';
import { it, expect } from 'vitest';
import { macroFixture } from '../../../packages/sim/test/macro-fixture';
import { createHost, createForecastHost } from '../src/engine/host';
import { changeLine } from '../src/labels';
import { pathTable } from '../src/screens/corporate/CapitalPath';

const now = '2026-12-18T00:00:00.000Z';
function open(style: ManagementStyle = 'balanced') {
  const h = createHost({ checkInvariants: true });
  h.setStartingData(macroFixture());
  h.newGame({
    seed: 'APPLICATIONS-1',
    bankName: 'Quarry Bank',
    homeState: 'CA',
    countyName: 'Home',
    countyDeposits: 2e9,
    charter: 'stateNonmember',
    charterNumber: 50,
    businessModel: 'consumer',
    style,
    capital: 30000000,
    preOpeningCosts: 1500000,
    volatility: 'historical',
  });
  const advance = (months: number) => h.advance({ target: { months }, stopOn: [] });
  const preview = (patch: DecisionPatch) => {
    const worker = createForecastHost();
    const before = h.saveGame(now);
    const bytes = h.forecastSnapshot(before.revision);
    worker.setGame(bytes, before.revision);
    const a = worker.review(patch);
    expect(worker.review(patch)).toEqual(a);
    expect(h.saveGame(now).stateHash).toBe(before.stateHash);
    return a;
  };
  return { h, advance, preview };
}
it.each(MANAGEMENT_STYLES)('isolates votes and strategic approvals under %s', (style) => {
  const { h, advance, preview } = open(style);
  advance(3);
  const { minutes, result } = preview({ filings: { bhc: true } });
  expect(result.ok).toBe(true);
  expect(minutes[0]?.vote?.passed).toBe(true);
  expect(h.governance().minutes).toHaveLength(0);
  expect(h.organization().queued).toBeNull();
  expect(h.submitDecisions({ filings: { bhc: true } }).result.ok).toBe(true);
  expect(h.decisions().filings.bhc).toBe(true);
  const vote = h.governance().minutes;
  expect(h.submitDecisions({ filings: { bhc: true, brokeredWaiver: false } }).result.ok).toBe(true);
  expect(h.governance().minutes).toEqual(vote);
  expect(h.submitDecisions({ filings: {} }).result.ok).toBe(true);
  expect(h.governance().minutes.at(-1)?.withdrawn).toBe(true);
  expect(h.briefing().decisions.at(-1)?.withdrawn).toBe(true);
  const decision: DecisionPatch = {
    dividend: {
      action: 'special',
      entity: 1,
      authorized: true,
      declare: 4,
      amount: 1_000_000_000,
      lag: 1,
      seekExcess: false,
    },
  };
  const before = h.saveGame(now);
  expect(preview(decision).result.ok).toBe(false);
  const refusal = h.submitDecisions(decision);
  expect(refusal.result.ok).toBe(false);
  expect(refusal.snapshot.revision).toBeGreaterThan(before.revision);
  expect(h.distributions().orders).toHaveLength(0);
  expect(h.governance().minutes.at(-1)?.accepted).toBe(false);
  expect(h.loadGame(h.saveGame(now).bytes).ok).toBe(true);
  expect(h.governance().minutes.at(-1)?.accepted).toBe(false);
});
it('shows indicative subscriptions without modifying a register, with a single live instruction and exact cancellation', () => {
  const { h, advance, preview } = open();
  advance(4);
  const before = h.common();
  const price = before.prices.find((x) => x.action === 'placement')?.quote?.price ?? 0;
  const order: DecisionPatch = {
    common: { action: 'placement', issuer: 1, authorized: true, shares: 100000, price, settle: 6, minimum: 1 },
  };
  const a = preview(order);
  expect(a.projection?.comparison?.path.length).toBeGreaterThan(0);
  expect(h.common()).toEqual(before);
  expect(h.submitDecisions(order).result.ok).toBe(true);
  expect(h.submitDecisions(order).result.ok).toBe(false);
  expect(h.common().orders[0]?.quote).toEqual(a.subscription);
  expect(h.submitDecisions({ common: { action: 'cancel', id: 1, authorized: true } }).result.ok).toBe(true);
  expect(h.common().holders).toEqual(before.holders);
  expect(h.common().orders[0]?.status).toBe('cancelled');
});
it('retains the signed formula across bulk mode edits and identifies automated amounts in dollars', () => {
  const { h, advance, preview } = open();
  advance(3);
  const policy = {
    dividend: {
      action: 'policy',
      entity: 1,
      mode: 'delegated',
      authorized: true,
      lag: 1,
      seekExcess: false,
      policy: { kind: 'fixed', cents: 1 },
      limit: 10000000,
    },
  } as const;
  expect(preview(policy).result.ok).toBe(true);
  expect(h.submitDecisions(policy).result.ok).toBe(true);
  expect(h.submitDecisions({ modes: { loanPricing: 'manual', depositPricing: 'delegated' } }).result.ok).toBe(true);
  expect(h.briefing().mandates).toEqual([policy.dividend]);
  const { snapshot } = advance(1);
  const change = snapshot.shell.changes.find((x) => x.control === 'dividend');
  expect(change).toBeDefined();
  if (change) expect(JSON.stringify(changeLine(change, String, String))).toContain('$');
  expect(h.briefing().events[0]?.mode).toBe('delegated');
});
it('ties cash, separate taxes and capital for a quarterly close and separates severe paths', () => {
  const { h, advance } = open();
  const { snapshot } = advance(6);
  const r = h.statements({ scope: 'bank', span: 'quarter' });
  expect(r.filed?.form).toBe('callReport');
  const f = r.cashFlow;
  expect(f.opening + f.operating + f.investing + f.financing).toBe(f.closing);
  expect(r.returns.reduce((v, x) => v + x.current + x.deferred, 0)).toBe(r.income.totals.incomeTax);
  const worker = createForecastHost();
  worker.setGame(h.forecastSnapshot(), snapshot.revision);
  const p = worker.capitalPlanning(12);
  expect(p.current?.capital).toBe(r.filed?.bankCapital.cet1);
  expect(p.severelyAdverse?.months).toHaveLength(12);
  expect(p.severelyAdverse).not.toEqual(p.baseline);
  expect(() => h.statements({ scope: 'parent' })).toThrow(/formation/);
});

it('has every month of a proposed capital path beside the one in force, as Capital plan has them once it is signed', () => {
  const { h, advance, preview } = open();
  const month = advance(4).snapshot.shell.month.period, price = h.common().prices.find((x) => x.action === 'placement')?.quote?.price ?? 0;
  const order: DecisionPatch = { common: { action: 'placement', issuer: 1, authorized: true, shares: 100000, price, settle: 6, minimum: 1 } };
  // The plan's own projection of the game as it is signed: another reading of the engine than the ticket's.
  const planned = () => {
    const worker = createForecastHost(), saved = h.saveGame(now);
    worker.setGame(h.forecastSnapshot(saved.revision), saved.revision);
    return worker.capitalPlanning(12).baseline.months.map((row) => [row.month, row.capital, row.scopes.find((one) => one.entity === 1)?.cash]);
  };
  const path = preview(order).projection?.path ?? [], force = planned();
  expect(path.map((row) => row.month)).toEqual(Array.from({ length: 12 }, (_, i) => month + i));
  expect(path.map((row) => [row.month, row.applied?.capital, row.applied?.cash])).toEqual(force);
  expect(h.submitDecisions(order).result.ok).toBe(true);
  const signed = planned();
  expect(path.map((row) => [row.month, row.proposed?.capital, row.proposed?.cash])).toEqual(signed);
  // The money comes in the month it settles in, and in none before.
  expect(path.filter((row) => row.applied?.capital !== row.proposed?.capital)[0]?.month).toBe(6);
  // Read as they stand in the table, month by month: cents as whole dollars, by hand.
  const { columns, rows } = pathTable(path, (at) => `month ${String(at)}`);
  expect(columns).toEqual(['Month', 'Common equity tier 1, as signed so far', 'Common equity tier 1, with this decision', 'Leverage ratio, as signed so far', 'Leverage ratio, with this decision', 'Bank’s cash, as signed so far', 'Bank’s cash, with this decision']);
  const dollars = (cents: number) => `$${Math.round(cents / 100).toString().replace(/\B(?=(\d{3})+$)/g, ',')}`;
  expect(rows.map((row) => [row[0], row[1], row[2], row[5], row[6]])).toEqual(force.map(([at, before, cash], i) => [`month ${String(at)}`, dollars(before ?? NaN), dollars(signed[i]?.[1] ?? NaN), dollars(cash ?? NaN), dollars(signed[i]?.[2] ?? NaN)]));
});
it('leaves a month blank on a path that has ended, and adds what a holding company can spare where there is one', () => {
  const { columns, rows } = pathTable([{ month: 3, applied: { cash: 100_000_00, capital: 2_000_00, leverage: 0.0945, spare: 7_00 }, proposed: null }], String);
  expect(columns.slice(-2)).toEqual(['What the holding company can spare, as signed so far', 'What the holding company can spare, with this decision']);
  expect(rows).toEqual([['3', '$2,000', '', '9.45%', '', '$100,000', '', '$7', '']]);
});
