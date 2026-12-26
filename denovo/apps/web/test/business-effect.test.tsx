import { businessesUi } from '@denovo/config';
import type { BusinessImpact, LineAhead } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { aheadText, BusinessEffect } from '../src/components/BusinessEffect';
import type { Launch } from '../src/screens/businesses/launch-words';

const text = (impact: BusinessImpact) => renderToStaticMarkup(<BusinessEffect impact={impact} />).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
const line = (id: string, net: number, before: number, years: number[] = [net]) => ({ line: id, revenue: 0, net, before, years });

describe('the effect of a draft on lines of business', () => {
  it('names each line by its result, with and against leaving things as they are', () => {
    const shown = text({ months: 12, lines: [line('swapOffice', -529_700, 0), line('treasury', 42_000, 40_000)], ahead: [] });
    expect(shown).toContain('over the 12 months with your changes');
    expect(shown).toContain('Swap company of the bank −$530K −$530K against leaving things as they are');
    expect(shown).toContain('Treasury management $42.0K +$2.00K against');
    expect(shown).toContain(businessesUi.projection);
    expect(shown).not.toContain('Year 1');
  });
  it('shows five years one by one, and leaves out what only shares the bank’s costs a little otherwise', () => {
    const shown = text({ months: 60, lines: [line('swapOffice', -300_000, 0, [-500_000, 100_000, 100_000, 0, 0]), line('treasury', 40_100, 40_000)], ahead: [] });
    expect(shown).toContain('Year 1 −$500K, Year 2 $100K');
    expect(shown).not.toContain('Treasury management');
    const many = Object.keys(businessesUi.lines).slice(0, 8).map((id) => line(id, 10_000, 0));
    expect(text({ months: 12, lines: many, ahead: [] })).toContain('3 more move less.');
  });
  it('says nothing where no line is moved', () => {
    expect(text({ months: 12, lines: [], ahead: [] })).toBe('');
    expect(text({ months: 12, lines: [line('treasury', 1, 0)], ahead: [] })).toBe('');
  });

  const base: LineAhead = { id: 2, line: 'settlement', reviews: [], allowed: null, ends: 'review', paid: false };
  it.each<[string, Partial<LineAhead>, string]>([
    ['granted in time and paid', { reviews: [{ kind: 'notice', due: 2, granted: true }], allowed: 8, ends: 'effective', paid: true }, 'Settlement company is not open yet. It waits for the notice to the regulator, due in September 2026. If each is granted it may open in March 2027.'],
    ['beyond the months shown', { reviews: [{ kind: 'notice', due: 2, granted: true }] }, 'Settlement company is not open yet. It waits for the notice to the regulator, due in September 2026. It does not open within these months. What it would earn is not counted: its owner has not signed to pay for setting it up.'],
    ['approval running out', { ends: 'expired' }, 'Settlement company is not open yet. The board’s approval runs out before it may open, and is then to be renewed. What it would earn is not counted: its owner has not signed to pay for setting it up.'],
    ['likely refused', { reviews: [{ kind: 'license', due: 3, granted: false }], ends: 'refused' }, 'Settlement company is not open yet. It waits for the state license, due in October 2026. As the bank stands, an answer would be no.'],
  ])('says what is conditional: %s', (_, change, expected) => {
    expect(aheadText({ ...base, ...change })).toBe(expected);
  });
  it('says of one the projection sets up that its months are in the figures, and of a purchase that it opens nothing', () => {
    const set = aheadText({ ...base, allowed: 1, ends: 'effective', paid: true, opens: 2 });
    expect(set).toBe('Settlement company is set up in September 2026 with the payment signed for it, and works from the month after.');
    expect(aheadText({ ...base, purchase: true })).toBe('Settlement company: the bank has proposed to buy this business. Nothing is bought, and nothing but its filing is paid. No purchase is completed in this game.');
  });
  it('leaves out of a launch’s figures no order it has just counted, and says of every other draft that it counts none', () => {
    const impact: BusinessImpact = { months: 12, lines: [line('treasury', 42_000, 0)], ahead: [] };
    const launch: Launch = { orders: [{ what: 'setup', month: 4, amount: 1_000_000 }], opens: 4, refused: null, stops: null, approval: { ...base, line: 'treasury' }, purchase: false, months: 12, from: 0 };
    const shown = (given: Launch | null) => [businessesUi.launched, businessesUi.projection].map((says) => renderToStaticMarkup(<BusinessEffect impact={impact} launch={given} />).includes(says));
    expect([shown(launch), shown(null), shown({ ...launch, orders: [] })]).toEqual([[true, false], [false, true], [false, true]]);
    expect(businessesUi.launched).not.toContain('no order is counted');
  });
});
