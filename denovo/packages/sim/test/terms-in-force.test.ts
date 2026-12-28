import { bankConfig, CONTROL_MODES, type ControlMode, type ServicePolicy, type StaffPosture } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { DeskTerms, Engine, GameState } from '../src/index';
import { changeTerms } from '../src/businesses/desk-terms';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';

/**
 * What a change of terms is told to do is what the coming month runs on, whoever decided before and decides after (Stage 35,
 * corrections of parts A to D). A rule or a department head may keep a term closer than the player sets it: what is told is
 * read from the engine's own handing over, and held here against the month it then plays.
 */
/** Its business plan is over once these are open: a bank that loses money is then run lean by a rule. */
const b = companyBench({ ...bankConfig, newGame: { ...bankConfig.newGame, planMonths: 12 } }), { engine } = b;
const rowOf = (s: GameState, id: number): DeskTerms => need(engine.deskTerms(s).find((row) => row.id === id));
const STAFFING = ['manual', 'policy', 'delegated'] as const satisfies readonly ControlMode[];

/** An adviser, a settlement company that loses money, treasury management, asset-based lending, a swap desk and two companies of one kind, run three months with staffing in each mode. */
const base = (() => {
  const s = b.opening(), desk = (id: string) => ({ id, terms: need(engine.launchProposal(s, id, 'build')).terms, capital: 0 });
  const ids = b.authorize(s, lineOf('ria'), lineOf('settlement'), desk('treasury'), desk('abl'), lineOf('swapOffice'), lineOf('cdc'), lineOf('cdcCompany'));
  const [ria = 0, closings = 0, treasury = 0, abl = 0, swaps = 0, cdc = 0, cdcCompany = 0] = ids;
  for (const id of [ria, closings, swaps, cdc, cdcCompany]) {
    b.form(s, id);
    b.open(s, id);
  }
  for (const id of [treasury, abl]) {
    b.sign(s, { modes: { staffing: 'manual' }, ...b.batch(s, [id, 'commit', need(engine.launchProposal(s, b.caseOf(s, id).terms.line, 'build')).terms.route.mode === 'build' ? (b.caseOf(s, id).terms.route as { platformCents: number }).platformCents : 0]) });
    b.play(s);
  }
  return { ids, closings, treasury, cdc, cdcCompany, bytes: engine.save(s) };
})();
const { ids } = base;

/** Held by its supervisor, a bank’s department heads stop every desk from growing; run lean, its rule keeps fewer people than are set. */
type Shape = 'as it is' | 'held' | 'lean';
function played(staffing: ControlMode, shape: Shape): Uint8Array {
  const s = engine.load(base.bytes);
  b.sign(s, { modes: { staffing } });
  b.play(s, 6);
  if (shape === 'lean') {
    // A bank past its plan whose last twelve months lost money: its rule runs every function lean.
    s.summaries = s.summaries.map((one) => ({ ...one, netIncome: -Math.abs(one.netIncome) - 1 }));
    b.play(s);
  }
  if (shape === 'held') {
    s.enforcement.held = 1;
    b.play(s);
    s.enforcement.held = 1;
  }
  return engine.save(s);
}

