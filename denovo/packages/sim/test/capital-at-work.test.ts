import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { exposure } from '../src/businesses/powers';
import { companyBench, lineOf, LINES, need } from '../bin/company-lines';
import * as swaps from '../bin/customer-derivatives';

/** Capital for a company the group owns, before it is set up, as it is, and at work (review 3.5): only setting it up asks whether it is set up already. */
const b = companyBench(), { engine } = b, MORE = 10_000_000;
const why = (s: GameState, id: number, action: 'capitalize' | 'commit', amount: number) => engine.submitDecisions(structuredClone(s), b.batch(s, [id, action, amount])).issues[0]?.reason ?? null;
/** Signed, saved and played by both copies alike: what the owner paid is what the company got. */
function paidIn(s: GameState, id: number, amount = MORE) {
  const without = structuredClone(s);
  b.sign(s, b.batch(s, [id, 'capitalize', amount]));
  const copy = engine.load(engine.save(s));
  engine.loadForecast(engine.forecastPacket(s));
  for (const x of [s, copy, without]) b.play(x);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(b.settled(s, id)).toMatchObject({ action: 'capitalize', amount });
  expect(b.cash(s, id) - b.cash(without, id)).toBe(amount);
  engine.load(engine.save(s));
}

describe.each(['securitizationOffice', 'swapOffice', 'mortgageOffice', 'servicingOffice', 'title', 'merchantSub'])('%s', (line) => {
  it('is given capital before it is set up, the month after, and at work', () => {
    const s = b.opening(), [id = 0] = b.authorize(s, lineOf(line));
    b.form(s, id);
    expect(why(s, id, 'capitalize', MORE)).toBeNull();
    b.open(s, id);
    paidIn(s, id);
    paidIn(s, id);
    // What it is not given twice is its setup.
    expect(why(s, id, 'commit', exposure(b.caseOf(s, id).terms.route))).toEqual(expect.any(String));
  });
});

describe('a securitization company whose agreement runs out', () => {
  const ending = (expires: number) => {
    const line = lineOf('securitizationOffice'), s = b.opening(), terms = { ...line.terms, arranger: { ...need(line.terms.arranger), expires } }, [id = 0] = b.authorize(s, { ...line, terms });
    b.form(s, id);
    return { s, id, setup: 1_000_000 };
  };
  it('is given capital to its last month, and is not set up in the last two', () => {
    const { s, id, setup } = ending(29), late = structuredClone(s);
    while (late.meta.monthIndex < 27) b.play(late);
    expect(why(late, id, 'commit', setup)).toBeNull();
    b.play(late);
    expect(why(late, id, 'commit', setup)).toEqual(expect.any(String));
    b.open(s, id);
    while (s.meta.monthIndex < 28) b.play(s);
    expect(b.caseOf(s, id).status).toBe('effective');
    paidIn(s, id);
    // Stopped as it ran out, it owes nothing past its date and asks for no cure.
    b.play(s);
    expect(b.caseOf(s, id).status).toBe('suspended');
    expect(why(s, id, 'capitalize', MORE)).toEqual(expect.any(String));
  });
  it('is neither formed nor given more once it can no longer be set up, beside one at work that is', () => {
    const line = lineOf('securitizationOffice'), terms = { ...line.terms, arranger: { ...need(line.terms.arranger), expires: 30 } }, from = b.opening(), [id = 0] = b.authorize(from, { ...line, terms });
    const formed = structuredClone(from), atWork = structuredClone(from), taken: (string | boolean)[][] = [];
    b.form(formed, id); b.form(atWork, id); b.open(atWork, id);
    for (let month = 27; month <= 32; month++) {
      const row = [from, formed, atWork].map((s) => { while (s.meta.monthIndex < month) b.play(s); return why(s, id, 'capitalize', line.capital) === null; });
      taken.push([String(month), ...row]);
      // What sets it up is taken as long as its money is, and no longer.
      expect([month, why(formed, id, 'commit', 1_000_000) === null]).toEqual([month, row[1]]);
    }
    // Two months before the end and later there is nothing left to pay for but a company at work, to the last month of its agreement.
    expect(taken).toEqual([['27', true, true, true], ['28', true, true, true], ['29', false, false, true], ['30', false, false, false], ['31', false, false, false], ['32', false, false, false]]);
    expect(why(formed, id, 'advance' as 'commit', 100_000)).toEqual(expect.any(String));
  });
  it('that cannot pay its bills is cured by capital, and started again', () => {
    const line = lineOf('securitizationOffice'), s = b.opening(), [id = 0] = b.authorize(s, line);
    b.form(s, id, 1_000_000);
    b.open(s, id);
    for (let k = 0; b.caseOf(s, id).status === 'effective'; k++) { if (k > 6) throw Error('Never short'); b.play(s); }
    expect(b.caseOf(s, id).status).toBe('suspended');
    // Its bills of some $29,000 a month, those behind and those of the months until it starts again.
    paidIn(s, id, 50_000_000);
    for (let k = 0; !engine.submitDecisions(s, b.act(s, 'restart', id)).ok; k++) { if (k > 6) throw Error('Never cured'); b.play(s); }
    b.play(s);
    expect(b.caseOf(s, id).status).toBe('effective');
    paidIn(s, id);
  });
});

