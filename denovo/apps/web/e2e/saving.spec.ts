import { readFile, truncate, writeFile } from 'node:fs/promises';
import { savesConfig } from '@denovo/config';
import { readSaveHeader } from '@denovo/sim';
import { expect, test, type Page } from '@playwright/test';
import { foundBank, openSave, playMonth, prepare, rail } from './support';
import { stopAt, wired } from './wire';

/** Saves where the browser, or the site the game is on, gives less than it should (the review of Phase 9, finding 4.2): each wait ends, and the game goes on. */
const banner = (page: Page) => page.getByRole('banner');
const saved = (page: Page) => expect(banner(page).getByText('Saved', { exact: true })).toBeVisible();

/** The engine's worker as a site may serve it: under a policy of the site's, with something done to it before it starts. */
async function engineWith(page: Page, { first = '', policy }: { readonly first?: string; readonly policy?: string }) {
  await page.route('**/assets/engine.worker*.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${first}\n${await response.text()}`, headers: { ...response.headers(), ...(policy ? { 'content-security-policy': policy } : {}) } });
  });
}
async function download(page: Page) {
  await rail(page, 'Settings').click();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  const bytes = await readFile(await (await file).path());
  return { bytes, hash: readSaveHeader(new Uint8Array(bytes)).stateHash };
}
/** Founds a bank, plays a month, takes the file, and opens it as a game of its own: the same to the last figure. */
async function wholeRound(page: Page, ends: () => Promise<void>, leave?: () => Promise<void>) {
  await foundBank(page);
  await ends();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  // Asked where nothing is kept.
  if (leave) await page.getByRole('button', { name: 'Play without a file' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'July 2026 closed' })).toBeVisible();
  await ends();
  const { bytes, hash } = await download(page);
  await leave?.();
  await page.locator('input[type=file]').setInputFiles({ name: 'saved.denovo', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await ends();
  expect((await download(page)).hash).toBe(hash);
}

for (const [where, first] of [['', ''], [', without the browser’s compressor', 'self.CompressionStream = undefined;']] as const)
  test(`founds, saves, exports and imports where the site allows its own workers alone${where}`, async ({ page }) => {
    await prepare(page);
    // What the policy stops is listed in the worker.
    await engineWith(page, { policy: "worker-src 'self'", first: `self.stopped = []; self.addEventListener('securitypolicyviolation', (event) => self.stopped.push(event.blockedURI));${first}` });
    await wholeRound(page, () => saved(page));
    const worker = page.workers().find((one) => one.url().includes('engine.worker'));
    expect(await worker?.evaluate(() => (self as unknown as { stopped: string[] }).stopped)).toEqual([]);
  });

test('a compressor that never answers holds up neither the save nor the months played on', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await saved(page);
  const { bytes } = await download(page);
  await engineWith(page, { first: 'self.CompressionStream = class { writable = new WritableStream({ write: () => new Promise(() => undefined) }); readable = new ReadableStream(); };' });
  await page.reload();
  await openSave(page, bytes);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  // The month is played while the save still waits for its compressor.
  await expect(page.getByRole('status').filter({ hasText: 'July 2026 closed' })).toBeVisible();
  await expect(banner(page).getByText('Saving', { exact: true })).toBeVisible();
  await expect(banner(page).getByText('Saved', { exact: true })).toBeVisible({ timeout: 30_000 });
});

test('browser storage that never answers is given up: the game is founded, says it is not saved, and is kept as a file', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => new EventTarget() as unknown as IDBOpenDBRequest;
  });
  await page.goto('');
  await expect(page.getByText('This browser is not letting the game store saves.')).toBeVisible({ timeout: 30_000 });
  await wholeRound(page, () => expect(banner(page)).toContainText('Not saved'), async () => {
    // A game not saved is never left unasked.
    await page.getByRole('button', { name: 'Return to the title screen' }).click();
    await page.getByRole('button', { name: 'Save and leave' }).click();
    await page.getByRole('button', { name: 'Leave without saving' }).click();
    await expect(page.getByRole('heading', { name: 'De Novo' })).toBeVisible();
  });
});

