import { insurerOrder, insurerUi, titleCompanyOrder } from '@denovo/config';
import type { ClosingView, DecisionPatch, GameState, InsurerView, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { closes, titleBench } from '../../../packages/sim/bin/title-company';
import { marketBench, stormAssets } from '../../../packages/sim/bin/insurer-market';
import { partner, terms as insurerTerms } from '../../../packages/sim/bin/insurer';
import type { Pair } from '../../../packages/sim/src/businesses/insurer-book';
import { eventText } from '../src/business-words';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { companyOrders } from '../src/screens/businesses/family/company-orders';
import { Bonds, ClaimYears, Counties, GrossAndNet, Storms } from '../src/screens/businesses/family/insurer';
import * as say from '../src/screens/businesses/family/insurer-words';
import { Mistakes, Places } from '../src/screens/businesses/family/title';
import * as closing from '../src/screens/businesses/family/title-words';
import { BUSINESS_GAMES, marketAssets, type Played } from './business-games';

/** What the screens of the insurer and the title companies say and would sign (Stage 35, E11), in every state the two can be in. */
let storms: Record<number, Pair[]> = {};
vi.mock('../../../packages/sim/src/businesses/insurer-catastrophe', () => ({ stormsOf: (_p: unknown, _s: unknown, _d: unknown, month: number, draws: unknown) => (draws ? storms[month] ?? [] : []) }));
const M = 100_000_000;
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => { expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|\.\.|\$0 wait/); expect(text).not.toBe(''); };
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const rowsPlain = (rows: readonly { readonly name: string; readonly how: string; readonly last: string; readonly year: string }[]) => { for (const row of rows) plain(`${row.name} ${row.how} ${row.last} ${row.year}`); };
type Engine = Played['engine'];
const caseOf = (engine: Engine, s: GameState, id = 1) => need(engine.businesses(s).cases.find((c) => c.id === id));

/** Everything the insurer's page says as it stands. */
function insurerPage(engine: Engine, s: GameState): string {
  const now = nowOf(s), view = need(engine.familyView(s, 1)) as InsurerView, business = caseOf(engine, s), desk = need(business.insurer), { book } = desk, last = view.months.at(-1);
  const texts = [
    insurerUi.insurer.stages[view.stage], ...(view.first ? say.firstTexts(view.first, view.owner).map((one) => one.says) : []), say.licenseTexts(view.license, now, view.stage === 'stopped'), say.licenseBar(view.license, now) ?? 'open', ...say.filingTexts(view.license, now),
    ...(desk.statutory ? [say.levelText(desk.statutory.level, view.stage).says, ...say.capitalRows(desk).map((row) => `${row.name} ${row.value} ${row.says}`), ...say.partRows(desk).map((row) => `${row.name} ${row.value} ${row.how}`)] : []),
    say.peopleTexts(desk.team, view, now), ...(desk.outlook ? say.outlookTexts(desk.outlook, last ? last.force : null, view.teams) : []), ...(view.policy ? say.termsNotes(view.policy, book?.room?.watched ?? null).map((one) => one.says) : []),
    ...(book && last ? [...(book.room ? say.roomTexts(book.room, view.stage, last.month, now, last.force) : []), ...say.coverTexts(book.cover, last.force > 0, now)] : []),
    ...companyOrders(business, view.license, view.owner, insurerUi.company.money.marginOf, now).flatMap((one) => [one.name, one.says, one.closed ?? 'open']),
  ];
  rowsPlain([...say.policyRows(view.months), ...say.resultRows(view.months), ...say.ratioRows(view.months)]);
  if (book) texts.push(textOf(renderToStaticMarkup(<><Counties rows={book.counties} name={(county) => `County ${String(county)}`} /><ClaimYears rows={view.claims} /><Storms rows={view.storms} now={now} /><GrossAndNet cover={book.cover} months={view.months} /><Bonds bonds={book.bonds} view={view} spare={desk.statutory?.excess ?? 0} now={now} /></>)));
  const told = say.insurerAhead(engine.monthAhead(s, 1, {}), null, now);
  if (told) texts.push(...told.map((one) => one.says));
  for (const text of texts) plain(text.replaceAll('{margin}', '2'));
  return texts.join(' ');
}
function told(engine: Engine, s: GameState, month: number) {
  for (const change of s.changes.filter((one) => one.month === month && one.control.startsWith('business.'))) { const row = changeLine(change, (id) => id, () => ''); plain(`${row.what} ${row.to}`); }
  for (const event of engine.businesses(s).events.filter((one) => one.month === month)) plain(eventText(event.message));
}

