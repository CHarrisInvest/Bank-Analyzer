import { fieldsOf, lendingUi, mortgageOrder, sbaOrder, servicingOrder, withTerm } from '@denovo/config';
import type { DecisionPatch, GameState, GuaranteedView, MonthRef, MortgageView, ServicingView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { BuyersPay, ProgramsHeld, RightsAtRates, Serviced } from '../src/screens/businesses/family/lending';
import { short } from '../src/screens/businesses/family/clients-words';
import * as say from '../src/screens/businesses/family/lending-words';
import { BUSINESS_GAMES, marketAssets, type Played } from './business-games';

/** What the screens of mortgage banking, servicing and guaranteed lending say and would sign (Stage 35, E4), on a bank that has all three. */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
let played: Played, bytes: Uint8Array;
beforeAll(async () => {
  played = BUSINESS_GAMES.lenders(await marketAssets(true));
  bytes = played.engine.save(played.game);
}, 60_000);
const start = () => played.engine.load(bytes);
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const viewOf = <V,>(s: GameState, id: number) => need(played.engine.familyView(s, id)) as V;
const homes = (s: GameState) => viewOf<MortgageView>(s, 1), rights = (s: GameState) => viewOf<ServicingView>(s, 2), small = (s: GameState) => viewOf<GuaranteedView>(s, 3);
const dated = (order: object, s: GameState): DecisionPatch => Object.fromEntries(Object.entries(order).map(([key, value]) => [key, { ...(value as object), month: s.meta.monthIndex }]));
const sign = (s: GameState, patch: DecisionPatch) => expect(played.engine.submitDecisions(s, patch), JSON.stringify(patch)).toMatchObject({ ok: true });
const amounts = (rows: readonly { readonly last: string; readonly year: string; readonly name: string; readonly how: string }[]) => { for (const row of rows) { plain(`${row.name} ${row.how} ${row.last} ${row.year}`); expect(row.last).toMatch(/\d/); } };

describe('the slots and the words', () => {
  it('are there for each line, plain in every sentence', () => {
    for (const line of ['mortgage', 'mortgageOffice', 'servicing', 'servicingOffice', 'sba']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS, FAMILY_TERMS]) expect(slot[line], line).toBeDefined();
    const all: string[] = [], walk = (value: unknown) => { if (typeof value === 'string') all.push(value); else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk); };
    walk({ ...lendingUi, source: '' });
    // What the screen fills in itself stands in braces until then.
    for (const text of all) expect(text.replace(/\{[a-z]+\}/g, 'X')).not.toMatch(/[·→_{}]|\bcents\b|\b[a-z]+[A-Z]\w*/);
    expect(all.length).toBeGreaterThan(200);
  });
});

describe('the pages, month by month to the last', () => {
  it('are plain from a full year’s work over the closing and the handing on of what is left', () => {
    const { engine } = played, s = start();
    let handed = 0;
    for (let month = 0; month < 10; month++) {
      const now = nowOf(s), m = homes(s), v = rights(s), g = small(s);
      for (const rows of [say.mortgageLoans(m.months), say.mortgageFigures(m.months), say.servicedLoans(v.months), say.rightsRows(v.months), say.advanceRows(v.months), say.servicingFigures(v.months), say.guaranteedLoans(g.months), say.soldRows(g.months), say.guaranteedFigures(g.months)]) amounts(rows);
      plain(textOf(renderToStaticMarkup(<><Serviced view={v} /><RightsAtRates rates={v.rates} /><ProgramsHeld view={g} /><BuyersPay view={g} /></>)));
      for (const text of [say.rateText(m), say.salesText(m), say.advancesText(v, now), say.trustedText(g), ...[m, v, g].map((one) => say.peopleText(one, now)), ...m.channels.map((one) => say.channelHint(m, one.channel)), ...m.routes.map((one) => say.routeHint(m, one.route))]) plain(text);
      for (const [id, told] of [[1, (x: Parameters<typeof say.mortgageAhead>[0]) => [say.mortgageAhead(x, m, 2, null, now)]], [2, (x) => [say.servicingAhead(x, null, now), ...say.servicingHandover(v, x, now)]], [3, (x) => [say.guaranteedAhead(x, now), ...say.guaranteedHandover(g, now)]]] as [number, (x: Parameters<typeof say.mortgageAhead>[0]) => (say.Told | null)[]][])
        for (const one of told(engine.monthAhead(s, id, {}))) if (one) plain(one.says);
      if (month >= 2 && month <= 4) sign(s, { business: { action: 'runoff', id: month - 1, month: now.period } });
      if (v.winding && v.handing === null) {
        const patch = dated({ servicing: { id: 2, transfer: true } }, s), told = say.servicingHandover(v, engine.monthAhead(s, 2, patch), now);
        expect(told).toHaveLength(2);
        told.forEach((one) => plain(one.says));
        sign(s, patch);
        handed++;
      }
      if (g.winding && g.handing === null) {
        sign(s, dated({ sba: { id: 3, transfer: true } }, s));
        engine.advanceMonth(s);
        const h = need(small(s).months.at(-1)).record;
        expect(h.transferred > 0).toBe(h.refusal === '');
        handed++;
      } else engine.advanceMonth(s);
      for (const change of s.changes.filter((one) => one.month === now.period && one.control.startsWith('business.'))) { const line = changeLine(change, (id) => id, () => ''); plain(`${line.what} ${line.to}`); }
    }
    expect(handed).toBeGreaterThanOrEqual(2);
  });
});

