import { describe, expect, it } from 'vitest';
import { industryConfig } from '@denovo/config';
import { LATE, LATE_SLOTS } from '../src/index';
import { bookProvision } from '../src/industry/month';
import { matchedCredit } from './credit-experiment';
import { experiment } from './earnings-experiment';

describe('P75.7 credit attribution', () => {
  it.each(['H5-A', 'H5-B'])('compares like vintages through deterioration and recovery on %s', seed => {
    const normal = matchedCredit(seed, 'flat', 3, 1e6);
    const stress = matchedCredit(seed, 'severe', 3, 1e6);
    const large = matchedCredit(seed, 'severe', 3, 1e9);
    const personal = stress.filter(r => r.id === 'personal');
    expect(personal.find(r => r.gross > 0)?.month).toBe(5);
    expect(personal.find(r => r.recovered > 0)?.month).toBe(11);
    expect(personal.some(r => r.provision < 0)).toBe(true);
    expect(new Set(normal.map(r => r.id)).size).toBe(25);
    const running = new Map<string, { player: number; ai: number }>();
    for (const [i, r] of stress.entries()) {
      const next = running.get(r.id) ?? { player: 0, ai: 0 };
      next.player += r.provision - r.gross + r.recovered;
      next.ai += r.ai.provision - r.ai.nco;
      running.set(r.id, next);
      expect(next.player).toBeCloseTo(r.acl + r.liability, 6);
      expect(next.ai).toBeCloseTo(r.ai.acl, 6);
      const scaled = large[i] as typeof r;
      expect(scaled.nco / 1000).toBeCloseTo(r.nco, 4);
      expect(scaled.ai.nco / 1000).toBeCloseTo(r.ai.nco, 4);
      if (r.month === 1) {
        expect(r.entry + r.ai.entry).toBe(0);
        expect(r.acl).toBeGreaterThan(0);
        expect(r.ai.acl).toBe(r.acl);
      }
      if (r.month < r.onset) expect(r.ai.nco).toBe(normal[i]?.ai.nco);
    }
    for (const id of ['mortgage', 'auto', 'ci', 'creOffice', 'farmland', 'municipal', 'fundFinance']) {
      for (const peer of [false, true]) {
        const loss = (rows: typeof normal) => rows.filter(r => r.id === id).reduce((s, r) => s + (peer ? r.ai.nco : r.nco), 0);
        expect(loss(stress), id).toBeGreaterThan(loss(normal));
      }
    }
  });

  it.each(['mild', 'prolonged'] as const)('preserves selection and cure effects under %s stress', path => {
    const loose = matchedCredit('H5-B', path, 1, 1e6);
    const tight = matchedCredit('H5-B', path, 5, 1e6);
    for (const id of ['personal', 'auto', 'ci', 'creOffice', 'agProduction']) {
      const a = loose.filter(r => r.id === id);
      const b = tight.filter(r => r.id === id);
      expect(a.some(r => r.cured > 0 && r.ai.cured > 0)).toBe(true);
      expect(a.reduce((s,r) => s + r.nco, 0)).toBeGreaterThan(b.reduce((s,r) => s + r.nco, 0));
      expect(a.reduce((s,r) => s + r.ai.nco, 0)).toBeGreaterThan(b.reduce((s,r) => s + r.ai.nco, 0));
    }
  });

  it('bounds only the outlook, never the loss, and releases coverage on exit', () => {
    const settings = industryConfig.behavior.credit;
    for (const multiple of [30, 215, 1e20, Infinity]) {
      expect(bookProvision(100, 50, 10000, 0.01, multiple, settings)).toBe(231.25);
      expect(bookProvision(0, 5000, 10000, 0, multiple, settings)).toBe(5000);
      expect(bookProvision(100, 10, 0, 0.01, multiple, settings)).toBe(-90);
    }
    expect(bookProvision(100, 0, 10000, 0.01, 1, settings)).toBe(0);
    expect(bookProvision(100, 0, 10000, 0.01, 0, settings)).toBeLessThan(0);
  });

  it('traces the severe fixture through reserve release and restarts at peak stress', () => {
    const { start, play, engine } = experiment();
    const run = start('H5-A', 'consumer', 'severelyAdverse', 60);
    const early = play(run, 'consumer', 24);
    const copy = engine.load(engine.save(run.game));
    engine.forecast(run.game, { months: 12, scenario: 'adverse' });
    const later = play(run, 'consumer', 36);
    expect(play({ ...run, game: copy }, 'consumer', 36)).toEqual(later);
    expect(engine.hash(run.game)).toBe(engine.hash(copy));
    expect(early.bank.reserveChange).toBeGreaterThan(early.bank.nco);
    const year = later.player.slice(-12);
    expect(year.reduce((s,r) => s + r.amounts.reserveChange, 0)).toBeLessThan(0);
    expect(year.reduce((s,r) => s + r.amounts.net, 0)).toBeLessThan(0);
  });

  it('transmits a mass default through provision and regulatory capital to failure', () => {
    const { start, play, engine } = experiment();
    const run = start('H5-A', 'consumer', 'flat', 60);
    play(run, 'consumer', 48);
    const control = engine.load(engine.save(run.game));
    // Terminal collateral shock on an invented portfolio. Move paying loans
    // to 90 days and destroy security without changing a cent of principal.
    const { balance, late, value, modified } = run.game.bank.loans.grid;
    if (!late || !value) throw Error('Missing credit stages');
    value.fill(0.001);
    for (let i = 0; i < balance.length; i++) {
      let paying = (balance[i] as number) - (modified?.[i] ?? 0);
      for (let j = 0; j < LATE_SLOTS; j++) paying -= late[i * LATE_SLOTS + j] as number;
      const at = i * LATE_SLOTS + LATE.days90;
      late[at] = (late[at] as number) + paying;
    }
    const shocked = play(run, 'consumer', 12);
    const base = play({ ...run, game: control }, 'consumer', 12);
    expect(base.failure).toBeNull();
    expect(shocked.bank.nco).toBeGreaterThan(base.bank.nco);
    expect(shocked.bank.provision).toBeGreaterThan(base.bank.provision);
    expect(shocked.bank.net).toBeLessThan(base.bank.net);
    expect(run.game.bank.capital?.cet1).toBeLessThan(Number(control.bank.capital?.cet1));
    expect(shocked.failure).not.toBeNull();
  });
});
