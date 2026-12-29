import { readFile } from 'node:fs/promises';
import { readSaveHeader } from '@denovo/sim';
import { expect, test, type Page } from '@playwright/test';
import { foundBank, openSave, playMonth, prepare, rail } from './support';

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
  await playMonth(page);
});
