import { CONTROL_MODES, DECISION_AREAS, type ControlMode } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { companyBench, need } from '../bin/company-lines';
import { deskAt } from '../src/businesses/companies';
import type { GameState } from '../src/index';
import { group, GROUPS } from './every-line-groups';

/**
 * Every line of the catalog at work in four groups of invented banks, handed whole to policies and to department heads for a year
 * (26 §§1, 4 and 5; Phase 9, Stage 36, B2). Nothing is signed: whoever decides launches, closes, renews, hands over, pays into or pays out
 * of no business, changes nothing the player has set, and is named beside what each desk did. Taken back and given away again, each desk has
 * the terms it had.
 */
const b = companyBench(), { engine, c } = b;
/** The rows of the digest a desk writes, by its line; a service desk's own are under the name of its pool or its line. */
const ROWS: Record<string, string> = { mortgageOffice: 'mortgage', mortgage: 'mortgage', servicing: 'servicing', servicingOffice: 'servicing', leasing: 'lease', leasingCompany: 'lease', equipment: 'lease', sba: 'sba', securitization: 'trust', securitizationOffice: 'trust',
  customerSwaps: 'swaps', swapOffice: 'swaps', syndications: 'syndications', muniDealer: 'underwriting', muniDealerCompany: 'underwriting', investmentBank: 'underwriting', insurer: 'insurer', communityDesk: 'community', cdc: 'community',
  cdcCompany: 'community', settlement: 'titleCompany', title: 'titleCompany', processing: 'processing' };

/** All that only the player may do, as it stands. A business may be stopped by others: that is no act of a rule. */
const reserved = (s: GameState) => structuredClone({
  next: s.businesses.next,
  cases: s.businesses.cases.map((x) => ({ id: x.id, terms: x.terms, over: !['effective', 'suspended'].includes(x.status), pending: x.pending })),
  waiting: s.entityBooks?.pending,
  owned: s.entityBooks?.children.map((x) => ({ id: x.scope, committed: x.committed, paidIn: b.balance(x.ledger, c.roles.surplus) + b.balance(x.ledger, c.roles.commonStock) })),
  offices: s.premises.offices.map((x) => [x.id, x.county, x.kind]),
  bank: { fhc: s.organization.fhcSince, paidIn: b.balance(s.bank.ledger, c.roles.surplus) + b.balance(s.bank.ledger, c.roles.commonStock) },
  // The rates of deposits are set down as a rule moves them, so that they are taken back where they stand (26 §1).
  settings: Object.fromEntries(Object.entries(s.settings).filter(([key]) => key !== 'modes' && key !== 'depositRates')),
});
const all = (mode: ControlMode) => ({ modes: Object.fromEntries(DECISION_AREAS.map((area) => [area, mode])) });

describe.each(GROUPS)('%s', (_, ids, unfunded) => {
  const start = group(b, ids, unfunded);
  b.sign(start, all('manual'));
  b.play(start);
  const bytes = engine.save(start);
  it.each(CONTROL_MODES.filter((mode) => mode !== 'manual'))('a year in the hands of %s: every reserved act is left to the player, and each desk says who decided', (mode) => {
    const s = engine.load(bytes), was = reserved(s), from = s.meta.monthIndex;
    b.sign(s, all(mode));
    const told = new Set<string>();
    for (let k = 0; k < 12; k++) {
      b.play(s);
      for (const x of engine.businesses(s).digest) if (x.mode === mode && x.kind === 'action' && String(x.to)) told.add(x.control);
      expect(reserved(s)).toEqual(was);
    }
    for (const child of s.entityBooks?.children ?? []) expect(child.history.filter((h) => h.period >= from && h.order)).toEqual([]);
    // No desk with customers of its own goes past the people and the pace the player allows it, whoever decides.
    for (const { policy, history } of s.entityBooks?.services?.desks ?? []) for (const h of history.filter((x) => x.month >= from)) {
      expect(h.policy.mode).toBe(mode);
      expect(h.team.producers).toBeLessThanOrEqual(policy.maximum);
      expect(h.growth).toBeLessThanOrEqual(policy.growth);
      expect(h.won).toBeLessThanOrEqual(h.room);
    }
    for (const row of engine.deskTerms(s)) {
      if (!deskAt(s.entityBooks, row.id)) continue;
      expect(row.mode ?? s.settings.modes[need(row.follows)], row.line).toBe(mode);
      expect([...told].some((x) => (ROWS[row.line] ? x.startsWith(`business.${ROWS[row.line]}.${row.id}`) : x === `business.${row.line}.service`)), `${row.line} says who decided`).toBe(true);
    }
  });
  it('taken back by hand and given away again, each desk has the terms the player had set', () => {
    const s = engine.load(bytes);
    b.sign(s, all('policy'));
    b.play(s, 2);
    const set = () => engine.deskTerms(s).map(({ line, set: terms }) => ({ line, terms }));
    const was = set();
    b.sign(s, all('manual'));
    b.play(s, 2);
    const copy = engine.load(engine.save(s));
    for (const x of [s, copy]) { b.sign(x, all('policy')); b.play(x); }
    expect(set()).toEqual(was);
    expect(engine.hash(copy)).toBe(engine.hash(s));
  });
});
