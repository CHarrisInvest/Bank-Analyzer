import { bankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { failing } from '../bin/shocks';
import { createEngine, type DecisionPatch, type GameState } from '../src/index';
import { consensusPath } from '../src/macro/outlook';
import { openedIn, register } from '../src/shocks/companies';
import { fixtureAssets } from './macro-fixture';

/** The register and the record of failures against lines in every state they pass through. The odds are moved here and in no other file. */
const { suppliers } = bankConfig.shocks as { suppliers: { annual: number } };
const names = (s: GameState) => register(s, s.meta.monthIndex).map((relied) => relied.name).slice(3);
const partner = { mode: 'partner', counterparty: 'shared', bankShare: 0.6, setupCents: 8_000_000 } as const;
const SBA: BusinessTerms = { line: 'sba', route: partner };
const CARDS: BusinessTerms = { line: 'agentCards', route: { ...partner, bankShare: 0.0015, setupCents: 1_000_000 }, cards: { issuer: 'shared', accepted: true, bps: 15, bounty: 7500, expires: 120 } };

describe('a line approved and not opened', () => {
  it('relies on nobody yet: its company’s failure costs nothing, until its opening is paid for', async () => {
    suppliers.annual = 0;
    const { engine, play, sign } = await import('../bin/sba');
    const s = engine.newGame((await import('../bin/servicing')).setup);
    sign(s, { approvals: ['sbaLender'] });
    play(s);
    sign(s, { business: { id: 1, month: 1, action: 'launch', terms: SBA }, modes: { loanPricing: 'manual' } });
    play(s, 9);
    if (s.businesses.cases[0]?.status === 'expired') sign(s, { business: { id: 1, month: 10, action: 'renew' } });
    play(s);
    expect(s.businesses.cases[0]?.status).toBe('effective');
    expect(openedIn(s, 1)).toBeUndefined();
    expect(names(s)).toEqual([]);
    // It cannot fail for the bank, whatever the odds.
    suppliers.annual = 0.99;
    const waiting = structuredClone(s);
    for (let i = 0; i < 6; i++) play(waiting);
    expect(waiting.bank.ledger.journal.some((entry) => entry.source === 'operations.suppliers' && entry.lines.some((line) => line.dims?.kind === 'shared'))).toBe(false);
    suppliers.annual = 0;
    sign(s, { entityOrders: [{ action: 'commit', id: 1, amount: partner.setupCents, month: s.meta.monthIndex }] });
    play(s);
    expect(names(s)).toEqual(['shared']);
    failing(s, suppliers, 'shared', (x) => play(x), true);
    // A quarter of what was paid.
    expect(s.shocks?.suppliers?.[0]).toMatchObject({ name: 'shared', cost: 2_000_000 });
    // The line is closed, and its company still down: what the books show was lost is asked for all the same.
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } });
    play(s);
    expect(names(s)).toEqual([]);
    expect(s.shocks?.suppliers).toHaveLength(1);
    expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
    const cut: GameState = { ...s };
    delete cut.shocks;
    expect(() => engine.load(engine.save(cut))).toThrow('outside companies');
    suppliers.annual = 0;
  }, 60_000);
});

describe('a failure that cost the bank nothing', () => {
  it('is known by its draw: a save without it is refused, and one that says the month was spared', async () => {
    suppliers.annual = 0;
    const m = await import('../bin/title-company');
    const b = m.busyBench();
    const s = b.start({ ...m.closes, route: m.partner }, undefined, 6);
    expect(names(s)).toEqual(['closer']);
    const month = failing(s, suppliers, 'closer', (x) => b.play(x), true);
    expect(s.shocks?.suppliers).toMatchObject([{ name: 'closer', month, cost: 0 }]);
    expect(s.bank.ledger.journal.some((entry) => entry.source === 'operations.suppliers')).toBe(false);
    expect(b.engine.hash(b.engine.load(b.engine.save(s)))).toBe(b.engine.hash(s));
    const cut = { ...s } as GameState;
    delete cut.shocks;
    expect(() => b.engine.load(b.engine.save(cut))).toThrow('outside companies');
    suppliers.annual = 0;
  }, 60_000);
});

describe('no good save is refused', () => {
  const setup = { bankName: 'Proof Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: 300_000_000, surplus: 6_000_000_000, preOpeningCosts: 150_000_000 };
  it.each([0, 1, 3, 4])('lines signed, opened, renewed, stopped and closed at random, two of them with one company, months on a given economy among them (%i)', (k) => {
    suppliers.annual = 0.7;
    const engine = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() });
    const s = engine.newGame({ ...setup, seed: `PROOF-${k}` } as never);
    s.plan = null;
    let state = 1 + 7 * k;
    const next = (n: number) => (state = (state * 48271) % 2147483647) % n;
    const send = (p: object) => engine.submitDecisions(s, p as DecisionPatch).ok;
    send({ approvals: ['sbaLender'], modes: { loanPricing: 'manual' } });
    const seen = { rows: 0, spared: 0, opened: 0, closed: 0 };
    for (let i = 0; i < 40 && s.status === 'active'; i++) {
      const month = s.meta.monthIndex;
      const { cases } = s.businesses;
      if (i > 0 && cases.length < 2) send({ business: { id: s.businesses.next, month, action: 'launch', terms: cases.length ? CARDS : SBA } });
      for (const item of cases) {
        if (item.status === 'expired' || item.status === 'building') send({ business: { id: item.id, month, action: 'renew' } });
        if (item.status === 'effective' && openedIn(s, item.id) === undefined && next(3) === 0) send({ entityOrders: [{ action: 'commit', id: item.id, amount: (item.terms.route as typeof partner).setupCents, month }] });
        if (item.status === 'suspended') send({ business: { id: item.id, month, action: 'restart' } });
        if (openedIn(s, item.id) !== undefined && next(12) === 0) send({ business: { id: item.id, month, action: 'runoff' } });
      }
      if (next(5) === 0) engine.playAlong(s, consensusPath(need(s.macro).outlook), 1);
      else engine.advance(s, { target: { months: 1 }, stopOn: [] });
      expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
      engine.loadForecast(engine.forecastPacket(s));
      seen.rows += s.shocks?.suppliers?.length ?? 0;
      seen.spared += s.shocks?.spared?.length ?? 0;
      seen.opened = Math.max(seen.opened, names(s).length);
      seen.closed += s.businesses.cases.filter((item) => item.status === 'runoff').length;
      // Nor may any row that stands be left out, but where the company may have been down already.
      if (s.shocks?.suppliers?.length && Object.keys(s.shocks).length === 2) {
        const cut: GameState = { ...s };
        delete cut.shocks;
        expect(() => engine.load(engine.save(cut))).toThrow('outside companies');
      }
    }
    expect(Math.min(seen.rows, seen.spared, s.meta.monthIndex - 20)).toBeGreaterThan(0);
    suppliers.annual = 0;
  }, 60_000);
});
