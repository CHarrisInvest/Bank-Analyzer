import { businessesUi, riskLinesUi } from '@denovo/config';
import type { Engine, GameState, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { waitingOf } from '../src/home-words';
import { askRows } from '../src/risk-lines';
import { answersOf, stageOf } from '../src/screens/businesses/words';
import { Storms } from '../src/screens/economy/Storms';
import { stormAssets, stormGame } from './storm-games';

/** A storm that shuts the head office, told alike on Disasters, on the page of a business and on Home (Stage 35, corrections of parts F to H). */
const textOf = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });

describe('the pages of a storm', () => {
  it('say one thing of a business the storm will stop as they and its page do: open now, still, and to be started again once its people are back', async () => {
    const { engine, game } = need(stormGame(await stormAssets(), 'STORM-3', (e, s) => e.shocks(s).headOffice !== null && s.businesses.cases[0]?.status === 'effective')), back = need(engine.shocks(game).headOffice), step = () => engine.advance(game, { target: { months: 1 }, stopOn: [] });
    const dealer = () => { const view = engine.businesses(game), one = need(view.cases[0]); return { stage: stageOf(one).name, working: need(answersOf(view, one).find((row) => row.asks === 'Working')).why, waits: waitingOf(view).answers.map((row) => row.id) }; }, asks = () => askRows(engine.partnerships(game), engine.shocks(game).headOffice, nowOf(game)), { stops, still } = businessesUi.headOffice, month = '{month}';
    const [before = '', after = ''] = stops.split(month);
    // The storm's own month: nothing is to be done yet, and nothing says it is stopped already.
    expect(dealer()).toEqual({ stage: 'Open', working: still, waits: [] });
    expect(need(asks()[0]).says.startsWith(before) && need(asks()[0]).says.endsWith(after)).toBe(true);
    step();
    expect(need(game.businesses.cases[0]).status).toBe('suspended');
    while (game.meta.monthIndex < back) { expect(dealer()).toMatchObject({ stage: 'Stopped', waits: [1] }); expect(need(asks()[0]).says).toMatch(/^Stopped until/); step(); }
    expect([dealer().stage, dealer().waits, need(asks()[0]).now]).toEqual(['Stopped', [1], true]);
  }, 60_000);
  it('speak of the rest only beside one that is to be started again', async () => {
    const { engine, game } = need(stormGame(await stormAssets(), 'STORM-3', (e, s) => e.shocks(s).headOffice !== null)), p = engine.partnerships(game), offices = game.premises.offices.map((one) => ({ ...one, label: 'Pecan County, TX' })) as never, places = [{ name: 'Pecan County', state: 'TX' }, { name: 'Alder County', state: 'TX' }, { name: 'Birch County', state: 'OK' }] as never;
    const says = (partnerships: typeof p) => textOf(<Storms shocks={engine.shocks(game)} partnerships={partnerships} offices={offices} places={places} now={nowOf(game)} />), { asks } = riskLinesUi, { alone } = businessesUi.headOffice;
    // The card program alone, which asks for no restart; the dealer alone; and no business at all.
    const cards = p.businesses.filter((one) => one.line === 'agentCards'), none = p.relied.map((row) => ({ ...row, restarts: [], waiting: [] }));
    expect([says(p).includes(asks.noteDown), says(p).includes(alone)]).toEqual([true, false]);
    const left = says({ ...p, businesses: cards, relied: none });
    expect([left.includes(asks.none), left.includes(asks.noteDown), left.includes(alone)]).toEqual([true, false, true]);
    expect(says({ ...p, businesses: p.businesses.filter((one) => one.line === 'muniDealer') })).not.toContain(asks.noteDown);
    const empty = says({ ...p, businesses: [], relied: none.map((row) => ({ ...row, stops: [] })) });
    expect([empty.includes(asks.noteDown), empty.includes(alone)]).toEqual([false, false]);
  }, 60_000);
  it('of a card program say what a storm had stopped, once it is over and the last month closed still shows it', async () => {
    const over = (e: Engine, s: GameState) => { const one = need(e.businesses(s).cases.find((c) => c.terms.line === 'agentCards')); return s.entityBooks?.services?.desks.find((d) => d.id === one.id)?.history.at(-1)?.cards?.disrupted === true && !one.standing.interrupted; };
    const { engine, game } = need(stormGame(await stormAssets(), 'STORM-3', over)), view = engine.businesses(game), cards = need(view.cases.find((c) => c.terms.line === 'agentCards'));
    // What stood in the month it was stopped in, by the record of the storms: the head office was shut, or a company was down.
    const { month } = need(cards.standing.close), shut = (game.shocks?.headOffice ?? []).some((row) => row.month < month && month < row.until), down = (game.shocks?.suppliers ?? []).some((row) => row.month < month && month < row.until && row.name === cards.terms.cards?.issuer);
    expect(shut || down).toBe(true);
    const { why } = need(answersOf(view, cards).find((row) => row.asks === 'Working'));
    expect(why).toBe(down ? businessesUi.halted.company : businessesUi.halted.headOffice);
    expect(why).not.toBe(businessesUi.unknownReason);
  }, 60_000);
});
