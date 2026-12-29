import { expect, type Page } from '@playwright/test';
import type { EngineAssets, GameState } from '@denovo/sim';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from '../test/business-games';
import { openSave, prepare, type Setup } from './support';

// Played once in each worker, on the data the page is served. Each test opens a copy of its own and never touches the game kept here.
const assets = new Map<boolean, Promise<EngineAssets>>();
function assetsFor(name: BusinessGame): Promise<EngineAssets> {
  const clients = WITH_CLIENTS.has(name), made = assets.get(clients) ?? marketAssets(clients);
  assets.set(clients, made);
  return made;
}
const games = new Map<BusinessGame, Promise<{ readonly bytes: string; readonly game: GameState }>>();

/** One of the games with businesses at work (`test/business-games.ts`), as its save and as the engine holds it, to read figures from. */
export function businessGame(name: BusinessGame) {
  const made = games.get(name) ?? (async () => {
    const { engine, game } = BUSINESS_GAMES[name](await assetsFor(name));
    return { bytes: Buffer.from(engine.save(game, '2026-12-16T00:00:00.000Z')).toString('base64'), game };
  })();
  games.set(name, made);
  return made;
}

/** Opens a game with businesses at work on its first screen, saved in the browser. */
export async function openBusinesses(page: Page, name: BusinessGame, setup: Omit<Setup, 'noData' | 'markets' | 'clients'> = {}): Promise<Readonly<GameState>> {
  const { bytes, game } = await businessGame(name);
  await prepare(page, { ...setup, markets: true, clients: WITH_CLIENTS.has(name) });
  await openSave(page, Buffer.from(bytes, 'base64'));
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
  return game;
}

/** Goes to a business's own page by its line. */
export async function goToBusiness(page: Page, game: GameState, line: string): Promise<number> {
  const id = game.businesses.cases.findLast((one) => one.terms.line === line)?.id;
  if (id === undefined) throw new Error(`no business of the line ${line}`);
  await page.evaluate((to) => {
    location.hash = to;
  }, `#/play/businesses/line/${id}`);
  await expect(page.getByRole('region', { name: 'Where it stands' })).toBeVisible();
  return id;
}
