import { beforeAll, describe, expect, it } from 'vitest';
import { businessImpact, createEngine, type DecisionPatch, type GameState } from '../src/index';
import { companyBench, lineOf, need } from '../bin/company-lines';

/** What a change does to the lines themselves, from the forecasts a projection compares (Stage 35, A2). */
const b = companyBench();
const { engine } = b;
const project = (s: GameState, patch: DecisionPatch, months = 12) => {
  const draft = structuredClone(s);
  const result = engine.submitDecisions(draft, patch);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  const [before, after] = [engine.forecast(s, { months }), engine.forecast(draft, { months })];
  return { draft, before, after, impact: businessImpact(engine.catalog, s, draft, before, after, months) };
};

describe('the effect of a change on lines of business', () => {
  let s: GameState;
  let id = 0;
  beforeAll(() => {
    s = b.opening();
    id = need(b.authorize(s, lineOf('swapOffice'))[0]);
    b.form(s, id);
  }, 60_000);

  it('shows what must go well before a proposed business opens, and that its opening is not paid for', () => {
    const month = s.meta.monthIndex;
    const hash = engine.hash(s);
    const { impact, draft } = project(s, b.launch(s, lineOf('settlement').terms));
    expect(impact.lines).toEqual([]);
    // The one already approved is no part of the change.
    expect(impact.ahead).toHaveLength(1);
    const [ahead] = impact.ahead;
    expect(ahead).toMatchObject({ line: 'settlement', paid: false, reviews: [{ kind: 'plan', granted: true }, { kind: 'notice', granted: true }, { kind: 'license', granted: true }] });
    // It says of the reviews what the game then files, and where the board's approval ends first.
    b.play(draft);
    const filed = need(draft.businesses.cases.at(-1));
    expect(ahead?.reviews.map((review) => review.due)).toEqual(filed.reviews.map((review) => review.due));
    expect(ahead).toMatchObject({ allowed: null, ends: 'expired' });
    expect(need(filed.earliest)).toBeGreaterThanOrEqual(month + engine.catalog.config.governance.expires);
    expect(engine.hash(s)).toBe(hash);
  });

  it('shows a line’s own result once its opening is signed, year by year, as the management accounts have it', () => {
    const { impact, after } = project(s, b.batch(s, [id, 'commit', b.view(s, id).exposure]), 24);
    const line = need(impact.lines[0]);
    expect(line).toMatchObject({ line: 'swapOffice', before: 0 });
    expect(line.years).toHaveLength(2);
    expect(line.years.reduce((sum, year) => sum + year, 0)).toBeCloseTo(line.net, 6);
    const own = after.profitability.flatMap((rows) => rows.filter((row) => row.line === 'swapOffice')).reduce((sum, row) => sum + row.net, 0);
    expect(line.net).toBeCloseTo(own / 100, 6);
    expect(line.net).toBeLessThan(0);
    expect(impact.ahead).toEqual([{ id, line: 'swapOffice', reviews: [], allowed: b.caseOf(s, id).effective, ends: 'effective', paid: true }]);
  });

  it('shows what is given up when a business is closed, and nothing where nothing of a business changes', () => {
    const open = engine.load(engine.save(s));
    b.open(open, id);
    b.play(open, 3);
    const { impact } = project(open, b.act(open, 'runoff', id));
    expect(impact.lines.map((line) => line.line)).toEqual(['swapOffice']);
    expect(need(impact.lines[0]).before).toBeLessThan(need(impact.lines[0]).net);
    expect(impact.ahead).toEqual([]);
    expect(project(open, {}).impact).toEqual({ months: 12, lines: [], ahead: [] });
  });

  it('is empty for a bank with no business', () => {
    const plain = createEngine(engine.catalog.config, { checkInvariants: true });
    const alone = plain.newGame({ seed: 'ALONE-1', bankName: 'Alone Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: 300_000_000, surplus: 2_700_000_000, preOpeningCosts: 150_000_000 } as Parameters<typeof plain.newGame>[0]);
    const path = plain.forecast(alone, { months: 12 });
    expect(businessImpact(plain.catalog, alone, alone, path, path, 12)).toEqual({ months: 12, lines: [], ahead: [] });
  });
});
