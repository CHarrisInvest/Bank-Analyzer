import { businessesUi, businessOrdersUi, guidanceConfig, homeUi, type BusinessCase } from '@denovo/config';
import type { BusinessAct, CatalogLine, LineHeld, OrdersOpen, PayIn, Refusal, Stand } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { monthOfGame } from '../src/game-months';
import { Closed } from '../src/screens/businesses/LineDetail';
import { NotOpen } from '../src/screens/businesses/Orders';
import { heldTexts, outcomeTexts, payTexts, standsOf, standStop } from '../src/screens/businesses/restart-words';
import { closingTexts } from '../src/screens/businesses/terms-words';
import { askedText, verdictOf, type Business, type BusinessesView } from '../src/screens/businesses/words';

/** What is said of a business that is stopped, refused or closed for good (Stage 35, corrections of parts A to D). */
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|month \d/);
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const stand = (what: Stand['what'], more: Partial<Stand> = {}): Stand => ({ what, why: 'Some finding.', until: null, companies: [], agreement: null, signed: false, owed: 0, holds: 0, ...more });
type Standing = Business['standing'];
const business = (standing: Partial<Standing>, more: { readonly status?: BusinessCase['status']; readonly line?: string; readonly company?: boolean } = {}) =>
  ({ id: 7, status: more.status ?? 'suspended', terms: { line: more.line ?? 'syndications', route: { mode: 'build' } }, ...(more.company ? { entity: {} } : {}), standing: { services: [], refusal: null, restart: null, host: null, finished: false, holds: [], seized: false, severance: 3, opened: true, close: null, ...standing } }) as unknown as Business;

