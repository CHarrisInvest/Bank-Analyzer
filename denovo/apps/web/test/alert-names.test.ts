import { businessesUi } from '@denovo/config';
import type { Engine, EngineAssets, GameState } from '@denovo/sim';
import { describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { DESKS, withAddons } from '../../../packages/sim/bin/every-line';
import { eventText } from '../src/business-words';
import { createHost } from '../src/engine/host';
import { alertText } from '../src/labels';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS } from './business-games';

/** An alert of a business carries the name its own page has, and not that of its family, which others share (STATUS item 140). */
const seen = new Map<string, Set<string>>();
/** Plays a game on as the app does, and beside it by the engine alone, which says of which business each sentence is. */
function follow(engine: Engine, s: GameState, months: number, assets?: EngineAssets): boolean {
  const host = createHost({ checkInvariants: false });
  if (assets?.macro) host.setStartingData(assets.macro, assets.regional, assets.industry, assets.markets, assets.dataVersion);
  const opened = host.loadGame(engine.save(s, '2026-12-27T00:00:00.000Z'));
  // Some of the examples are played on figures of their own, which the app does not have.
  if (!opened.ok) return false;
  for (let k = 0; k <= months; k++) {
    const { alerts } = k === 0 ? opened.value.shell : host.advance({ target: { months: 1 }, stopOn: [] }).snapshot.shell;
    if (k > 0) engine.advance(s, { target: { months: 1 }, stopOn: [] });
    expect(alerts.map((alert) => alert.policy)).toEqual(s.alerts.map((alert) => alert.policy));
    for (const [i, alert] of alerts.entries()) {
      const before = alerts.slice(0, i).filter((one) => one.month === alert.month && one.policy === alert.policy).length, of = s.businesses.events.filter((event) => event.month === alert.month && event.message === alert.policy).map(({ id }) => need(s.businesses.cases.find((one) => one.id === id)).terms.line);
      if (alert.kind !== 'organization' || of.length === 0) continue;
      const line = need(of[before]), text = alertText(alert);
      expect(text.startsWith(`${need(businessesUi.lines[line]).name}: `), `${line}: ${text}`).toBe(true);
      const kinds = seen.get(line) ?? new Set<string>();
      seen.set(line, kinds.add((alert.policy ?? '').split(' ')[0] ?? ''));
    }
  }
  return true;
}
describe('the name an alert gives a business', () => {
  it('is its page’s, for every desk of the bank’s', async () => {
    let played = 0;
    for (const make of Object.values({ ...DESKS, ...withAddons })) { const { s, engine } = await make(); if (follow(engine, s, 2)) played++; }
    expect(played).toBeGreaterThanOrEqual(5);
  }, 100_000);
  it.each(['atWork', 'partnered', 'brokers', 'referring', 'dealerCompany', 'fiduciary', 'owingClients'] as const)('is its page’s, with others of its family or without, in the game %s', async (name) => {
    const assets = await marketAssets(WITH_CLIENTS.has(name)), { engine, game } = BUSINESS_GAMES[name](assets);
    // Closed, a business brings news of its last clients.
    for (const { id, status, terms } of game.businesses.cases) if (terms.wealth && status === 'effective') engine.submitDecisions(game, { business: { id, month: game.meta.monthIndex, action: 'runoff' } });
    expect(follow(engine, game, 8, assets)).toBe(true);
  }, 60_000);
  it('and was not only that of a line named as its family is: the outside broker’s program and the broker-dealer send the same news', () => {
    expect([seen.get('networking'), seen.get('brokerDealer')].map((kinds) => kinds?.has('Brokerage'))).toEqual([true, true]);
  });
  it('is the adviser’s where its adviser leaves, told as "Wealth management" before', () => {
    const b = companyBench(), { engine } = b, game = b.opening(), id = need(b.authorize(game, lineOf('ria'))[0]);
    b.form(game, id);
    b.open(game, id);
    b.play(game, 1);
    const month = game.meta.monthIndex - 1;
    // As the engine writes it in both lists (`businesses/wealth.ts`); that an adviser leaves is a draw.
    const message = 'Wealth advisor left. 80.00 mandates, score 58.67, fees 4500000 cents';
    game.businesses.events.push({ id, month, message });
    game.alerts.push({ month, kind: 'organization', severity: 'amber', policy: message });
    expect(follow(engine, game, 0)).toBe(true);
    expect(seen.get('ria')).toContain('Wealth');
    // The same news of two of the family in one month, as when neither has a client left, is each one's own.
    const both = b.opening(), [first = 0, second = 0] = b.authorize(both, lineOf('ria'), lineOf('brokerDealer')), same = 'Wealth 0.00 mandates, score 50.00, fees 0 cents';
    for (const one of [first, second]) b.form(both, one);
    for (const one of [first, second]) b.open(both, one);
    b.play(both, 1);
    for (const one of [first, second]) { both.businesses.events.push({ id: one, month, message: same }); both.alerts.push({ month, kind: 'organization', severity: 'amber', policy: same }); }
    expect(follow(engine, both, 0)).toBe(true);
    expect(seen.get('brokerDealer')).toContain('Wealth');
  }, 60_000);
  it('is its family’s where only the sentence is known, and none is named twice', () => {
    const says = 'Wealth advisor left. Service interrupted. 80.00 mandates, score 58.67, fees 4500000 cents';
    expect([eventText(says), eventText(says, 'ria')].map((text) => text.split(': ')[0])).toEqual(['Wealth management', 'Registered adviser of the holding company']);
    expect(eventText('Issuer disrupted. Intake and settlement paused.', 'agentCards')).toBe('Agent card program: The card issuer is down. No new cards are issued and no pay for them comes.');
    expect(eventText('ria #4 consent renewed', 'ria')).toBe(eventText('ria #4 consent renewed'));
  });
});
