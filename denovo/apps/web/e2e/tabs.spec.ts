import { expect, test, type Page } from '@playwright/test';
import { existingBank } from './opening';
import { playMonth, prepare, rail } from './support';
import { holdBack, letThrough, waiting, wired } from './wire';

/** One game in two tabs (the review of Phase 9, finding 4.1): one tab plays it, and "Saved" is true of the position it stands beside. */
const banner = (page: Page) => page.getByRole('banner');
const saved = (page: Page) => expect(banner(page).getByText('Saved', { exact: true })).toBeVisible();
/** The saves as the browser has them: the game and the month of each, in the order they were written. */
const slots = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open('de-novo');
    request.onsuccess = () => resolve(request.result);
  });
  const rows = await new Promise<{ id: number; gameId: string; line?: string; monthIndex: number; stateHash: string }[]>((resolve) => {
    const request = db.transaction('slots').objectStore('slots').getAll();
    request.onsuccess = () => resolve(request.result);
  });
  db.close();
  return rows.map(({ id, gameId, line, monthIndex, stateHash }) => ({ id, gameId, line, monthIndex, stateHash }));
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
  await expect(over(page)).toContainText('The position you see here is in your saved games now.');
  expect(await guarded(page)).toBe(false);
  await over(page).getByRole('button', { name: 'Close' }).click();
  // Three months in the second tab, whose saves take the place of the first one's.
  for (let i = 0; i < 3; i++) await playMonth(other);
  expect((await slots(other)).map((slot) => slot.monthIndex)).toEqual([2, 3, 4]);
  // It went on with the first tab's own line, whose saves are three: the first tab is told that its position is no longer one of them, and is held.
  await expect(over(page)).toContainText('The position you see here is not in your saved games: this page alone has it.');
  expect(await guarded(page)).toBe(true);
  const file = page.waitForEvent('download');
  await over(page).getByRole('button', { name: 'Download a save file' }).click();
  expect((await file).suggestedFilename()).toBe('Quarry-Lane-Bank-2026-08.denovo');
  // The first tab neither plays nor changes anything, and says nothing is saved.
  await over(page).getByRole('button', { name: 'Close' }).click();
  await expect(banner(page).getByText('Saved', { exact: true })).toHaveCount(0);
  await expect(banner(page)).toContainText('Taken over, and not saved');
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  await page.keyboard.press('Control+Enter');
  await expect(banner(page)).toContainText('August 2026');
  await banner(page).getByRole('button', { name: 'What you can do' }).click();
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

const take = async (page: Page) => elsewhere(page).getByRole('button', { name: 'Take it over' }).click();

test('taking over an older month is asked with both months, and the later line keeps its newest save', async ({ page }) => {
  const other = await second(page);
  for (let i = 0; i < 2; i++) await playMonth(page);
  // The title screen left open has heard of the months played since.
  await expect(other.getByRole('button', { name: 'Continue Quarry Lane Bank, September 2026' })).toBeVisible();
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await expect(elsewhere(other)).toContainText('Both stand at September 2026.');
  await page.keyboard.press('Escape');
  await elsewhere(other).getByRole('button', { name: 'Cancel' }).click();
  await other.getByRole('button', { name: /^Load Quarry Lane Bank, July 2026/ }).click();
  await expect(elsewhere(other)).toContainText('You are opening July 2026. The other tab stands at September 2026.');
  const later = (await slots(page)).at(-1);
  await take(other);
  await expect(banner(other)).toContainText('July 2026');
  for (let i = 0; i < 4; i++) await playMonth(other);
  const after = await slots(other);
  expect(after.filter((slot) => slot.line === later?.line)).toEqual([later]);
  expect(after.filter((slot) => slot.line !== later?.line).map((slot) => slot.monthIndex)).toEqual([2, 3, 4]);
  // What the first tab says of its position is true, and it is found again from the title screen.
  await expect(over(page)).toContainText('The position you see here is in your saved games now.');
  await over(page).getByRole('button', { name: 'Return to the title screen' }).click();
  await expect(page.getByRole('button', { name: /^Load Quarry Lane Bank, September 2026/ })).toHaveCount(2);
  // The player may delete it.
  await page.getByRole('button', { name: new RegExp(`^Delete the save of Quarry Lane Bank, September 2026, .*#${String(later?.id)}$`) }).click();
  await page.getByRole('button', { name: 'Delete save' }).click();
  await expect.poll(async () => (await slots(other)).map((slot) => slot.monthIndex)).toEqual([2, 3, 4]);
});

