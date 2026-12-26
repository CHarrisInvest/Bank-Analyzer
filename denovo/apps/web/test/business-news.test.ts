import type { Engine, GameState } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { eventText } from '../src/business-words';
import { alertText, changeLine } from '../src/labels';

/** What the game itself wrote of its businesses while they were opened and wound down, as the lists show it. */
const DESK_LINES = { ...DESKS, ...withAddons };
const NEVER = /[→_{}#·]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\b(?:NDFI|ABL|SBA|PLP)\b|explicit|\d{6,}|\.\.| {2}| \.|\bpca\b/;
const read = (engine: Engine, s: GameState): number => {
  const { catalog } = engine;
  const nameOf = (id: string) => [...catalog.deposits, ...catalog.loans].find((product) => product.id === id)?.name ?? id;
  const changes = s.changes.filter((change) => change.control.startsWith('business.'));
  const texts = [
    ...s.businesses.events.map((event) => [event.message, eventText(event.message)]),
    ...s.alerts.filter((alert) => alert.kind === 'organization').map((alert) => [alert.policy ?? '', alertText(alert)]),
    ...changes.flatMap((change) => {
      const { what, to } = changeLine(change, nameOf, () => '');
      return [[change.control, what], [String(change.to), to]];
    }),
  ];
  for (const [raw, text] of texts) expect(text, raw).not.toMatch(NEVER);
  return texts.length;
};

describe('the news of every kind of business as the game wrote it', () => {
  it.each(Object.keys(DESK_LINES))('of the bank: %s', async (id) => {
    const { s, engine } = await need(DESK_LINES[id])();
    const play = (months: number) => engine.advance(s, { target: { months }, stopOn: [] });
    expect(read(engine, s)).toBeGreaterThan(0);
    for (const { id, terms } of s.businesses.cases) if (terms.line === s.businesses.cases[0]?.terms.line) engine.submitDecisions(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } });
    play(2);
    read(engine, s);
  });

  it('of the group’s companies', () => {
    const b = companyBench();
    for (const lines of [['swapOffice', 'settlement', 'cdcCompany', 'investmentBank'], ['insurer', 'processing', 'brokerDealer', 'title']]) {
      const s = b.opening();
      const ids = b.authorize(s, ...lines.map(lineOf));
      for (const id of ids) b.form(s, id);
      for (const id of ids) b.open(s, id);
      b.play(s, 3);
      expect(read(b.engine, s)).toBeGreaterThan(20);
      for (const id of ids) b.sign(s, b.act(s, 'runoff', id));
      b.play(s, 2);
      read(b.engine, s);
    }
  }, 60_000);
});