describe('the handover of guaranteed loans', () => {
  it('is told by what it costs, for a projection takes it for refused where the game carries it out', () => {
    const { engine } = played, s = start();
    sign(s, { business: { action: 'runoff', id: 3, month: s.meta.monthIndex } });
    engine.advanceMonth(s);
    let went = 0;
    for (let month = 0; month < 12 && went === 0; month++) {
      const view = small(s), patch = dated({ sba: { id: 3, transfer: true } }, s);
      if (view.handing === null) {
        const { right } = need(view.months.at(-1)).record, without = engine.forecast(s, { months: 3 }), copy = engine.load(engine.save(s));
        sign(copy, patch);
        const income = (one: typeof without) => JSON.stringify(one.months.map((x) => (x as { summary?: unknown }).summary ?? x));
        // What the projection beside the order would be made of: the same months, with the handover and without.
        expect(income(engine.forecast(copy, { months: 3 }))).toBe(income(without));
        const says = say.handoverUntold(view);
        expect(says).toContain(`it costs $500, writes off ${short(right)} of the right to its fees`);
        plain(says);
        engine.advanceMonth(copy);
        const h = need(small(copy).months.at(-1)).record;
        if (h.transferred > 0) { went++; expect([h.exitCost, small(copy).transferCost]).toEqual([50_000, 50_000]); expect(h.right).toBe(0); }
      }
      engine.advanceMonth(s);
    }
    expect(went).toBe(1);
  });
});

