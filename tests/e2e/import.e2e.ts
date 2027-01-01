// ------------------------------
// import.e2e.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { decodeFolio, TRANSFER_DECISION } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { nodeDigest } from '../support/build-folio-file.js';
import { findPackagedApp } from './support/app-path.js';
import { dragFilesOver, dropFiles, endDrag } from './support/drop-files.js';
import { launchApp, type LaunchedApp } from './support/launch-app.js';
import { matchPendingColumns } from './support/match-pending-columns.js';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures', 'csv');
const BANK_FILE = join(FIXTURES, 'providers', 'eq-bank.csv');
const CARD_FILE = join(FIXTURES, 'providers', 'td.csv');
// The first row is the other side of a payment in `BANK_FILE`.
const TRANSFER_CSV = `12,5,2026,PAYMENT RECEIVED,,489.31,989.31
12,6,2026,EXAMPLE STORE,12.00,,977.31`;
const UNKNOWN_FILE = join(FIXTURES, 'unmatched-layout.csv');
const PENDING_FILE = join(FIXTURES, 'pending-first.csv');
const POSTED_FILE = join(FIXTURES, 'pending-then-posted.csv');
const MALFORMED_FILE = join(FIXTURES, 'malformed-date.csv');
/** One day, for moving the clock between two imports. */
const DAY_MS = 86_400_000;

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

  /**
   * Import one side of a transfer, then stage the file of a second account that has the other.
   * @returns The app page, with the second file in the preview.
   */
  async function stageSecondAccount(): Promise<Page> {
    running = await launchApp(findPackagedApp(), {
      userDataDirectory,
      environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio') },
    });
    const { page } = running;
    await createBudget(page, 'EQ Bank');
    await page.getByTestId('nav-accounts').click();
    await page.getByTestId('accounts-add').click();
    await page.getByTestId('accounts-new-name').fill('Everyday');
    await page.getByTestId('accounts-new-provider').fill('TD Canada Trust');
    await page.getByTestId('accounts-new-add').click();
    await dropFiles(page, [BANK_FILE]);
    await expect(page.getByTestId('import-row-2')).not.toContainText('Likely transfer');
    await page.getByTestId('dialog-import-next').click();
    await page.getByTestId('dialog-import-next').click();

    const cardFile = join(folder, 'card.csv');
    await writeFile(cardFile, TRANSFER_CSV);
    await dropFiles(page, [cardFile]);
    await expect(page.getByTestId('import-account')).toHaveText('Everyday');
    return page;
  }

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
      await expect(page.getByTestId('topbar-import-csv')).toHaveCount(0);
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

  test.describe('theFileOfASecondAccount', () => {
    test('marksTheOtherSideOfATransferAsLikely', async () => {
      const page = await stageSecondAccount();
      await expect(page.getByTestId('import-row-1')).toContainText('Likely transfer');
      await expect(page.getByTestId('import-row-2')).not.toContainText('Likely transfer');
    });

    test('isPairedWithTheKeyboardAndSaved', async () => {
      const page = await stageSecondAccount();
      await page.getByTestId('dialog-import-next').click();
      await page.getByTestId('dialog-import-next').click();
      await page.getByTestId('nav-transactions').click();
      await page.getByTestId('transfers-confirm-1').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('transfers-list')).toContainText('Confirmed');
      await page.keyboard.press('Control+s');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');

      const saved = await readFile(join(folder, 'Household.folio'));
      const opened = await decodeFolio(saved, { digest: nodeDigest, registry: SHIPPED_REGISTRY });
      expect(opened.ok && opened.value.model.transfers.map(({ kind }) => kind)).toEqual([
        TRANSFER_DECISION.confirmed,
      ]);
      expect(running?.pageProblems()).toEqual([]);
    });
  });

  test.describe('aCopiedBankFormat', () => {
    test('readsTheNextFileForAnAccountThatNamesTheBuiltInOne', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: {
          FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio'),
          FOLIO_AUTOMATION_OPEN_PATH: BANK_FILE,
        },
      });
      const { page } = running;
      await createBudget(page, 'EQ Bank');
      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-profile-eq-bank').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('settings-profile-back')).toBeFocused();
      await page.getByTestId('settings-profile-copy').click();
      await expect(page.getByTestId('settings-profile-field-name')).toBeFocused();
      await page.getByTestId('settings-profile-field-name').fill('Savings export');
      await page.getByTestId('settings-profile-save').click();
      await expect(page.getByTestId('settings-profile-edit')).toBeVisible();

      await page.getByTestId('topbar-import-csv').click();
      await page.getByTestId('import-choose-file').click();
      await expect(page.getByTestId('import-provider')).toHaveText('Savings export');
      await expect(page.getByTestId('import-account')).toHaveText('Rainy day');
      await expect(page.getByTestId('dialog-import-next')).toBeEnabled();
    });
  });

  test.describe('aFileWithUnknownColumns', () => {
    test('isMatchedByKeyboardOnceThenKnown', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: {
          FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio'),
          FOLIO_AUTOMATION_OPEN_PATH: UNKNOWN_FILE,
        },
      });
      const { page } = running;
      const field = (name: string): Locator => page.getByTestId(`import-format-field-${name}`);
      const choose = async (name: string, option: string, key?: string): Promise<void> => {
        await field(name).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('option', { name: option, exact: true })).toBeVisible();
        await page.keyboard.press(key ?? option.charAt(0));
        await page.keyboard.press('Enter');
        await expect(field(name)).toHaveText(option);
      };
      await createBudget(page, 'My credit union');

      await page.getByTestId('topbar-import-csv').click();
      await page.getByTestId('import-choose-file').click();
      await expect(field('name')).toBeFocused();
      await page.keyboard.type('My credit union');
      await choose('date-column', 'Posting');
      await page.getByTestId('import-format-description-column-1').focus();
      await page.keyboard.press('Space');
      await choose('amount-column', 'Value');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');
      await choose('date-format', 'MM/DD/YYYY');
      await page.getByTestId('import-format-samples').scrollIntoViewIfNeeded();
      await page.getByTestId('dialog-import-next').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('import-format-unreadable')).toBeInViewport();
      await choose('date-format', 'YYYY-MM-DD', 'Home');
      await page.getByTestId('dialog-import-next').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('import-account')).toHaveText('Rainy day');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-added')).toHaveText(/^2 transactions/u);
      await page.getByTestId('dialog-import-next').click();

      await page.getByTestId('topbar-import-csv').click();
      await page.getByTestId('import-choose-file').click();
      await expect(page.getByTestId('import-provider')).toHaveText('My credit union');
      await expect(page.getByTestId('import-keep-2')).toBeVisible();
    });
  });

  test.describe('aFileWithPendingRowsThenThePostedOnes', () => {
    test('leavesEachPurchaseOnceAndSettlesTheOneThatNeverPostedByKeyboard', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio') },
      });
      const { page } = running;
      await createBudget(page, 'Invented signed bank');
      await dropFiles(page, [PENDING_FILE]);
      await matchPendingColumns(page);
      await expect(page.getByTestId('import-row-3')).toContainText('Pending');
      await expect(page.getByTestId('import-warning-pending')).toContainText('left out');
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-added')).toHaveText(/^5 transactions/u);
      await page.getByTestId('dialog-import-next').click();

      await page.clock.setFixedTime(Date.now() + 6 * DAY_MS);
      await dropFiles(page, [POSTED_FILE]);
      await expect(page.getByTestId('import-row-3')).toContainText('Replaces pending');
      await page.keyboard.press('Tab');
      await page.getByTestId('import-row-3').getByRole('note').focus();
      await expect(page.getByRole('tooltip')).toContainText('Corner Cafe');
      await expect(page.getByTestId('import-missing')).toContainText('Fuel Stop Hold');
      await expect(page.getByTestId('import-clear-0')).toBeChecked();
      await page.getByTestId('import-clear-0').focus();
      await page.keyboard.press('Space');
      await expect(page.getByTestId('import-clear-0')).not.toBeChecked();
      await expect(page.getByTestId('import-replace-5')).not.toBeChecked();
      await page.getByTestId('import-replace-5').focus();
      await page.keyboard.press('Space');
      await expect(page.getByTestId('import-row-5')).toContainText('Replaces pending');
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-added')).toContainText('3 pending transactions were');
      await page.getByTestId('dialog-import-next').click();

      await page.getByTestId('nav-accounts').click();
      await page.getByRole('button', { name: 'Open Rainy day', exact: true }).click();
      await expect(page.getByTestId('account-pending')).toContainText('Has not posted');
      await page.getByTestId('account-pending-remove-1').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('account-pending')).toHaveCount(0);
      await page.keyboard.press('Control+s');
      await expect(page.getByTestId('topbar-save-status')).toHaveText('Saved');

      const saved = await readFile(join(folder, 'Household.folio'));
      const opened = await decodeFolio(saved, { digest: nodeDigest, registry: SHIPPED_REGISTRY });
      expect(
        opened.ok &&
          opened.value.model.transactions.map(({ amount, pending }) => [amount, pending]),
      ).toEqual([
        [-4_510, false],
        [-450, false],
        [-450, false],
        [-4_800, false],
        [120_000, false],
      ]);
      expect(running.pageProblems()).toEqual([]);
    });
  });

  test.describe('theLastSetupStep', () => {
    test('opensTheSameDialogOverTheNewBudgetWhichTakesDroppedFilesInTurn', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio') },
      });
      const { page } = running;
      const isFocusInDialog = (): Promise<boolean | undefined> =>
        page.evaluate(() => window.__folio?.getState().dialog.focusInside);
      await page.getByTestId('topbar-menu').click();
      await page.getByTestId('topbar-menu-new').click();
      await page.getByTestId('dialog-setup-next').click();
      await page.getByTestId('setup-account-name').fill('Rainy day');
      await page.getByTestId('setup-account-add').click();
      await page.getByTestId('dialog-setup-next').click();
      await page.getByTestId('setup-template-simple').click();
      await page.getByTestId('dialog-setup-next').click();
      await page.getByTestId('setup-import-now').click();
      await expect(page.getByTestId('import-choose-file')).toBeFocused();

      await dropFiles(page, [MALFORMED_FILE, BANK_FILE, CARD_FILE]);
      await expect(page.getByTestId('import-file-problem')).toContainText('malformed-date.csv');
      expect(await isFocusInDialog()).toBe(true);
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-provider')).toHaveText('EQ Bank');
      await expect(page.getByTestId('import-waiting')).toHaveText('1 more file to check.');
      await page.getByTestId('import-account').click();
      await page.getByRole('option', { name: 'Rainy day' }).click();
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-added')).toBeVisible();
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-provider')).toHaveText('TD Canada Trust');
      expect(await isFocusInDialog()).toBe(true);
    });
  });

  test.describe('aFileDroppedWithNoDialogOpen', () => {
    test('isAnnouncedWhileDraggedThenOpensTheDialogWithFocusInIt', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Household.folio') },
      });
      const { page } = running;
      const overlay = page.getByTestId('import-drop-overlay');
      await dragFilesOver(page, [BANK_FILE]);
      await expect(overlay).toContainText('No budget is open');
      await endDrag(page);
      await expect(overlay).toHaveCount(0);

      await createBudget(page, 'EQ Bank');
      await dragFilesOver(page, [BANK_FILE]);
      await expect(overlay).toContainText('Drop CSV files to import them');
      await dropFiles(page, [BANK_FILE]);
      await expect(overlay).toHaveCount(0);
      await expect(page.getByTestId('import-account')).toHaveText('Rainy day');
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => window.__folio?.getState().dialog.focusInside)).toBe(true);
    });
  });
});
