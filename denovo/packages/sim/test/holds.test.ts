import { describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { bench, partner, terms as bankDealer } from '../bin/capital-markets';
import { smallestTake } from '../src/businesses/capital-markets-book';
import { holdsOf, type Hold } from '../src/businesses/holds';
import type { GameState } from '../src/index';

/** What of the bank's standing holds each line, written out by hand: a question taken from a line, or given to one, fails here (Stage 35, corrections of part E, round 2). The locks themselves are played in `lending-holds.test.ts` and in the app's `business-frame.test.tsx`. */
const b = bench(), { engine } = b, OWNER = ['ownerBills', 'ownerRestricted', 'ownerCapital'] as const;
const LENDS: readonly Hold[] = ['run', 'capital', 'newBank', 'regulator', ...OWNER], SERVES: readonly Hold[] = ['run', 'capital', 'newBank', ...OWNER];
const HELD: Readonly<Record<string, readonly Hold[]>> = {
  ndfi: LENDS, abl: LENDS, warehouse: LENDS, correspondent: LENDS, lease: SERVES, servicing: SERVES, syndication: ['run', 'capital'], swap: ['run', 'capital'], arranger: ['run', 'capital'],
  underwriter: ['run', 'regulator'], community: ['run', 'regulator'], dataServices: ['regulator'], merchant: [], agency: [], trust: [], wealth: [], cards: [],
};
type Strike = Exclude<Hold, 'dealer' | 'ownCards' | 'head' | 'closed' | 'program' | 'limit' | 'behind' | 'draw' | 'issue' | 'nobody' | 'cleared' | 'full'>;
const review = (more: { overdue?: boolean; restricted?: boolean; deficient?: boolean }) => (s: GameState) => {
  s.organization = { ...s.organization, parent: { review: { restricted: false, plan: { deficient: more.deficient ?? false }, size: { small: true }, capital: { minimumMet: true }, input: { overdue: more.overdue ?? false }, ...(more.restricted ? { restricted: true } : {}) } } } as unknown as GameState['organization'];
};
const STRIKES: Readonly<Record<Strike, (s: GameState) => void>> = {
  run: (s) => { s.runs = { ...s.runs, player: { ...s.runs.player, months: 1, score: 100, severity: 0.2 } }; },
  capital: (s) => { s.bank.capital = { ...s.bank.capital, wellCapitalized: false, deNovoLeverageShortfall: false } as unknown as GameState['bank']['capital']; },
  newBank: (s) => { s.bank.capital = { ...s.bank.capital, wellCapitalized: true, deNovoLeverageShortfall: true } as unknown as GameState['bank']['capital']; },
  regulator: (s) => { s.enforcement = { ...s.enforcement, held: 1 }; },
  ownerBills: review({ restricted: true, overdue: true }), ownerRestricted: review({ restricted: true }), ownerCapital: review({ deficient: true }),
};
const sound = (): GameState => { const s = b.opening(); review({})(s); return s; };
const opened = (terms: object) => ({ id: 9_999, status: 'effective', pending: null, terms: { line: 'x', route: { mode: 'build' }, ...terms } }) as unknown as Parameters<typeof holdsOf>[1];

describe.each(Object.keys(HELD))('an open business of the kind %s', (part) => {
  it.each(Object.keys(STRIKES) as Strike[])('is held, or is not, by: %s', (cause) => {
    const s = sound(), one = opened({ [part]: {} });
    expect(holdsOf(s, one)).toEqual([]);
    STRIKES[cause](s);
    expect(holdsOf(s, one)).toEqual(HELD[part]?.includes(cause) ? [cause] : []);
  });
});
it.each([['merchant', ['run', 'capital', 'regulator']], ['treasury', ['capital', 'regulator']], ['agency', ['capital', 'regulator']]] as const)('a desk run by its head: %s', (part, held) => {
  for (const cause of Object.keys(STRIKES) as Strike[]) {
    const s = sound();
    s.entityBooks = { services: { desks: [{ id: 9_999, policy: { mode: 'delegated', growth: 1 }, history: [] }] } } as unknown as NonNullable<GameState['entityBooks']>;
    STRIKES[cause](s);
    expect(holdsOf(s, opened({ [part]: {} })), cause).toEqual((held as readonly string[]).includes(cause) ? [cause] : []);
  }
});
it.each(Object.keys(STRIKES) as Strike[])('an SBA desk and a mortgage office, under: %s', (cause) => {
  const s = sound(), sba = opened({ line: 'sba' }), office = opened({ line: 'mortgageOffice' });
  s.mortgages = [{ id: 9_999 }] as unknown as NonNullable<GameState['mortgages']>;
  STRIKES[cause](s);
  expect(holdsOf(s, sba)).toEqual(SERVES.includes(cause) ? [cause] : []);
  s.settings = { ...s.settings, modes: { ...s.settings.modes, mortgageSales: 'policy' } };
  expect(holdsOf(s, office)).toEqual(['run', 'capital'].includes(cause) ? [cause] : []);
  s.settings = { ...s.settings, modes: { ...s.settings.modes, mortgageSales: 'manual' } };
  expect(holdsOf(s, office)).toEqual([]);
});
it('a run that ends as the coming month opens holds nobody', () => {
  const s = sound(), one = opened({ servicing: {} });
  s.runs = { ...s.runs, player: { ...s.runs.player, months: 1, score: 0, severity: 0.2 } };
  expect(holdsOf(s, one, engine.catalog)).toEqual([]);
  s.runs = { ...s.runs, player: { ...s.runs.player, score: 100 } };
  expect(holdsOf(s, one, engine.catalog)).toEqual(['run']);
});

describe('a municipal dealer whose capital carries no issue (the last word’s W1)', () => {
  const { flow, limits } = engine.catalog.config.capitalMarkets;
  it('knows the smallest its clients bring, whole and in part', () => {
    const least = Math.min(...flow.sizes.map((size) => size.par)) * (1 - flow.vary);
    expect(smallestTake(engine.catalog, 'muniDealerCompany', 1)).toBe(least);
    expect(smallestTake(engine.catalog, 'muniDealer', partner.bankShare)).toBeLessThanOrEqual(least * partner.bankShare);
    expect(smallestTake(engine.catalog, 'investmentBank', 1)).toBeNull();
  });
  it('is held for that, and signs none of what clients bring; one of the bank, whose capital is larger, is not held', () => {
    const c = companyBench(), line = lineOf('muniDealerCompany'), s = c.opening(), id = need(c.authorize(s, line)[0]);
    c.form(s, id);
    c.open(s, id);
    c.play(s, 6);
    const view = () => c.engine.familyView(s, id) as unknown as { readonly limits: { readonly issue: number } };
    expect(c.view(s, id).standing.holds).toContain('issue');
    for (let k = 0; k < 12 && c.caseOf(s, id).status === 'effective'; k++) {
      expect(view().limits.issue).toBeLessThan(Number(smallestTake(c.engine.catalog, line.id, 1)));
      c.sign(s, { underwriting: { month: s.meta.monthIndex, id, policy: { mode: 'policy', review: true, utilization: 1, commitment: 6e8, inventory: 9e8, spread: 0, revenue: true, override: false } } });
      c.play(s);
    }
    expect(s.entityBooks?.underwriters?.find((desk) => desk.id === id)?.history.flatMap((close) => close.deals)).toEqual([]);
    const s2 = b.working(bankDealer), own = engine.businesses(s2).cases.find((one) => one.id === s2.entityBooks?.underwriters?.[0]?.id);
    expect(limits.issue * Number(s2.bank.capital?.totalCapital)).toBeGreaterThan(Number(smallestTake(engine.catalog, 'muniDealer', 1)));
    expect(own?.standing.holds).not.toContain('issue');
  });
});
