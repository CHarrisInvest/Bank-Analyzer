import { businessesUi, guidanceConfig, type BusinessCase } from '@denovo/config';
import type { CatalogLine, LineHeld, Refusal, Stand } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { monthOfGame } from '../src/game-months';
import { Closed } from '../src/screens/businesses/LineDetail';
import { heldTexts, outcomeTexts, standsOf, standStop, wantsCapital } from '../src/screens/businesses/restart-words';
import { closingTexts } from '../src/screens/businesses/terms-words';
import type { Business, BusinessesView } from '../src/screens/businesses/words';

/** What is said of a business that is stopped, refused or closed for good (Stage 35, corrections of parts A to D). */
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|month \d/);
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const stand = (what: Stand['what'], more: Partial<Stand> = {}): Stand => ({ what, why: 'Some finding.', until: null, companies: [], agreement: null, signed: false, owed: 0, ...more });
type Standing = Business['standing'];
const business = (standing: Partial<Standing>, more: { readonly status?: BusinessCase['status']; readonly line?: string; readonly company?: boolean } = {}) =>
  ({ id: 7, status: more.status ?? 'suspended', terms: { line: more.line ?? 'syndications', route: { mode: 'build' } }, ...(more.company ? { entity: {} } : {}), standing: { again: true, refusal: null, restart: null, host: null, opened: true, close: null, ...standing } }) as unknown as Business;

describe('each thing that stands against starting a business again', () => {
  const cases: readonly (readonly [Stand, Partial<Standing>, string, string | null])[] = [
    [stand('expired', { agreement: 'b7.panel' }), {}, 'Its agreement has run out.', '#/play/businesses/partnerships?with=b7.panel'],
    [stand('expired', { agreement: 'b7.panel', signed: true }), {}, 'Its agreement has run out, and its renewal is signed.', null],
    [stand('expired'), { again: true }, 'Its agreement has run out, and cannot be renewed.', null],
    [stand('expired'), { again: false }, 'Its agreement has run out, and cannot be renewed.', null],
    [stand('license'), {}, 'Its license has run out.', null],
    [stand('licenseFiled', { until: 40 }), {}, 'Its license has run out, and a new one is filed for.', null],
    [stand('supplier', { until: 40, companies: ['Harbor Systems'] }), {}, 'Harbor Systems, on which it relies, is down.', '#/play/businesses/partnerships'],
    [stand('supplier', { until: 40, companies: ['Harbor Systems', 'Mill Trust'] }), {}, 'Harbor Systems and Mill Trust, on which it relies, are down.', '#/play/businesses/partnerships'],
    [stand('office', { until: 40 }), {}, 'The head office is shut.', null],
    [stand('incident', { until: 40 }), {}, 'An incident at the bank interrupted its work.', null],
    [stand('interrupted', { until: 40 }), {}, 'An incident at the bank interrupted its work.', null],
    [stand('compliance'), {}, 'The bank’s compliance programs are too weak for it.', '#/play/risk/compliance'],
    [stand('review'), {}, 'Its work goes without the review it must have.', '#/play/businesses/active'],
    [stand('unpaid', { owed: 1_250_000 }), {}, 'It has not paid all of its last month’s costs.', '#/play/bank/liquidity'],
    [stand('failed'), {}, businessesUi.stands.failed.says, null], [stand('missed'), {}, businessesUi.stands.missed.says, null], [stand('gap'), {}, businessesUi.stands.gap.says, null], [stand('arrears'), {}, businessesUi.stands.arrears.says, null],
    [stand('gone'), {}, 'The outside company has left it.', null], [stand('statement'), {}, 'The card processor’s last statement is held.', null],
  ];
  it.each(cases)('is named with the way to mend it, case %#: %o', (one, standing, says, to) => {
    const stop = standStop(one, business(standing));
    expect([stop.says, stop.to]).toEqual([says, to]);
    expect(stop.mend).toBeTruthy();
    plain(`${stop.says} ${stop.mend ?? ''}`);
    // What ends by itself, or is answered by a date, names the month.
    if (one.until !== null) expect(stop.mend).toContain(monthOfGame(one.until));
  });
  it('says what a company owes and offers its owner’s money, and nobody else’s', () => {
    const owes = [stand('unpaid', { owed: 1_250_000 }), stand('compliance')], restart = { open: false, stands: owes };
    expect(standsOf(business({ restart }, { company: true })).map((stop) => stop.says)).toEqual(['It has not paid $12,500 that it owes.', 'The bank’s compliance programs are too weak for it.']);
    expect(wantsCapital(business({ restart }, { company: true }))).toBe(1_250_000);
    expect(wantsCapital(business({ restart }))).toBeNull();
    expect(wantsCapital(business({ restart: { open: false, stands: [stand('compliance')] } }, { company: true }))).toBeNull();
  });
  it('is nothing where the business may be started now, or was never stopped', () => {
    expect([standsOf(business({ restart: { open: true, stands: [] } })), standsOf(business({}))]).toEqual([[], []]);
  });
});

