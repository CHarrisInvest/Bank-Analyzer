import { bankConfig, groupMoneyUi } from '@denovo/config';
import type { Engine, EngineAssets, GameState, GroupCompany, GroupMoney, MoneyAct, MonthRef } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { barTexts, batchOf, exactly, filingTexts, lostTexts, owedTexts, owesText, roomTexts, shortText, spareTexts, sumOf, waitTexts, wayName, wayTexts, type Drafted } from '../src/group-words';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';

/** The group's companies and its money (Stage 35, F1b): every sum the page tells is one the game takes, and no more. */
let assets: EngineAssets, clientAssets: EngineAssets;
beforeAll(async () => { [assets, clientAssets] = await Promise.all([marketAssets(), marketAssets(true)]); });
const play = (name: BusinessGame) => BUSINESS_GAMES[name](WITH_CLIENTS.has(name) ? clientAssets : assets);
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });
const plain = (text: string) => { expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/); return text; };
const month = (engine: Engine, s: GameState, n = 1) => engine.advance(s, { target: { months: n }, stopOn: [] });
const tried = (engine: Engine, s: GameState, id: number, action: MoneyAct, amount: number) => engine.submitDecisions(engine.load(engine.save(s)), { entityOrders: [{ id, action, amount, month: s.meta.monthIndex }] }).ok;
const says = (view: GroupMoney, now: MonthRef) => [...barTexts(view), ...waitTexts(view), ...spareTexts(view), ...view.companies.flatMap((one) => [owesText(one), ...roomTexts(one).map((row) => row.says)]), ...(view.owner ? [...owedTexts(view.owner, now), ...view.owner.ways.flatMap((way) => [wayName(way, view.companies), ...wayTexts(way, view.owner?.followed ?? 0, now)])] : [])];

