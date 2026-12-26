// ------------------------------
// import.e2e.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { findPackagedApp } from './support/app-path.js';
import { launchApp, type LaunchedApp } from './support/launch-app.js';

const BANK_FILE = join(import.meta.dirname, '..', 'fixtures', 'csv', 'providers', 'eq-bank.csv');

/**
 * Make a budget with one account through the setup dialog, as a person would.
 * @param page - The app page.
 * @param provider - What to type as the account's bank.
 */
async function createBudget(page: Page, provider: string): Promise<void> {
  await page.getByTestId('topbar-menu').click();
  await page.getByTestId('topbar-menu-new').click();
  await page.getByTestId('dialog-setup-next').click();
  await page.getByTestId('setup-account-name').fill('Rainy day');
  await page.getByTestId('setup-account-provider').fill(provider);
  await page.getByTestId('setup-account-add').click();
  await page.getByTestId('dialog-setup-close').click();
  await expect(page.getByTestId('dialog-setup')).toHaveCount(0);
}

test.describe('packagedAppImport', () => {
  let folder = '';
  let userDataDirectory = '';
  let running: LaunchedApp | undefined;

  test.beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'folio-import-'));
    userDataDirectory = await mkdtemp(join(tmpdir(), 'folio-import-data-'));
  });

  test.afterEach(async () => {
    await running?.shutDown();
    running = undefined;
    await rm(folder, { recursive: true, force: true });
    await rm(userDataDirectory, { recursive: true, force: true });
  });

  test.describe('aBankFile', () => {
    test('isPreviewedThenImportedAndItsRowsAreDuplicatesTheSecondTime', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: {
          FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio'),
          FOLIO_AUTOMATION_OPEN_PATH: BANK_FILE,
        },
      });
      const { page } = running;
      await expect(page.getByTestId('topbar-import-csv')).toBeDisabled();
      await createBudget(page, 'EQ Bank');

      await page.getByTestId('topbar-import-csv').click();
      await expect(page.getByTestId('import-choose-file')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('import-provider')).toHaveText('EQ Bank');
      await expect(page.getByTestId('import-account')).toHaveText('Rainy day');
      await expect(page.getByTestId('import-row-2')).toContainText('-$59.14');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');

      await page.getByTestId('import-rows').focus();
      await page.keyboard.press('End');
      await expect(page.getByTestId('import-row-15')).toBeInViewport();

      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-added')).toHaveText(/^14 transactions/u);
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('dialog-import')).toHaveCount(0);
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Unsaved changes');

      await page.getByTestId('topbar-import-csv').click();
      await page.getByTestId('import-choose-file').click();
      await expect(page.getByTestId('dialog-import-next')).toBeDisabled();
      await page.getByTestId('import-keep-2').focus();
      await page.keyboard.press('Space');
      await expect(page.getByTestId('dialog-import-next')).toBeEnabled();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('dialog-import')).toHaveCount(0);
    });
  });
});
