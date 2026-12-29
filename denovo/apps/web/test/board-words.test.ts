import { bankConfig, homeUi } from '@denovo/config';
import type { AgencyView, GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { terms as communityDesk } from '../../../packages/sim/bin/community';
import { exposure } from '../../../packages/sim/src/businesses/powers';
import { boardOf, briefing } from '../src/engine/corporate';
import { companyLines, minuteRow, minutesOf, minuteText } from '../src/home-words';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame, type Played } from './business-games';

/** What the board was asked of the businesses, as Home and the changes of the month tell it (Stage 35, correction 1 of parts F to H): every order goes to it under one kind, and is told as what it was. */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const nowOf = (s: GameState) => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const said = (s: GameState) => companyLines(briefing(s) as never, nowOf(s)).map((line) => line.says).filter((says) => /the board|you took back/i.test(says)).map((says) => says.replace(/^\w+ \d{4}: /, ''));
const readable = (text: string) => expect(text).not.toMatch(/[→_{}#·]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\d{6,}|\.\.| {2}| \.|:\s*\./);

describe('what the board was asked of a business', () => {
  const b = companyBench(bankConfig);
  let formed: Uint8Array, ids: number[] = [];
  const open = () => b.engine.load(formed);
  beforeAll(() => {
    const s = b.opening();
    ids = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'), lineOf('ria'));
    b.play(s, 2);
    formed = b.engine.save(s);
  }, 60_000);
  it('tells money for several of them once, by name and in all, and each other order for what it is', () => {
    const s = open(), [swaps = 0, closings = 0, adviser = 0] = ids;
    expect(said(s)).toEqual([]);
    b.sign(s, b.batch(s, [swaps, 'capitalize', 100_000_000], [closings, 'capitalize', 60_000_000], [adviser, 'capitalize', 200_000_050]));
    const capital = 'the board agreed to $3,600,000.50 of capital in all for Swap company of the bank, Settlement company and Registered adviser of the holding company.';
    expect(said(s)).toEqual([capital]);
    b.play(s);
    expect(said(s)).toEqual([capital]);
    b.sign(s, b.batch(s, [closings, 'commit', exposure(b.caseOf(s, closings).terms.route)], [adviser, 'commit', exposure(b.caseOf(s, adviser).terms.route)]));
    expect(said(s).at(-1)).toMatch(/^the board agreed to setting up Settlement company and Registered adviser of the holding company for \$[\d,]+ in all\.$/);
    b.play(s, 2);
    b.sign(s, b.batch(s, [closings, 'advance', 1_000_000]));
    expect(said(s)).toEqual(['the board agreed to a loan of $10,000 from the bank to Settlement company.']);
    b.play(s, 2);
    b.sign(s, b.act(s, 'runoff', closings));
    b.sign(s, b.launch(s, lineOf('cdcCompany').terms));
    // Closing is nobody's to agree to. What is started is named.
    expect(said(s)).toEqual(['the board agreed to Community development corporation of the holding company as a new line of business.']);
    b.play(s);
    b.wind(s, closings);
    b.sign(s, b.batch(s, [closings, 'distribute', need(b.entity(s, closings)).distributionCeiling]));
    expect(said(s)).toHaveLength(1);
    expect(said(s)[0]).toMatch(/^the board agreed to sending \$[\d,.]+ home from Settlement company\.$/);
  }, 60_000);
  it('tells what it refused, and what came to nothing after it had agreed, by the same words', () => {
    const s = open(), [swaps = 0] = ids, { sentiment } = s.governance;
    s.governance = { ...s.governance, sentiment: 0 };
    for (let k = 0; k < 2; k++) expect(b.engine.submitDecisions(s, b.launch(s, lineOf('cdcCompany').terms)).ok).toBe(false);
    // Asked twice and refused twice, it is one thing told once.
    expect(said(s)).toEqual(['the board refused Community development corporation of the holding company as a new line of business. It wants more capital, more cash or better results first.']);
    s.governance = { ...s.governance, sentiment };
    b.sign(s, b.batch(s, [swaps, 'capitalize', 100_000_000]));
    // A sum the month's settlement did not let go leaves its minute struck out (`settle.ts`): nobody took it back.
    need(s.governance.minutes.at(-1)).withdrawn = true;
    expect(said(s).at(-1)).toBe('the board agreed to $1,000,000 of capital for Swap company of the bank. Nothing came of it as the month was played.');
  });
  it('tells a proposal the player withdrew as withdrawn', () => {
    const s = b.opening();
    b.sign(s, b.launch(s, lineOf('swapOffice').terms));
    b.play(s);
    b.sign(s, b.act(s, 'cancel', need(s.businesses.cases[0]).id));
    b.play(s);
    expect(b.caseOf(s, 1).status).toBe('cancelled');
    // Of the month it was signed in, two months ago: read as it stood then.
    const { minutes } = s.governance, all = briefing({ ...s, meta: { ...s.meta, monthIndex: 1 } } as GameState).decisions;
    expect(minutes.some((one) => one.withdrawn)).toBe(true);
    expect(minutesOf(all as never).map((one) => minuteText(one)).filter((says) => says.startsWith('You'))).toEqual(['You took back Swap company of the bank as a new line of business, to which the board had agreed.']);
    // The same asked twice in a month and answered alike is told once, of what is about no business as well.
    const raised = need(all.find((one) => one.kind === 'raise'));
    expect(minutesOf([raised, raised] as never)).toHaveLength(1);
  });
  /** The board's own record of the last two months, as its screen shows it: what was asked, what came of it, and Home's sentence. */
  const record = (s: GameState, engine = b.engine) => boardOf(engine, s).minutes.filter((one) => one.month >= s.meta.monthIndex - 1).map((one) => minuteRow(one));
  /** Home and the board's own screen tell each minute by the same words, of the same businesses. */
  const alike = (s: GameState, engine = b.engine) => { for (const { says } of record(s, engine)) readable(says); expect(record(s, engine).map(({ says }) => says)).toEqual(briefing(s).decisions.map((one) => minuteText({ ...one, about: one.about ? [one.about] : [] }))); };
  const REFUSED = 'It wants more capital, more cash or better results first.', swaps = 'Swap company of the bank', closings = 'Settlement company';
  const asNew = (name: string) => `${name} as a new line of business`;
  const down = (s: GameState, sign: () => void) => { const { sentiment } = s.governance; s.governance = { ...s.governance, sentiment: 0 }; sign(); s.governance = { ...s.governance, sentiment }; };
  describe.each([[swaps, 'swapOffice', closings, 'settlement'], [closings, 'settlement', swaps, 'swapOffice']] as const)('of %s first and another after it, under the same number', (first, line, second, other) => {
    const launch = (s: GameState, id: string) => { b.sign(s, b.launch(s, lineOf(id).terms)); }, month = (s: GameState) => { b.engine.advance(s, { target: { months: 1 }, stopOn: [] }); };
    it.each([false, true])('tells the one refused by its own name (the other a month after: %s)', (after) => {
      const s = b.opening();
      down(s, () => expect(b.engine.submitDecisions(s, b.launch(s, lineOf(line).terms)).ok).toBe(false));
      if (after) month(s);
      launch(s, other);
      expect(b.caseOf(s, 1).terms.line).toBe(other);
      const told = [`the board refused ${asNew(first)}. ${REFUSED}`, `the board agreed to ${asNew(second)}.`];
      expect(said(s)).toEqual(told);
      expect(record(s)).toMatchObject([{ asked: asNew(first), outcome: 'The board refused' }, { asked: asNew(second), outcome: 'The board agreed' }]);
      alike(s);
      if (after) return;
      month(s);
      expect(said(s)).toEqual(told);
      alike(s);
    });
    it('tells nothing of one withdrawn in its own month, and the one after it by its own name', () => {
      const s = b.opening();
      launch(s, line);
      const [order] = b.engine.signedOrders(s);
      expect(b.engine.withdraw(s, { key: need(order).key, action: need(order).action, id: need(order).id })).toMatchObject({ ok: true });
      launch(s, other);
      expect(said(s)).toEqual([`the board agreed to ${asNew(second)}.`]);
      month(s);
      expect(said(s)).toEqual([`the board agreed to ${asNew(second)}.`]);
      alike(s);
    });
    it.each([false, true])('tells the one withdrawn later as taken back (the other a month after: %s)', (after) => {
      const s = b.opening();
      launch(s, line);
      month(s);
      b.sign(s, b.act(s, 'cancel', 1));
      if (after) month(s);
      launch(s, other);
      if (!after) month(s);
      const all = briefing({ ...s, meta: { ...s.meta, monthIndex: 1 } } as GameState).decisions.filter((one) => one.about).map((one) => minuteText({ ...one, about: one.about ? [one.about] : [] }));
      expect(all).toEqual([`You took back ${asNew(first)}, to which the board had agreed.`, `The board agreed to ${asNew(second)}.`]);
      expect(boardOf(b.engine, s).minutes.filter((one) => one.about).map((one) => minuteRow(one).outcome)).toEqual(['Agreed, and you took it back', 'The board agreed']);
    });
    it('tells one that could not be filed as come to nothing, beside another refused and another signed after it', () => {
      const s = b.opening();
      down(s, () => expect(b.engine.submitDecisions(s, b.launch(s, lineOf(other).terms)).ok).toBe(false));
      launch(s, line);
      // An agreement of its supervisors comes between the signing and the month: nothing new is filed under it.
      s.enforcement.action = 2;
      month(s);
      expect(b.caseOf(s, 1)).toMatchObject({ status: 'cancelled', terms: { line } });
      s.enforcement.action = 0;
      expect(said(s)).toEqual([`the board refused ${asNew(second)}. ${REFUSED}`, `the board agreed to ${asNew(first)}. Nothing came of it as the month was played.`]);
      launch(s, other);
      expect(said(s).at(-1)).toBe(`the board agreed to ${asNew(second)}.`);
      expect(record(s).map(({ outcome }) => outcome)).toEqual(['The board refused', 'Agreed, and nothing came of it', 'The board agreed']);
      alike(s);
    });
    it('tells an approval that ran out by its own name, renewed or not, beside another', () => {
      const s = b.opening();
      launch(s, line);
      month(s);
      const mine = b.caseOf(s, 1);
      mine.status = 'expired';
      launch(s, other);
      b.sign(s, b.act(s, 'renew', 1));
      expect(said(s)).toEqual([`the board agreed to ${asNew(first)}.`, `the board agreed to ${asNew(second)}.`, `the board agreed to another approval for ${first}.`]);
      alike(s);
    });
  });
  it('tells money that did not go through as come to nothing on both, and what is asked after it by itself', () => {
    const s = open(), [office = 0] = ids;
    b.sign(s, b.batch(s, [office, 'capitalize', 100_000_000]));
    s.supervision.ratings.fill(5);
    need(s.organization.parent?.review).restricted = true;
    b.engine.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(need(s.governance.minutes.at(-1)).withdrawn).toBe(true);
    s.supervision.ratings.fill(1);
    need(s.organization.parent?.review).restricted = false;
    down(s, () => expect(b.engine.submitDecisions(s, b.launch(s, lineOf('cdcCompany').terms)).ok).toBe(false));
    b.sign(s, b.batch(s, [office, 'capitalize', 50_000_000]));
    expect(record(s)).toMatchObject([
      { asked: '$1,000,000 of capital for Swap company of the bank', outcome: 'Agreed, and nothing came of it' },
      { asked: 'Community development corporation of the holding company as a new line of business', outcome: 'The board refused' },
      { asked: '$500,000 of capital for Swap company of the bank', outcome: 'The board agreed' },
    ]);
    alike(s);
  });
  const games = new Map<string, Played>();
  beforeAll(async () => { for (const clients of [true, false]) { const assets = await marketAssets(clients); for (const name of ['proposing', 'handingOver', 'restarting', 'expired', 'licensed', 'refused'] as const) if (WITH_CLIENTS.has(name) === clients) games.set(name, BUSINESS_GAMES[name](assets)); } }, 115_000);
  const game = (name: BusinessGame) => { const { engine, game } = need(games.get(name)); return { engine, s: engine.load(engine.save(game)) }; };
  it.each([
    ['proposing', 'the board agreed to Community development desk and Municipal dealer in the bank as new lines of business.'],
    ['handingOver', 'the board agreed to handing Municipal dealer in the bank to an outside company.'],
    ['restarting', 'the board agreed to starting Settlement company again.'],
  ] as const)('names the order of the month: %s', (name, says) => expect(said(game(name).s)).toContain(says));
  it('tells a handover the board refused as a handover, though it left no proposal behind it', () => {
    const { engine, s } = game('handingOver'), order = need(engine.signedOrders(s)[0]);
    expect(engine.withdraw(s, { key: order.key, action: order.action, id: order.id })).toMatchObject({ ok: true });
    s.governance = { ...s.governance, sentiment: 0 };
    expect(engine.submitDecisions(s, order.patch).ok).toBe(false);
    expect(said(s)).toEqual(['the board refused handing Municipal dealer in the bank to an outside company. It wants more capital, more cash or better results first.']);
  });
  it.each([false, true])('tells a handover and a proposal refused and signed in one month each by its own papers, and the month after (the handover refused: %s)', (first) => {
    const { engine, s } = game('handingOver'), order = need(engine.signedOrders(s)[0]), desk = { business: { action: 'launch' as const, id: s.businesses.next, month: s.meta.monthIndex, terms: communityDesk } };
    expect(engine.withdraw(s, { key: order.key, action: order.action, id: order.id })).toMatchObject({ ok: true });
    const id = s.businesses.next, asked = ['handing Municipal dealer in the bank to an outside company', 'Community development desk as a new line of business'], [no, yes] = first ? asked : asked.toReversed(), [refused, signed] = first ? [order.patch, desk] : [desk, order.patch];
    down(s, () => expect(engine.submitDecisions(s, { ...refused, ...('business' in refused && refused.business?.action === 'launch' ? { business: { ...refused.business, id } } : {}) }).ok).toBe(false));
    expect(engine.submitDecisions(s, signed.business?.action === 'launch' ? { business: { ...signed.business, id } } : signed)).toMatchObject({ ok: true });
    const told = [`the board refused ${no}. ${REFUSED}`, `the board agreed to ${yes}.`];
    expect(said(s)).toEqual(told);
    alike(s, engine);
    engine.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(said(s)).toEqual(told);
    alike(s, engine);
  });
  it('tells an approval renewed, and a license filed again', () => {
    const lapsed = game('expired'), late = need(lapsed.s.businesses.cases.at(-1)).id;
    expect(lapsed.engine.submitDecisions(lapsed.s, { business: { action: 'renew', id: late, month: lapsed.s.meta.monthIndex } })).toMatchObject({ ok: true });
    expect(said(lapsed.s)).toEqual(['the board agreed to another approval for Syndications.']);
    const { engine, s } = game('licensed'), { license: { evidence } } = engine.familyView(s, 1) as AgencyView;
    expect(engine.submitDecisions(s, { business: { action: 'relicense', id: 1, month: s.meta.monthIndex, evidence: evidence as never } })).toMatchObject({ ok: true });
    expect(said(s)).toEqual(['the board agreed to filing for a new license for Full insurance agency.']);
  });
  /** The minutes of which the board's page says that they hold, of the whole record. */
  const holding = (s: GameState, engine = b.engine) => boardOf(engine, s).minutes.map((one) => minuteRow(one)).filter(({ again }) => again !== null).map(({ asked }) => asked);
  it('says that an approval holds only while its time is not up and its business waits for it', () => {
    const play = (engine: Played['engine'], s: GameState, months = 1) => { engine.advance(s, { target: { months }, stopOn: [] }); };
    // Two of the month, on their way, and for as long as they are.
    const asked = ['Community development desk as a new line of business', 'Municipal dealer in the bank as a new line of business'], on = game('proposing');
    expect(holding(on.s, on.engine)).toEqual(asked);
    for (let k = 0; k < 12; k++) {
      play(on.engine, on.s);
      const waits = on.s.businesses.cases.filter((one) => ['review', 'building'].includes(one.status) && on.s.meta.monthIndex < one.consent + bankConfig.governance.expires).map((one) => asked[one.id - 1]);
      expect(holding(on.s, on.engine)).toEqual(waits);
    }
    expect(holding(on.s, on.engine)).toEqual([]);
    // Run out; then renewed, which holds in its place until it is carried out, and neither after it.
    const lapsed = game('expired'), late = need(lapsed.s.businesses.cases.at(-1)).id;
    expect(holding(lapsed.s, lapsed.engine)).toEqual([]);
    expect(lapsed.engine.submitDecisions(lapsed.s, { business: { action: 'renew', id: late, month: lapsed.s.meta.monthIndex } })).toMatchObject({ ok: true });
    expect(holding(lapsed.s, lapsed.engine)).toEqual(['Another approval for Syndications']);
    play(lapsed.engine, lapsed.s);
    expect(holding(lapsed.s, lapsed.engine)).toEqual([]);
    // A restart signed holds until it is played, and what its business was first approved by no longer does.
    const again = game('restarting');
    expect(holding(again.s, again.engine)).toEqual(['Starting Settlement company again']);
    play(again.engine, again.s);
    expect(holding(again.s, again.engine)).toEqual([]);
    // Refused by its regulator, or taken back, with the approval's time not up.
    const { engine, s } = game('refused'), trust = need(s.businesses.cases.find((one) => one.status === 'refused')), minute = need(boardOf(engine, s).minutes.find((one) => one.month === trust.consent));
    expect([minute.accepted, minute.withdrawn, minute.effective, minute.expires > s.meta.monthIndex]).toEqual([true, false, null, true]);
    expect(holding(s, engine)).toEqual([]);
    const back = b.opening();
    b.sign(back, b.launch(back, lineOf('swapOffice').terms));
    b.play(back);
    expect(holding(back)).toEqual(['Swap company of the bank as a new line of business']);
    b.sign(back, b.act(back, 'cancel', 1));
    b.play(back);
    expect(holding(back)).toEqual([]);
  }, 60_000);
  it('has words for one and for several of every order, with every sum in it', () => {
    for (const [order, words] of Object.entries(homeUi.board.orders)) for (const text of Object.values(words)) expect([order, text.includes('{amount}')]).toEqual([order, ['capitalize', 'commit', 'advance', 'distribute'].includes(order)]);
    for (const [, { game: s }] of games) for (const minute of minutesOf(briefing(s).decisions as never)) readable(minuteText(minute));
  });
});