describe('what a draft would sign', () => {
  it('holds at the least, the usual and the most of each figure, is taken, and says what is wrong past them', () => {
    const s = start(), m = homes(s), v = rights(s), g = small(s), taken = (order: object) => played.engine.submitDecisions({ ...s }, dated(order, s));
    expect(say.draftMortgage(m, {})).toEqual({ policy: m.policy, problems: {}, changed: false });
    for (const [hedge, limit, processors] of [['0', '0', '0'], ['50', '6,400,000', '3'], ['100', '100000000', '1,000'.replace(',', '')]] as const) for (const { channel } of m.channels) for (const { route } of m.routes) {
      const { policy, problems } = say.draftMortgage(m, { hedge, limit, processors, channel, execution: route });
      expect([problems, mortgageOrder.safeParse({ id: 1, month: 1, policy }).success, taken({ mortgage: { id: 1, policy } })]).toEqual([{}, true, { ok: true, issues: [] }]);
    }
    expect(Object.keys(say.draftMortgage(m, { hedge: '101', limit: '-5', processors: '2.5' }).problems)).toEqual(['hedge', 'limit', 'processors']);
    for (const [limit, utilization] of [['0', '0'], ['30000000', '85'], ['1000000000', '100']] as const) for (const retain of [true, false]) {
      const { policy, problems } = say.draftServicing(v, { limit, utilization, retain });
      expect([problems, servicingOrder.safeParse({ id: 2, month: 1, policy }).success, taken({ servicing: { id: 2, policy } })]).toEqual([{}, true, { ok: true, issues: [] }]);
    }
    for (const [part, fee, utilization] of [['0', '1', '0'], ['75', '1.25', '50'], ['100', '1.5', '100']] as const) {
      const { policy, problems } = say.draftGuaranteed(g, { share: part, fee, utilization });
      expect([problems, policy.fee, sbaOrder.safeParse({ id: 3, month: 1, policy }).success, taken({ sba: { id: 3, policy } })]).toEqual([{}, Number(fee) / 100, true, { ok: true, issues: [] }]);
    }
    expect(say.draftGuaranteed(g, { fee: '0.9' }).problems.fee).toBe('Enter a fee from 1.00% to 1.50% a year.');
    expect(say.draftGuaranteed(g, { fee: '1.6', share: 'half' }).problems).toHaveProperty('share');
  });
  it('buys and takes on by contract what it says, with the door or the limit it needs', () => {
    const { engine } = played, s = start();
    expect(say.purchaseOf(homes(s), '')).toMatchObject({ order: null, problem: null });
    expect(say.purchaseOf(homes(s), '7000000').problem).toMatch(/up to the \$6\.40M/);
    sign(s, dated({ mortgage: { id: 1, policy: { ...homes(s).policy, channel: 'correspondent' } } }, s));
    engine.advanceMonth(s);
    const now = nowOf(s), m = homes(s), bought = say.purchaseOf(m, '500,000');
    expect(m.buying).toBeNull();
    expect(say.mortgageAhead(engine.monthAhead(s, 1, {}), m, 2, null, now)).toMatchObject({ bad: true, says: expect.stringMatching(/no purchase is ordered/) as string });
    plain(say.purchaseText(need(bought.purchase), m));
    const told = need(say.mortgageAhead(engine.monthAhead(s, 1, dated(need(bought.order), s)), m, 2, bought.purchase, now));
    plain(told.says);
    const v = rights(s), contract = say.contractOf(v, '40,000,000');
    expect(contract.opens).toMatch(/\$20\.0M a month now\. This order raises it to \$40\.0M/);
    expect([say.contractOf(v, '100').problem, say.contractOf(v, '900000000').problem]).toEqual(Array(2).fill('Enter whole dollars from $200K, one loan, to $800M, all its people can carry.'));
    expect(say.contractText(need(contract.contract), v.ticket)).toBe('About 200 loans, for $36,000 a year in all while they last.');
    const takes = need(say.servicingAhead(engine.monthAhead(s, 2, dated(need(contract.order), s)), contract.contract, now));
    expect(takes).toMatchObject({ bad: false, says: expect.stringMatching(/it would take on \$40\.0M\.$/) as string });
    sign(s, { ...dated(need(bought.order), s), ...dated(need(contract.order), s) });
    engine.advanceMonth(s);
    const last = need(homes(s).months.at(-1)).record;
    expect(told.bad).toBe(last.bought < 50_000_000 * 0.999);
    expect(need(rights(s).months.at(-1)).record.external).toBe(4_000_000_000);
  });
  it('tells before it is signed what the month then does, whoever decides', () => {
    const { engine } = played;
    for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const s = start();
      sign(s, { modes: { mortgageSales: mode, loanPricing: mode } });
      for (let k = 0; k < 3; k++) {
        const ahead = [1, 2, 3].map((id) => engine.monthAhead(s, id, {}).month);
        engine.advanceMonth(s);
        const m = need(homes(s).months.at(-1)).record, g = need(small(s).months.at(-1)).record;
        expect([ahead[0]?.mortgage?.reason, ahead[2]?.sba?.reason, ahead[2]?.sba?.share]).toEqual([m.reason, g.reason, g.share]);
      }
      expect([homes(s).mode, rights(s).mode, small(s).mode]).toEqual([mode, mode, mode]);
    }
  });
});

describe('a launch', () => {
  it('says what its people cost and can do, by itself and with an outside company, and may sell to each buyer its loans allow', () => {
    const { engine } = played, s = start();
    for (const line of ['mortgage', 'mortgageOffice', 'servicing', 'servicingOffice', 'sba']) for (const way of ['build', 'partner'] as const) {
      const proposal = engine.launchProposal(s, line, way);
      if (!proposal) continue;
      const team = need(engine.familyTeam(s, proposal.terms));
      if (team.family !== 'lending') throw new Error('another family');
      const texts = say.lendingTeamTexts(team, { partner: way === 'partner', line });
      texts.forEach(plain);
      expect(texts.some((one) => one.includes('hires nobody'))).toBe(way === 'partner');
    }
    const { terms } = need(engine.launchProposal(s, 'mortgage', 'build'));
    expect(fieldsOf(terms, terms).map((one) => one.path)).toEqual(expect.arrayContaining(['mortgage.product', 'mortgage.agency']));
    expect(withTerm(terms, 'mortgage.agency', 'gse').mortgage?.agency).toBe('gse');
  });
});
