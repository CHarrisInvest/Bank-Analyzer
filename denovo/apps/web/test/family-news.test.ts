import type { EngineAssets, GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { eventText, isBusinessChange } from '../src/business-words';
import { waitingOf } from '../src/home-words';
import { changeLine } from '../src/labels';
import { levelName, nameOf } from '../src/names';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';

/**
 * What every family writes as it is played, and not only the examples of `business-sentences.ts` (Stage 35, G2): each game at work,
 * then told to close and played on, with every sentence of the log and of the month's changes read as the player reads it. A figure
 * may be below zero in a game where no example has it so.
 */
const assets = new Map<boolean, EngineAssets>();
beforeAll(async () => { for (const clients of [true, false]) assets.set(clients, await marketAssets(clients)); }, 60_000);
const LEFT = /[→_{}#]|undefined|NaN|\bnull\b|\bcents\b|\b[a-z]+[A-Z]\w*|\d{6,}/, SHORT = /\b(?:NDFI|ABL|SBA|PLP)\b/;
describe('the news of a family, at work and closing', () => {
  it.each(Object.keys(BUSINESS_GAMES) as BusinessGame[])('holds no raw cents, number, code or key: %s', (name) => {
    const { engine, game } = BUSINESS_GAMES[name](assets.get(WITH_CLIENTS.has(name)) as EngineAssets), s: GameState = game, left = new Set<string>();
    const read = () => { for (const change of s.changes) { const line = changeLine(change, nameOf, levelName); for (const text of [line.what, line.to, line.from ?? '', line.why ?? '']) if (LEFT.test(text) || (isBusinessChange(change) && SHORT.test(text))) left.add(`${change.control}: ${text}`); } };
    read();
    for (const { id, status } of s.businesses.cases) if (status === 'effective' || status === 'suspended') engine.submitDecisions(s, { business: { action: 'runoff', id, month: s.meta.monthIndex } });
    for (let month = 0; month < 6; month++) { engine.advanceMonth(s); read(); }
    for (const { message } of s.businesses.events) { const text = eventText(message); if (LEFT.test(text) || SHORT.test(text)) left.add(`${message} => ${text}`); }
    expect([...left]).toEqual([]);
  });
  it.each(Object.keys(BUSINESS_GAMES) as BusinessGame[])('waits for the player where Home says so, however long nothing is signed: %s', (name) => {
    const { engine, game: s } = BUSINESS_GAMES[name](assets.get(WITH_CLIENTS.has(name)) as EngineAssets), gone: string[] = [];
    // What it waits for may harden, as when an agreement runs out while it is stopped: the business itself waits on.
    const now = () => waitingOf(engine.businesses(s)).answers.map((one) => one.name);
    for (let month = 0, before = now(); month < 5; month++) { engine.advanceMonth(s); const after = now(); gone.push(...before.filter((one) => !after.includes(one)).map((one) => `after ${month + 1}: ${one}`)); before = after; }
    expect(gone).toEqual([]);
  });
});
