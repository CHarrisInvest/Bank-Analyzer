import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { forecastView, type createEngine, type GameState } from '../src/index';
import { companyBench, LINES, need } from '../bin/company-lines';
import { DESKS, type Open } from '../bin/every-line';
import { partner, terms as insurer } from '../bin/insurer';
import { marketBench, stormAssets } from '../bin/insurer-market';

/** What the screens read of a business that is over, or in its state's hands (Stage 35, H1): the month it ends in, told ahead and then no more; its figures to that month; its agreements. Reads alone. */
type Engine = ReturnType<typeof createEngine>;
const b = companyBench(), opened = b.engine.save(b.opening());
const caseOf = (engine: Engine, s: GameState, id: number) => need(engine.businesses(s).cases.find((one) => one.id === id));
const turnOf = (engine: Engine, s: GameState, id: number, months: number) => forecastView(engine.catalog, engine.calendar, s, engine.forecast(s, { months })).lines.turns.find((one) => one.id === id);
/** The last month of its own figures, whichever way its family keeps them. */
function lastFigure(engine: Engine, s: GameState, id: number): number | undefined {
  const view = engine.familyView(s, id) as { readonly months?: readonly { readonly month?: number; readonly record?: { readonly month: number } }[] } | null, row = view?.months?.at(-1);
  return row?.month ?? row?.record?.month;
}
const formed = (line: (typeof LINES)[number]) => (): Promise<Open> => {
  const s = b.engine.load(opened), [id = 0] = b.authorize(s, line);
  b.form(s, id);
  b.open(s, id);
  return Promise.resolve({ s, engine: b.engine });
};
// Guaranteed lending is left out: its loans run for years after it closes.
const KINDS: Record<string, () => Promise<Open>> = { ...Object.fromEntries(Object.entries(DESKS).filter(([line]) => line !== 'sba')), ...Object.fromEntries(LINES.map((line) => [line.id, formed(line)])) };

describe('a business told to close, of every kind', () => {
  it.each(Object.entries(KINDS))('is told in a forecast to be over after the month the game has it over in, and nothing of it is told after that: %s', async (line, make) => {
    const { s, engine } = await make(), play = (months: number) => engine.advance(s, { target: { months }, stopOn: [] });
    play(2);
    const { id } = need(s.businesses.cases.find((one) => one.effective !== null)), over = () => caseOf(engine, s, id).standing.finished;
    expect(engine.submitDecisions(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
    let before = engine.save(s);
    for (let month = 0; !over(); month++) {
      if (month > 60) throw new Error(`${line} never wound down`);
      before = engine.save(s);
      play(1);
    }
    const last = s.meta.monthIndex - 1, eve = engine.load(before), hash = engine.hash(eve);
    // Seen from the month before, where that is the forecast's own last month and where it is not.
    for (const months of [1, 6]) expect(turnOf(engine, eve, id, months), `${String(months)} months`).toMatchObject({ ends: 'runoff', last });
    expect(engine.hash(eve)).toBe(hash);
    expect(turnOf(engine, s, id, 6)).toBeUndefined();
    const figures = lastFigure(engine, s, id);
    if (figures !== undefined) expect(figures).toBeLessThanOrEqual(last);
    play(3);
    expect(lastFigure(engine, s, id)).toBe(figures);
  }, 90_000);
});

describe('the agreements of an insurer its state has taken over', () => {
  it('end with it, and it is never told to be started again', () => {
    const m = marketBench(bankConfig, stormAssets(0.5, 0.03)), s = m.writer({ ...insurer, route: partner }, 0, { premium: 1_200_000_000, price: 'discount' }, { mode: 'manual' }), { id } = need(s.entityBooks?.insurers?.[0]);
    const rows = () => m.engine.partnerships(s).agreements.filter((row) => row.business === id), asked = () => m.engine.partnerships(s).relied.some((row) => row.restarts.includes(id));
    expect(rows().length).toBeGreaterThan(0);
    expect([rows().some((row) => row.restarts), rows().some((row) => row.stage === 'ending'), asked()]).toEqual([true, false, true]);
    // The month's close found it under what its state asks: read alone, on a copy.
    const books = need(s.entityBooks), desk = need(books.insurers?.[0]);
    s.entityBooks = { ...books, insurers: [{ ...desk, seized: s.meta.monthIndex - 1 }] };
    expect(caseOf(m.engine, s, id).standing.seized).toBe(true);
    expect([rows().every((row) => !row.restarts && row.stage === 'ending' && row.renewal.how !== 'order'), asked()]).toEqual([true, false]);
  });
});

describe('what an agreement’s business earned', () => {
  it('counts what setting it up cost in the month that is paid, as its line’s results have it', async () => {
    const s = b.engine.load(opened), line = need(b.engine.launchProposal(s, 'treasury', 'partner')), [id = 0] = b.authorize(s, { id: 'treasury', terms: line.terms, capital: 0 });
    const earned = () => need(b.engine.partnerships(s).agreements.find((row) => row.business === id)).earned;
    expect(earned()).toBeNull();
    const setup = need(b.engine.openingMoney(s, id)).setup;
    b.sign(s, b.batch(s, [id, 'commit', setup]));
    b.play(s);
    const own = need(b.engine.lineResults(s).find((one) => one.line === 'treasury'));
    expect(caseOf(b.engine, s, id).standing.close).toBeNull();
    expect(own.net).toBeLessThan(0);
    expect(earned()).toEqual({ basis: 'business', last: own.months.at(-1)?.net, year: own.net, total: null });
    await Promise.resolve();
  });
});