describe('each thing that stands against starting a business again', () => {
  const cases: readonly (readonly [Stand, Partial<Standing>, string, string | null])[] = [
    [stand('expired', { agreement: 'b7.panel' }), {}, 'Its agreement has run out.', '#/play/businesses/partnerships?with=b7.panel'],
    [stand('expired', { agreement: 'b7.panel', signed: true }), {}, 'Its agreement has run out, and its renewal is signed.', null],
    [stand('expired'), {}, 'Its agreement has run out, and cannot be renewed.', null],
    [stand('expired', { agreement: 'b7.panel', due: true }), {}, 'Its agreement ends this month.', '#/play/businesses/partnerships?with=b7.panel'],
    [stand('expired', { due: true }), {}, 'Its agreement ends this month, and cannot be renewed.', null],
    [stand('license', { due: true }), {}, 'Its license ends this month.', null],
    [stand('license'), {}, 'Its license has run out.', null],
    [stand('licenseFiled', { until: 40 }), {}, 'Its license has run out, and a new one is filed for.', null],
    [stand('supplier', { until: 40, companies: ['Harbor Systems'] }), {}, 'Harbor Systems, on which it relies, is down.', '#/play/businesses/partnerships'],
    [stand('supplier', { until: 40, companies: ['Harbor Systems', 'Mill Trust'] }), {}, 'Harbor Systems and Mill Trust, on which it relies, are down.', '#/play/businesses/partnerships'],
    [stand('office', { until: 40 }), {}, 'The head office is shut.', null],
    [stand('incident', { until: 40 }), {}, 'An incident at the bank interrupted its work.', null],
    [stand('interrupted', { until: 40 }), {}, 'An incident at the bank interrupted its work.', null],
    [stand('compliance'), {}, 'The bank’s compliance programs are too weak for it.', '#/play/risk/compliance'],
    [stand('review'), {}, 'Its work goes without the review it must have.', null],
    [stand('unpaid', { owed: 1_250_000 }), {}, 'It has not paid all of its last month’s costs.', '#/play/bank/liquidity'],
    [stand('failed'), {}, businessesUi.stands.failed.says, null], [stand('missed'), {}, businessesUi.stands.missed.says, null], [stand('gap'), {}, businessesUi.stands.gap.says, null], [stand('arrears'), {}, businessesUi.stands.arrears.says, null],
    [stand('other', { why: 'Worked through a closed treasury' }), {}, 'It works through Treasury management, which the bank has closed or handed over. It cannot be started again.', null],
    [stand('other', { why: 'Was to work through a closed trust' }), {}, 'It was to work through the trust department, which the bank has closed or handed over. It cannot open.', null],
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
  it('says what a company owes and holds; and, once it is known, what paying in does', () => {
    const restart = { open: false, stands: [stand('unpaid', { owed: 1_250_000, holds: 40_000 }), stand('compliance')] }, one = business({ restart }, { company: true });
    expect(standsOf(one).map((stop) => stop.says)).toEqual(['It owes $12,500 past its date, and holds $400 of its own.', 'The bank’s compliance programs are too weak for it.']);
    const [owing] = standsOf(one, lack());
    expect(owing?.says).toBe('It owes $16,580 past its date, and holds $0 of its own.');
    expect(owing?.mend).toBe(`The least that does it is $45,220, paid in now. It may then be started again in ${monthOfGame(42)}.`);
  });
  it('is nothing where the business may be started now, or was never stopped', () => {
    expect([standsOf(business({ restart: { open: true, stands: [] } })), standsOf(business({}))]).toEqual([[], []]);
  });
});

const lack = (more: Partial<PayIn> = {}): PayIn => ({ owes: 1_658_000, holds: 0, burns: 1_432_000, signed: 0, busy: false, amount: 4_522_000, proposed: 4_600_000, payments: 1, held: null, works: 41, clears: 42, restarts: true, winding: false, ends: null, later: [], tied: false, serves: false, hands: null, way: null, owner: 'parent', shut: null, closes: null, next: null, nextMonth: false, ...more });
describe('what a company short of money is told beside the order to pay it in', () => {
  const says = (more: Partial<PayIn>, stopped = true) => {
    const text = payTexts(lack(more), stopped).join(' ');
    plain(text);
    return text;
  };
  it('says what it owes, holds and costs, when money works, the least that does it, and that the months after cost as much again', () => {
    const text = says({});
    for (const part of ['It owes $16,580 past its date, and holds $0 of its own.', 'A month costs it about $14,320 more than it earns.', `Money paid in now pays its bills in ${monthOfGame(41)}, not before.`, 'The least that does it is $45,220, paid in now.', `It may then be started again in ${monthOfGame(42)}.`, 'each month after costs it about $14,320', 'a little more']) expect(text).toContain(part);
  });
  it.each([
    ['what it holds does it', { amount: 0, proposed: 0, payments: 0, holds: 4_600_000 }, true, 'What it holds will do: nothing more needs to be paid in. It may then be started again'],
    ['a payment is signed', { amount: 0, proposed: 0, payments: 0, signed: 4_600_000, busy: true }, true, '$46,000 is signed for it this month, and is counted here.'],
    ['a payment is signed that does not do it', { amount: 0, proposed: 0, payments: null, clears: null, restarts: false, signed: 100_000, busy: true, nextMonth: true }, true, 'That alone does not do it: as things stand its owner can pay in the rest next month.'],
    ['another company’s order is signed', { amount: 0, proposed: 0, payments: null, clears: null, restarts: false, busy: true, nextMonth: true }, true, 'As things stand its owner can pay in what it lacks next month.'],
    ['the board lets no more in at once', { amount: 900_000, proposed: 900_000, payments: 7, held: 'board', clears: 49 }, true, 'no more than $9,000 at once. Paid each month, that does it after 7 payments.'],
    ['its owner has no more', { amount: 900_000, proposed: 900_000, payments: 7, held: 'cash', clears: 49 }, true, 'Its owner can spare no more than $9,000 now.'],
    ['nothing does it', { amount: 900_000, proposed: 900_000, payments: null, held: 'cash', clears: null, restarts: false }, true, 'does not do it.'],
    ['nothing may be paid', { amount: 0, proposed: 0, payments: null, held: 'board', clears: null, restarts: false }, true, 'Its owner can put nothing in now'],
    ['its capital is short and no bill', { owes: 0, holds: 18_200_000, clears: 41 }, true, 'It holds $182,000 of its own, and its capital is under what it must have.'],
    ['something else stands against it', { restarts: false }, true, 'What else is listed still does.'],
    ['it is still open', { restarts: false }, false, `It then owes nothing past its date in ${monthOfGame(42)}.`],
    ['it is open and will be stopped first', {}, false, 'It is stopped for want of money before that, and may be started again'],
  ] as const)('where %s', (_, more, stopped, part) => {
    const text = says(more, stopped);
    expect(text).toContain(part);
    if ('busy' in more && more.busy) expect(text).not.toContain('Money paid in now');
  });
});
describe('what is told of bills an owner cannot pay', () => {
  const ways = businessOrdersUi.payIn.ways, none = { amount: 0, proposed: 0, payments: null, held: null, clears: null, restarts: false } as const, never = { ...none, amount: 900_000, proposed: 900_000, held: 'cash' } as const;
  const DOUBT = 'Board confidence allows no payment', NO_SUM = 'The board’s confidence in you is too low: it agrees to no sum, however small.';
  const { waits } = homeUi, by = (text: string, here: boolean) => text.replace('{by}', here ? waits.by.here : waits.by.page);
  const cases: readonly (readonly [name: string, more: Partial<PayIn>, home: string | null, page: string | null, form: readonly string[]])[] = [
    ['it pays them by itself', { ...none, payments: 0, clears: 42 }, null, null, ['What it takes in will pay them: nothing needs to be paid in.']],
    ['one payment does it', {}, waits.unpaid, waits.unpaidHere, ['paid in now.']],
    ['several do', { payments: 7, held: 'board' }, by(waits.months, false), by(waits.months, true), ['Paid each month, that does it after 7 payments.']],
    ['orders are signed, and next month will do', { ...none, busy: true, next: true, nextMonth: true }, waits.unpaidLater, waits.unpaidLater, ['As things stand its owner can pay in what it lacks next month.']],
    ['orders are signed, and only the months after the next will do', { ...none, busy: true, next: true }, by(waits.soon, false), by(waits.soon, true), [businessOrdersUi.payIn.busy, ways.soon]],
    ['some is signed for it, and only the months after the next bring the rest', { ...none, busy: true, signed: 100_000, next: true }, by(waits.soon, false), by(waits.soon, true), ['$1,000 is signed for it this month. That alone does not do it.', ways.soon]],
    ['the board lets no sum in, its confidence too low', { ...none, shut: DOUBT, next: false, closes: false }, by(waits.shut, false), by(waits.shut, true), [`Nothing can be paid in now. ${NO_SUM}`, ways.shut]],
    ['orders are signed, and the board would let no sum in either', { ...none, busy: true, shut: DOUBT, next: false, closes: false }, by(waits.shut, false), by(waits.shut, true), [`${businessOrdersUi.payIn.busyNever} ${NO_SUM}`, ways.shut]],
    ['orders are signed, and no later month will do', { ...none, busy: true, next: false, closes: false }, by(waits.owner, false), by(waits.owner, true), [businessOrdersUi.payIn.busyNever, ways.parent, ways.closing]],
    ['some is signed for it, and the rest will never come', { ...none, busy: true, signed: 100_000, next: false, closes: false }, by(waits.owner, false), by(waits.owner, true), ['as things stand its owner cannot pay in the rest.', ways.parent]],
    ['the holding company has too little', { ...never, closes: false }, by(waits.owner, false), by(waits.owner, true), ['does not do it.', ways.parent, ways.closing]],
    ['the bank has too little', { ...never, owner: 'bank', closes: false }, by(waits.owner, false), by(waits.owner, true), [ways.bank, ways.closing]],
    ['the board lets too little in', { ...never, held: 'board', closes: false }, by(waits.owner, false), by(waits.owner, true), [ways.board, ways.closing]],
    ['its owner has nothing at all', { ...none, held: 'cash', next: false, closes: false }, by(waits.owner, false), by(waits.owner, true), ['Its owner can put nothing in now', ways.parent]],
    ['closing it does', { ...never, closes: true }, by(waits.close, false), by(waits.close, true), ['does not do it.', ways.close]],
    ['its owner has nothing now and will have', { ...none, next: true }, by(waits.soon, false), by(waits.soon, true), ['Its owner can put nothing in now', ways.soon]],
    ['no payment is taken now, and some will be', { ...none, shut: 'Authority unavailable', next: true }, by(waits.soon, false), by(waits.soon, true), ['Nothing can be paid in now. An approval', ways.soon]],
    ['no payment is taken', { ...none, shut: 'Authority unavailable', next: false, closes: false }, by(waits.shut, false), by(waits.shut, true), ['Nothing can be paid in now. An approval, an agreement or a license it rests on is not in hand.', ways.shut]],
  ];
  it.each(cases)('is one thing on Home, on its page and in the order, where %s', (_, more, home, page, form) => {
    const pay = lack(more), c = { entity: { asked: { what: 'pay', busy: pay.busy } } } as unknown as Business, told = payTexts(pay, false).join(' ');
    expect([askedText(c, false, pay), askedText(c, true, pay)]).toEqual([home, page]);
    for (const part of form) expect(told).toContain(part);
    // No way is told in the order that Home does not tell, and none that is denied beside it.
    const verdict = verdictOf(pay), others = (Object.keys(ways) as (keyof typeof ways)[]).filter((way) => told.includes(ways[way]));
    expect(others.length > 0).toBe(['owner', 'close', 'shut', 'soon'].includes(verdict));
    if (['owner', 'close', 'shut'].includes(verdict)) expect(home).not.toMatch(/can pay in what it lacks|One payment/);
    if (told.includes('does not do it')) expect(pay.signed > 0 ? ['owner', 'close', 'soon', 'later'] : ['owner', 'close']).toContain(verdict);
    // No month is named but where a payment then is found to do it, and no smaller sum is asked for where none is taken.
    if (!pay.nextMonth && pay.next !== false) expect(`${told} ${home ?? ''}`).not.toContain('next month');
    if (pay.shut !== null) expect(told).not.toContain('smaller sum');
  });
  it('is only that they are there, where it is not known yet what does it', () => expect(askedText({ entity: { asked: { what: 'pay', busy: false } } } as unknown as Business)).toBe(by(waits.bills, false)));
});
describe('an order signed for a stopped business', () => {
  const another = 'Another order for it is signed this month. Give this one next month.';
  const open = (why: Partial<Record<BusinessAct, string>>) => ({ acts: (['renew', 'restart', 'cancel', 'convert', 'offer', 'runoff'] as const).map((action) => ({ action, why: why[action] ?? null })), handover: null }) as unknown as OrdersOpen;
  const stands = [{ says: 'It owes $16,580 past its date.', mend: null, to: null }];
  const drawn = (why: Partial<Record<BusinessAct, string>>) => textOf(renderToStaticMarkup(<NotOpen open={open(why)} stands={stands} />));
  it('is itself the reason the rest are not open (finding R2)', () => {
    const text = drawn({ restart: another, runoff: another, cancel: another });
    expect(text).toContain('Start it again Withdraw the proposal Close it Another order for it is signed this month.');
    expect(text).not.toContain('It owes $16,580');
    // By itself, the restart is shut by what stands against it.
    expect(drawn({ restart: 'Its owner has not paid.', cancel: another })).toMatch(/Start it again It owes \$16,580 past its date\. Withdraw the proposal Another order/);
  });
  it('is told alone where it is the restart (finding R5)', () => {
    const restart = { open: false, stands: [stand('other', { why: another })] };
    expect(standsOf({ ...business({ restart }), pending: 'restart' } as Business)).toEqual([]);
  });
  it('is signed by a button that reads as a sentence (finding R6)', () => expect(`${businessOrdersUi.payIn.sign} in ${monthOfGame(71)}`).toBe('Sign the payment in June 2032'));
});

const refusal: Refusal = { reviews: [{ kind: 'plan', month: 30 }], cost: 2_500_000, again: 36 };
describe('what became of a business that is over', () => {
  it.each([
    ['refused', { refusal }, 32, false, [monthOfGame(30), '$25,000', `It may not be proposed again before ${monthOfGame(36)}`]],
    ['refused', { refusal }, 36, false, ['It may be proposed again now']],
    ['refused', { refusal }, 40, true, ['It has been proposed again since.']],
    ['refused', { refusal: { reviews: [], cost: 0, again: 32 } }, 32, false, ['Its agreement was declined', 'again now']],
    ['cancelled', {}, 32, false, ['The proposal was withdrawn.']],
    ['cancelled', {}, 32, true, ['The proposal was withdrawn. It has been proposed again since.']],
    ['runoff', {}, 32, false, ['The line may be started again now, as a new proposal.']],
    ['runoff', { services: [4] }, 32, false, ['The line cannot be proposed now.', 'or withdrawn where it was only proposed']],
    ['runoff', {}, 32, true, ['It has been proposed again since.']],
  ] as const)('says how it ended and whether it may be asked for again, case %#: %s %o in month %i', (status, standing, now, since, says) => {
    const text = outcomeTexts(business(standing as Partial<Standing>, { status }), now, since, { open: !('services' in standing), held: null, bars: 'services' in standing ? ['The business the bank had in this line is over, but a service of it is not. Close or withdraw every service of it first.'] : [] }).join(' ');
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
  it('held by a service of one that is over, it leads to that service and says to close it', () => {
    const why = 'The business the bank had in this line is over, but a service of it is not. Close or withdraw every service of it first.', one = held('closing', { why, business: 9, line: 'lockbox' });
    expect(heldTexts(one, 32)).toEqual({ title: 'Closed to the bank now.', says: ['The business the bank had in this line is over, but a service that worked through it is not. Every such service is to be closed first, or withdrawn where it was only proposed.'] });
    const text = drawn({ held: one, bars: [why] });
    expect(text).toMatch(/Go to Lockbox/);
    plain(text);
    // A service whose own line is closed waits for that line, and says how to have it.
    expect(drawn({ held: null, bars: ['Requires active treasury'] })).toContain('It needs Treasury management at work first.');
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
    const says = (line: string) => closingTexts(view([{ id: 'treasury' }, { id: 'lockbox', addonOf: 'treasury' }, { id: 'abl' }]), business({ opened }, { line, status: 'effective' })).at(-1);
    expect([says('abl'), says('lockbox'), says('treasury')]).toEqual([businessOrdersUi.closing.again, businessOrdersUi.closing.again, businessOrdersUi.closing.againWith]);
    expect(says('treasury')).toContain('every service that works through it is closed, or withdrawn where it is not set up.');
  });
  it('is told of one that is over by what the catalog has of its line, and not at all before that is known', () => {
    const over = (line?: Parameters<typeof outcomeTexts>[3]) => outcomeTexts(business({ finished: true }, { line: 'treasury', status: 'runoff' }), 40, false, line);
    expect([over(), over({ open: true, held: null, bars: [] }), over({ open: false, held: null, bars: ['pca'] })]).toEqual([[businessesUi.outcomes.over], [businessesUi.outcomes.over, businessesUi.outcomes.again], [businessesUi.outcomes.over, 'The line cannot be proposed now. The bank is short of capital and may not enter new lines of business.']]);
  });
});

it('names no deadline for the money that opens a business: none is there once it is approved (finding B4)', () => {
  // The engine holds no date for it: an approval waits for its money as long as the player likes (`restart.test.ts`).
  const said = JSON.stringify(guidanceConfig.controls['businessCommit']);
  expect(said).toContain('The approval to open does not run out');
  expect(said).not.toMatch(/\{months:|deadline|lapse|\d+ months/i);
});