test('a game taken over while the first tab still opens it stops there', async ({ page }) => {
  const first = await page.context().newPage();
  await wired(first);
  await prepare(first);
  await page.close({ runBeforeUnload: false });
  await first.goto('');
  await holdBack(first, 'loadGame');
  await first.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await expect.poll(() => waiting(first, 'loadGame')).toBe(1);
  const other = await second(first);
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  // It has nothing on screen yet to say where it stands.
  await expect(elsewhere(other)).toContainText('The other tab does not say where it stands');
  await take(other);
  await saved(other);
  await holdBack(first);
  await letThrough(first, 'first');
  await expect(over(first)).toBeVisible();
  await over(first).getByRole('button', { name: 'Close' }).click();
  await expect(first.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
  await playMonth(other);
  await saved(other);
});

test('a game taken over and played on while the first tab still opens it is not said to be saved there', async ({ page }) => {
  const first = await page.context().newPage();
  await wired(first);
  await prepare(first);
  await page.close({ runBeforeUnload: false });
  await first.goto('');
  await holdBack(first, 'loadGame');
  await first.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await expect.poll(() => waiting(first, 'loadGame')).toBe(1);
  const other = await second(first);
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await take(other);
  for (let i = 0; i < 3; i++) await playMonth(other);
  expect((await slots(other)).map((slot) => slot.monthIndex)).toEqual([1, 2, 3]);
  await holdBack(first);
  await letThrough(first, 'first');
  // Nothing else tells it: no focus, and no save in the other tab.
  await expect(over(first)).toContainText('this page alone has it');
  expect(await guarded(first)).toBe(true);
});

test('two tabs at one position leave each other’s save alone', async ({ page }) => {
  const without = () => { delete (Navigator.prototype as { locks?: unknown }).locks; };
  await page.addInitScript(without);
  await page.reload();
  await page.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await playMonth(page);
  const other = await second(page);
  await other.evaluate(without);
  // The same line at the same month, then the same month played on another line.
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank, August 2026/ }).click();
  await saved(other);
  for (const tab of [page, other]) await playMonth(tab);
  const was = await slots(page);
  for (const tab of [page, other]) await rail(tab, 'Settings').click();
  await other.getByRole('button', { name: 'Retry autosave' }).or(other.getByRole('button', { name: 'Return to the title screen' })).first().click();
  await other.getByRole('button', { name: 'Save and leave' }).click();
  await expect(other.getByRole('heading', { name: 'De Novo' })).toBeVisible();
  await other.getByRole('button', { name: /^Load Quarry Lane Bank, July 2026/ }).click();
  await playMonth(other);
  await page.waitForTimeout(2500);
  const now = await slots(page);
  // Written once more for the month on the other line, and never again.
  expect(Math.max(...now.map((slot) => slot.id))).toBe(Math.max(...was.map((slot) => slot.id)) + 1);
  await saved(page);
  await saved(other);
  await page.waitForTimeout(1500);
  expect((await slots(page)).map((slot) => slot.id)).toEqual(now.map((slot) => slot.id));
});

test('a save under way when another tab takes over is not written into its game', async ({ page }) => {
  await wired(page);
  await page.reload();
  await page.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await playMonth(page);
  const was = await slots(page);
  await holdBack(page, 'saveGame');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect.poll(() => waiting(page, 'saveGame')).toBe(1);
  const other = await second(page);
  await other.getByRole('button', { name: /^Continue Quarry Lane Bank, August 2026/ }).click();
  await expect(elsewhere(other)).toContainText('You are opening August 2026. The other tab stands at September 2026.');
  await take(other);
  await saved(other);
  await holdBack(page);
  await letThrough(page, 'first');
  await expect(over(page)).toContainText('this page alone has it');
  await page.waitForTimeout(1000);
  expect(await slots(other)).toEqual(was);
  // Its month is kept as a copy.
  await over(page).getByRole('button', { name: 'Keep a copy' }).click();
  await saved(page);
  expect((await slots(page)).at(-1)?.monthIndex).toBe(2);
});