describe('the slots and the words', () => {
  it('are there for each line, plain in every sentence', () => {
    for (const line of ['insurer', 'settlement', 'title']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS, FAMILY_TERMS]) expect(slot[line], line).toBeDefined();
    const walk = (value: unknown) => { if (typeof value === 'string') plain(value.replace(/\{[a-z]+\}/g, 'X')); else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk); };
    walk({ insurer: insurerUi.insurer, title: insurerUi.title, company: insurerUi.company });
  });
});

describe('the insurer’s page', () => {
  it('says only what is so from its first payment over cover and a storm to the last claim of its closing', () => {
    storms = {};
    const b = marketBench(undefined, stormAssets()), { engine } = b, calm = (s: GameState) => { s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1; };
    const go = (s: GameState) => { calm(s); const month = s.meta.monthIndex; b.play(s); told(engine, s, month); return insurerPage(engine, s); };
    const s = b.licensed();
    expect(insurerPage(engine, s)).toMatch(/forms it in one payment of at least \$5\.5 million|forms it in one payment of at least \$5,500,000/);
    b.sign(s, b.fund(s, 'capitalize', 8 * M)); expect(go(s)).toContain('Its setup is still to be paid for');
    b.sign(s, b.fund(s, 'commit', 50_000_000)); go(s);
    b.sign(s, b.bounds(s, {}, { invest: { share: 0.8, own: 0.5, other: 0.4, months: 24 } })); b.sign(s, b.fund(s, 'capitalize', 4 * M));
    for (let k = 0; k < 4; k++) go(s);
    expect(insurerPage(engine, s)).toContain('None is in force: every storm is the company’s own cost.');
    const layer = need((engine.familyView(s, 1) as InsurerView).layer), cover = need(engine.insurerCover(s, 1, layer)[0]), now = nowOf(s), order = { id: 1, cover };
    const ahead = need(say.insurerAhead(engine.monthAhead(s, 1, { insurer: { ...order, month: now.period } }), order, now));
    expect(ahead[0]?.says).toMatch(/^In .+ Reinsurer 1 would bear what each storm costs over \$/);
    b.sign(s, { insurer: { ...order, month: now.period } });
    storms = { [now.period]: [[layer.retention * 2, layer.retention * 3]] };
    const text = go(s);
    // What a storm will come to is not known to the company, and is not said.
    expect(text).toMatch(/Reinsurer 1 bears what each storm costs over/);
    for (let k = 0; k < 6; k++) go(s);
    b.sign(s, b.act(s, 'runoff', 1));
    go(s);
    const page = insurerPage(engine, s);
    expect(page).toContain('It covers nobody new.');
    // Nothing a company at work would be told.
    for (const word of ['had room for', 'takes on new policies as far', 'add capital, write less', 'Break-even']) expect(page).not.toContain(word);
    while (s.entityBooks?.insurers?.[0]?.completed === undefined) go(s);
    expect(insurerPage(engine, s)).toContain('It covers nobody and owes nothing any more.');
  }, 60_000);
  it('says so where it is stopped, and where its state has taken it over', () => {
    storms = {};
    const b = marketBench(), { engine } = b, s = b.writer({ ...insurerTerms, route: partner }, 2 * M, { premium: 8 * M }, { mode: 'manual' });
    for (let k = 0; k < 4; k++) b.play(s);
    b.sign(s, b.policy(s, { review: false }));
    expect(need(say.insurerAhead(engine.monthAhead(s, 1, {}), null, nowOf(s)))[0]?.says).toMatch(/it would take on nobody: /);
    storms = { [s.meta.monthIndex]: [[12 * M, 12 * M]] };
    b.play(s);
    expect(insurerPage(engine, s)).toContain('Its state has taken it over');
    const { level } = need(caseOf(engine, s).insurer?.statutory);
    expect(say.levelText(level, 'seized').says).toBe(insurerUi.insurer.levels.seized);
    expect(say.levelText('company', 'closing').says).toMatch(/winding down/);
  }, 60_000);
});

