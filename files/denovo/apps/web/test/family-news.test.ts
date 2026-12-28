import { bankConfig } from '@denovo/config';
import type { EngineAssets, GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf } from '../../../packages/sim/bin/company-lines';
import { paper } from '../../../packages/sim/bin/data-services';
import { eventText, isBusinessChange } from '../src/business-words';
import { waitingOf } from '../src/home-words';
import { changeLine } from '../src/labels';
import { levelName, nameOf } from '../src/names';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';
import { faultOf } from './news-faults';

/**
 * What every family writes as it is played, and not only the examples of `business-sentences.ts` (Stage 35, G2): each game at work,
 * then told to close and played on, with every sentence of the log and of the month's changes read as the player reads it. A figure
 * may be below zero in a game where no example has it so.
 */
const assets = new Map<boolean, EngineAssets>();
beforeAll(async () => { for (const clients of [true, false]) assets.set(clients, await marketAssets(clients)); }, 60_000);
const SHORT = /\b(?:NDFI|ABL|SBA|PLP)\b/;
/** The faults in the last month's lines of the change list, as the player reads them. */
function faultsOf(s: GameState, left: Set<string>) {
  for (const change of s.changes) { const line = changeLine(change, nameOf, levelName); for (const text of [line.what, line.to, line.from ?? '', line.why ?? '']) if (faultOf(text) !== null || (isBusinessChange(change) && SHORT.test(text))) left.add(`${change.control}: ${text}`); }
}
describe('the news of a family, at work and closing', () => {
  it('tells a raw number and a broken sentence from a name, a count and a date', () => {
    for (const text of ['It is stopped. Signed . Left 32003: Over the largest commitment.', 'Left 12: Hiring.', 'It signed client 7.', 'Contract 4 has ended.', 'Company 2 owes $400.', 'It signed municipal issuer 19001 for $1.73M.', 'Took community development fund 17001. Paid out $750K.', 'Bond 34001 is sold', 'Nothing moved. . It goes on.', 'Its cash is short .', 'Refused: .', 'It signed.', 'From 3 bidders,.', 'It is stopped. Notice to clients 1.', 'Notice to clients 1, 2', 'Contracts sent for clients 3. 5.', 'Client banks 3 and 4 left.', 'Processing for other banks: suspended', 'suspended', 'It is stopped. Structure.', 'Client bank 5 refused: Supervisory hold.', 'runoff. It goes on.', 'Prior losses']) expect([text, faultOf(text)]).not.toEqual([text, null]);
    for (const text of ['It signed municipal issuer 1 of February 2028 for $1.73M (your order).', 'Client bank 1 signed for 4,596 accounts.', 'Took community development fund 1 of December 2027, community development bank 2 of December 2027. Paid out $750K.', 'The answer is due in March 2029.', 'Its people go from 2 to 0: fewer accounts than people.', '$7.50 a month at 0.25%.', 'Notice is given to 2 client banks.', 'An issue is signed. Room to sell $90.0M of loans.', 'The answer of its regulator: refused.', 'Handed to Closing company 1.']) expect([text, faultOf(text)]).toEqual([text, null]);
  });
  it.each(Object.keys(BUSINESS_GAMES) as BusinessGame[])('holds no raw cents, number, code or key, and no broken sentence: %s', (name) => {
    const { engine, game } = BUSINESS_GAMES[name](assets.get(WITH_CLIENTS.has(name)) as EngineAssets), s: GameState = game, left = new Set<string>();
    const read = () => faultsOf(s, left);
    read();
    for (const { id, status } of s.businesses.cases) if (status === 'effective' || status === 'suspended') engine.submitDecisions(s, { business: { action: 'runoff', id, month: s.meta.monthIndex } });
    for (let month = 0; month < 6; month++) { engine.advanceMonth(s); read(); }
    for (const { message } of s.businesses.events) { const text = eventText(message); if (faultOf(text) !== null || SHORT.test(text)) left.add(`${message} => ${text}`); }
    expect([...left]).toEqual([]);
  });
  it('holds none of it for a processor that ran dry with a client, was stopped, told its client to leave and closed', async () => {
    const b = companyBench(bankConfig, true, await marketAssets(false)), s = b.opening(), [id = 0] = b.authorize(s, lineOf('processing')), left = new Set<string>(), seen = new Set<string>(), told: string[] = [];
    b.form(s, id, 300_000_000);
    b.open(s, id);
    for (let month = 0, noticed = -1; noticed < 0 || month < noticed + 4; month++) {
      if (month > 40) throw new Error(`it never came to notice: ${[...seen].join(', ')}`);
      const { status } = b.caseOf(s, id), last = s.entityBooks?.dataServices?.find((d) => d.id === id)?.history.at(-1), mine = last?.book.clients.filter((one) => one.gone === null) ?? [], [offer] = last?.offers ?? [], [client] = mine;
      seen.add(status);
      if (status === 'effective' && offer && mine.length < 3) b.engine.submitDecisions(s, { dataServices: { id, month: s.meta.monthIndex, signs: [paper(offer)] } });
      if (status === 'suspended' && noticed < 0 && client) { b.sign(s, { dataServices: { id, month: s.meta.monthIndex, stop: [client.client] } }); noticed = month; }
      else if (noticed >= 0 && month === noticed + 2) b.sign(s, b.act(s, 'runoff', id));
      b.engine.advance(s, { target: { months: 1 }, stopOn: [] });
      faultsOf(s, left);
      told.push(...s.changes.map((change) => changeLine(change, nameOf, levelName).to));
    }
    for (const { message } of s.businesses.events) { const text = eventText(message); if (faultOf(text) !== null) left.add(`${message} => ${text}`); }
    expect([...left]).toEqual([]);
    expect(told).toContain('It is stopped and takes nothing new. Notice is given to 1 client bank.');
  }, 90_000);
  it.each(Object.keys(BUSINESS_GAMES) as BusinessGame[])('waits for the player where Home says so, however long nothing is signed: %s', (name) => {
    const { engine, game: s } = BUSINESS_GAMES[name](assets.get(WITH_CLIENTS.has(name)) as EngineAssets), gone: string[] = [], left = new Set<string>();
    // What it waits for may harden, as when an agreement runs out while it is stopped: the business itself waits on.
    const now = () => waitingOf(engine.businesses(s)).answers.map((one) => one.name);
    for (let month = 0, before = now(); month < 5; month++) { engine.advanceMonth(s); faultsOf(s, left); const after = now(); gone.push(...before.filter((one) => !after.includes(one)).map((one) => `after ${month + 1}: ${one}`)); before = after; }
    expect(gone).toEqual([]);
    // Left as it is, a stopped desk writes its months too.
    expect([...left]).toEqual([]);
  });
});
