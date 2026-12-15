/** The Risk screens, Bank > Capital, Industry's failures and supervision, and the post-mortem (23_roadmap.md Phase 6: "Risk screens complete"). */
import { readSaveHeader } from '@denovo/sim';
import { expect, test } from '@playwright/test';
import { closedBankSave, openSave, playMonth, prepare, rail, walkSection } from './support';
import { existingBank } from './opening';

const tab = (page: Parameters<typeof rail>[0], name: string) => page.getByRole('link', { name, exact: true }).click();
const applied = (page: Parameters<typeof rail>[0]) => expect(page.getByText('No changes to apply.')).toBeVisible();

test('runs compliance by policy, sets outreach, capital targets and the leverage framework, and files a conversion, each in the month’s changes', async ({ page }) => {
  test.setTimeout(120_000);
  await existingBank(page);
  await playMonth(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  await rail(page, 'Risk').click();
  await expect(page.getByRole('heading', { name: 'Where the bank stands with its regulators' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Grow its assets/ })).toContainText('Held to');

  // Compliance opens with a department head in the Balanced style: taken into a policy, with one program raised.
  await tab(page, 'Compliance programs');
  const who = page.getByRole('radiogroup', { name: 'Who decides compliance' });
  await expect(who.getByRole('radio', { name: 'Delegated' })).toBeChecked();
  await who.getByRole('radio', { name: 'Policy' }).click();
  const bsa = page.getByRole('textbox', { name: 'BSA/AML: level, percent of the standard' });
  await bsa.focus();
  await expect(guidance.getByRole('heading', { name: 'A compliance program’s level' })).toBeVisible();
  await bsa.fill('300');
  await expect(page.getByRole('status').filter({ hasText: 'BSA/AML: enter a level from 50% to 200%' })).toBeVisible();
  await bsa.fill('125');
  await page.getByRole('checkbox', { name: 'Raise third-party risk to what lending through partners calls for' }).uncheck();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('button', { name: 'Set compliance programs' }).click();
  await applied(page);
  await expect(bsa).toHaveValue('125');

  // Outreach under the Community Reinvestment Act, decided as compliance is.
  await tab(page, 'CRA');
  const outreach = page.getByRole('textbox', { name: 'Outreach, of what is expected' });
  await outreach.focus();
  await expect(guidance.getByRole('heading', { name: 'Outreach' })).toBeVisible();
  await outreach.fill('150');
  await page.getByRole('button', { name: 'Set outreach and community development' }).click();
  await applied(page);
  await expect(outreach).toHaveValue('150');

  // The bank's own target for leverage, and the leverage framework, on Bank > Capital.
  await rail(page, 'Bank').click();
  await tab(page, 'Capital');
  const leverage = page.getByRole('textbox', { name: 'Target for the tier 1 leverage ratio, percent' });
  await leverage.focus();
  await expect(guidance.getByRole('heading', { name: 'The bank’s own capital targets' })).toBeVisible();
  await leverage.fill('10');
  await page.getByRole('checkbox', { name: 'Elect the community bank leverage ratio framework' }).check();
  await page.getByRole('button', { name: 'Set capital' }).click();
  await applied(page);
  await expect(page.getByText(/^Elected: from the next month end the framework holds the bank/)).toBeVisible();

  // A conversion to a national charter, filed for the coming month.
  await rail(page, 'Risk').click();
  await tab(page, 'Applications');
  await page.getByRole('combobox', { name: 'Charter' }).click();
  await page.getByRole('option', { name: 'Convert to a national bank' }).click();
  await expect(guidance.getByRole('heading', { name: 'A conversion to another charter' })).toBeVisible();
  await page.getByRole('button', { name: 'File the applications' }).click();
  await applied(page);

  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  await expect(changes.getByRole('row', { name: /Capital target: leverage ratio/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /Community bank leverage ratio election/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /BSA\/AML program/ }).first()).toBeVisible();
  await expect(changes.getByRole('row', { name: /Outreach to low- and moderate-income/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /Applied for: a conversion to another charter/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await rail(page, 'Bank').click();
  await tab(page, 'Capital');
  await expect(page.getByText(/^Elected, and the bank meets its tests/)).toBeVisible();
  await rail(page, 'Risk').click();
  await tab(page, 'Applications');
  await expect(page.getByRole('row', { name: /^A conversion to another charter/ }).first()).toContainText('Pending');
  // Every limit the board set, beside where the bank stands.
  await tab(page, 'Limits and risk appetite');
  await expect(page.getByRole('row', { name: /^Tier 1 leverage ratio/ })).toContainText('At least 10.0%');
});

test('works every Risk tab and Bank > Capital by keyboard: each control can be reached, has a name, and is explained', async ({ page }) => {
  test.setTimeout(240_000);
  await existingBank(page);
  for (let i = 0; i < 3; i++) await playMonth(page);
  await walkSection(page, 'Risk', ['Regulatory status', 'Exams and findings', 'Limits and risk appetite', 'Concentrations', 'CRA', 'Compliance programs', 'Applications'], ['Regulatory status', 'Exams and findings', 'Limits and risk appetite', 'Concentrations']);
  await walkSection(page, 'Bank', ['Capital']);
});

test('shows the banks the FDIC has closed and the regulators’ public record, with the county markets', async ({ page }) => {
  test.setTimeout(120_000);
  await existingBank(page, { markets: true });
  await playMonth(page);
  await walkSection(page, 'Industry', ['Failures', 'Supervision'], ['Failures', 'Supervision']);
  await tab(page, 'Failures');
  await expect(page.getByRole('heading', { name: 'Banks closed by the FDIC' })).toBeVisible();
  await expect(page.getByText(/^Closed since the game began/)).toBeVisible();
  await tab(page, 'Supervision');
  await expect(page.getByRole('heading', { name: 'Problem banks and capital' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The Deposit Insurance Fund' })).toBeVisible();
});

test('opens a bank its regulator closed on its post-mortem', async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page);
  const file = await closedBankSave();
  await openSave(page, file);
  // The header points to the next turn. Month zero is July 2026.
  const date = new Date(Date.UTC(2026, 6 + readSaveHeader(file).monthIndex - 1, 1));
  const closed = date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const dialog = page.getByRole('dialog', { name: 'Doomed Bank has been closed' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('It closed in ' + closed);
  await page.getByRole('button', { name: 'Read the post-mortem' }).click();
  await expect(page.getByRole('heading', { name: 'Post-mortem' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What went wrong' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Closed by its regulator/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Opened/ }).first()).toContainText('Doomed Bank opened, chartered as a state nonmember bank');
  await expect.soft(page.getByRole('banner')).toContainText(closed);
  await rail(page, 'Settings').click();
  await expect.soft(page.getByRole('cell', { name: /^Closed,/ })).toHaveText('Closed, ' + closed);
  await expect(page.getByRole('button', { name: /^Load Doomed Bank/ })).toHaveAccessibleName(new RegExp(closed));
  await expect(page.getByLabel('Name for the save')).toHaveAttribute('placeholder', closed);
  const compatible = page.getByText('Compatible', { exact: true });
  await expect(compatible).toBeVisible();
  expect(await compatible.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length;
  })).toBe(1);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  expect((await download).suggestedFilename()).toBe('Doomed-Bank-' + date.toISOString().slice(0, 7) + '.denovo');

  await page.goto('');
  await page.addStyleTag({ content: 'html { font-size: 200% }' });
  const bank = page.getByRole('rowheader', { name: 'Doomed Bank' });
  await expect(bank).toBeVisible();
  // A short, two-word name should still fit on at most two lines.
  expect.soft(await bank.evaluate(el => {
    const text = el.querySelector('span')?.lastChild;
    if (text?.textContent !== 'Doomed Bank') throw Error('Missing bank name');
    const range = document.createRange();
    range.selectNodeContents(text);
    return range.getClientRects().length;
  })).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: /^Load Doomed Bank/ }).focus();
  for (const action of ['Load', 'Export', 'Delete']) {
    if (action !== 'Load') await page.keyboard.press('Tab');
    const button = page.getByRole('button', { name: new RegExp('^' + action + ' .*Doomed Bank') });
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport({ ratio: 1 });
  }
});