test('storage that comes back is used again', async ({ page }) => {
  await prepare(page);
  // The first opening is answered only once it is let through, as when another tab holds an older database.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      const late = Object.assign(new EventTarget(), { onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null }) as unknown as Record<string, unknown>;
      window.addEventListener('storage-answers', () => {
        IDBFactory.prototype.open = open;
        const request = open.apply(this, args);
        for (const name of ['result', 'error', 'transaction', 'readyState']) Object.defineProperty(late, name, { get: () => request[name as 'result'] });
        for (const name of ['onsuccess', 'onerror', 'onblocked', 'onupgradeneeded'] as const) request[name] = (event: Event) => (late[name] as ((event: Event) => void) | null)?.call(request, event);
      }, { once: true });
      return late as unknown as IDBOpenDBRequest;
    };
  });
  await page.goto('');
  await expect(page.getByText('This browser is not letting the game store saves.')).toBeVisible({ timeout: 30_000 });
  await foundBank(page);
  await expect(banner(page)).toContainText('Not saved');
  await page.evaluate(() => window.dispatchEvent(new Event('storage-answers')));
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Play without a file' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'July 2026 closed' })).toBeVisible();
  await saved(page);
  await playMonth(page);
});

test('without storage a file is offered before the first month, once, and an engine that stops goes back to the last month checked', async ({ page }) => {
  await prepare(page);
  await wired(page);
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => { throw new DOMException('Not allowed', 'SecurityError'); };
  });
  await foundBank(page);
  await expect(banner(page)).toContainText('Not saved');
  const offer = page.getByRole('dialog', { name: 'This browser is not keeping your game' });
  const next = page.getByRole('button', { name: 'Continue', exact: true });
  await next.click();
  await expect(offer).toBeVisible();
  // Put aside, nothing is played.
  await page.keyboard.press('Escape');
  await expect(banner(page)).toContainText('July 2026');
  await next.click();
  const file = page.waitForEvent('download');
  await offer.getByRole('button', { name: 'Download a file and play' }).click();
  expect(readSaveHeader(new Uint8Array(await readFile(await (await file).path()))).monthIndex).toBe(0);
  await expect(page.getByRole('status').filter({ hasText: 'July 2026 closed' })).toBeVisible();
  await expect(banner(page)).toContainText('Not saved');
  // Not asked again.
  await next.click();
  await expect(page.getByRole('status').filter({ hasText: 'August 2026 closed' })).toBeVisible();
  await expect(offer).toHaveCount(0);
  await expect(banner(page)).toContainText('Not saved');
  await stopAt(page, 'advance', true);
  await next.click();
  const told = page.getByRole('dialog', { name: 'Something went wrong' });
  await expect(told).toContainText('The game has been returned to September 2026, the last position that was checked.');
  await page.keyboard.press('Escape');
  await expect(banner(page)).toContainText('September 2026');
  await next.click();
  await expect(page.getByRole('status').filter({ hasText: 'September 2026 closed' })).toBeVisible();
});

test('an old save played on goes back to its own line when the engine stops, and a second stop in the same month says that it is the last', async ({ page }) => {
  await prepare(page);
  await wired(page);
  await foundBank(page);
  for (let i = 0; i < 2; i++) await playMonth(page);
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: /^Load Quarry Lane Bank, July 2026/ }).click();
  await expect(banner(page)).toContainText('July 2026');
  const next = page.getByRole('button', { name: 'Continue', exact: true }), told = page.getByRole('dialog');
  await stopAt(page, 'advance', true);
  await next.click();
  await expect(told).toContainText('returned to its last autosave, of July 2026');
  await page.keyboard.press('Escape');
  await expect(banner(page)).toContainText('July 2026');
  await stopAt(page, 'advance', false);
  await next.click();
  await expect(told).toContainText('The game engine stopped again, so it was not started a third time. Reload the page to reopen your last saved position.');
  await page.keyboard.press('Escape');
  await expect(next).toBeDisabled();
  await page.reload();
  await page.getByRole('button', { name: /^Load Quarry Lane Bank, September 2026/ }).click();
  await expect(banner(page)).toContainText('September 2026');
  await playMonth(page);
});

