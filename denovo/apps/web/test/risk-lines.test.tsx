import { readFileSync } from 'node:fs';
import { bankConfig, depositProducts, loanProducts, riskLinesUi, riskLinesUiFrom, securitiesConfig } from '@denovo/config';
import type { Engine, EngineAssets, GameState, LineLimit, MonthRef, RiskItemView } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { openingPaid } from '../../../packages/sim/src/businesses/companies';
import { limitStanding, licenseText, itemKnown, itemsByName, reviewRows, askRows } from '../src/risk-lines';
import { Storms } from '../src/screens/economy/Storms';
import { LineConcentrationsPanel, LineLimitsPanel, LineReviews } from '../src/screens/risk/LineRules';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';
import { stormAssets, stormGame } from './storm-games';

/** Risk, Capital and Disasters with the lines of business in (Stage 35, F2). */
let assets: EngineAssets, clientAssets: EngineAssets;
beforeAll(async () => { [assets, clientAssets] = await Promise.all([marketAssets(), marketAssets(true)]); });
const play = (name: BusinessGame) => BUSINESS_GAMES[name](WITH_CLIENTS.has(name) ? clientAssets : assets);
const textOf = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const plain = (text: string) => { expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/); return text; };
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });

function named(engine: Engine, s: GameState): string[] {
  const { items, onBalance, offBalance } = engine.capital(s).riskWeighted, raw = need(s.bank.capital).items;
  for (const item of items) { expect(itemKnown(item), item.id).not.toBeNull(); plain(itemKnown(item) ?? ''); }
  // What is off the balance sheet is told as that, whatever line brought it.
  expect(offBalance).toBeCloseTo(raw.reduce((sum, one) => sum + (one.offBalance ? one.exposure * one.weight : 0), 0) / 100, 4);
  expect(onBalance).toBeCloseTo(raw.reduce((sum, one) => sum + (one.offBalance ? 0 : one.exposure * one.weight), 0) / 100, 4);
  const together = itemsByName(items);
  expect(new Set(together.map((one) => one.name)).size).toBe(together.length);
  for (const key of ['exposure', 'weighted'] as const) expect(together.reduce((sum, one) => sum + one[key], 0)).toBeCloseTo(items.reduce((sum, one) => sum + one[key], 0), 4);
  return items.map((one) => one.id.replace(/\d+/g, '0'));
}

