import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bankConfig, treasuryModules, type EntityOrder } from '@denovo/config';
import type { DecisionPatch, Engine, GameState } from '../src/index';
import { companyBench, lineOf } from '../bin/company-lines';
import { engine as treasury, launch as openTreasury, openTreasury as openAlone, terms as clientTerms } from '../bin/treasury';
import { everyWithdrawal, inTurn, nameOf } from './withdraw-fixture';

/** One order drawn: which, whose, and three numbers it is made of. */
type Draw = readonly [kind: number, whose: number, a: number, b: number];
type Pool = readonly ((s: GameState, whose: number, a: number, b: number) => DecisionPatch)[];
const month = (s: GameState) => s.meta.monthIndex;
const MODES = ['manual', 'policy', 'delegated'] as const;
const pick = <T,>(xs: readonly T[], n: number): T => xs[n % xs.length] as T;

/** What any bank with businesses may be asked: who decides, a rate, and each instruction a business takes. */
const common: Pool = [
  (_, w) => ({ modes: { staffing: pick(MODES, w) } }),
  (_, w) => ({ style: pick(['chair', 'balanced', 'handsOn'] as const, w) }),
  (_s, _w, a) => ({ depositRates: { savings: (a % 40) / 1000 } }),
  (s, w, a) => ({ business: { id: w + 1, month: month(s), action: pick(['runoff', 'restart', 'renew', 'cancel'] as const, a) } }),
  (s, w, a, b) => ({ business: { id: w + 1, month: month(s), action: 'offer', share: 1 / (1 + (a % 3)), askingCents: 1 + b } }),
  (s, w, a) => ({ business: { id: w + 1, month: month(s), action: 'convert', counterparty: 'closer', bankShare: 0.4, setupCents: 1_000_000 + a } }),
  (s, w, a) => ({ allocation: { month: month(s), method: (w + a) % 2 ? 'rwa' : 'revenue' } }),
  (s, _w, a) => ({ treasury: { action: 'boxes', month: month(s), terms: { office: 0, capacity: 50 + (a % 50), rent: 1000 + a, mode: pick(MODES, a) } } }),
];

/** Plays two months of drawn orders, whatever comes of them, then asks every order of the next month to be taken back. */
function play(engine: Engine, bytes: Uint8Array, pool: Pool, months: readonly (readonly Draw[])[]) {
  const s = engine.load(bytes), make = ([kind, whose, a, b]: Draw, now = s) => pick(pool, kind)(now, whose, a, b);
  for (const drawn of months.slice(0, -1)) {
    for (const draw of drawn) engine.submitDecisions(s, make(draw));
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
  }
  if (s.status !== 'active') return [];
  const opened = engine.save(s);
  return everyWithdrawal(engine, opened, inTurn(engine, opened, (months.at(-1) ?? []).map((draw) => (now: GameState) => make(draw, now))));
}
const natural = fc.nat({ max: 1_000_000 });
const drawn = (least: number, most: number) => fc.array(fc.tuple(natural, fc.nat({ max: 4 }), natural, natural), { minLength: least, maxLength: most });
const months = fc.tuple(drawn(0, 3), drawn(0, 3), drawn(5, 9));
/** Every kind of order as likely as another: the library would else begin each number near nothing. A month found at fault is told as it was drawn: each try at a smaller one plays months again. */
const RUNS = { numRuns: 20, noBias: true, endOnFailure: true };

