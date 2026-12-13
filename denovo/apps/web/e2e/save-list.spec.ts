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
