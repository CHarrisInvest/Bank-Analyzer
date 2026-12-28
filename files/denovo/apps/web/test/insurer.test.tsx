import { insurerOrder, insurerUi, titleCompanyOrder } from '@denovo/config';
import type { ClosingView, DecisionPatch, GameState, InsurerView, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { busy, busyBench, closes, sells, titleBench } from '../../../packages/sim/bin/title-company';
import { marketBench, stormAssets } from '../../../packages/sim/bin/insurer-market';
import { partner, terms as insurerTerms } from '../../../packages/sim/bin/insurer';
import { leafOf } from '../../../packages/sim/src/accounting/coa';
import { periodRecord } from '../../../packages/sim/src/accounting/ledger';
import { INSURANCE } from '../../../packages/sim/src/businesses/insurer-capital';
import type { Pair } from '../../../packages/sim/src/businesses/insurer-book';
import { eventText } from '../src/business-words';
import { share } from '../src/figures';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { short } from '../src/screens/businesses/family/clients-words';
import { companyOrders, leftText, readCents } from '../src/screens/businesses/family/company-orders';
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
    say.stageText(view), ...(view.first ? say.firstTexts(view.first, view.owner).map((one) => one.says) : []), ...(view.estate === null ? [] : [say.estateText(view.estate)]),
    // One its state holds has no order and no license of its own any more.
    ...(view.stage === 'seized' ? [] : [say.licenseTexts(view.license, now, view.stage === 'stopped'), say.licenseBar(view.license, now) ?? 'open', ...say.filingTexts(view.license, now)]),
    ...(desk.statutory ? [say.levelText(desk.statutory.level, view.stage).says, ...say.capitalRows(desk, view.stage).map((row) => `${row.name} ${row.value} ${row.says}`), ...say.partRows(desk).map((row) => `${row.name} ${row.value} ${row.how}`)] : []),
    say.peopleTexts(view, now), ...(desk.outlook ? say.outlookTexts(desk.outlook, last ? last.force : null, view.teams) : []), ...(view.policy ? say.termsNotes(view.policy, book?.room?.watched ?? null).map((one) => one.says) : []),
    ...(book && last ? [...(book.room ? say.roomTexts(book.room, view.stage, last.month, now, last.force) : []), ...say.coverTexts(book.cover, last.force > 0, now)] : []),
    ...(view.stage === 'seized' ? [] : companyOrders(business, view.license, view.owner, insurerUi.company.money.marginOf, now).flatMap((one) => [one.name, one.says, one.closed ?? 'open'])),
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
    // Nothing speaks of a way back, month by month until the fund has it, and how it ended is told the way round it was.
    while (s.entityBooks?.insurers?.[0]?.completed === undefined) {
      const page = insurerPage(engine, s), view = need(engine.familyView(s, 1)) as InsurerView;
      expect(page).not.toMatch(/add capital|more capital|start it again|starts? again|restart|asked for a plan|file for/i);
      expect(view.people.reduce((n, one) => n + one, 0)).toBe(caseOf(engine, s).standing.close?.people);
      b.play(s);
    }
    const estate = need(need(engine.familyView(s, 1) as InsurerView).estate);
    expect(estate).toBeLessThan(0);
    expect(insurerPage(engine, s)).toContain(`It owed ${say.estateText(estate).split('It owed ')[1]?.split(' more')[0] ?? 'nothing'} more than it still had, which the guaranty fund bears.`);
  }, 60_000);
});

describe('how a company its state wound up is told', () => {
  it('has the fund bear what it owed more, and take what it had more, and says neither where they are alike', () => {
    expect(say.estateText(-410_389_600)).toBe('Its state wound it up. It owed $4,103,896 more than it still had, which the guaranty fund bears. Nothing came back to the group.');
    expect(say.estateText(58_000)).toBe('Its state wound it up. What it still had was worth $580 more than it owed, and went to the guaranty fund with the rest. Nothing came back to the group.');
    expect(say.estateText(0)).toBe('Its state wound it up. What it still had was worth as much as it owed, and went to the guaranty fund with it. Nothing came back to the group.');
    // Under half a dollar either way is no difference a reader would see.
    for (const cents of [49, -49]) expect(say.estateText(cents)).toBe(say.estateText(0));
    expect([50, -50].map((cents) => /\$\d+ more/.exec(say.estateText(cents))?.[0])).toEqual(['$1 more', '$1 more']);
  });
});