describe('what each company may be given, lent or send home', () => {
  it.each(['group', 'desks', 'windingDown', 'suspended', 'dealerCompany', 'insured', 'brokers', 'owing', 'owingClients', 'processing', 'ownerOwes', 'refused', 'proposing'] as const)('is what the game takes to the dollar and not a dollar more, in the game %s', (name) => {
    const { engine, game } = play(name), before = engine.hash(game), view = engine.groupMoney(game);
    expect(engine.hash(game)).toBe(before);
    for (const text of says(view, nowOf(game))) plain(text);
    for (const one of view.companies) for (const [act, room] of Object.entries(one.orders) as [MoneyAct, NonNullable<GroupCompany['orders'][MoneyAct]>][]) {
      if (room.most > 0) expect(tried(engine, game, one.id, act, room.most), `${one.line} ${act}`).toBe(true);
      else { expect(room.why, `${one.line} ${act}`).not.toBeNull(); expect(tried(engine, game, one.id, act, Math.max(100, room.least))).toBe(false); }
      if (room.proposed !== null && room.most > 0) expect(room.proposed).toBeLessThanOrEqual(room.most);
      // A bisection ends within a small part of the sum.
      if (room.most > 0 && (act === 'advance' || act === 'distribute')) expect(tried(engine, game, one.id, act, Math.ceil(room.most * 1.01) + 100_000)).toBe(false);
    }
    // A desk of the bank's has no money of its own, and a company that is over and empty is told no more.
    for (const one of view.companies) { const found = need(engine.businesses(game).cases.find((x) => x.id === one.id)); expect(found.standing.finished && one.cash === 0).toBe(false); expect(one.formed).toBe(found.entity !== null); }
  }, 60_000);
  it('under the board’s bar of confidence no sum is called too large, for none is taken however small, and above it one is', () => {
    const { engine, game } = play('group'), { concern } = bankConfig.governance, NO_SUM = 'The board’s confidence in you is too low: it agrees to no sum, however small.';
    const at = (sentiment: number) => { const s = { ...game, governance: { ...game.governance, sentiment } }, { companies } = engine.groupMoney(s); return { s, rows: companies.flatMap((one) => roomTexts(one).map((row) => ({ ...row, id: one.id }))) }; };
    const dollar = (s: GameState, id: number, action: MoneyAct) => engine.submitDecisions({ ...s }, { entityOrders: [{ id, action, amount: 100, month: s.meta.monthIndex }] });
    for (const sentiment of [concern - 5, concern]) {
      const { s, rows } = at(sentiment), told = rows.filter((row) => row.says.includes(NO_SUM));
      expect(rows.map((row) => row.says).join(' ')).not.toMatch(/smaller sum|too large/);
      expect(new Set(told.map((row) => row.act))).toEqual(new Set(['capitalize', 'advance', ...(sentiment < concern ? rows.filter((row) => row.act === 'commit').map((row) => row.act) : [])]));
      // The engine's own word stays as it is.
      for (const { id, act } of told) if (act !== 'commit') expect(dollar(s, id, act)).toMatchObject({ ok: false, issues: [{ reason: 'Risk exceeds mandate' }] });
    }
    const { s, rows } = at(concern + 10), open = rows.filter((row) => row.act === 'capitalize' && row.open);
    expect(rows.some((row) => row.says.includes(NO_SUM))).toBe(false);
    expect([open.length > 0, open.every((row) => dollar(s, row.id, 'capitalize').ok)]).toEqual([true, true]);
  }, 30_000);
  it('two businesses are paid in one month by one batch, and the money goes as the month is played', () => {
    const { engine, game } = play('desks'), view = engine.groupMoney(game), at = (line: string) => need(view.companies.find((one) => one.line === line)), [abl, swaps] = [at('abl'), at('swapOffice')];
    const drafts = new Map<number, Drafted>([[abl.id, { act: 'commit', typed: null }], [swaps.id, { act: 'capitalize', typed: '1,000,000' }]]), { orders, over } = batchOf(view, drafts);
    expect(over).toEqual([]);
    expect(orders).toEqual(expect.arrayContaining([{ id: abl.id, action: 'commit', amount: need(abl.orders.commit).most }, { id: swaps.id, action: 'capitalize', amount: 100_000_000 }]));
    const cash = engine.capital(game).period;
    expect(engine.submitDecisions(game, { entityOrders: need(orders).map((one) => ({ ...one, month: game.meta.monthIndex })) }).ok).toBe(true);
    expect(cash).not.toBeNull();
    // Signed, the page tells them and shuts the way to more.
    const signed = engine.groupMoney(game);
    expect(signed.signed).toHaveLength(2);
    month(engine, game);
    const after = engine.groupMoney(game);
    expect(after.companies.some((one) => one.id === abl.id)).toBe(false);
    expect(need(after.companies.find((one) => one.id === swaps.id))).toMatchObject({ formed: true, cash: 100_000_000 });
  }, 30_000);
  it('a sum is held to what is open, and the sums together to what their owner has', () => {
    const company = { id: 1, line: 'agency', owner: 'parent', formed: false, desk: false, orders: { capitalize: { most: 900_00, least: 200_00, proposed: 500_00, exact: false, why: null } } } as unknown as GroupCompany, view = { companies: [company, { ...company, id: 2 }], spare: { bank: 0, parent: 1_000_00 } } as unknown as GroupMoney;
    const at = (typed: string | null) => sumOf(company, { act: 'capitalize', typed });
    expect([at(null).cents, at('$1').cents, at('901').cents, at('x').wrong, at('200').cents, at('200.5').cents]).toEqual([500_00, null, null, expect.stringContaining('up to $900'), 200_00, 200_50]);
    expect(at('1').wrong).toBe('Enter $200 or more.');
    const both = (typed: string) => batchOf(view, new Map([[1, { act: 'capitalize' as const, typed }], [2, { act: 'capitalize' as const, typed }]]));
    expect(both('500').orders).toHaveLength(2);
    expect(both('501')).toEqual({ orders: null, over: ['Together these take $1,002 from the holding company, which has $1,000 to spare.'] });
    expect(batchOf(view, new Map([[1, { act: null, typed: null }]]))).toEqual({ orders: null, over: [] });
    expect(roomTexts(company)[0]?.says).toBe('The holding company may form it on up to $900 at once.');
  });
  it('more capital goes into a dealer at work that owes nothing, and its largest issue grows with it', () => {
    const { engine, game } = play('dealerCompany'), one = need(engine.groupMoney(game).companies.find((x) => x.line === 'muniDealerCompany')), room = need(one.orders.capitalize), issue = () => { const view = engine.familyView(game, one.id); return view?.family === 'underwriting' ? view.limits.issue : 0; }, before = issue();
    expect([one.bills, room.most > 100_000_000]).toEqual([0, true]);
    engine.submitDecisions(game, { entityOrders: [{ id: one.id, month: game.meta.monthIndex, action: 'capitalize', amount: room.most }] });
    month(engine, game);
    expect(issue()).toBeGreaterThan(before + 0.2 * room.most);
  }, 30_000);
});