describe('what a change of terms is told to do', () => {
  const pick = <T,>(all: readonly T[], at: number): T => all[at % all.length] as T;
  const MODES = [undefined, ...CONTROL_MODES], PRICES: readonly (ServicePolicy['pricing'] | undefined)[] = [undefined, 'discount', 'standard', 'premium'];
  const POSTURES: readonly (StaffPosture | undefined)[] = [undefined, 'lean', 'standard', 'generous'], GROWTH = [undefined, { to: 0 }, { to: 12 }, { times: 1 }] as const;
  const cases = STAFFING.flatMap((staffing) => (['as it is', 'held', 'lean'] as const).map((shape) => [staffing, shape] as const));
  let closer = 0;
  it.each(cases)('is what the coming month runs on, staffing %s and the bank %s', (staffing, shape) => {
    const bytes = played(staffing, shape);
    for (let n = 0; n < 24; n++) {
      const s = engine.load(bytes), given = pick([undefined, undefined, ...STAFFING], n + 1);
      if (given && n % 2) b.sign(s, { modes: { staffing: given } });
      const mode = pick(MODES, n), pricing = pick(PRICES, Math.floor(n / 2) + 1), posture = pick(POSTURES, Math.floor(n / 3)), growth = pick(GROWTH, Math.floor(n / 4) + 1);
      const change = { ...(mode ? { mode } : {}), ...(pricing ? { pricing } : {}), ...(posture ? { posture } : {}), ...(growth ? { growth } : {}) };
      const label = JSON.stringify([given ?? null, change]), before = engine.deskTerms(s), hash = engine.hash(s), plan = engine.changeTerms(s, ids, change);
      expect(engine.hash(s)).toBe(hash);
      if (plan.patch) expect(engine.submitDecisions(s, plan.patch), label).toMatchObject({ ok: true });
      for (const line of plan.lines) {
        const was = need(before.find((row) => row.id === line.id)), now = rowOf(s, line.id), name = `${line.line} ${label}`;
        for (const what of ['mode', 'pricing', 'growth', 'posture'] as const) {
          const values = (row: DeskTerms) => (what === 'mode' ? { set: row.mode, runs: row.mode } : { set: row.set[what], runs: row.inForce[what] });
          const told = line.changes.find((one) => one.what === what);
          // Told as changed exactly where it is, by what is set and what runs.
          expect(told ? told.from : values(was), `${name} ${what}`).toEqual(values(was));
          expect(told ? told.to : values(was), `${name} ${what}`).toEqual(values(now));
          const asked = what === 'growth' ? (growth ? ('to' in growth ? growth.to : was.set.growth) : undefined) : change[what];
          if (asked === undefined || line.cannot.some((one) => one.what === what)) continue;
          // What is asked is set; and where it does not run, the answer says so, under a rule alone.
          expect(values(now).set, `${name} ${what}`).toBe(asked);
          if (values(now).runs !== asked) {
            closer++;
            expect(now.mode, name).not.toBe('manual');
            expect([...line.changes, ...line.kept].map((one) => one.what), `${name} ${what}`).toContain(what);
          }
        }
        expect(line.mode, name).toBe(now.mode);
      }
      const told = engine.deskTerms(s);
      b.play(s);
      for (const row of told) {
        const close = s.entityBooks?.services?.desks.find((one) => one.id === row.id)?.history.at(-1), closing = s.entityBooks?.titleCompanies?.find((one) => one.id === row.id)?.history.at(-1);
        if (b.caseOf(s, row.id).status !== 'effective') continue;
        if (close) {
          const { mode: decides, posture: kept } = close.policy as { mode: ControlMode; posture: StaffPosture };
          expect({ mode: decides, pricing: close.price, growth: close.growth, posture: decides !== 'manual' && s.decisions?.staffingLean ? 'lean' : kept }, `${row.line} ${label}`).toEqual({ mode: row.mode, ...row.inForce });
        }
        if (closing) expect({ mode: closing.policy.mode, pricing: closing.price }, `${row.line} ${label}`).toEqual({ mode: row.mode, pricing: row.inForce.pricing });
      }
    }
  }, 120_000);
  it('has met terms that a rule kept closer', () => expect(closer).toBeGreaterThan(20));

  it('undoes what a rule had put on a business, where it is taken by hand on terms it was set to already', () => {
    // Its head had stopped it from growing; by hand it is to take twelve a month, as it was set to.
    const s = engine.load(played('delegated', 'held')), id = base.treasury;
    b.sign(s, need(engine.changeTerms(s, [id], { growth: { to: 12 } }).patch));
    expect(rowOf(s, id)).toMatchObject({ mode: 'delegated', set: { growth: 12 }, inForce: { growth: 0 } });
    const asked = engine.changeTerms(s, [id], { mode: 'manual', growth: { to: 12 } });
    expect(need(asked.lines[0]).changes).toContainEqual({ what: 'growth', from: { set: 12, runs: 0 }, to: { set: 12, runs: 12 } });
    b.sign(s, need(asked.patch));
    expect(rowOf(s, id)).toMatchObject({ mode: 'manual', set: { growth: 12 }, inForce: { growth: 12 } });
    // 28 December 2026: taken by hand by itself and nothing else asked, it takes on more again at the pace it was set to, as its page says it may (it was held at 0 until then), and that is told.
    const t = engine.load(played('delegated', 'held'));
    b.sign(t, need(engine.changeTerms(t, [id], { growth: { to: 12 } }).patch));
    expect(need(engine.changeTerms(t, [id], { mode: 'manual' }).lines[0]).changes).toContainEqual({ what: 'growth', from: { set: 12, runs: 0 }, to: { set: 12, runs: 12 } });
  });
});