describe('what a draft of the insurer would sign', () => {
  let played: Played, bytes: Uint8Array;
  beforeAll(async () => { storms = {}; played = BUSINESS_GAMES.insured(await marketAssets(true)); bytes = played.engine.save(played.game); }, 60_000);
  const start = () => played.engine.load(bytes), taken = (s: GameState, patch: DecisionPatch) => played.engine.submitDecisions({ ...s }, patch);
  it('holds at the least, the usual and the most of each figure, is taken, and says what is wrong past them', () => {
    const s = start(), view = need(played.engine.familyView(s, 1)) as InsurerView, policy = need(view.policy), handed = need(view.handed), draw = (draft: say.TermsDraft) => say.draftTerms(policy, handed, draft);
    expect(draw({})).toEqual({ policy, problems: {}, changed: false });
    for (const [premium, utilization, margin, part, months] of [['0', '0', '1', '0', '12'], ['10,000,000', '90', '2.5', '50', '24'], ['1000000000', '100', '10', '100', '36']] as const) for (const mode of ['manual', 'policy', 'delegated'] as const) for (const price of ['discount', 'premium'] as const) {
      const { policy: next, problems, changed } = draw({ premium, utilization, margin, share: part, own: part, other: part, months, mode, price, review: false }), order = { id: 1, month: s.meta.monthIndex, policy: next };
      expect([problems, changed, insurerOrder.safeParse(order).success, taken(s, { insurer: order })]).toEqual([{}, true, true, { ok: true, issues: [] }]);
    }
    expect(Object.keys(draw({ premium: '-1', utilization: '101', margin: '11', share: 'half', own: '200', other: '-3', months: '37' }).problems).sort()).toEqual(['margin', 'months', 'other', 'own', 'premium', 'share', 'utilization']);
    // Terms that never had a bound or a bond keep having none until one is asked for.
    const bare = { mode: 'manual' as const, review: true, margin: 2 }, none = { manual: bare, policy: { ...bare, mode: 'policy' as const }, delegated: { ...bare, mode: 'delegated' as const } };
    expect(say.draftTerms(bare, none, { margin: '3' }).policy).toEqual({ ...bare, margin: 3 });
    expect(say.draftTerms(bare, none, { premium: '5' }).policy.writing).toEqual({ price: 'standard', premium: 500, utilization: 1 });
  });
  it('is told in the change list in plain words, with the agency by name and no number of it', () => {
    const { engine } = played, s = start(), month = s.meta.monthIndex;
    engine.submitDecisions(s, { insurer: { id: 1, month, appointment: { agency: 3, share: 0.4 } } });
    engine.advanceMonth(s);
    const row = need(s.changes.find((one) => one.month === month && one.control === 'business.insurer.1')), line = changeLine(row, (id) => id, () => '');
    plain(line.to); expect(line.to).toMatch(/agency places 40% of its new policies here/); expect(line.to).not.toContain('#');
  });
  it('may end the appointment it made, and asks for cover the company can pay', () => {
    const s = start(), { layer, problems } = say.layerOf('500,000', '2000000');
    expect([layer, problems]).toEqual([{ retention: 50_000_000, limit: 200_000_000 }, {}]);
    expect(say.layerOf('', 'x')).toEqual({ layer: null, problems: { keeps: 'Enter whole dollars, $1 or more.', limit: 'Enter whole dollars, $1 or more.' } });
    const [offer] = played.engine.insurerCover(s, 1, need(layer));
    expect(say.quarterOf(need(offer))).toBe(Math.round(need(offer).premium / 4));
    expect(say.failsText(need(offer))).toBe('2.0%');
  });
});