describe('orders the bank takes only in another order of signing than their own', () => {
  it('gives back the policy a restart was signed on, where the style signed after it lets the restart stand alone', () => {
    // Found by the draw below in month 31. The settlement company rests because its files are not reviewed. Run by hand it may start again only
    // on a policy that reviews them; under the chairman's style a department head reviews them, and it may start again on nothing else.
    const b = companyBench(), s = b.opening(), { engine } = b;
    const [id = 0] = b.authorize(s, lineOf('settlement'));
    b.form(s, id);
    b.open(s, id);
    engine.advance(s, { target: { months: 30 - month(s) }, stopOn: [] });
    const policy = { mode: 'manual', review: false, price: 'standard', closers: 1, share: 1 } as const;
    const files = (review: boolean) => (x: GameState): DecisionPatch => ({ titleCompany: { id, month: month(x), policy: { ...policy, review } } });
    for (const patch of [{ style: 'handsOn' } as const, files(false)(s)]) expect(engine.submitDecisions(s, patch)).toMatchObject({ ok: true });
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
    const restart = (x: GameState): DecisionPatch => ({ business: { id, month: month(x), action: 'restart' } }), chair = (): DecisionPatch => ({ style: 'chair' });
    const opened = engine.save(s), takes = (...makes: ((x: GameState) => DecisionPatch)[]) => { const x = engine.load(opened); return makes.map((make) => engine.submitDecisions(x, make(x)).ok); };
    expect([month(s), s.businesses.cases.find((x) => x.id === id)?.status]).toEqual([31, 'suspended']);
    expect([takes(restart, chair), takes(chair, restart)]).toEqual([[false, true], [true, true]]);
    const out = everyWithdrawal(engine, opened, inTurn(engine, opened, [files(true), restart, chair]));
    expect(out.map(({ order, why }) => [nameOf(order), why])).toEqual([['titleCompany.order', null], ['business.restart', null]]);
  }, 60_000);
});
describe('any orders of any month can be taken back one by one, each to the game that never signed it, or are refused for cause', () => {
  it('of a group with companies at work, one approved and one proposed', () => {
    const b = companyBench(), s = b.opening(), { engine } = b;
    const ids = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'), lineOf('cdcCompany'));
    for (const id of ids.slice(0, 2)) {
      b.form(s, id);
      b.open(s, id);
    }
    const money = (s_: GameState, w: number, a: number, b_: number): EntityOrder => ({ id: w + 1, month: month(s_), action: pick(['capitalize', 'commit', 'advance', 'distribute'] as const, a), amount: pick([1, 1_000_000, 7_500_000, 10_000_000, 60_000_000, 150_000_000], b_) });
    const pool: Pool = [
      ...common,
      (x, w, a, n) => ({ entityOrders: [money(x, w, a, n)] }),
      (x, w, a, n) => ({ entityOrders: [money(x, w, a, n), money(x, (w + 1) % 5, n, a)] }),
      (x, w, a) => ({ business: { id: x.businesses.next, month: month(x), action: 'launch', terms: lineOf(pick(['title', 'cdcCompany', 'swapOffice', 'settlement', 'muniDealerCompany'], w + a)).terms } }),
      (x, w, a) => ({ titleCompany: { id: 2, month: month(x), policy: { ...x.entityBooks?.titleCompanies?.[0]?.policy, mode: pick(MODES, w), review: a % 2 === 0, closers: 1 + (a % 3) } } as never }),
      (x, _w, a) => ({ swaps: { id: 1, month: month(x), policy: { mode: 'manual', fee: 0.003, utilization: 1 / (1 + (a % 3)), review: a % 2 === 0, override: false } } }),
      (x, _w, a) => ({ swaps: { id: 1, month: month(x), renew: { dealer: 'dealer', expires: 250 + (a % 9), accepted: true } } }),
    ];
    const bytes = engine.save(s), back = { taken: 0, refused: 0 };
    fc.assert(fc.property(months, (all) => {
      for (const { why } of play(engine, bytes, pool, all)) back[why === null ? 'taken' : 'refused']++;
    }), RUNS);
    expect(back.taken).toBeGreaterThan(back.refused);
  }, 120_000);
  it('of a treasury desk with its services, run by hand and by rules by turns', () => {
    const pool: Pool = [
      ...common,
      (x, w, a) => ({ service: { month: month(x), lines: [{ id: 1, policy: { ...bankConfig.service.defaults, mode: pick(MODES, w), growth: a % 30, producers: pick(MODES, w) === 'manual' && a % 2 ? a % 3 : null } }] } }),
      (x, w, a) => ({ service: { month: month(x), lines: [{ id: 1, policy: { ...bankConfig.service.defaults, mode: x.settings.modes.staffing, growth: a % 30, posture: pick(['lean', 'standard', 'generous'] as const, w) } }] } }),
      (x, _w, a) => ({ treasury: { action: 'terms', month: month(x), id: 1, terms: { ...clientTerms, adoption: 1 / (1 + (a % 4)) } } }),
      (x, _w, a) => ({ treasury: { action: 'transfer', month: month(x), id: 1, counterparty: 'replacement', cost: a * 1000 } }),
    ];
    const bytes = treasury.save(openTreasury()), base = treasury.load(bytes);
    treasury.advance(base, { target: { months: 1 }, stopOn: [] });
    const opened = treasury.save(base);
    let taken = 0;
    fc.assert(fc.property(months, (all) => {
      for (const { why } of play(treasury, opened, pool, all)) if (why === null) taken++;
    }), RUNS);
    expect(taken).toBeGreaterThan(0);
  }, 120_000);
  it('of a treasury desk whose services are proposed, taken on and lost with it', () => {
    const route = { mode: 'build', producers: 2, rampMonths: 1, platformCents: 10_000 } as const;
    const service = (x: GameState, _w: number, a: number): DecisionPatch => ({ business: { id: x.businesses.next, month: month(x), action: 'launch', terms: { line: pick(treasuryModules, a), route } } });
    const apart = (x: GameState, _w: number, a: number): DecisionPatch => ({ business: { id: x.businesses.next, month: month(x), action: 'launch', terms: lineOf(pick(['cdc', 'cdcCompany', 'leasing'], a)).terms } });
    const host = (x: GameState, _w: number, a: number): DecisionPatch => ({ business: a % 3 ? { id: 1, month: month(x), action: 'runoff' } : { id: 1, month: month(x), action: 'convert', counterparty: 'closer', bankShare: 0.4, setupCents: 1_000_000 } });
    const s = openAlone();
    treasury.advance(s, { target: { months: 2 }, stopOn: [] });
    const bytes = treasury.save(s);
    let taken = 0;
    fc.assert(fc.property(months, (all) => {
      for (const { why } of play(treasury, bytes, [...common, service, service, service, apart, apart, host], all)) if (why === null) taken++;
    }), RUNS);
    expect(taken).toBeGreaterThan(0);
  }, 120_000);
});
