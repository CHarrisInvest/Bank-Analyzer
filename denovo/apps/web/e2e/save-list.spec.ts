import { expect, test } from '@playwright/test';
import { foundBank, playMonth, prepare, rail } from './support';

test('upgrade keeps existing slots and lists and rotates them without reading every payload', async ({ page }) => {
  await prepare(page);
  // The version-one Dexie schema (native IDB version 10), with an existing named save.
  await page.addInitScript(() => {
    const request = indexedDB.open('de-novo', 10);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('saves', { autoIncrement: true, keyPath: 'id' });
      store.createIndex('gameId', 'gameId');
      store.createIndex('savedAt', 'savedAt');
      store.createIndex('[gameId+kind]', ['gameId', 'kind']);
      store.add({
        gameId: 'existing', kind: 'manual', name: 'Original', bankName: 'Existing Bank', charterNumber: 123,
        monthIndex: 0, year: 2026, monthOfYear: 7, status: 'active', savedAt: '2026-12-01T00:00:00.000Z',
        stateHash: 'original', bytes: new Uint8Array([1, 2, 3]),
      });
    };
    request.onsuccess = () => request.result.close();
  });
  await page.goto('');
  await expect(page.getByRole('row', { name: /Original/ })).toBeVisible();
  await page.evaluate(() => {
    // After upgrade no listing or rotation may scan the payload store.
    const index = IDBObjectStore.prototype.index;
    IDBObjectStore.prototype.index = function (name) {
      if (this.name === 'saves') throw new Error('Read the save index instead of the metadata');
      return index.call(this, name);
    };
  });
  await foundBank(page);
  await rail(page, 'Settings').click();
  await page.getByLabel('Name for the save').fill('Keep July');
  await page.getByRole('button', { name: 'Save game' }).click();
  await expect(page.getByRole('row', { name: /Keep July/ })).toBeVisible();
  for (let month = 0; month < 3; month++) await playMonth(page);
  await expect(page.getByRole('button', { name: /Load .*autosave/ })).toHaveCount(3);
  await expect(page.getByRole('button', { name: /Load .*July 2026, autosave/ })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Keep July/ })).toBeVisible();
  await page.getByRole('button', { name: /Load Existing Bank/ }).click();
  await expect(page.getByText('This file is not a De Novo save.')).toBeVisible();
});

test('a failed metadata write rolls back rotation and the new payload together', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await playMonth(page);
  await playMonth(page);
  await rail(page, 'Settings').click();
  const slots = page.getByRole('button', { name: /Load .*autosave/ });
  await expect(slots).toHaveCount(3);
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === 'slots') throw new DOMException('Storage full', 'QuotaExceededError');
      return add.apply(this, args);
    };
  });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry autosave' })).toBeVisible();
  const keys = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => resolve(request.result);
    });
    const both = await Promise.all(['saves', 'slots'].map((name) => new Promise<IDBValidKey[]>((resolve) => {
      const request = db.transaction(name).objectStore(name).getAllKeys();
      request.onsuccess = () => resolve(request.result);
    })));
    db.close();
    return both;
  });
  expect(keys).toEqual([[1, 2, 3], [1, 2, 3]]);
});

test('an incompatible slot is identified before load and exports the stored bytes unchanged', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
  const fingerprint = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => resolve(request.result);
    });
    const bytes = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      const tx = db.transaction(['slots', 'saves'], 'readwrite');
      let file: Uint8Array<ArrayBuffer>;
      for (const name of ['slots', 'saves']) {
        const store = tx.objectStore(name);
        const query = store.get(1);
        query.onsuccess = () => {
          const row = query.result;
          const original = String(row.identity.rules);
          // Keep the header length intact, including at decimal boundaries.
          row.identity.rules += row.identity.rules % 10 === 9 ? -1 : 1;
          if (row.bytes) {
            file = row.bytes;
            const at = new TextDecoder().decode(file.slice(0, 512)).indexOf('"rules":') + 8;
            if (at < 8 || new TextDecoder().decode(file.slice(at, at + original.length)) !== original)
              throw new Error('Expected the stored rule revision in the header');
            file.set(new TextEncoder().encode(String(row.identity.rules)), at);
          }
          store.put(row);
        };
      }
      tx.oncomplete = () => resolve(file);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  });
  await page.goto('');
  await page.reload();
  await expect(page.getByText('Incompatible game rules')).toBeVisible();
  await page.getByRole('button', { name: /^Load / }).click();
  await expect(page.getByRole('alert')).toContainText('cannot be opened');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Export / }).click();
  const { readFileSync } = await import('node:fs');
  const { createHash } = await import('node:crypto');
  expect([...createHash('sha256').update(readFileSync(await (await download).path())).digest()]).toEqual(fingerprint);
});

test('a stopped live worker reports an interrupted turn, and the committed revision is open again without a reload', async ({ page }) => {
  await prepare(page);
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, options?: StructuredSerializeOptions | Transferable[]) {
      if (message.path?.[0] === 'advance' && !sessionStorage.getItem('stopped')) {
        sessionStorage.setItem('stopped', 'yes');
        this.dispatchEvent(new Event('messageerror'));
        return;
      }
      Reflect.apply(send, this, [message, options]);
    };
  });
  await foundBank(page);
  const banner = page.getByRole('banner');
  await expect(banner.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('The game engine stopped and was started again. The game has been returned to its last autosave, of July 2026. What came after that was not kept.');
  await page.keyboard.press('Escape');
  await expect(banner.getByText('Saved', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))).toBe(true);
  await expect(banner).toContainText('July 2026');
  // The month and what the screen asks for are read from the engine started again, and a reload finds the same.
  await playMonth(page);
  await expect(banner).toContainText('August 2026');
  await expect(page.getByRole('heading', { name: 'Total assets' }).or(page.getByText('Total assets')).first()).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: /^Load .*August 2026/ }).click();
  await expect(banner).toContainText('August 2026');
});