test('a tab taken over says so in Settings, and a draft on a page goes with the copy', async ({ page }) => {
  await rail(page, 'Deposits').click();
  await page.getByRole('main').getByRole('radio', { name: 'Manual', exact: true }).click();
  const discard = page.getByRole('main').getByRole('button', { name: 'Discard changes' });
  await expect(discard).toBeEnabled();
  const other = await second(page);
  // Leaving the question gives the focus back to what asked it.
  const go = other.getByRole('button', { name: /^Continue Quarry Lane Bank/ });
  for (const close of ['Escape', 'Cancel'] as const) {
    await go.focus();
    await other.keyboard.press('Enter');
    await expect(elsewhere(other)).toBeVisible();
    if (close === 'Escape') await other.keyboard.press('Escape');
    else await elsewhere(other).getByRole('button', { name: 'Cancel' }).press('Enter');
    await expect(go).toBeFocused();
  }
  await go.click();
  await take(other);
  await saved(other);
  await over(page).getByRole('button', { name: 'Keep a copy' }).click();
  await saved(page);
  await expect(discard).toBeEnabled();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Changes on this screen are not in force' })).toBeVisible();
  await page.getByRole('button', { name: 'Go back to the changes' }).click();
  await discard.click();
  // The copy is taken over in its turn.
  const third = await second(page);
  await third.getByRole('button', { name: /^Continue Quarry Lane Bank/ }).click();
  await take(third);
  await saved(third);
  await over(page).getByRole('button', { name: 'Close' }).click();
  await rail(page, 'Settings').click();
  await expect(page.getByText('This game goes on in another tab. The position here is among these saves.')).toBeVisible();
  await page.getByRole('button', { name: 'Save game' }).click();
  await expect(page.getByText('This game goes on in another tab, so it is not saved here. Keep a copy first.')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('storage');
  await page.getByRole('button', { name: 'Return to the title screen' }).click();
  await expect(page.getByRole('dialog')).toContainText('The position here is among your saves.');
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'De Novo' })).toBeVisible();
});

test('a save that cannot be opened does not keep its game from other tabs', async ({ page }) => {
  await playMonth(page);
  const other = await second(page);
  await page.close({ runBeforeUnload: false });
  // The newer of the two is damaged.
  await other.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('de-novo');
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction('saves', 'readwrite'), store = tx.objectStore('saves'), last = store.openCursor(null, 'prev');
      last.onsuccess = () => {
        const cursor = last.result;
        if (cursor) cursor.update({ ...cursor.value, bytes: (cursor.value as { bytes: Uint8Array }).bytes.slice(0, 20_000) });
      };
      tx.oncomplete = () => resolve();
    });
    db.close();
  });
  await other.getByRole('button', { name: /^Load Quarry Lane Bank, August 2026/ }).click();
  await expect(other.getByRole('alert')).toContainText('This save is damaged');
  const third = await second(other);
  await third.getByRole('button', { name: /^Load Quarry Lane Bank, July 2026/ }).click();
  await saved(third);
  await expect(elsewhere(third)).toHaveCount(0);
});

test('a tab that has just been closed is not asked about: its game opens once the browser has let go of it', async ({ page }) => {
  const game = (await slots(page))[0]?.gameId ?? '';
  const other = await second(page);
  await page.close({ runBeforeUnload: false });
  // The lock of a tab that is gone, kept for as long as a busy machine was seen to keep one: nobody answers for it.
  // Had before the click that lets go of it, however long the closed tab's own lock takes to go.
  await other.evaluate((id) => new Promise<void>((has) => {
    void navigator.locks.request(`de-novo-game:${id}`, () => new Promise<void>((free) => {
      window.addEventListener('click', () => setTimeout(free, 300), { once: true });
      has();
    }));
  }), game);
  await other.getByRole('button', { name: /^Load Quarry Lane Bank/ }).click();
  await expect(elsewhere(other).or(other.getByRole('heading', { name: 'Home', exact: true }))).toBeVisible();
  await expect(elsewhere(other)).toHaveCount(0);
  await saved(other);
  // It has the game now: another tab is asked.
  const third = await second(other);
  await third.getByRole('button', { name: /^Load Quarry Lane Bank/ }).click();
  await expect(elsewhere(third)).toContainText('Both stand at July 2026.');
});
