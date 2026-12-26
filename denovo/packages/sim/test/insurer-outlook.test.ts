import { bankConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/index';
import * as economics from '../src/businesses/insurer-economics';
import { ownerFree } from '../src/businesses/data-services';
import { insurerOutlook, studyOutlook } from '../src/businesses/insurer-outlook';
import { exposure } from '../src/businesses/powers';
import { templateQuote } from '../src/businesses/economics';
import { kept } from '../src/businesses/kept';
import { profile } from '../src/businesses/powers';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { stormAssets } from '../bin/insurer-market';

/** The insurer’s outlook is studied again only when something it reads has moved (STATUS 46), and is what the study would say. */
const b = companyBench(bankConfig, true, stormAssets(0.02, 0.01));
const { engine } = b;
const c = engine.catalog;
const s = b.opening();
const id = need(b.authorize(s, lineOf('insurer'))[0]);
b.form(s, id);
b.open(s, id);
b.play(s, 2);
const outlook = (state: GameState) => insurerOutlook(c, state, b.caseOf(state, id), state.entityBooks?.insurers?.[0]);
/** The study run afresh, with the cash its owner has, as the view had it before anything was kept. */
const fresh = (state: GameState) => {
  const changing = need(state.entityBooks?.insurers?.[0]?.book).rate;
  return studyOutlook(c, { rates: state.rates, changing, setup: exposure(b.caseOf(state, id).terms.route) }, ownerFree(c, state));
};

describe('the outlook of an insurer', () => {
  it('is what the study says, month after month, asked once or twice', () => {
    for (let month = 0; month < 3; month++) {
      expect(outlook(s)).toEqual(fresh(s));
      expect(outlook(s)).toEqual(fresh(s));
      expect(engine.businesses(s).cases[0]?.insurer?.outlook).toEqual(fresh(s));
      b.play(s);
    }
  });

  it('is studied once for what it reads, and again when that moves', () => {
    const studied = vi.spyOn(economics, 'studyInsurer');
    const move = (change: (state: GameState) => void) => {
      const state = structuredClone(s);
      change(state);
      studied.mockClear();
      const first = outlook(state);
      const calls = studied.mock.calls.length;
      expect(outlook(state)).toBe(first);
      expect(studied.mock.calls.length).toBe(calls);
      expect(first).toEqual(fresh(state));
      return calls;
    };
    outlook(s);
    // Its owner's cash, or another month on the same rates, changes nothing of it.
    expect(move(() => undefined)).toBe(0);
    expect(move((state) => { need(state.organization.parent).review = null; })).toBe(0);
    // Rates, how many change insurer, and what setting it up costs each do.
    expect(move((state) => { state.rates = { ...state.rates, curveYields: state.rates.curveYields.map((y) => y + 0.01) }; })).toBe(1);
    expect(move((state) => { need(need(state.entityBooks?.insurers?.[0]).book).rate *= 2; })).toBe(1);
    expect(move((state) => { const { route } = b.caseOf(state, id).terms; if (route.mode === 'build') Object.assign(route, { platformCents: route.platformCents + 100 }); })).toBe(1);
    studied.mockRestore();
  });

  it('is kept outside the game', () => {
    const before = engine.hash(s);
    outlook(s);
    expect(engine.hash(s)).toBe(before);
  });
});

describe('a study kept', () => {
  it('is made once for each set of facts, and again for others or for another config', () => {
    const [config, other] = [{}, {}];
    let made = 0;
    const ask = (of: object, facts: unknown) => kept(of, 'study', facts, () => ++made);
    expect([ask(config, { a: 1 }), ask(config, { a: 1 }), ask(config, { a: 2 }), ask(other, { a: 1 }), ask(config, { a: 1 })]).toEqual([1, 1, 2, 3, 1]);
    // Only so many are held: the first is made again once too many others have come.
    for (let i = 0; i < 60; i++) ask(config, i);
    expect(ask(config, { a: 1 })).toBeGreaterThan(3);
  });

  it('leaves the catalog’s break-even as a bank with another config, which has nothing kept, works it out', () => {
    for (const line of ['baas_sponsor', 'prepaid_payroll', 'hsa_custodian']) {
      const p = profile(c, line);
      const again = templateQuote(c, s, p, engine.markets);
      expect(again).toEqual(templateQuote({ ...c, config: { ...c.config } }, s, p, engine.markets));
      const dearer = structuredClone(s);
      dearer.staff.prices *= 1.2;
      expect(templateQuote(c, dearer, p, engine.markets)).not.toEqual(again);
    }
  });
});
