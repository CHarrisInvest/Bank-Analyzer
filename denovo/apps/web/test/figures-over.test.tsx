import { homeUi } from '@denovo/config';
import { forecastView, type Engine, type GameState } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { modeRows, waitingOf } from '../src/home-words';
import { Companies } from '../src/screens/corporate/Group';
import { WaitsForYou, YourBusinesses } from '../src/screens/Home';
import { LineReviews } from '../src/screens/risk/LineRules';
import { booked, firstTable, gamesOf, go, monthText, nowOf, rowsOf, words } from './figure-table';
import { stormAssets, takenOver } from './storm-games';

/** The figures of a company that is over, and of an insurer its state has taken over, on every screen that shows either (Stage 35, F to H; the full review's finding on figures no test held). */
const dollars = (cents: number) => formatMoneyFull(cents / 100, { cents: false });
const child = (s: GameState, id: number) => need(s.entityBooks?.children.find((one) => one.scope === id));
const structure = (engine: Engine, s: GameState) => rowsOf(<Companies org={engine.organization(s)} view={engine.groupMoney(s)} cases={engine.businesses(s).cases} />, 'The companies of the group');
const turns = (engine: Engine, s: GameState) => forecastView(engine.catalog, engine.calendar, s, engine.forecast(s, { months: 6 })).lines.turns;

it('a company that is over is told by what is left in it until that has come home, and then nowhere', async () => {
  const { engine, game: s } = (await gamesOf())('processing'), { id } = need(s.businesses.cases.find((one) => one.terms.line === 'settlement')), left = booked(engine, child(s, id).ledger.balances, '11');
  expect(need(engine.businesses(s).cases.find((one) => one.id === id)).standing.finished).toBe(true);
  expect(left).toBeGreaterThan(0);
  const before = structure(engine, s), mine = need(before.find((row) => row[3] === dollars(left))), held = need(engine.groupMoney(s).companies.find((one) => one.id === id));
  expect(mine.slice(3, 5)).toEqual([dollars(left), dollars(booked(engine, child(s, id).ledger.balances, '1', '2'))]);
  expect(held).toMatchObject({ cash: left, bills: 0, tax: 0, lent: 0 });
  expect(need(held.orders.distribute)).toMatchObject({ most: left, proposed: left });
  // Home asks for that money and for nothing else of it; the list of businesses, Delegation, Risk and the forecast have it no more.
  const asks = () => { const { answers, dates } = waitingOf(engine.businesses(s)); return [...answers, ...dates].filter((one) => one.id === id); }, home = () => words(<WaitsForYou view={engine.businesses(s)} now={nowOf(s)} />), asked = homeUi.waits.left;
  expect(asks()).toEqual([expect.objectContaining({ what: asked, link: `#/play/businesses/line/${String(id)}` })]);
  expect(home()).toContain(`${asked}.`);
  expect(firstTable(<YourBusinesses view={engine.businesses(s)} results={engine.lineResults(s)} now={nowOf(s)} />)).toHaveLength(s.businesses.cases.length - 1);
  expect(modeRows(engine.businesses(s), engine.deskTerms(s), {}, s.settings.modes, s.settings.modes.staffing).some((one) => one.id === id)).toBe(false);
  expect(engine.lineRules(s).licenses.some((one) => one.id === id)).toBe(false);
  expect(turns(engine, s).some((one) => one.id === id)).toBe(false);
  // Sent home, it is on its owner's row and its own is gone.
  const owner = () => booked(engine, need(s.organization.parent).ledger.balances, '11'), had = owner();
  expect(engine.submitDecisions(s, { entityOrders: [{ id, month: s.meta.monthIndex, action: 'distribute', amount: left }] })).toMatchObject({ ok: true });
  go(engine, s);
  expect(booked(engine, child(s, id).ledger.balances, '11')).toBe(0);
  expect(asks()).toEqual([]);
  expect(home()).not.toContain(asked);
  expect(owner() - had).toBeGreaterThan(left - 1_000_000);
  expect([structure(engine, s).length, need(structure(engine, s)[0])[3]]).toEqual([before.length - 1, dollars(owner())]);
}, 30_000);

it('an insurer its state takes over keeps its own figures, asks nothing of the player and has nothing to renew', async () => {
  const { engine, game: s, id } = takenOver(await stormAssets()), at = () => need(engine.businesses(s).cases.find((one) => one.id === id)).standing;
  expect([at().seized, at().finished]).toEqual([false, false]);
  for (let k = 0; k < 3; k++) {
    go(engine, s);
    expect(at().seized).toBe(true);
    const { ledger } = child(s, id), cash = booked(engine, ledger.balances, '11'), equity = booked(engine, ledger.balances, '1', '2'), last = need(ledger.periods.at(-1)), row = structure(engine, s).at(-1), told = engine.groupMoney(s).companies.find((one) => one.id === id);
    // Its last month's result and its last twelve are its ledger's, on Structure as in Reports.
    expect(told).toMatchObject({ cash, equity, last: last.netIncome, year: ledger.periods.slice(-12).reduce((sum, one) => sum + one.netIncome, 0) });
    expect([row?.[3], row?.[4], row?.[6]]).toEqual([dollars(cash), dollars(equity), dollars(last.netIncome)]);
    expect(engine.entityStatements(s, id + 2, 'month', s.meta.monthIndex - 1).income.totals.netIncome).toBe(last.netIncome);
    const { answers, dates } = waitingOf(engine.businesses(s));
    expect([...answers, ...dates].some((one) => one.id === id)).toBe(false);
    expect(modeRows(engine.businesses(s), engine.deskTerms(s), {}, s.settings.modes, s.settings.modes.staffing).find((one) => one.id === id)?.why).toBe(homeUi.delegation.seized);
    const agreements = engine.partnerships(s).agreements.filter((x) => x.business === id), licensed = engine.lineRules(s).licenses.filter((one) => one.id === id);
    expect([agreements.length > 0, licensed.length]).toEqual([true, 1]);
    for (const one of agreements) expect(one).toMatchObject({ stage: 'ending', restarts: false, renewal: { how: 'none' } });
    // Its license is told with the month it ends in, and that it closes: no new one is asked for.
    const licenses = rowsOf(<LineReviews cases={engine.businesses(s).cases} rules={engine.lineRules(s)} now={nowOf(s)} />, 'Licenses of the businesses');
    for (const { until } of licensed) expect(licenses.map((one) => one.at(-1))).toContain(`Runs out in ${monthText(until)}; the business is closing`);
  }
}, 60_000);