/** An agreement or a license that ends in this month, by whatever name a line's terms keep it. */
const END = 40, endsAt = <T>(terms: T): T => JSON.parse(JSON.stringify(terms), (key, value: unknown) => (key === 'expires' ? END : value)) as T;
describe('one rule for an agreement or a license about to end, on every line that may own a company (item 166)', () => {
  it.each(LINES.map((line) => [line.id, line] as const))('%s', (_, line) => {
    const from = b.opening(), [id = 0] = b.authorize(from, { ...line, terms: endsAt(line.terms) }), dated = JSON.stringify(line.terms).includes('"expires"');
    const formed = structuredClone(from), atWork = structuredClone(from), first = Math.min(line.capital, line.terms.insurer || line.terms.wealth?.dealer || line.id === 'investmentBank' ? line.capital : 300_000_000);
    for (const s of [formed, atWork]) b.form(s, id, line.capital);
    b.open(atWork, id);
    const cost = exposure(b.caseOf(from, id).terms.route);
    while (atWork.meta.monthIndex < END - 3) for (const s of [from, formed, atWork]) if (s.meta.monthIndex < END - 3) b.play(s);
    for (let month = END - 3; month <= END + 1; month++) {
      for (const s of [from, formed, atWork]) while (s.meta.monthIndex < month) b.play(s);
      const early = !dated || month + 1 < END, before = !dated || month < END;
      // Neither formed nor set up, nor given more towards it, on what ends this month or the next.
      expect([month, why(from, id, 'capitalize', first) === null]).toEqual([month, early]);
      expect([month, why(formed, id, 'capitalize', MORE) === null, why(formed, id, 'commit', cost) === null]).toEqual([month, early, early]);
      // At work it may be given capital to the last month before that, and what is taken is paid.
      const taken = why(atWork, id, 'capitalize', MORE) === null;
      if (before) expect([month, taken]).toEqual([month, true]);
      if (taken) paidIn(structuredClone(atWork), id);
    }
  });
});

describe('a swap line of the bank’s own, which has no books of a company to say it is set up', () => {
  const setup = (s: GameState) => swaps.engine.submitDecisions(s, { entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: swaps.route.platformCents }] });
  it('is set up and paid for once', () => {
    const s = swaps.openDesk();
    expect(s.entityBooks?.swaps).toHaveLength(1);
    expect(setup(s)).toMatchObject({ ok: false, issues: [{ reason: 'It is set up already.' }] });
  });
  it.each(['isda', 'csa'])('is not set up without its %s, which its approval does not ask for', (paper) => {
    // It is approved, and the order that would set it up is what is refused.
    expect(() => swaps.openDesk({ line: 'customerSwaps', swap: { ...swaps.swap, [paper]: false }, route: swaps.route })).toThrow('An agreement or a license it rests on is not in hand');
  });
});