describe('people still to come', () => {
  const calm = (s: GameState) => { s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1; };
  it('have no month while the insurer is stopped or hiring is frozen, and start in the month told once neither is so', () => {
    storms = {};
    const b = marketBench(), { engine } = b, s = b.open(), view = () => need(engine.familyView(s, 1)) as InsurerView, says = () => say.peopleTexts(view(), nowOf(s)), play = () => { calm(s); b.play(s); };
    expect(say.stageText(view())).toMatch(/^It is set up\. It takes on policies once an underwriting team is there/);
    b.sign(s, { modes: { staffing: 'manual' } });
    play();
    expect(says()).toMatch(/^3 officers.*Its underwriting teams start in /);
    b.sign(s, b.policy(s, { review: false }));
    for (let k = 0; k < 6; k++) { expect([view().joins, view().held]).toEqual([null, 'stopped']); expect(says()).toMatch(/No underwriting team starts while it is stopped\.$/); play(); expect(view().teams).toBe(0); }
    b.sign(s, b.policy(s, { review: true })); play();
    b.sign(s, b.act(s, 'restart', 1)); b.sign(s, { staffing: { hiringFreeze: true } });
    play();
    expect([view().stage, view().held, view().teams]).toEqual(['open', 'freeze', 0]);
    expect(says()).toMatch(/No underwriting team starts while hiring is frozen\.$/);
    b.sign(s, { staffing: { hiringFreeze: false } });
    const joins = need(view().joins);
    while (view().teams === 0) { expect(view().joins).toBe(joins); play(); }
    expect(s.meta.monthIndex - 1).toBe(joins);
    expect(say.stageText(view())).toBe(insurerUi.insurer.stages.unbound);
  });
  it('have no month at a title company that is stopped, and start in the month told where it is not', () => {
    const b = titleBench(), { engine } = b, s = b.open(), view = () => need(engine.familyView(s, 1)) as ClosingView, says = () => closing.closersNow(view(), need(caseOf(engine, s).titleCompany).change, 0, nowOf(s));
    b.play(s);
    const [, month] = /3 closers from (.+ \d{4})\./.exec(says()) ?? [], due = need(need(caseOf(engine, s).titleCompany).change).due;
    expect(month).toBeTruthy();
    const other = engine.load(engine.save(s));
    b.sign(s, b.policy(s, { review: false }));
    expect(says()).toMatch(/Nobody starts while it is stopped\.$/);
    while (other.meta.monthIndex <= due) { b.play(other); b.play(s); expect(says()).not.toMatch(/ from | once /); }
    expect([need(other.entityBooks?.titleCompanies?.[0]).seats, need(s.entityBooks?.titleCompanies?.[0]).seats]).toEqual([3, 0]);
  });
});

describe('a draft the game would refuse', () => {
  it('says why beside its form, and is not left being worked out', () => {
    const b = titleBench(), { engine } = b, s = b.open();
    b.play(s, 4);
    b.sign(s, b.fund(s, 'capitalize', 1_000_000));
    const told = closing.closingAhead(engine.monthAhead(s, 1, b.policy(s, { review: false })), false, 3, nowOf(s));
    expect(told).toEqual([{ bad: true, says: expect.stringMatching(/^This would be refused\. An order signed for the company this month stands in the way: the capital to be paid into it\./) as string }]);
    const i = marketBench(), x = i.open();
    i.play(x);
    i.sign(x, i.act(x, 'runoff', 1));
    expect(say.insurerAhead(i.engine.monthAhead(x, 1, i.policy(x, { margin: 3 })), null, nowOf(x))).toEqual([{ bad: true, says: expect.stringMatching(/^This would be refused\. Its closing is signed for this month/) as string }]);
  });
});

