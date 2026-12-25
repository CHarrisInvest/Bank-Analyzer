import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need, stormAssets } from '../bin/insurer-market';
import { PREMIUM, shockBench } from '../bin/shocks';
import type { GameState, Shocks } from '../src/index';
import { consensusPath } from '../src/macro/outlook';
import { lastMonth } from '../src/shocks/disasters';

const b = shockBench({ assets: stormAssets(1.2, 0.01, PREMIUM) });
const { engine } = b;

describe('the record in a save (F5)', () => {
  it('opens every month of years of storms, goes on as it would have, and keeps no more than three years', () => {
    const s = b.open('SAVES');
    for (let month = 0; month < 54; month++) {
      b.play(s);
      const again = engine.load(engine.save(s));
      expect(engine.hash(again)).toBe(engine.hash(s));
      if (month % 9 === 4) expect(engine.hash(b.play(again))).toBe(engine.hash(b.play(engine.load(engine.save(s)))));
      engine.loadForecast(engine.forecastPacket(s));
    }
    const months = need(s.shocks).struck.map((x) => x.month);
    expect(Math.min(...months)).toBeGreaterThanOrEqual(53 - lastMonth(bankConfig.shocks));
    expect(months.length).toBeGreaterThan(8);
  }, 110_000);
  it('refuses a record that is not what struck: any field, a row too many or too few, a month said to be given, or no record', () => {
    const s = b.play(b.open('SAVES'), 16);
    const struck = need(s.shocks).struck;
    expect(struck.length).toBeGreaterThan(2);
    const refused = (shocks: unknown) => {
      const x: GameState = { ...s };
      if (shocks === undefined) delete x.shocks;
      else x.shocks = shocks as Shocks;
      expect(() => engine.load(engine.save(x)), JSON.stringify(shocks)?.slice(0, 200)).toThrow('storms');
    };
    const first = need(struck[0]);
    const swap = (change: object) => ({ struck: [{ ...first, ...change }, ...struck.slice(1)] });
    for (const change of [{ damage: first.damage * 1.0001 }, { damage: 0 }, { damage: 2 }, { damage: null }, { value: first.value + 1 }, { value: -1 }, { county: 2 - first.county }, { county: 1.5 }, { hazard: 'hail' }, { hazard: 1 }, { month: first.month - 1 }, { month: 99 }, { extra: 1 }]) refused(swap(change));
    refused({ struck: struck.slice(1) });
    refused({ struck: struck.slice(0, -1) });
    refused({ struck: [...struck, need(struck.at(-1))] });
    refused({ struck: [] });
    refused({ struck, given: [] });
    refused({ struck, given: [15] });
    refused({ struck, given: [first.month] });
    refused({ struck, given: [8] });
    refused({ struck, more: 1 });
    refused(null);
    refused(7);
    refused(undefined);
  }, 60_000);
  it('refuses a month that says it met no storm while the bank’s books show its offices were hit; a month that truly met none opens', () => {
    const s = b.play(b.open('SAVES'), 30);
    const struck = need(s.shocks).struck;
    const month = need(struck.find((x) => x.county === 0)).month;
    expect(s.bank.ledger.journal.some((x) => x.period === month && x.source === 'operations.storms')).toBe(true);
    const cut = (from: GameState) => ({ ...from, shocks: { struck: struck.filter((x) => x.month !== month), given: [month] } }) as GameState;
    expect(() => engine.load(engine.save(cut(s)))).toThrow('storms');
    // Without the entry there is nothing left to prove it by: the limit the handoff states.
    const wiped = cut(s);
    wiped.bank = { ...s.bank, ledger: { ...s.bank.ledger, journal: s.bank.ledger.journal.map((x) => (x.source === 'operations.storms' ? { ...x, source: 'operations.losses' } : x)) } };
    expect(() => engine.load(engine.save(wiped))).not.toThrow();
    // The true case: the same months on a given economy.
    const driven = b.play(b.open('SAVES'), month);
    engine.playAlong(driven, consensusPath(need(driven.macro).outlook), 1);
    expect(need(driven.shocks).given).toContain(month);
    expect(engine.hash(engine.load(engine.save(driven)))).toBe(engine.hash(driven));
  }, 60_000);
  it('holds a head office said to be shut to the storm that shut it, and to its end', () => {
    const x = shockBench({ assets: stormAssets(1.2, 0.04, PREMIUM) });
    const s = x.play(x.open('SAVES'), 1);
    for (let i = 0; i < 40 && !s.shocks?.headOffice; i++) x.play(s);
    const [row] = need(need(s.shocks).headOffice);
    expect(need(row).until).toBeGreaterThan(need(row).month + 1);
    expect(x.engine.hash(x.engine.load(x.engine.save(s)))).toBe(x.engine.hash(s));
    const rest: Shocks = { ...need(s.shocks) };
    Reflect.deleteProperty(rest, 'headOffice');
    for (const shocks of [rest, { ...rest, headOffice: [{ ...need(row), until: need(row).until + 1 }] }, { ...rest, headOffice: [need(row), need(row)] }, { ...rest, headOffice: [{ ...need(row), month: need(row).month - 1 }] }]) {
      expect(() => x.engine.load(x.engine.save({ ...s, shocks } as GameState))).toThrow('storms');
    }
    while (s.meta.monthIndex <= need(row).until) x.play(s);
    expect(s.shocks?.headOffice?.some((later) => later.month === need(row).month) ?? false).toBe(false);
  }, 60_000);
});