it('a dealer too small to sign any issue is told what mends it, and paid as Structure proposes it can sign again', () => {
  const { engine, game } = play('smallDealer'), of = () => need(engine.businesses(game).cases.find((x) => x.terms.line === 'muniDealerCompany')), here = () => need(engine.groupMoney(game).companies.find((x) => x.id === of().id));
  expect(of().standing.holds).toEqual(['issue']);
  const short = need(here().shortOfIssue), room = need(here().orders.capitalize), proposed = need(room.proposed);
  expect(plain(need(shortText(here())))).toContain(exactly(Math.ceil(short / 100) * 100));
  expect([proposed >= short, proposed <= room.most, tried(engine, game, of().id, 'capitalize', proposed)]).toEqual([true, true, true]);
  engine.submitDecisions(game, { entityOrders: [{ id: of().id, month: game.meta.monthIndex, action: 'capitalize', amount: proposed }] });
  month(engine, game);
  expect([of().standing.holds.includes('issue'), here().shortOfIssue]).toEqual([false, null]);
  const other = play('dealerCompany');
  expect(other.engine.groupMoney(other.game).companies.map((one) => one.shortOfIssue)).toEqual([null]);
}, 30_000);
it('what may be asked of the Federal Reserve is told only while there is something to ask', () => {
  const at = () => 'Aug 2027', bhc = { canFile: true, application: 25_000, formation: 50_000, months: 2, odds: 0.9 }, fhc = { canFile: true, days: 31 }, says = (more: object) => filingTexts({ issuer: 1, since: null, bhc, fhc, ...more }, at).map(plain).join(' ');
  expect(says({})).toMatch(/^The bank may form a holding company\. Forming a holding company takes \$75,000 in all: \$25,000 to file and \$50,000 to form it\. The review takes about 2 months, and is granted 90(\.0+)?% of the time/);
  expect(says({ bhc: { ...bhc, canFile: false } })).not.toContain('$');
  expect(says({ issuer: 2 })).toContain('31 days');
  expect(says({ issuer: 2, fhc: { ...fhc, canFile: false } })).toContain('once the bank is well capitalized');
  expect(says({ issuer: 2, since: 13 })).toBe('The holding company has stood as a financial holding company since Aug 2027. There is nothing left to ask for.');
});

describe('what the holding company owes past its date', () => {
  it('is told with the sum, and paid by the order the page draws up: in the month told nothing bars its companies any more', () => {
    const { engine, game } = play('ownerOwes'), view = engine.groupMoney(game), owner = need(view.owner), now = nowOf(game);
    expect(view.bars).toEqual(['The holding company has bills or debts past their date and is restricted until they are paid']);
    expect(owner.unpaid).toBe(need(engine.organization(game).liquidity).unpaid);
    expect(owedTexts(owner, now).join(' ')).toContain('of bills have found no cash since');
    const stock = need(owner.ways.find((way) => way.way === 'stock')), clears = need(stock.clears), dividend = need(owner.ways.find((way) => way.way === 'dividend'));
    expect([dividend.patch, dividend.why === null]).toEqual([null, false]);
    expect(engine.submitDecisions(game, need(stock.patch)).ok).toBe(true);
    while (game.meta.monthIndex < clears) { expect(engine.groupMoney(game).bars.length).toBe(1); month(engine, game); }
    const after = engine.groupMoney(game);
    expect([after.bars, after.owner?.unpaid, after.owner?.since, after.owner?.ways]).toEqual([[], 0, null, []]);
    expect(after.owner?.cash).toBeGreaterThan(need(after.owner).monthly * 6);
    expect(owedTexts(need(after.owner), nowOf(game))).toEqual([expect.stringMatching(/^The holding company owes nothing past its date\./)]);
  }, 60_000);
  it('without an order it stays as it is', () => {
    const { engine, game } = play('ownerOwes');
    month(engine, game, 6);
    expect(engine.groupMoney(game).bars).toHaveLength(1);
  }, 30_000);
});

it('a standing as a financial holding company that is lost is told with every reason and the companies it stops', () => {
  const now: MonthRef = { period: 30, year: 2029, monthOfYear: 1 }, stands = { since: 10, restrictedSince: null, cureDue: null, eligibility: { deficiencies: [], parentCapital: false, parentRestricted: false } };
  expect([lostTexts(stands, ['agency'], now), lostTexts({ ...stands, since: null, restrictedSince: 4 }, [], now)]).toEqual([[], []]);
  const lost = lostTexts({ since: 10, restrictedSince: 28, cureDue: 34, eligibility: { deficiencies: [{ capital: true, management: true, cra: true, restricted: true }], parentCapital: true, parentRestricted: true } }, ['insurer', 'agency'], now);
  expect(lost[0]).toMatch(/^The group has lost its standing as a financial holding company, since November 2028\. Property and casualty insurer and Full insurance agency may take on nothing new/);
  for (const reason of Object.values(groupMoneyUi.standing.reasons)) expect(lost[0]).toContain(reason);
  expect(lost[1]).toContain('May 2029');
  lost.forEach(plain);
  expect(bankConfig.governance.costLimit).toBeGreaterThan(0);
});