describe('the figures of the pages beside the companies’ own accounts', () => {
  const by = (rows: readonly { readonly id: string; readonly last: string; readonly year: string }[], id: string) => { const row = rows.find((one) => one.id === id); return row ? [row.last, row.year] : ['$0', '$0']; };
  /** What went through these accounts of the company in its last month and its last twelve, income over zero, as the page writes it. */
  const booked = (c: ReturnType<typeof marketBench>['c'], s: GameState, months: readonly { readonly month: number }[], codes: readonly string[]) => {
    const { ledger } = need(s.entityBooks?.children.find((one) => one.scope === 1)), of = (rows: readonly { readonly month: number }[]) => rows.reduce((n, { month }) => n - codes.reduce((m, code) => m + Number(periodRecord(ledger, month).activity[leafOf(c.chart, code)]), 0), 0);
    return { last: of(months.slice(-1)), year: of(months.slice(-12)) };
  };
  const written = ({ last, year }: { readonly last: number; readonly year: number }) => [short(last || 0), short(year || 0)];
  it('are the insurer’s, line by line, over months of work, storms under cover and its closing', () => {
    storms = {};
    const b = marketBench(undefined, stormAssets()), { engine, c } = b, s = b.writer(undefined, undefined, {}, { invest: { share: 0.8, own: 0.5, other: 0.4, months: 12 } }), books = c.config.securities, bond = (id: string) => need(books.classes.find((one) => one.id === id)).interestIncome;
    const LINES: Readonly<Record<string, readonly string[]>> = { earned: [INSURANCE.earned], ceded: [INSURANCE.ceded], borne: [INSURANCE.borne], selling: [INSURANCE.commissions], interest: [bond('ust_note'), bond('corp_ig')], realized: [books.ledger.realizedGains], office: ['8110', c.config.authority.books.expense] };
    const claims = [INSURANCE.claims], all = [...Object.values(LINES).flat(), ...claims], seen = { storm: false, closing: false, sold: false };
    for (let k = 0; k < 30; k++) {
      const month = s.meta.monthIndex;
      if (k === 3) b.sign(s, { insurer: { id: 1, month, cover: need(engine.insurerCover(s, 1, { retention: 50_000_000, limit: 500_000_000 })[0]) } });
      if (k === 5 || k === 9) storms = { ...storms, [month]: [[90_000_000, 120_000_000]] };
      if (k === 18) b.sign(s, b.act(s, 'runoff', 1));
      s.compliance.strength.fill(0.95); s.supervision.ratings.fill(1); s.supervision.nextExam = 900; s.supervision.reportDue = -1;
      b.play(s);
      const { months, stage, storms: open } = need(engine.familyView(s, 1)) as InsurerView, rows = say.resultRows(months);
      for (const [id, codes] of Object.entries(LINES)) expect(by(rows, id), `${id} in month ${String(month)}`).toEqual(written(booked(c, s, months, codes)));
      expect(by(rows, 'result'), `month ${String(month)}`).toEqual(written(booked(c, s, months, all)));
      const cost = booked(c, s, months, claims), two = say.ratioRows(months), part = (top: number, under: number) => (under > 0 ? share(top / under) : 'Nothing earned');
      const premium = booked(c, s, months, LINES.earned ?? []), cover = booked(c, s, months, LINES.ceded ?? []), borne = booked(c, s, months, LINES.borne ?? []);
      if (two.length > 0) {
        expect(by(two, 'claims')).toEqual([part(-cost.last, premium.last), part(-cost.year, premium.year)]);
        if (cover.year !== 0) expect(by(two, 'net')).toEqual([part(-cost.last - borne.last, premium.last + cover.last), part(-cost.year - borne.year, premium.year + cover.year)]);
      }
      seen.storm ||= open.length > 0 && borne.year > 0; seen.closing ||= stage === 'closing'; seen.sold ||= booked(c, s, months, LINES.realized ?? []).year !== 0;
    }
    expect([seen.storm, seen.closing]).toEqual([true, true]);
  }, 60_000);
  it('are the title company’s, with the insurer’s money in and out, over months of work, mistakes and its closing', () => {
    const b = busyBench({ ...busy, titleCompany: { ...busy.titleCompany, errors: { ...busy.titleCompany.errors, odds: 0.2 } } }), { engine, c } = b, s = b.start(sells, 150_000_000), { pickup, expense } = c.config.authority.books;
    let mistakes = 0, sent = 0;
    for (let k = 0; k < 20; k++) {
      if (k === 12) b.sign(s, b.act(s, 'runoff'));
      b.play(s);
      const { months } = need(engine.familyView(s, 1)) as ClosingView, rows = closing.moneyRows(months), income = booked(c, s, months, [pickup]), sum = (f: (m: ClosingView['months'][number]) => number) => written({ last: months.slice(-1).reduce((n, m) => n + f(m), 0), year: months.slice(-12).reduce((n, m) => n + f(m), 0) });
      expect(sum((m) => m.fees + m.commission)).toEqual(written(income));
      expect(by(rows, 'people')).toEqual(written(booked(c, s, months, ['8110'])));
      expect(sum((m) => -m.office - m.files - m.partner)).toEqual(written(booked(c, s, months, [expense])));
      expect(by(rows, 'mistakes')).toEqual(written(booked(c, s, months, [c.roles.operationalLosses])));
      expect(by(rows, 'result')).toEqual(written(booked(c, s, months, [pickup, '8110', expense, c.roles.operationalLosses])));
      // What was sent on goes out: each entry of it is the last month's premiums, and the sum held is what the desk keeps for it.
      const held = closing.insurerRows(months), { ledger } = need(s.entityBooks?.children.find((one) => one.scope === 1)), last = need(months.at(-1));
      const paid = ledger.journal.filter((one) => one.period === last.month && one.source === 'title.remitted').flatMap((one) => one.lines).filter((one) => one.account === leafOf(c.chart, c.roles.cash)).reduce((n, one) => n - one.amount, 0);
      expect(by(held, 'sent')[0]).toBe(short(-paid || 0));
      expect(last.remitted).toBe(paid);
      expect(by(held, 'ending')).toEqual([short(last.held), short(last.held)]);
      expect(by(held, 'opening')[0]).toBe(short(months.at(-2)?.held ?? 0));
      mistakes += last.incurred; sent += paid;
    }
    expect([mistakes > 0, sent > 0]).toEqual([true, true]);
  }, 60_000);
});

