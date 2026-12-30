import { expect, test, type Page } from '@playwright/test';
import { existingBank } from './opening';
import { playMonth, prepare, rail } from './support';

/** One game in two tabs (the review of Phase 9, finding 4.1): one tab plays it, and "Saved" is true of the position it stands beside. */
const banner = (page: Page) => page.getByRole('banner');
const saved = (page: Page) => expect(banner(page).getByText('Saved', { exact: true })).toBeVisible();
/** The saves as the browser has them: the game and the month of each, in the order they were written. */
const slots = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open('de-novo');
    request.onsuccess = () => resolve(request.result);
  });
  const rows = await new Promise<{ id: number; gameId: string; monthIndex: number; stateHash: string }[]>((resolve) => {
    const request = db.transaction('slots').objectStore('slots').getAll();
    request.onsuccess = () => resolve(request.result);
  });
  db.close();
  return rows.map(({ id, gameId, monthIndex, stateHash }) => ({ id, gameId, monthIndex, stateHash }));
});
const guarded = (page: Page) => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
/** A second tab at the title screen. */
async function second(page: Page): Promise<Page> {
  const other = await page.context().newPage();
  await prepare(other);
  await other.goto('');
  await expect(other.getByRole('button', { name: /^Continue Quarry Lane Bank/ })).toBeVisible();
  return other;
}
const elsewhere = (page: Page) => page.getByRole('dialog', { name: 'This game is open in another tab' });
const over = (page: Page) => page.getByRole('dialog', { name: 'This game goes on in another tab' });

test.beforeEach(async ({ page }) => {
  await existingBank(page);
  await saved(page);
});

test('a second tab is told that the game is open, and takes it over: the first stops, and its own position is kept as a copy', async ({ page }) => {
  const other = await second(page);
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await expect(elsewhere(other)).toBeVisible();
  // Nothing has happened to the first tab yet, and nothing does if the player leaves it there.
  await elsewhere(other).getByRole('button', { name: 'Cancel' }).click();
  await playMonth(page);
  await expect(over(page)).toHaveCount(0);
  await other.reload();
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank, August 2026/ }).click();
  await elsewhere(other).getByRole('button', { name: 'Take it over' }).click();
  await expect(banner(other)).toContainText('August 2026');
  await saved(other);
  await expect(over(page)).toContainText('The position you see here was saved.');
  // Three months in the second tab, whose saves take the place of the first one's.
  for (let i = 0; i < 3; i++) await playMonth(other);
  expect((await slots(other)).map((slot) => slot.monthIndex)).toEqual([2, 3, 4]);
  // The first tab neither plays nor changes anything, and says nothing is saved.
  await over(page).getByRole('button', { name: 'Close' }).click();
  await expect(banner(page).getByText('Saved', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  await page.keyboard.press('Control+Enter');
  await expect(banner(page)).toContainText('August 2026');
  await banner(page).getByRole('button', { name: 'Open in another tab' }).click();
  await over(page).getByRole('button', { name: 'Keep a copy' }).click();
  await saved(page);
  await playMonth(page);
  const after = await slots(page), games = [...new Set(after.map((slot) => slot.gameId))];
  expect(games).toHaveLength(2);
  expect(games.map((game) => after.filter((slot) => slot.gameId === game).map((slot) => slot.monthIndex))).toEqual([[2, 3, 4], [1, 2]]);
  await expect(over(other)).toHaveCount(0);
  await playMonth(other);
});

test('a second tab opens a copy: both are played, and neither touches the other’s saves', async ({ page }) => {
  const other = await second(page);
  await other.getByRole('button', { name: /^Load Quarry Lane Bank/ }).click();
  await elsewhere(other).getByRole('button', { name: 'Open a copy' }).click();
  await saved(other);
  for (let i = 0; i < 3; i++) await playMonth(other);
  await playMonth(page);
  const after = await slots(page), first = after[0]?.gameId;
  expect(after.filter((slot) => slot.gameId === first).map((slot) => slot.monthIndex)).toEqual([0, 1]);
  expect(after.filter((slot) => slot.gameId !== first).map((slot) => slot.monthIndex)).toEqual([1, 2, 3]);
});

test('a save deleted in another tab is written again from the game on screen', async ({ page }) => {
  await playMonth(page);
  const before = (await slots(page)).at(-1);
  const other = await second(page);
  for (let left = 2; left > 0; left--) {
    await other.getByRole('button', { name: /^Delete the save/ }).first().click();
    await other.getByRole('button', { name: 'Delete save' }).click();
    await expect(other.getByRole('button', { name: /^Delete the save/ })).toHaveCount(left - 1);
  }
  await expect.poll(async () => (await slots(page)).map((slot) => slot.stateHash)).toEqual([before?.stateHash]);
  await saved(page);
});

/** The saves as another program would leave them: no tab is told. */
const wipe = (page: Page, how: 'gone' | 'other') => page.evaluate(async (what) => {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open('de-novo');
    request.onsuccess = () => resolve(request.result);
  });
  await new Promise<void>((resolve) => {
    const tx = db.transaction(['saves', 'slots'], 'readwrite');
    for (const name of ['saves', 'slots']) {
      const store = tx.objectStore(name);
      if (what === 'gone') store.clear();
      else store.openCursor().onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (!cursor) return;
        cursor.update({ ...cursor.value, stateHash: '0000000000000000' });
        cursor.continue();
      };
    }
    tx.oncomplete = () => resolve();
  });
  db.close();
}, how);

for (const how of ['gone', 'other'] as const)
  test(`the save is looked up again on coming back and before leaving: ${how === 'gone' ? 'deleted' : 'holding another position'}`, async ({ page }) => {
    const hash = (await slots(page)).at(-1)?.stateHash;
    await wipe(page, how);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(async () => (await slots(page)).at(-1)?.stateHash).toBe(hash);
    await saved(page);
    expect(await guarded(page)).toBe(false);
    // Not looked at in between: opening the game's own save file finds it gone, and saves the position first.
    await rail(page, 'Settings').click();
    const file = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download a save file' }).click();
    const path = await (await file).path();
    await wipe(page, how);
    await page.locator('input[type=file]').setInputFiles(path);
    await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
    await saved(page);
    expect((await slots(page)).filter((slot) => slot.stateHash === hash)).toHaveLength(2);
  });

test('a browser without locks plays on, says what it cannot tell, and still finds a save that has gone', async ({ page }) => {
  await page.addInitScript(() => { delete (Navigator.prototype as { locks?: unknown }).locks; });
  await page.reload();
  await page.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await saved(page);
  const other = await second(page);
  await other.evaluate(() => { delete (Navigator.prototype as { locks?: unknown }).locks; });
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await saved(other);
  for (let i = 0; i < 3; i++) await playMonth(other);
  await expect.poll(async () => (await slots(page)).some((slot) => slot.monthIndex === 0)).toBe(true);
  await saved(page);
  await rail(page, 'Settings').click();
  await expect(page.getByText('This browser cannot tell when a game is open in another tab.')).toBeVisible();
});
