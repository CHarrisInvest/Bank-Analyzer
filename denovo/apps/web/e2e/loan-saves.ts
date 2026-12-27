import { expect, type Page } from '@playwright/test';
import type { Engine, GameState } from '@denovo/sim';
import type { loanFiles } from '../test/loan-games';
import { openSave, prepare, type Setup } from './support';

/** Opens a game of `test/loan-games.ts`, on the data it was played on: `files` are served over those of `prepare`. */
export async function openOn(page: Page, files: ReturnType<typeof loanFiles>, engine: Engine, game: GameState, setup: Omit<Setup, 'noData' | 'markets' | 'clients'> = {}): Promise<void> {
  await prepare(page, { ...setup, markets: true });
  await page.route('**/game/de-novo/data/**', (route) => {
    const file = files.get(new URL(route.request().url()).pathname.split('/game/de-novo/data/')[1] ?? '');
    return file ? route.fulfill({ status: 200, contentType: file.contentType, body: Buffer.from(file.body) }) : route.fulfill({ status: 404, body: '' });
  });
  await openSave(page, Buffer.from(engine.save(game, '2026-12-26T00:00:00.000Z')));
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
}
