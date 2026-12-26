import { businessesUi } from '@denovo/config';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DecisionPatch, GameState, ValidationResult } from '../src/index';
import { companyBench, lineOf } from '../bin/company-lines';
import { engine as desks, launch } from '../bin/treasury';

/**
 * A refused order of a business says why (Stage 35, A2), and no order is refused that was not before: what is refused is held by
 * the tests of each line. The reason is a plain sentence, or a word of the engine's that the screens have words for.
 */
const known = new Set([...businessesUi.refusals, ...businessesUi.bars].map((entry) => entry.code));
const reasonOf = (result: ValidationResult) => {
  expect(result.ok).toBe(false);
  const reason = result.issues[0]?.reason ?? '';
  // A sentence of its own, with no amount in cents, no business's number and no code.
  if (!known.has(reason) && !reason.startsWith('Requires active ')) expect(reason).toMatch(/^[A-Z][^#→·_{}]+\.$/);
  expect(reason).not.toMatch(/\bcents\b|\d{4,}/);
  return reason;
};

const b = companyBench();
const { engine } = b;
const why = (s: GameState, patch: DecisionPatch) => {
  const before = engine.hash(s);
  const reason = reasonOf(engine.submitDecisions(s, patch));
  // The minute of a board that said no is kept, as it always was. Nothing else moves.
  if (!reason.startsWith('Risk') && !reason.startsWith('Restore')) expect(engine.hash(s)).toBe(before);
  return reason;
};

describe('an order for a business', () => {
  let s: GameState;
  let swaps = 0;
  beforeAll(() => {
    s = b.opening();
    swaps = b.authorize(s, lineOf('swapOffice'))[0] ?? 0;
  }, 60_000);
  const act = (action: 'renew' | 'restart' | 'cancel' | 'runoff', id = swaps, month: number = s.meta.monthIndex): DecisionPatch => ({ business: { id, month, action } });

  it('says what is wrong with the order itself', () => {
    expect(why(s, act('runoff', swaps, s.meta.monthIndex + 1))).toBe('The order was made out for another month. Make it out again.');
    expect(why(s, act('runoff', 99))).toBe('The bank has no such business.');
    expect(why(s, act('runoff', -1))).toBe('Something in the order is left out or outside its bounds.');
    const fresh = structuredClone(s);
    fresh.decisions = null;
    expect(why(fresh, act('runoff'))).toMatch(/has not closed its first month/);
  });

  it('says why each order is not open to a business where it stands', () => {
    expect(why(s, act('restart'))).toBe('Only a business that has been stopped can be restarted.');
    expect(why(s, act('renew'))).toBe('Only an approval that has run out can be renewed.');
    expect(why(s, act('cancel'))).toMatch(/A business that has opened is closed instead/);
    expect(why(s, { business: { id: swaps, month: s.meta.monthIndex, action: 'offer', share: 1, askingCents: 100 } })).toMatch(/^There is nothing to sell/);
    expect(why(s, b.launch(s, lineOf('swapOffice').terms))).toMatch(/^The bank already has this business/);
    const signed = engine.load(engine.save(s));
    b.sign(signed, act('runoff'));
    expect(why(signed, act('runoff'))).toMatch(/^Another order for it is signed this month/);
  });

  it('names what bars it, and what the board said', () => {
    const barred = engine.load(engine.save(s));
    barred.organization.restrictedSince = 1;
    barred.organization.fhcSince = null;
    const result = engine.submitDecisions(structuredClone(barred), b.launch(barred, lineOf('insurer').terms));
    expect(result.issues[0]).toMatchObject({ control: 'business.powers', code: 'notAllowed' });
    expect(known.has(reasonOf(result))).toBe(true);
    const wary = engine.load(engine.save(s));
    wary.governance.sentiment = 1;
    const refused = engine.submitDecisions(wary, b.launch(wary, lineOf('cdcCompany').terms));
    expect(refused.issues[0]?.control).toBe('board.business');
    expect(reasonOf(refused)).toBe('Restore capital, cash or board confidence before expanding');
  });

  it('says why no money moves, before a company is formed, too little of it, and once it is set up', () => {
    const t = engine.load(engine.save(s));
    expect(why(t, b.batch(t, [swaps, 'commit', 1]))).toBe('The company has no capital yet. Its owner forms it by paying some in.');
    expect(why(t, b.batch(t, [swaps, 'capitalize', 1]))).toBe('The first payment must at least cover what setting it up costs.');
    b.form(t, swaps);
    expect(why(t, b.batch(t, [swaps, 'commit', 1]))).toBe('Setting it up is paid in one sum: exactly what was signed.');
    b.open(t, swaps);
    expect(why(t, b.batch(t, [swaps, 'commit', 1]))).toBe('It is set up already.');
    // What would settle is asked of the month itself, in its own words.
    expect(why(t, b.batch(t, [swaps, 'distribute', 90_000_000]))).toBe('Trapped cash or deficit');
    b.sign(t, b.act(t, 'runoff', swaps));
    expect(why(t, b.batch(t, [swaps, 'capitalize', 100]))).toMatch(/^Another order for it is signed/);
    b.play(t);
    expect(why(t, b.batch(t, [swaps, 'distribute', 1]))).toMatch(/^It is winding down/);
    expect(why(t, b.batch(t, [swaps, 'advance', 1]))).toBe('It is stopped or winding down: nothing new is set up or lent.');
  });
});

describe('new terms of a service desk', () => {
  const s = launch();
  const id = s.entityBooks?.services?.desks[0]?.id ?? 0;
  const policy = s.entityBooks?.services?.desks[0]?.policy;
  const edit = (line: object, month: number = s.meta.monthIndex) => desks.submitDecisions({ ...s }, { service: { month, lines: [{ id, policy, ...line }] } } as unknown as DecisionPatch);
  it.each([
    ['another month', {}, 'The order was made out for another month. Make it out again.', 1],
    ['terms outside their bounds', { policy: { ...policy, growth: -1 } }, 'Something in the order is left out or outside its bounds.', 0],
    ['no such desk', { id: 99 }, 'The bank has no such business set up.', 0],
    ['a program where there is none', { digital: 5 }, 'The program is not open to that order now, or an order for it is signed this month.', 0],
    ['what clients hold elsewhere', { linkedDeposits: 5 }, 'What clients hold elsewhere counts only for a brokerage that sweeps cash into deposits and is not closing.', 0],
  ] as const)('says why: %s', (_, line, reason, later) => {
    expect(reasonOf(edit(line, s.meta.monthIndex + later))).toBe(reason);
  });
  it('takes what it always took', () => {
    expect(edit({ policy: { ...policy, growth: 5 } })).toEqual({ ok: true, issues: [] });
  });
});