test('a file larger than any save is refused in words, with the open game as it was', async ({ page }, info) => {
  await prepare(page);
  await foundBank(page);
  await saved(page);
  const { hash } = await download(page), path = info.outputPath('large.denovo');
  await writeFile(path, '');
  await truncate(path, savesConfig.limits.fileBytes + 1);
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByText('This file is larger than any save of the game, so it was not opened.')).toBeVisible();
  expect((await download(page)).hash).toBe(hash);
  await playMonth(page);
});

test('a draft on the page is asked about after the engine has been started again', async ({ page }) => {
  await prepare(page);
  await wired(page);
  await foundBank(page);
  await saved(page);
  await rail(page, 'Deposits').click();
  await page.getByRole('main').getByRole('radio', { name: 'Manual', exact: true }).click();
  await stopAt(page, 'signedOrders', false);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const told = page.getByRole('dialog', { name: 'Something went wrong' });
  await expect(told).toContainText('started again');
  await told.getByRole('button', { name: 'Close' }).last().click();
  const changes = page.getByRole('dialog', { name: /^Changes/ });
  if (await changes.count()) await changes.getByRole('button', { name: 'Close' }).last().click();
  await expect(page.getByRole('main').getByRole('button', { name: 'Discard changes' })).toBeEnabled();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Changes on this screen are not in force' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(banner(page)).toContainText('July 2026');
});

test('after a second stop the page hands over the months the browser would not keep', async ({ page }) => {
  await prepare(page);
  await wired(page);
  await foundBank(page);
  await saved(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  const next = page.getByRole('button', { name: 'Continue', exact: true }), closed = (month: string) => expect(page.getByRole('status').filter({ hasText: `${month} 2026 closed` })).toBeVisible();
  await next.click();
  await closed('July');
  await expect(banner(page)).toContainText('Not saved');
  await next.click();
  // There is a save to come back to, and it says which.
  await expect(page.getByRole('dialog')).toContainText('Your last save is of July 2026. If the page is closed, what came after it is lost.');
  await page.getByRole('button', { name: 'Play without a file' }).click();
  await closed('August');
  await expect(banner(page)).toContainText('Not saved');
  const told = page.getByRole('dialog', { name: 'Something went wrong' });
  await stopAt(page, 'advance', false);
  await next.click();
  await expect(told).toContainText('returned to September 2026');
  await page.keyboard.press('Escape');
  await stopAt(page, 'advance', false);
  await next.click();
  await expect(told).toContainText('This page still holds the game as it was in September 2026, and the browser has not kept it. Download it as a save file, then reload the page and open the file.');
  const file = page.waitForEvent('download');
  await told.getByRole('button', { name: 'Download a save file' }).click();
  const bytes = await readFile(await (await file).path());
  expect(readSaveHeader(new Uint8Array(bytes)).monthIndex).toBe(2);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(false);
  await openSave(page, bytes);
});

test('storage that stalls past the limit writes nothing after the player was told so', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await saved(page);
  const other = await page.context().newPage();
  await prepare(other);
  await other.goto('');
  // Another tab holds the tables for longer than a save waits.
  await other.evaluate(async (lasts) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => resolve(request.result);
    });
    const store = db.transaction(['saves', 'slots'], 'readwrite').objectStore('slots'), end = Date.now() + lasts;
    const hold = () => { if (Date.now() < end) store.get(1).onsuccess = hold; };
    hold();
  }, (savesConfig.waits.storageSeconds + 5) * 1000);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(banner(page)).toContainText('Not saved', { timeout: 30_000 });
  const months = () => other.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => resolve(request.result);
    });
    // Answered once the tables are free again.
    return new Promise<number[]>((resolve) => {
      const request = db.transaction('slots').objectStore('slots').getAll();
      request.onsuccess = () => resolve((request.result as { monthIndex: number }[]).map((slot) => slot.monthIndex));
    });
  });
  expect(await months()).toEqual([0]);
  await page.waitForTimeout(1500);
  expect(await months()).toEqual([0]);
  await expect(banner(page)).toContainText('Not saved');
});