describe('the money left in a company that is over', () => {
  it('is told with its owner and sent home to the cent, for a company of any line', () => {
    const b = companyBench(), s = b.opening(), ids = b.authorize(s, lineOf('settlement'), lineOf('ria'), lineOf('merchantSub'));
    for (const id of ids) { b.form(s, id); b.open(s, id); b.wind(s, id); }
    const of = (id: number) => caseOf(b.engine, s, id);
    for (const [k, id] of ids.entries()) {
      while (!leftText(of(id))) b.play(s);
      const { standing, entity } = of(id), text = need(leftText(of(id))), most = need(entity).distributionCeiling;
      expect(standing.finished).toBe(true);
      plain(text); expect(text).toContain(`still in the company. ${k === 2 ? 'The bank' : 'The holding company'} owns it`);
      expect(readCents((most / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }), most)).toBe(most);
      b.sign(s, b.batch(s, [id, 'distribute', most])); b.play(s);
      expect(need(of(id).entity).cash).toBeLessThan(most);
      expect(leftText(of(id))).toBeNull();
    }
    expect(leftText({ entity: null, terms: of(1).terms })).toBeNull();
    expect(leftText({ entity: { ...need(of(1).entity), distributionCeiling: 38_600_005 }, terms: of(1).terms })).toContain('$386,000.05 is still');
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
    engine.submitDecisions(s, { insurer: { id: 1, month, appointment: { agency: 3, share: 0.3335 } } });
    engine.advanceMonth(s);
    const row = need(s.changes.find((one) => one.month === month && one.control === 'business.insurer.1')), line = changeLine(row, (id) => id, () => '');
    plain(line.to); expect(line.to).toMatch(/agency places 33\.35% of its new policies here/); expect(line.to).not.toContain('#');
  });
  it('tells shares of two decimals as they were signed: bonds in the change list and on its page, and an appointment before it is signed', () => {
    const { engine } = played, s = start(), now = nowOf(s), policy = need(need(engine.familyView(s, 1) as InsurerView).policy), appointment = { agency: 3, share: 0.3335 };
    const ahead = need(say.insurerAhead(engine.monthAhead(s, 1, { insurer: { id: 1, month: now.period, appointment } }), { appointment }, now));
    expect(ahead[0]?.says).toContain('33.35%');
    expect(engine.submitDecisions(s, { insurer: { id: 1, month: now.period, policy: { ...policy, invest: { share: 0.4525, own: 0.1005, other: 0, months: 24 } } } }).ok).toBe(true);
    engine.advanceMonth(s);
    const row = need(s.changes.find((one) => one.month === now.period && one.control === 'business.insurer.1'));
    expect(changeLine(row, (id) => id, () => '').to).toContain('It puts 45.25% of what it holds for policyholders in bonds');
    const { bonds } = need(need(caseOf(engine, s).insurer).book), page = say.bondTexts(bonds, null, 0).join(' ');
    expect(page).toContain('45.25%'); expect(page).toContain('10.05%');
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
