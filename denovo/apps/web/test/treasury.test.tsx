import { bankConfig, treasuryOrder, treasuryUi, type TreasuryTerms } from '@denovo/config';
import type { TreasuryView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { engine, launch, play, sign, terms } from '../../../packages/sim/bin/treasury';
import { FAMILY_ORDERS, FAMILY_PANELS } from '../src/screens/businesses/families';
import { PriceList } from '../src/screens/businesses/family/treasury';
import { boxesText, draftBoxes, draftTerms, figureRows, heldBack, itemPrice, letInTime, termsNotes, usualHandover, type ClientDraft } from '../src/screens/businesses/family/treasury-words';
import { readSum } from '../src/screens/businesses/HandoverForm';
import { BoxTable } from '../src/screens/network/Boxes';

/** What the screens of treasury management say and would sign (Stage 35, E1). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const now = { year: 2028, monthOfYear: 8, period: 25 };
let s: ReturnType<typeof launch>;
beforeAll(() => { s = launch(); play(s, 6); });
const view = () => need(engine.familyView(s, 1)) as TreasuryView;

describe('the page of the desk and of each service', () => {
  it('has its slots filled, and one place where orders are given', () => {
    for (const { name } of view().services) { expect(FAMILY_PANELS[name], name).toBeDefined(); expect(FAMILY_ORDERS[name], name).toBeUndefined(); }
    expect(FAMILY_ORDERS['treasury']).toBeDefined();
  });
  it('reads in plain words, at work, held back, closing and over', () => {
    const at = () => { const v = view(), text = textOf(renderToStaticMarkup(<PriceList services={v.services} />)); plain(text); for (const row of figureRows(v.months)) plain([row.name, row.last, row.year, row.how, row.from ?? ''].join(' ')); return text; };
    expect(at()).toContain('$0.20 a payment');
    sign(s, { treasury: { action: 'terms', id: 1, month: s.meta.monthIndex, terms }, features: { remoteDeposit: false } });
    play(s);
    expect(at()).toContain('It bills nothing until the bank offers basic remote deposit.');
    expect(heldBack(view())).toBe(true);
    sign(s, { features: { remoteDeposit: true } }); play(s, 2);
    expect(heldBack(view())).toBe(false);
    sign(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }); play(s);
    at();
    play(s, 12); at();
  });
  it('explains every control', () => {
    for (const topic of [...Object.values(treasuryUi.topics), ...Object.values(treasuryUi.boxes.topics)]) for (const text of [topic.label, topic.what, topic.risks, topic.peers, ...topic.affects]) plain(text);
  });
});

describe('the terms for clients as drafted', () => {
  const set: TreasuryTerms = { middle: 0, adoption: 0.75, concession: 0, sweep: 'none', fraction: 0, spread: 0 };
  const EVERY: Record<string, ClientDraft> = {
    lowest: { middle: '0', adoption: '0', concession: '0', sweep: 'none' }, usual: {},
    middle: { middle: '2.5', adoption: '75', concession: '5', sweep: 'repo', fraction: '40', spread: '−0.5' }, highest: { middle: '100', adoption: '75', concession: '100', sweep: 'mmf', fraction: '100', spread: '10' }, floor: { sweep: 'repo', fraction: '0', spread: '-10' },
  };
  it.each(Object.entries(EVERY))('hold in the schema: %s', (_, draft) => {
    const { terms: drawn, problems } = draftTerms(set, draft);
    expect(problems).toEqual({});
    expect(treasuryOrder.safeParse({ action: 'terms', month: 1, id: 1, terms: drawn }).success).toBe(true);
  });
  it('take no more customers than usually take the services up, and drop the sweep with its part', () => {
    expect(draftTerms(set, { adoption: '80' }).problems.adoption).toBe('Enter a figure from 0% to 75%, what customers usually do.');
    for (const [field, text] of [['middle', '101'], ['concession', '-1'], ['fraction', ''], ['spread', '11']] as const) expect(Object.keys(draftTerms({ ...set, sweep: 'repo' }, { [field]: text }).problems)).toEqual([field]);
    expect(draftTerms({ ...set, sweep: 'repo', fraction: 0.4 }, { sweep: 'none' }).terms).toMatchObject({ sweep: 'none', fraction: 0 });
    expect(termsNotes({ ...set, sweep: 'repo' })).toHaveLength(1);
    expect(termsNotes({ ...set, adoption: 0 })).toHaveLength(1);
  });
  it('sell a closing desk’s customers to nobody for less than it usually costs', () => {
    expect(usualHandover(12.4)).toBe(13 * treasuryUi.handover.each);
    expect(readSum(null, 130_000)).toEqual({ cents: 130_000 });
    expect(readSum('1,300', 130_000)).toEqual({ cents: 130_000 });
    expect(readSum('1,299.99', 130_000).problem).toBe('Enter $1,300 or more, what it usually costs.');
    expect(itemPrice(19)).toBe('$0.19'); expect(itemPrice(18.05)).toBe('$0.181');
  });
});

describe('the boxes of a branch as drafted', () => {
  const none = { office: 0, terms: null }, some = { office: 0, terms: { office: 0, capacity: 50, rent: 1200, mode: 'policy' as const } };
  it('hold in the schema at their least and most, and are refused past them', () => {
    for (const [row, draft] of [[none, {}], [none, { capacity: '1', rent: '0.01' }], [some, { capacity: '0' }], [some, { capacity: String(bankConfig.treasury.boxes.capacity), rent: '1,000', mode: 'delegated' as const }]] as const) {
      const { terms: drawn, problems } = draftBoxes(row, draft);
      expect(problems).toEqual({});
      expect(treasuryOrder.safeParse({ action: 'boxes', month: 1, terms: drawn }).success).toBe(true);
    }
    for (const draft of [{ capacity: '201' }, { capacity: '0' }, { capacity: '1.5' }, { rent: '0' }, { rent: '1000.01' }, { rent: '' }]) expect(Object.keys(draftBoxes(none, draft).problems)).toHaveLength(1);
  });
  it('tell what a rent comes to as the game does in time', () => {
    const b = launch();
    sign(b, { treasury: { action: 'boxes', month: b.meta.monthIndex, terms: { office: 0, capacity: 100, rent: 2000, mode: 'manual' } } });
    expect(boxesText(need(engine.boxOffices(b)[0]), now)).toBe('100 from the coming month');
    play(b, 40);
    const [row] = engine.boxOffices(b), close = need(need(row).months.at(-1)), then = letInTime({ capacity: 100, rent: 2000 });
    expect(then).toEqual({ boxes: close.occupied, left: close.income - close.cost });
    plain(textOf(renderToStaticMarkup(<BoxTable rows={[need(row)]} names={new Map([[0, 'Main office']])} now={now} />)));
  });
});