describe('one change for businesses of one kind', () => {
  it('holds the order of the first and names the second, and never replaces the one with the other', () => {
    const s = engine.load(played('manual', 'as it is')), pair = [base.cdc, base.cdcCompany];
    const plan = engine.changeTerms(s, pair, { mode: 'policy' });
    expect(plan.lines.map((line) => [line.changes.map((one) => one.what), line.cannot])).toEqual([[['mode'], []], [[], [{ what: 'mode', why: 'One change can hold the order of one business of this kind. Change this one by itself.' }]]]);
    expect(need(plan.patch).community).toMatchObject({ id: base.cdc, policy: { mode: 'policy' } });
    b.sign(s, need(plan.patch));
    expect(pair.map((id) => rowOf(s, id).mode)).toEqual(['policy', 'manual']);
  });
});

describe('one change for several businesses', () => {
  it('is tried as a whole: one that the game takes alone and not beside the others is named, and left out of what is signed', () => {
    const s = engine.load(played('manual', 'as it is')), [first = 0, second = 0] = [base.treasury, need(ids.find((id) => rowOf(s, id).line === 'ria'))].sort((x, y) => x - y);
    const reason = 'The two are too much together.', seen: number[] = [];
    const plan = changeTerms(b.c, s, [first, second], { pricing: 'premium' }, () => false, (patch) => {
      const copy = { ...s }, result = engine.submitDecisions(copy, patch), lines = patch.service?.lines.length ?? 0;
      seen.push(lines);
      return { result: lines > 1 ? { ok: false, issues: [{ control: 'service', reason }] } as unknown as typeof result : result, copy };
    });
    expect(Math.max(...seen)).toBe(2);
    expect(plan.lines.map((line) => [line.id, line.changes.map((one) => one.what), line.cannot])).toEqual([[first, ['pricing'], []], [second, [], [{ what: 'pricing', why: reason }]]]);
    expect(need(plan.patch).service?.lines.map((line) => line.id)).toEqual([first]);
  });
});

describe('who decides, in the month staffing is taken by hand', () => {
  const why = 'Staffing was taken by hand this month, and every business with it. A policy or a department head may be given this one from next month.';
  it('is each business’s own hand, said before it is signed, and may be given away the month after', () => {
    const s = engine.load(played('delegated', 'as it is'));
    b.sign(s, { modes: { staffing: 'manual' } });
    for (const id of ids) {
      expect(rowOf(s, id), rowOf(s, id).line).toMatchObject({ mode: 'manual', takes: { mode: why } });
      for (const mode of ['policy', 'delegated'] as const) expect(engine.changeTerms(s, [id], { mode })).toMatchObject({ patch: null, lines: [{ mode: 'manual', changes: [], kept: [], cannot: [{ what: 'mode', why }] }] });
      // Left by hand, there is nothing it cannot take.
      expect(engine.changeTerms(s, [id], { mode: 'manual' })).toMatchObject({ patch: null, lines: [{ cannot: [] }] });
    }
    const priced = engine.changeTerms(s, [base.closings], { mode: 'policy', pricing: 'discount' });
    expect(need(priced.lines[0])).toMatchObject({ mode: 'manual', cannot: [{ what: 'mode', why }] });
    b.play(s);
    for (const id of ids) expect(rowOf(s, id).takes.mode, rowOf(s, id).line).toBeNull();
    b.sign(s, need(engine.changeTerms(s, [base.treasury, base.closings], { mode: 'policy' }).patch));
    b.play(s);
    expect([base.treasury, base.closings].map((id) => rowOf(s, id).mode)).toEqual(['policy', 'policy']);
  });
  it.each(Object.entries(DESKS))('holds for every kind of desk with a mode of its own: %s', async (_, make) => {
    const { s, engine: own } = await need(make)();
    expect(own.submitDecisions(s, { modes: { staffing: 'delegated' } }).ok).toBe(true);
    own.advanceMonth(s);
    expect(own.submitDecisions(s, { modes: { staffing: 'manual' } }).ok).toBe(true);
    for (const row of own.deskTerms(s)) {
      if (row.mode === null) continue;
      expect(row.mode, row.line).toBe('manual');
      const plan = (own as Engine).changeTerms(s, [row.id], { mode: 'policy' });
      expect(plan, row.line).toMatchObject({ patch: null, lines: [{ changes: [], cannot: [{ what: 'mode' }] }] });
      if (row.takes.pricing === null || row.takes.growth !== 'It is winding down, and takes nobody new on any terms.') expect(row.takes.mode, row.line).toBe(why);
    }
  }, 60_000);
});