describe('a name for every risk-weighted item', () => {
  it.each(Object.keys(DESKS))('of a bank with %s at work', async (line) => {
    const { s, engine } = await need({ ...DESKS, ...withAddons }[line])();
    for (let k = 0; k < 3; k++) { named(engine, s); engine.advance(s, { target: { months: 1 }, stopOn: [] }); }
    named(engine, s);
  }, 30_000);
  it.each<[BusinessGame, string[]]>([['group', ['operatingCash']], ['mandates', ['underwriting:0']], ['development', []], ['clientBanks', []], ['lenders', []]])('of the game %s', (name, ids) => {
    const { engine, game } = play(name);
    expect(named(engine, game)).toEqual(expect.arrayContaining(ids));
  }, 30_000);
  // The examples above open their desks: these have signed for something.
  it.each<[string, () => Promise<readonly [Engine, GameState]>, string[]]>([
    ['customers’ swaps', async () => { const { oneSwap } = await import('../../../packages/sim/bin/swap-corrections'), { engine } = await import('../../../packages/sim/bin/customer-derivatives'); const s = oneSwap(); engine.advance(s, { target: { months: 1 }, stopOn: [] }); return [engine, s]; }, ['swap:0:customer', 'swap:0:dealer']],
    ['a pool sold', async () => { const { openDesk, issue, ticket } = await import('../../../packages/sim/bin/securitization'), { engine } = await import('../../../packages/sim/bin/servicing'), s = openDesk(); issue(s, ticket(s)); engine.advance(s, { target: { months: 2 }, stopOn: [] }); return [engine, s]; }, ['trust:0:0']],
    ['client banks', async () => { const { engine, opening, play: on } = await import('../../../packages/sim/bin/correspondent'), s = opening(); on(s, 8); return [engine, s]; }, ['dueFrom']],
    ['lending on bills and stock', async () => { const { engine, opening, play: on } = await import('../../../packages/sim/bin/abl'), s = opening(); /* The month its first line opens: one sooner since the review of Phase 9 (2.5). */ on(s, 9); return [engine, s]; }, ['loan:abl', 'deferredCommitmentFee:abl']],
    ['lending to funds', async () => { const { engine, opening, play: on } = await import('../../../packages/sim/bin/ndfi'), s = opening(); on(s, 10); return [engine, s]; }, ['loan:ndfi_fund_finance']],
    ['community development', async () => { const { ask, bench, takes } = await import('../../../packages/sim/bin/community'), { engine, play: on, working, send } = bench(), s = working(); send(s, takes(...ask(s, [{ kind: 'loan', amount: 25_000_000 }]))); on(s); return [engine, s]; }, ['community:0:loans']],
  ])('of %s', async (_, make, ids) => {
    const [engine, s] = await make();
    expect(named(engine, s)).toEqual(expect.arrayContaining(ids));
  }, 30_000);
  it('and puts off the balance sheet what stands off it, whichever line brings it', () => {
    const { engine, game } = play('atWork'), position = need(game.bank.capital), off = (id: string) => ({ id, exposure: 1_000_00, weight: 1, offBalance: true as const });
    const before = engine.capital(game).riskWeighted;
    game.bank.capital = { ...position, items: [...position.items, off('swap:7:customer:addOn'), off('trust:2:14')] };
    const after = engine.capital(game).riskWeighted;
    expect(after.items.slice(-2).map((one) => one.group)).toEqual(['hedgeAddOn', 'otherOffBalance']);
    expect([after.onBalance - before.onBalance, after.offBalance - before.offBalance].map(Math.round)).toEqual([0, 2_000]);
  });
  it('of every product, class and part the engine may weigh, as its own code writes them', () => {
    const of = (id: string, group: RiskItemView['group'] = 'otherOnBalance') => itemKnown({ id, group });
    for (const { id } of loanProducts) for (const kind of ['loan', 'pastDue', 'sale', 'commitment', 'deferredFees']) plain(need(of(`${kind}:${id}`)));
    for (const { id } of securitiesConfig.classes) plain(need(of(`security:${id}`)));
    const code = ['bank/capital.ts', 'businesses/community-book.ts'].map((file) => readFileSync(new URL(`../../../packages/sim/src/${file}`, import.meta.url), 'utf8')).join('\n');
    const alone = [...code.matchAll(/items\.push\(\{\s*id:\s*(['"])([^'"]+)\1/g)].map((found) => found[2] ?? '').filter((id) => !id.endsWith(':')), parts = [...code.matchAll(/\{id:id\+':(\w+)'/g)].map((found) => `community:3:${found[1] ?? ''}`);
    expect(alone.length).toBeGreaterThan(10);
    expect(parts).toHaveLength(6);
    for (const id of [...alone, ...parts, 'swap:7:customer', 'swap:7:dealer', 'swap:7:customer:addOn', 'swap:7:dealer:addOn', 'swap:7:secured', 'trust:2:14', 'underwriting:9001', 'deferredCommitmentFee:ndfi', 'deferredCommitmentFee:abl']) { expect(of(id), id).not.toBeNull(); plain(of(id) ?? ''); }
    expect(of('trust:2:14', 'otherOffBalance')).not.toBe(of('trust:2:14'));
    expect(of('loan:none')).toBeNull();
    expect(depositProducts.length).toBeGreaterThan(0);
  });
});

describe('the limits of the lines', () => {
  it('are the figures of each family’s own page, and are told outside once the capital falls under what is held', () => {
    const { engine, game } = play('atWork'), { limits } = engine.lineRules(game), dealer = need(game.businesses.cases.find((one) => one.terms.line === 'muniDealer')), view = need(engine.familyView(game, dealer.id));
    if (view.family !== 'underwriting') throw new Error('no dealer');
    expect(limits.filter((one) => one.id === dealer.id)).toEqual([{ id: dealer.id, line: 'muniDealer', kind: 'issues', limit: view.limits.total, stands: view.limits.held, each: view.limits.least, company: false, closing: false }]);
    const one = need(limits[0]), at = (more: Partial<LineLimit>) => limitStanding({ ...one, limit: 100, stands: 50, each: 0, closing: false, ...more });
    expect([at({}).inside, at({ stands: 100 }).says, at({ stands: 101 }).inside, at({ stands: 101, closing: true }).inside]).toEqual([true, riskLinesUi.bars.issues.full, false, null]);
    plain(textOf(<LineLimitsPanel rules={{ limits: [...limits, { ...one, id: 99, stands: 2 * one.limit }] }} />));
    expect(textOf(<LineConcentrationsPanel rules={{ limits: [{ ...one, limit: 0, stands: 5 }] }} totalCapital={1000} />)).toContain('the limit is nothing now');
    expect(textOf(<LineLimitsPanel rules={{ limits: [] }} />)).toContain(riskLinesUi.noLimits);
  });
  it.each(['lenders', 'collateral', 'clientBanks', 'development', 'windingDown', 'dealerCompany', 'swapping', 'insured', 'ended', 'proposing'] as const)('and the reviews and licenses, read plainly in the game %s', (name) => {
    const { engine, game } = play(name), rules = engine.lineRules(game), { cases } = engine.businesses(game), now = nowOf(game);
    for (const one of rules.limits) { expect(one.limit).toBeGreaterThanOrEqual(0); const item = need(game.businesses.cases.find((x) => x.id === one.id)); expect(openingPaid(game, item)).toBe(true); expect(one.closing).toBe(item.status === 'runoff'); }
    for (const one of rules.licenses) expect(['agency', 'insurer', 'titleCompany'].some((key) => need(cases.find((x) => x.id === one.id)).terms[key as 'agency'])).toBe(true);
    // A business that is over has no limit, no license and nothing at risk.
    for (const one of cases) if (one.standing.finished) expect([...rules.limits, ...rules.licenses].some((x) => x.id === one.id)).toBe(false);
    plain(textOf(<><LineLimitsPanel rules={rules} /><LineConcentrationsPanel rules={rules} totalCapital={engine.capital(game).components.totalCapital} /><LineReviews cases={cases} rules={rules} now={now} /></>));
  }, 30_000);
  it('of a business that closes are told as closing until it is over, and then no more', () => {
    const { engine, game } = play('mandates'), id = need(engine.lineRules(game).limits[0]).id;
    expect(engine.submitDecisions(game, { business: { id, month: game.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
    engine.advance(game, { target: { months: 1 }, stopOn: [] });
    const closing = need(engine.lineRules(game).limits.find((one) => one.id === id)), over = () => need(engine.businesses(game).cases.find((one) => one.id === closing.id)).standing.finished;
    expect(limitStanding(closing).says).toBe(riskLinesUi.standing.closing);
    for (let k = 0; !over(); k++) { expect(k).toBeLessThan(48); expect(engine.lineRules(game).limits.some((one) => one.id === closing.id && one.closing)).toBe(true); engine.advance(game, { target: { months: 1 }, stopOn: [] }); }
    expect(engine.lineRules(game).limits.some((one) => one.id === closing.id)).toBe(false);
  }, 30_000);
  it('tell every review once, in the words of its answer', () => {
    const { engine, game } = play('proposing'), rows = () => reviewRows(engine.businesses(game).cases, nowOf(game));
    expect(rows()).toEqual([]);
    expect(textOf(<LineReviews cases={engine.businesses(game).cases} rules={{ licenses: [] }} now={nowOf(game)} />)).toContain(riskLinesUi.reviews.unfiled);
    engine.advance(game, { target: { months: 1 }, stopOn: [] });
    const asked = rows();
    expect(asked.length).toBeGreaterThan(1);
    // What the bank paid for a filing is what the table says: its fee at the prices of the month it was filed in (review 3.6).
    const at = (filings: number) => Math.round(filings * bankConfig.applications.kinds.planAmendment.cost * 100 * (1 + bankConfig.opex.annualGrowth) ** ((game.meta.monthIndex - 1) / 12)), paid = at(1) / 100;
    // Those of one business add up to what was paid for them all, rounded once.
    for (const id of new Set(asked.map((one) => one.id))) { const mine = asked.filter((one) => one.id === id); expect(mine.reduce((sum, one) => sum + Math.round(one.cost * 100), 0)).toBe(at(mine.length)); }
    expect(textOf(<LineReviews cases={engine.businesses(game).cases} rules={{ licenses: [] }} now={nowOf(game)} />)).toContain(formatMoney(paid));
    expect(asked.every((one) => one.pending && one.says.startsWith('Pending: due') && one.filed === game.meta.monthIndex - 1)).toBe(true);
    const [first] = engine.businesses(game).cases, review = need(first?.reviews[0]), now = nowOf(game), as = (status: string, granted: boolean | null, route = need(first).terms.route) => reviewRows([{ ...need(first), status, terms: { ...need(first).terms, route }, reviews: [{ ...review, granted }] } as never], now)[0]?.says;
    expect(as('cancelled', null)).toBe(riskLinesUi.reviews.ended);
    expect(as('refused', false)).toMatch(/^Refused, /);
    expect(as('effective', true)).toMatch(/^Granted, [A-Z][a-z]+ \d{4}$/);
    expect(as('marketplace', true, { ...need(first).terms.route, mode: 'buy' } as never)).toContain('no purchase is completed');
    expect(reviewRows([{ ...need(first), reviews: [{ ...review, granted: true, due: now.period - 13 }] }], now)).toEqual([]);
    expect([licenseText({ until: now.period + 20 }, false, now).due, licenseText({ until: now.period + 3 }, false, now).due, licenseText({ until: now.period }, false, now).says.startsWith('Ran out in'), licenseText({ until: now.period + 3 }, true, now).due]).toEqual([false, true, true, false]);
  });
});

describe('storms and companies that fail, as the engine drew them', () => {
  const shown = (engine: Engine, s: GameState) => {
    const partnerships = engine.partnerships(s), offices = s.premises.offices.map((one) => ({ ...one, label: 'Pecan County, TX' })) as never;
    return plain(textOf(<Storms shocks={engine.shocks(s)} partnerships={partnerships} offices={offices} places={[{ name: 'Pecan County', state: 'TX' }, { name: 'Alder County', state: 'TX' }, { name: 'Birch County', state: 'OK' }] as never} now={nowOf(s)} />));
  };
  it('say which offices are shut and until when, and open them in the month they said', async () => {
    const { engine, game } = need(stormGame(await stormAssets(), 'STORM-28', (e, s) => e.shocks(s).shut.length > 0)), [first] = engine.shocks(game).shut, [own] = engine.shocks(game).own;
    const text = shown(engine, game);
    expect(text).toContain('Opens again in');
    expect(text).toContain('The storm shut the main office too.');
    expect(text).toContain('until the head office’s people are back at work in January 2030: start it then');
    expect(text).toContain('Hurricane, ');
    expect(need(own).aidCome).toBe(0);
    expect(text).toContain('still to come, the last in');
    while (game.meta.monthIndex < need(first).opens) { expect(engine.shocks(game).shut).toContainEqual(need(first)); engine.advance(game, { target: { months: 1 }, stopOn: [] }); }
    expect(engine.shocks(game).shut).toEqual([]);
    expect(shown(engine, game)).toContain(riskLinesUi.shut.none);
    // The office is open again and its people are not back yet: the desk still cannot start, and can in the month told.
    const back = need(engine.shocks(game).headOffice), restart = () => engine.submitDecisions(engine.load(engine.save(game)), { business: { id: 1, month: game.meta.monthIndex, action: 'restart' } }).ok;
    expect(back).toBeGreaterThan(need(first).opens);
    expect(restart()).toBe(false);
    while (game.meta.monthIndex < back) engine.advance(game, { target: { months: 1 }, stopOn: [] });
    expect([engine.shocks(game).headOffice, restart()]).toEqual([null, true]);
    expect(shown(engine, game)).toContain(riskLinesUi.asks.now);
  }, 60_000);
  it('say who is down, and of a business that asks for it that it is to be started again: which it then can be, and is', async () => {
    const { engine, game } = need(stormGame(await stormAssets(), 'STORM-28', (e, s) => e.shocks(s).suppliers.some((one) => one.back !== null))), down = need(engine.shocks(game).suppliers.find((one) => one.back !== null));
    const asks = () => askRows(engine.partnerships(game), engine.shocks(game).headOffice, nowOf(game)), step = () => engine.advance(game, { target: { months: 1 }, stopOn: [] });
    expect(shown(engine, game)).toMatch(/Clearing firm 1 .*?Down until/);
    expect(asks()).toMatchObject([{ id: 1, line: 'muniDealer', now: false }]);
    if (need(game.businesses.cases[0]).status === 'effective') { expect(need(asks()[0]).says).toContain('It stops as the month is played'); step(); }
    expect(need(game.businesses.cases[0]).status).toBe('suspended');
    while (game.meta.monthIndex < need(down.back)) { expect(need(asks()[0]).says).toContain('Stopped until Clearing firm 1 is replaced'); step(); }
    expect(asks()).toMatchObject([{ id: 1, says: riskLinesUi.asks.now, now: true }]);
    const { ok } = engine.submitDecisions(game, { business: { id: 1, month: game.meta.monthIndex, action: 'restart' } });
    expect(ok).toBe(true);
    step();
    expect(need(game.businesses.cases[0]).status).toBe('effective');
    expect(asks()).toEqual([]);
    expect(shown(engine, game)).toContain(riskLinesUi.asks.none);
  }, 60_000);
  it('follow the figures of the config', () => {
    const { shocks } = bankConfig, changed = { ...bankConfig, shocks: { ...shocks, rebuilding: { ...shocks.rebuilding, months: [3, 40] as [number, number] } } };
    expect(riskLinesUi.storms.none).toContain('36 months');
    expect(riskLinesUiFrom(changed).storms.none).toContain('40 months');
  });
});