describe('the title companies’ pages', () => {
  it.each(['title', 'settlement'] as const)('say only what is so, from the first month to the last: %s', (line) => {
    const b = titleBench(), { engine } = b, s = line === 'title' ? b.open() : b.open(closes);
    const page = () => {
      const now = nowOf(s), view = need(engine.familyView(s, 1)) as ClosingView, business = caseOf(engine, s), desk = need(business.titleCompany), last = view.months.at(-1);
      const texts = [insurerUi.title.stages[view.stage], closing.closersNow(view, desk.change, last?.room ?? 0, now), closing.shareHint(view, view.price), closing.priceHint(view, view.price), closing.closersHint(view), say.licenseTexts(view.license, now, view.stage === 'stopped'),
        ...(desk.study ? closing.studyTexts(desk.study, view.months) : []), ...(closing.standsText(view.stands) ? [need(closing.standsText(view.stands))] : []), ...view.places.map((one) => closing.placeText(one, now)), ...closing.closingNotes(view.policy, view.partner).map((one) => one.says),
        ...(closing.closingAhead(engine.monthAhead(s, 1, {}), false, view.seats, now) ?? []).map((one) => one.says), textOf(renderToStaticMarkup(<><Places view={view} now={now} /><Mistakes claims={desk.claims} sells={view.sells} now={now} /></>))];
      rowsPlain([...closing.fileRows(view.months), ...closing.moneyRows(view.months), ...closing.insurerRows(view.months)]);
      texts.forEach(plain);
      return texts.join(' ');
    };
    const go = (n = 1) => { for (let k = 0; k < n; k++) { const month = s.meta.monthIndex; b.play(s); told(engine, s, month); page(); } };
    go(8);
    b.sign(s, b.policy(s, { closers: 1 })); go(3);
    b.sign(s, b.policy(s, { review: false }));
    expect(page()).toMatch(/it would take no new files: /);
    go();
    expect(page()).toContain('It opens no new file. Those it has open are finished.');
    b.sign(s, b.act(s, 'runoff')); go();
    expect(page()).not.toMatch(/Room for \d+ files|It opens files as the bank/);
    while (s.entityBooks?.titleCompanies?.[0]?.completed === undefined) go();
    expect(page()).toContain('Its last file is done and nothing is owed.');
  }, 60_000);
  it('would sign what is typed, at the least and the most, and say what is wrong past them', () => {
    const b = titleBench(), s = b.open(), view = need(b.engine.familyView(s, 1)) as ClosingView;
    expect(closing.draftClosing(view, {})).toEqual({ policy: view.policy, problems: {}, changed: false });
    for (const [closers, share] of [['0', '0'], ['1', '50'], ['3', '100']] as const) for (const price of ['discount', 'standard', 'premium'] as const) for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const { policy, problems } = closing.draftClosing(view, { closers, share, price, mode }), order = { id: 1, month: s.meta.monthIndex, policy };
      expect([problems, titleCompanyOrder.safeParse(order).success, b.engine.submitDecisions({ ...s }, { titleCompany: order }).ok]).toEqual([{}, true, true]);
    }
    expect(closing.draftClosing(view, { closers: '4', share: '101' }).problems).toEqual({ closers: 'Enter a whole number from 0 to 3.', share: 'Enter a share from 0% to 100%.' });
  });
});

describe('a launch', () => {
  it('says what its people cost and can do, by itself and with an outside company', () => {
    const b = marketBench(), s = b.opening(true);
    for (const line of ['insurer', 'title', 'settlement']) for (const way of ['build', 'partner'] as const) {
      const { terms } = need(b.engine.launchProposal(s, line, way)), team = need(b.engine.familyTeam(s, terms));
      const texts = team.family === 'insurer' ? [...say.insurerTeamTexts(team, way === 'partner'), ...say.firstTexts(need(team.first), null).map((one) => one.says)] : team.family === 'title' ? closing.closingTeamTexts(team, way === 'partner') : [];
      expect(texts.length).toBeGreaterThan(4); texts.forEach(plain);
    }
  });
});