const refusal: Refusal = { reviews: [{ kind: 'plan', month: 30 }], cost: 2_500_000, again: 36 };
describe('what became of a business that is over', () => {
  it.each([
    ['refused', { refusal }, 32, false, [monthOfGame(30), '$25,000', `It may be proposed again from ${monthOfGame(36)}`]],
    ['refused', { refusal }, 36, false, ['It may be proposed again now']],
    ['refused', { refusal }, 40, true, ['It has been proposed again since.']],
    ['refused', { refusal: { reviews: [], cost: 0, again: 32 } }, 32, false, ['Its agreement was declined', 'again now']],
    ['cancelled', {}, 32, false, ['The proposal was withdrawn.']],
    ['cancelled', {}, 32, true, ['The proposal was withdrawn. It has been proposed again since.']],
    ['runoff', { again: true }, 32, false, ['The line may be started again']],
    ['runoff', { again: false }, 32, false, ['closed to the bank for good']],
  ] as const)('says how it ended and whether it may be asked for again, case %#: %s %o in month %i', (status, standing, now, since, says) => {
    const text = outcomeTexts(business(standing as Partial<Standing>, { status }), now, since).join(' ');
    plain(text);
    for (const part of says) expect(text).toContain(part);
  });
});

describe('a line the bank’s past closes to it', () => {
  const held = (what: LineHeld['what'], more: Partial<LineHeld> = {}): LineHeld => ({ what, business: 3, line: 'agency', why: 'The bank already has this business.', refusal: null, ...more });
  const drawn = (line: Pick<CatalogLine, 'bars' | 'held'>) => textOf(renderToStaticMarkup(<Closed line={line} />));
  it('refused, it names who and when, the cost and the month, and nothing to mend', () => {
    const why = 'It was refused in month 30. It may be proposed again from month 36.', one = held('refused', { why, refusal });
    expect(heldTexts(one, 32).title).toBe(`Closed to the bank until ${monthOfGame(36)}.`);
    const text = drawn({ held: one, bars: [why] });
    plain(text);
    expect(text).toContain('$25,000');
    expect(text).not.toContain('must be mended first');
  });
  it('closed for good, it says so and offers nothing to mend', () => {
    const why = 'The bank has closed this business for good, and can never start it again.';
    const text = drawn({ held: held('once', { why }), bars: [why] });
    expect(text).toContain('Closed to the bank for good.');
    expect(text).not.toMatch(/mended|Start that line first|Go to/);
    // A service of a line closed for good never comes back either.
    const service = drawn({ held: null, bars: ['Closed for good treasury'] });
    expect(service).toContain('Treasury management, which the bank has closed for good. It can never be started again.');
    expect(service).toContain('Closed to the bank for good.');
    expect(service).not.toMatch(/mended|Start that line first|Go to/);
  });
  it('held by another business, it leads there; and what is to be mended beside it stays listed', () => {
    const text = drawn({ held: held('atWork'), bars: ['The bank already has this business.', 'formal'] });
    expect(text).toMatch(/^Closed to the bank now\. .*Go to/);
    expect(text).toContain('This stands in the way as well.');
    expect(drawn({ held: null, bars: ['formal'] })).toContain('This must be mended first.');
  });
});

describe('the end of a line', () => {
  const view = (profiles: readonly { readonly id: string; readonly addonOf?: string }[]) => ({ cases: [], profiles }) as unknown as BusinessesView;
  it.each([true, false])('is told before the order is signed, of one at work and of one never set up: set up %s', (opened) => {
    const says = (line: string, again: boolean) => closingTexts(view([{ id: 'treasury' }, { id: 'lockbox', addonOf: 'treasury' }, { id: 'abl' }]), business({ again, opened }, { line, status: 'effective' })).at(-1);
    expect(says('abl', true)).not.toMatch(/for good/);
    expect(says('abl', false)).toContain('closed to the bank for good');
    expect(says('treasury', false)).toMatch(/closed to the bank for good, and every service that works through it/);
  });
});

it('names no deadline for the money that opens a business: none is there once it is approved (finding B4)', () => {
  // The engine holds no date for it: an approval waits for its money as long as the player likes (`restart.test.ts`).
  const said = JSON.stringify(guidanceConfig.controls['businessCommit']);
  expect(said).toContain('The approval to open does not run out');
  expect(said).not.toMatch(/\{months:|deadline|lapse|\d+ months/i);
});
