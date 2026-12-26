import { beyondUsual, businessCommandSchema, communityOrder, communityUi, fieldsOf, processingUi, servicesOrder } from '@denovo/config';
import type { CommunityDeskView, DecisionPatch, Engine, GameState, MonthRef, ProcessingView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { stopOf } from '../src/business-words';
import { changeLine } from '../src/labels';
import { FAMILY_ORDERS, FAMILY_PANELS, FAMILY_TERMS } from '../src/screens/businesses/families';
import { CreditsAhead, Holdings, Offers } from '../src/screens/businesses/family/community';
import * as dev from '../src/screens/businesses/family/community-words';
import { Charge, Clients, Requests } from '../src/screens/businesses/family/processing';
import * as pro from '../src/screens/businesses/family/processing-words';
import { drawUp } from '../src/screens/businesses/TermFields';
import { BUSINESS_GAMES, marketAssets, type Played } from './business-games';

/** What the screens of community development and of processing for other banks say and would sign (Stage 35, E12). */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ');
const plain = (text: string) => expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
let games: { readonly development: Played; readonly processing: Played };
const saves = new Map<string, Uint8Array>();
beforeAll(async () => {
  const assets = await marketAssets();
  games = { development: BUSINESS_GAMES.development(assets), processing: BUSINESS_GAMES.processing(assets) };
  for (const [name, { engine, game }] of Object.entries(games)) saves.set(name, engine.save(game));
}, 110_000);
const start = (name: 'development' | 'processing') => { const { engine } = games[name], s = engine.load(need(saves.get(name))); return { engine, s, id: need(s.businesses.cases.find((b) => b.terms.community ?? b.terms.dataServices)).id }; };
const deskOf = (e: Engine, s: GameState, id: number) => need(e.familyView(s, id)) as CommunityDeskView, processor = (e: Engine, s: GameState, id: number) => need(e.familyView(s, id)) as ProcessingView;
const sign = (e: Engine, s: GameState, patch: DecisionPatch) => expect(e.submitDecisions(s, patch), JSON.stringify(patch)).toMatchObject({ ok: true });
const changes = (s: GameState, period: number) => { for (const change of s.changes.filter((one) => one.month === period && one.control.startsWith('business.'))) { const line = changeLine(change, (one) => one, () => ''); plain(`${line.what} ${line.to}`); } };
const rowsPlain = (rows: readonly { readonly name: string; readonly how: string; readonly last: string; readonly year: string }[]) => { for (const row of rows) plain(`${row.name} ${row.how} ${row.last} ${row.year}`); };

describe('the slots and the words', () => {
  it('are there for each line, in plain words', () => {
    for (const line of ['communityDesk', 'cdc', 'cdcCompany', 'processing']) for (const slot of [FAMILY_PANELS, FAMILY_ORDERS, FAMILY_TERMS]) expect(slot[line], line).toBeDefined();
    const all: string[] = [], walk = (value: unknown) => { if (typeof value === 'string') all.push(value); else if (value !== null && typeof value === 'object') Object.values(value).forEach(walk); };
    walk([{ ...communityUi, source: '' }, { ...processingUi, source: '' }]);
    for (const text of all) expect(text.replace(/\{[a-z]+\}/g, ' ')).not.toMatch(/[·→_{}]|\bcents\b|\b[a-z]+[A-Z]\w*/);
    expect(all.length).toBeGreaterThan(300);
  });
});

describe('community development in words', () => {
  it('is plain month by month under each mode, tells before it is signed what the month then takes, and is seen out to the end of a closing', () => {
    const { engine, s, id } = start('development');
    let took = 0, left = 0;
    for (let month = 0; month < 16; month++) {
      const now = nowOf(s), v = deskOf(engine, s, id), chosen = month < 9 ? v.offers.filter((one) => one.part <= v.limit.room).slice(0, 1) : [];
      const patch: DecisionPatch = chosen.length > 0 ? { community: { id, month: now.period, takes: chosen.map(dev.takeOf) } } : {}, told = engine.monthAhead(s, id, patch), ahead = dev.closeOf(told);
      plain(textOf(renderToStaticMarkup(<><Offers view={v} now={now} chosen={chosen.map((one) => one.offer)} ahead={ahead} onChoose={null} /><Holdings view={v} now={now} /><CreditsAhead ahead={v.ahead} now={now} /></>)));
      for (const text of [dev.evenText(v.breakEven), dev.teamText(v.team), ...dev.noteTexts(v), ...dev.limitRows(v, 100).map((row) => `${row.name} ${row.how} ${row.amount}`)]) plain(text);
      rowsPlain([...dev.figureRows(v.months), ...dev.moveRows(v.months)]);
      if (chosen.length > 0) expect(communityOrder.safeParse({ id, month: 1, takes: chosen.map(dev.takeOf) }).success).toBe(true);
      sign(engine, s, patch);
      if (month === 4 || month === 6) sign(engine, s, { modes: { staffing: month === 4 ? 'policy' : 'delegated' } });
      if (month === 9) sign(engine, s, { business: { action: 'runoff', id, month: now.period } });
      engine.advanceMonth(s);
      const h = need(s.entityBooks?.communities?.[0]?.history.at(-1));
      for (const one of chosen) {
        const verdict = dev.verdictOf(one, need(ahead)), taken = !h.failed && h.deals.some((deal) => deal.offer.offer === one.offer);
        expect(verdict.taken).toBe(taken);
        if (taken) took++; else left++;
      }
      changes(s, now.period);
    }
    expect(took).toBeGreaterThan(0);
    expect(left).toBeGreaterThanOrEqual(0);
  });
  it('reads a paper, good or not, and says what is wrong with it', () => {
    const now: MonthRef = { year: 2028, monthOfYear: 1, period: 18 }, fund = { price: 0.85, service: 12, credits: 100_000_000, losses: 85_000_000 }, paper = { allocated: 2028, service: 30, income: 0.7, signed: 17 };
    expect(dev.paperText({ fund: { ...fund, paper, fault: '' } }, now)).toEqual({ says: 'Credits granted in 2028, in use from January 2029, signed in December 2027. The county’s median income is 70% of its area’s. The paper is good.', bad: false });
    for (const fault of Object.keys(communityUi.paper.faults)) { const text = need(dev.paperText({ fund: { ...fund, paper: fault.startsWith('No evidence') ? null : paper, fault } }, now)); expect(text.bad).toBe(true); plain(text.says); }
    for (const reason of ['Kind left out', 'Over the most of one holding', 'Over the most held', 'Under the least spread', 'Failures more likely than usual', 'Offer withdrawn or changed', 'suspended', 'runoff', 'Hiring', 'Supervisory hold', 'Pre-action capital or supervision', ...Object.keys(communityUi.reasons)]) { const text = dev.why(reason); plain(text); expect(text, reason).not.toMatch(/Its own checks/); }
  });
  it('says beside an offer the cause that is true, whoever decides', () => {
    const { engine, s, id } = start('development'), verdicts = (patch: DecisionPatch, change?: (game: GameState) => void) => {
      const game = engine.load(engine.save(s));
      change?.(game);
      const v = deskOf(engine, game, id), ahead = need(dev.closeOf(engine.monthAhead(game, id, patch)));
      return [...new Set(v.offers.map((one) => dev.verdictOf(one, ahead).says))];
    };
    const month = s.meta.monthIndex, v = deskOf(engine, s, id), policy = (part: object): DecisionPatch => ({ community: { id, month, policy: { ...v.policy, ...part } } });
    // As the game opens on it: its head decides, and no bound has been set. The desk itself works.
    expect(verdicts({})).toEqual(['Left: your bounds are $0, so its head takes nothing by itself']);
    expect(verdicts(policy({ mode: 'policy' }))).toEqual(['Left: your bounds are $0, so its rule takes nothing by itself']);
    expect(verdicts(policy({ mode: 'manual' }))).toEqual(['Not chosen: you decide alone, so nobody takes it']);
    expect(verdicts(policy({ mode: 'policy', total: 1e10, each: 1e10 }))).toEqual(expect.arrayContaining(['Taken by its rule', 'Left. It would pass the limit.']));
    expect(verdicts(policy({ mode: 'policy', total: 1e10, each: 1e10, loans: false, deposits: false }))).toEqual(['Left. Your bounds leave out holdings of its kind.']);
    expect(verdicts(policy({ mode: 'policy', total: 1e10, each: 5 }))).toEqual(['Left. It is larger than your bounds allow for one holding.']);
    const wide = (game: GameState) => { Object.assign(need(game.entityBooks?.communities?.[0]).policy, { mode: 'policy', total: 1e10, each: 1e10 }); };
    expect(verdicts({}, (game) => { wide(game); need(game.businesses.cases[0]).status = 'suspended'; })).toEqual(['Left. It is stopped.']);
    expect(verdicts({}, (game) => { wide(game); need(game.entityBooks?.communities?.[0]).seats = 0; }).join(' ')).toMatch(/^Left\. .*(people|hire|team)/i);
    const taken = engine.monthAhead(s, id, { community: { id, month, takes: [dev.takeOf(need(v.offers[0]))] } });
    expect(dev.verdictOf(need(v.offers[0]), need(dev.closeOf(taken)))).toEqual({ says: 'Signed by you', taken: true });
    const close = need(dev.closeOf(taken));
    expect(dev.verdictOf({ offer: 1, fund: {} as never }, { ...close, deals: [], refusals: [], policy: { ...close.policy, mode: 'delegated' } }).says).toBe('Not chosen: only you can sign for it');
  });
  it('drafts terms that hold at the least, the usual and the most, and says what is wrong past them', () => {
    const { engine, s, id } = start('development'), v = deskOf(engine, s, id);
    expect(dev.draftTerms(v, {})).toMatchObject({ policy: v.policy, problems: {}, changed: false });
    for (const [total, each, spread] of [['0', '0', '-4.9'], ['2,000,000', '500000', '0.5'], ['1000000000', '1000000000', '4.99']] as const) for (const mode of ['manual', 'policy', 'delegated'] as const) {
      const { policy, problems } = dev.draftTerms(v, { mode, total, each, spread, deposits: false });
      expect([problems, communityOrder.safeParse({ id, month: 1, policy }).success, engine.submitDecisions({ ...s }, { community: { id, month: s.meta.monthIndex, policy } })]).toEqual([{}, true, { ok: true, issues: [] }]);
      dev.termsNotes(policy).forEach((one) => plain(one.says));
    }
    expect(Object.keys(dev.draftTerms(v, { total: '-1', each: 'x', spread: '6' }).problems)).toEqual(['total', 'each', 'spread']);
  });
});

describe('processing for other banks in words', () => {
  it('is plain month by month, signs what it is told it would, and tells what a closing drops', () => {
    const { engine, s, id } = start('processing');
    let signs = 0;
    for (let month = 0; month < 18; month++) {
      const now = nowOf(s), v = processor(engine, s, id), draft: pro.OrderDraft = month > 11 ? pro.NOTHING : { ...pro.NOTHING, signs: v.requests.filter((one) => one.fits).slice(0, 1).map((one) => one.paper.client), step: month === 0, stops: month === 3 ? v.clients.filter((one) => one.stands === 'live').slice(0, 1).map((one) => one.client) : [], terms: month === 1 ? { people: '6' } : {} };
      const { order, problem, holds } = pro.orderOf(v, draft), patch: DecisionPatch = order?.dataServices ? { dataServices: { ...order.dataServices, month: now.period } } : {}, told = engine.monthAhead(s, id, patch);
      expect(problem).toBeNull();
      if (holds) plain(holds);
      if (order?.dataServices) expect(servicesOrder.safeParse({ ...order.dataServices, month: 1 }).success).toBe(true);
      pro.aheadTexts(told, v, draft, month === 1, now, (reason) => stopOf(reason).says).forEach((one) => plain(one.says));
      plain(textOf(renderToStaticMarkup(<><Requests view={v} chosen={draft.signs} onChoose={null} /><Clients view={v} now={now} /><Charge view={v} /></>)));
      for (const text of [pro.roomText(v.platform, now), pro.peopleText(v.team, now), pro.outageText(v.outage), pro.stepText(v.platform, now), pro.largestText(v.largest), ...pro.noteTexts(v, now), ...pro.termsNotes(v.policy, v).map((one) => one.says)]) plain(text);
      rowsPlain([...pro.figureRows(v.months), ...pro.volumeRows(v.months)]);
      if (told.why === null) sign(engine, s, patch);
      if (month === 11) sign(engine, s, { business: { action: 'runoff', id, month: now.period } });
      engine.advanceMonth(s);
      const h = need(s.entityBooks?.dataServices?.[0]?.history.at(-1));
      if (told.why === null && draft.signs.length > 0 && month !== 11) { expect(h.signs.map((one) => one.client)).toEqual(draft.signs); signs++; }
      changes(s, now.period);
    }
    expect(signs).toBeGreaterThan(0);
  });
  it('holds what clients pay for an account apart from the bank’s charge', () => {
    const { engine, s, id } = start('processing'), v = processor(engine, s, id), last = need(v.months.at(-1)), rows = pro.figureRows(v.months), of = (key: string) => need(rows.find((row) => row.id === key)).last;
    expect(of('each')).toBe(pro.priceText((last.record.gross - last.record.credit) / last.record.served));
    expect(of('charge')).toMatch(/^−\$/);
    expect(pro.chargeRows(v).map((row) => row.name)).toEqual([processingUi.charge.market, processingUi.charge.raised, processingUi.charge.cost, processingUi.charge.most, processingUi.charge.billed, processingUi.charge.platform, processingUi.charge.total].map((one) => one.name));
  });
  it('says what too few people leave undone, by the terms it has', () => {
    const { engine, s, id } = start('processing'), v = processor(engine, s, id), now = nowOf(s);
    expect(v.short).toMatchObject({ people: 2, needs: 7, stuck: 3, waits: null });
    expect(pro.shortTexts(v, now)).toEqual(['With 2 people at most it never brings over 3 clients it has signed for: they are not served and pay nothing.', expect.stringMatching(/^With 7 people all it has signed for would be served from [A-Z][a-z]+ 20\d\d\.$/)]);
    pro.shortTexts({ short: { people: 1, needs: 3, stuck: 0, served: 60, waits: { month: 50, accounts: 4_200 } } }, now).forEach(plain);
    // Its own months, played on by the game: with these bounds none of the three is ever served.
    for (let month = 0; month < 14; month++) engine.advanceMonth(s);
    expect(processor(engine, s, id).clients.filter((one) => one.client > 1 && one.client < 6 && one.stands === 'live')).toEqual([]);
  });
  it('makes one order of all that is drafted, and refuses a figure out of bounds', () => {
    const { engine, s, id } = start('processing'), v = processor(engine, s, id), one = need(v.clients[0]).client;
    expect(pro.orderOf(v, { signs: [], step: true, stops: [one], terms: { people: '9' } })).toMatchObject({ holds: 'This order holds: One more step of the platform, one client stopped, new terms.', order: { dataServices: { step: true, stop: [one], policy: { people: 9 } } } });
    expect(pro.orderOf(v, { ...pro.NOTHING, terms: { people: '501' } })).toEqual({ order: null, holds: null, problem: 'Enter a whole number from 0 to 500.' });
    expect(pro.draftTerms(v, { mode: 'policy', most: '1.5', steps: '101' }).problems).toHaveProperty('steps');
    expect(engine.submitDecisions({ ...s }, { dataServices: { id, month: s.meta.monthIndex, step: true, stop: [one] } })).toEqual({ ok: true, issues: [] });
  });
});

describe('a launch', () => {
  it('says what its people cost and can do, and holds in the schema at its bounds', () => {
    for (const [name, lines] of [['processing', ['communityDesk', 'cdc', 'cdcCompany']], ['development', ['processing', 'cdc']]] as const) {
      const { engine, s } = start(name);
      for (const line of lines) for (const way of ['build', 'partner', 'liftout'] as const) {
        const proposal = engine.launchProposal(s, line, way);
        if (!proposal) continue;
        const team = need(engine.familyTeam(s, proposal.terms)), { terms, problems } = drawUp(proposal.terms, {}, s.meta.monthIndex);
        expect([problems, beyondUsual(terms, proposal.terms), businessCommandSchema.safeParse({ action: 'launch', month: s.meta.monthIndex, id: 9, terms }).success], `${line} ${way}`).toEqual([{}, [], true]);
        expect(fieldsOf(terms, proposal.terms).length).toBeGreaterThan(0);
        if (team.family === 'community') dev.teamTexts(team, way === 'partner', line === 'cdc' ? 'bankSub' : line === 'cdcCompany' ? 'parentSub' : 'bank').forEach(plain);
        else if (team.family === 'processing') pro.teamTexts(team).forEach(plain);
        else throw new Error('another family');
      }
    }
  });
});
