// ------------------------------
// saving.e2e.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { findPackagedApp } from './support/app-path.js';
import { launchApp, type LaunchedApp } from './support/launch-app.js';

/**
 * Make a budget with one account through the setup dialog, then give the account a balance, so
 * the budget has a change the file does not.
 * @param page - The app page.
 */
async function makeEditedBudget(page: Page): Promise<void> {
  await page.getByTestId('topbar-menu').click();
  await page.getByTestId('topbar-menu-new').click();
  await page.getByTestId('dialog-setup-next').click();
  await page.getByTestId('setup-account-name').fill('Everyday');
  await page.getByTestId('setup-account-add').click();
  await page.getByTestId('dialog-setup-close').click();
  await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');
  await page.getByTestId('nav-accounts').click();
  await page.getByRole('button', { name: 'Open Everyday', exact: true }).click();
  await page.getByTestId('account-balance-input').fill('120.50');
  await page.getByTestId('account-balance-save').click();
  await expect(page.getByTestId('topbar-save-status')).toHaveText('Unsaved changes');
}

test.describe('packagedAppSaving', () => {
  let folder = '';
  let userDataDirectory = '';
  let budget = '';
  let running: LaunchedApp | undefined;

  test.beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'folio-saving-'));
    userDataDirectory = await mkdtemp(join(tmpdir(), 'folio-saving-data-'));
    budget = join(folder, 'Household.folio');
    running = await launchApp(findPackagedApp(), {
      userDataDirectory,
      environment: { FOLIO_AUTOMATION_DIALOG_PATH: budget },
    });
  });

  test.afterEach(async () => {
    await running?.shutDown();
    running = undefined;
    await rm(folder, { recursive: true, force: true });
    await rm(userDataDirectory, { recursive: true, force: true });
  });

  test.describe('ctrlS', () => {
    test('savesInTheWorkerAndTheIndicatorSaysSaved', async () => {
      const page = running?.page;
      if (page === undefined) {
        throw new Error('The app did not start');
      }
      await makeEditedBudget(page);
      const before = await readFile(budget);
      await page.keyboard.press('Control+s');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');
      expect((await readFile(budget)).equals(before)).toBe(false);
      expect(
        page
          .workers()
          .map((worker) => worker.url())
          .join(' '),
      ).toContain('save-worker');
      expect(running?.pageProblems()).toEqual([]);
    });
  });

  test.describe('closingWithUnsavedChanges', () => {
    test('asksAndDiscardQuitsWithoutWritingOrLeavingALock', async () => {
      const page = running?.page;
      if (page === undefined) {
        throw new Error('The app did not start');
      }
      await makeEditedBudget(page);
      const before = await readFile(budget);
      await page.evaluate(() => window.folioAutomation?.closeWindow());
      await page.getByTestId('dialog-close-prompt-alternative').click();
      expect(await running?.exited).toBe(0);
      expect((await readFile(budget)).equals(before)).toBe(true);
      expect(existsSync(`${budget}.lock`)).toBe(false);
    });

    test('cancelKeepsTheAppOpen', async () => {
      const page = running?.page;
      if (page === undefined) {
        throw new Error('The app did not start');
      }
      await makeEditedBudget(page);
      await page.evaluate(() => window.folioAutomation?.closeWindow());
      await page.getByTestId('dialog-close-prompt-cancel').click();
      await expect(page.getByTestId('dialog-close-prompt')).toHaveCount(0);
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Unsaved changes');
    });
  });
});
