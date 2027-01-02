// ------------------------------
// screens.e2e.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { bankFileOf, TRANSFER_ACCOUNT } from '../support/transfer-budget.js';
import { findPackagedApp } from './support/app-path.js';
import { dragFilesOver, dropFiles, endDrag } from './support/drop-files.js';
import { launchApp, type LaunchedApp } from './support/launch-app.js';
import { matchPendingColumns } from './support/match-pending-columns.js';
import { makeEmptyBudget } from '../support/make-budget.js';
import { PAGES } from './support/pages.js';

/** Where the PNGs go; `test-results/` is ignored by git. */
const SCREENS_DIRECTORY = join(import.meta.dirname, '..', '..', 'test-results', 'screens');

const CSV_FIXTURES = join(import.meta.dirname, '..', 'fixtures', 'csv');
/** One day, for moving the clock between two imports. */
const DAY_MS = 86_400_000;

/** An EQ Bank file that starts late and trips the repeated-charge and new-merchant checks. */
const SUSPICIOUS_CSV = `Transfer date,Description,Amount,Balance
2027-01-12,Example Furniture Barn,-$1849.00,$1500.00
2027-01-09,Example Streaming,-$19.99,$3349.00
2027-01-08,Example Streaming,-$19.99,$3368.99
2027-01-07,Example Streaming,-$19.99,$3388.98
`;

// The first row is the other side of a payment in the EQ Bank fixture.
const TRANSFER_CSV = `12,5,2026,PAYMENT RECEIVED,,489.31,989.31
12,6,2026,EXAMPLE STORE,12.00,,977.31`;

const THEMES = ['light', 'dark'] as const;

/**
 * Resolve once no animation or transition is running, so a shot never catches a menu fading in or
 * colours changing over to the new theme.
 * @param page - The app page.
 */
async function animationsFinished(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
}

/**
 * Capture the current state in light and then dark, checking the root's `data-theme` before each
 * shot, as `project-standards.md` asks, and leave the page in light.
 * @param page - The app page.
 * @param name - The file name stem.
 * @param hover - What the pointer rests on; by default it is parked in the corner.
 */
async function captureBothThemes(page: Page, name: string, hover?: Locator): Promise<void> {
  await page.mouse.move(0, 0);
  await hover?.hover();
  await captureAsItIs(page, name);
}

/**
 * Capture both themes without moving the mouse, which would end a drag.
 * @param page - The app page.
 * @param name - The file name stem.
 */
async function captureAsItIs(page: Page, name: string): Promise<void> {
  for (const theme of THEMES) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.evaluate(() => window.__folio?.settled());
    await animationsFinished(page);
    const path = join(SCREENS_DIRECTORY, `${name}-${theme}.png`);
    await page.screenshot({ path });
    process.stdout.write(`captured ${path}\n`);
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
}

/**
 * Open the setup dialog from the in-page menu, as a person would.
 * @param page - The app page.
 */
async function openSetup(page: Page): Promise<void> {
  await page.getByTestId('topbar-menu').click();
  await page.getByTestId('topbar-menu-new').click();
  await expect(page.getByTestId('dialog-setup')).toBeVisible();
}

/**
 * Add an account on the setup dialog's accounts screen.
 * @param page - The app page.
 * @param name - The account name.
 * @param type - The visible label of the account type.
 */
async function addAccount(page: Page, name: string, type: string): Promise<void> {
  await page.getByTestId('setup-account-name').fill(name);
  await page.getByTestId('setup-account-type').click();
  await page.getByRole('option', { name: type, exact: true }).click();
  await page.getByTestId('setup-account-add').click();
}

/**
 * Make a budget through the setup dialog with the given accounts and the simple categories, and
 * wait until it is open.
 * @param page - The app page.
 * @param accounts - Each account's name and the visible label of its type.
 */
async function createBudget(
  page: Page,
  accounts: readonly (readonly [name: string, type: string])[],
): Promise<void> {
  await openSetup(page);
  await page.getByTestId('dialog-setup-next').click();
  for (const [name, type] of accounts) {
    await addAccount(page, name, type);
  }
  await page.getByTestId('dialog-setup-next').click();
  await page.getByTestId('setup-template-simple').click();
  await page.getByTestId('dialog-setup-next').click();
  await page.getByTestId('dialog-setup-next').click();
  await expect(page.getByTestId('dialog-setup')).toHaveCount(0);
}

/**
 * Open an account from the Accounts list by its row button.
 * @param page - The app page.
 * @param name - The account name.
 */
async function openAccount(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
  await expect(page.getByTestId('account-back')).toBeVisible();
}

/**
 * Delete the open account through Manage account and the confirmation, back to the list.
 * @param page - The app page.
 */
async function deleteOpenAccount(page: Page): Promise<void> {
  await page.getByTestId('account-manage-toggle').click();
  await page.getByTestId('account-action-delete').click();
  await page.getByTestId('dialog-delete-account').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('account-back')).toHaveCount(0);
}

test.describe('screens', () => {
  let folder = '';
  let userDataDirectory = '';
  let running: LaunchedApp | undefined;

  test.beforeAll(async () => {
    await mkdir(SCREENS_DIRECTORY, { recursive: true });
  });

  test.beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'folio-screens-'));
    userDataDirectory = await mkdtemp(join(tmpdir(), 'folio-screens-data-'));
  });

  test.afterEach(async () => {
    await running?.shutDown();
    running = undefined;
    await rm(folder, { recursive: true, force: true });
    await rm(userDataDirectory, { recursive: true, force: true });
  });

  test.describe('shell', () => {
    test('capturesEveryPageTheTopBarAndTheResetDialog', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Plan.folio') },
      });
      const { page } = running;
      await captureBothThemes(page, 'no-budget');
      await makeEmptyBudget(page);

      for (const [id, title] of PAGES) {
        await page.getByTestId(`nav-${id}`).click();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        await captureBothThemes(page, `page-${id}`);
      }

      await page.getByTestId('settings-reset').click();
      await expect(page.getByRole('dialog', { name: 'Reset settings?' })).toBeVisible();
      await captureBothThemes(page, 'dialog-reset-settings');
      await page.keyboard.press('Escape');

      await page.getByTestId('nav-overview').click();
      await page.getByTestId('topbar-menu').click();
      await expect(page.getByRole('menu')).toBeVisible();
      await captureBothThemes(page, 'topbar-menu-open');
      await page.keyboard.press('Escape');

      await page.getByTestId('topbar-month').click();
      await expect(page.getByRole('listbox')).toBeVisible();
      await captureBothThemes(page, 'topbar-month-open');
      await page.getByRole('option').nth(3).click();
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await page.getByTestId('topbar-month').click();
      await expect(page.getByRole('listbox')).toBeVisible();
      await captureBothThemes(page, 'topbar-month-past-open');
      await page.keyboard.press('Escape');
    });
  });

  test.describe('setupDialog', () => {
    test('capturesEachStepAndItsErrors', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        // A folder that does not exist, so Finish fails and the dialog shows its error.
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'missing', 'Sample.folio') },
      });
      const { page } = running;
      await openSetup(page);
      await captureBothThemes(page, 'setup-1-basics');

      await page.getByTestId('setup-name').fill('');
      await captureBothThemes(page, 'setup-1-basics-name-empty');
      await page.getByTestId('setup-name').fill('Sample household');
      await page.getByTestId('dialog-setup-next').click();
      await captureBothThemes(page, 'setup-2-accounts-empty');

      await page.getByTestId('setup-account-add').click();
      await captureBothThemes(page, 'setup-2-accounts-name-error');

      await page.getByTestId('setup-account-name').fill('Everyday chequing');
      await page.getByTestId('setup-account-balance').fill('twelve');
      await page.getByTestId('setup-account-add').click();
      await captureBothThemes(page, 'setup-2-accounts-balance-error');
      await page.getByTestId('setup-account-balance').fill('');

      await page.getByTestId('setup-account-type').click();
      await page.getByRole('option', { name: 'Other', exact: true }).click();
      await captureBothThemes(page, 'setup-2-accounts-type-other');

      await page.getByTestId('setup-account-type').click();
      await page.getByRole('option', { name: 'Chequing', exact: true }).click();
      await page.getByTestId('setup-account-provider').fill('Sample bank');
      await page.getByTestId('setup-account-balance').fill('1250.50');
      await page.getByTestId('setup-account-add').click();
      await addAccount(page, 'Sample credit card', 'Credit card');
      await captureBothThemes(page, 'setup-2-accounts-added');

      await page.getByRole('button', { name: 'Edit Everyday chequing', exact: true }).click();
      await captureBothThemes(page, 'setup-2-accounts-editing');
      await page.getByTestId('setup-account-name').fill('');
      await page.getByTestId('setup-account-save').click();
      await captureBothThemes(page, 'setup-2-accounts-edit-error');
      await page.getByTestId('setup-account-name').fill('Everyday chequing');
      await page.getByTestId('setup-account-balance').fill('1300');
      await page.getByTestId('setup-account-save').click();
      await captureBothThemes(page, 'setup-2-accounts-edited');

      await page.getByTestId('dialog-setup-next').click();
      await captureBothThemes(page, 'setup-3-categories-no-template');
      await page.getByTestId('setup-template-simple').click();
      await captureBothThemes(page, 'setup-3-categories-simple');
      await page.getByTestId('setup-template-detailed').click();
      await captureBothThemes(page, 'setup-3-categories-detailed');
      await page
        .getByTestId('setup-categories')
        .getByRole('listitem')
        .last()
        .scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'setup-3-categories-detailed-end');
      await page.getByTestId('setup-new-category-add').click();
      await captureBothThemes(page, 'setup-3-categories-add-error');

      await page.getByTestId('dialog-setup-next').click();
      await captureBothThemes(page, 'setup-4-import');

      await page.getByTestId('dialog-setup-next').click();
      await expect(page.getByTestId('setup-error')).toBeVisible();
      await captureBothThemes(page, 'setup-4-import-save-error');
    });

    test('capturesTheShellWithTheNewBudgetOpen', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await openSetup(page);
      await page.getByTestId('dialog-setup-next').click();
      await addAccount(page, 'Everyday chequing', 'Chequing');
      await page.getByTestId('dialog-setup-next').click();
      await page.getByTestId('setup-template-simple').click();
      await page.getByTestId('dialog-setup-next').click();
      await page.getByTestId('dialog-setup-next').click();
      await expect(page.getByTestId('dialog-setup')).toHaveCount(0);
      await expect(page.getByTestId('topbar-file-name')).toHaveText('Sample household.folio');
      await captureBothThemes(page, 'shell-budget-open');
    });
  });

  test.describe('accountsPage', () => {
    test('capturesTheListTheDetailViewAndItsDialogs', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await createBudget(page, [
        ['Everyday chequing', 'Chequing'],
        ['Rainy day savings', 'Savings'],
        ['Sample credit card', 'Credit card'],
        ['Old chequing', 'Chequing'],
      ]);
      await page.getByTestId('nav-accounts').click();
      await expect(page.getByTestId('accounts-list')).toBeVisible();
      await captureBothThemes(page, 'accounts-list');

      await captureBothThemes(
        page,
        'accounts-list-row-hover',
        page.getByRole('button', { name: 'Open Rainy day savings', exact: true }),
      );

      await page.getByTestId('accounts-add').click();
      await expect(page.getByTestId('accounts-new-name')).toBeFocused();
      await captureBothThemes(page, 'accounts-add-form');
      await page.getByTestId('accounts-new-cancel').click();
      await expect(page.getByTestId('accounts-new-name')).toHaveCount(0);

      await openAccount(page, 'Everyday chequing');
      await captureBothThemes(page, 'accounts-detail-no-balance');

      await page.getByTestId('account-balance-save').click();
      await captureBothThemes(page, 'accounts-detail-balance-empty-error');
      await page.getByTestId('account-balance-input').fill('twelve');
      await page.getByTestId('account-balance-save').click();
      await captureBothThemes(page, 'accounts-detail-balance-invalid-error');
      await page.getByTestId('account-balance-input').fill('320.15');
      await page.getByTestId('account-balance-save').click();
      await expect(page.getByTestId('account-balance-input')).toHaveCount(0);
      await captureBothThemes(page, 'accounts-detail-starting-balance');

      await page.getByTestId('account-balance-change').click();
      await expect(page.getByTestId('account-balance-input')).toHaveValue('320.15');
      await captureBothThemes(page, 'accounts-detail-balance-change');
      await page.getByTestId('account-balance-input').fill('twelve');
      await page.getByTestId('account-balance-save').click();
      await captureBothThemes(page, 'accounts-detail-balance-change-error');
      await page.getByTestId('account-balance-input').fill('410.25');
      await page.getByTestId('account-balance-save').click();
      await expect(page.getByTestId('account-balance')).toContainText('$410.25');
      await captureBothThemes(page, 'accounts-detail-balance-changed');

      await page.getByTestId('account-analysis-settings-toggle').click();
      await page.getByTestId('account-manage-toggle').click();
      await expect(page.getByTestId('account-action-delete')).toBeVisible();
      await captureBothThemes(page, 'accounts-detail-sections-open');

      await page.getByTestId('account-action-delete').click();
      await expect(page.getByTestId('dialog-delete-account')).toBeVisible();
      await captureBothThemes(page, 'accounts-dialog-delete');
      await page
        .getByTestId('dialog-delete-account')
        .getByRole('button', { name: 'Cancel' })
        .click();
      await page.getByTestId('account-back').click();

      await openAccount(page, 'Sample credit card');
      await page.getByTestId('account-balance-input').fill('540.00');
      await page.getByTestId('account-balance-save').click();
      await expect(page.getByTestId('account-balance-input')).toHaveCount(0);
      await captureBothThemes(page, 'accounts-detail-credit-card');
      await page.getByTestId('account-back').click();

      await openAccount(page, 'Old chequing');
      await page.getByTestId('account-manage-toggle').click();
      await page.getByTestId('account-action-archive').click();
      await expect(page.getByTestId('account-action-unarchive')).toBeVisible();
      await captureBothThemes(page, 'accounts-detail-archived');

      await page.getByTestId('account-back').click();
      await expect(page.getByTestId('accounts-archived-list')).toBeVisible();
      await captureBothThemes(page, 'accounts-list-archived-open');
      await page.getByTestId('accounts-archived-toggle').click();
      await expect(page.getByTestId('accounts-archived-list')).toBeHidden();
      await captureBothThemes(page, 'accounts-list-archived-collapsed');

      for (const name of ['Everyday chequing', 'Rainy day savings', 'Sample credit card']) {
        await openAccount(page, name);
        await deleteOpenAccount(page);
      }
      await captureBothThemes(page, 'accounts-list-only-archived');

      await page.getByTestId('accounts-archived-toggle').click();
      await openAccount(page, 'Old chequing');
      await page.getByTestId('account-action-unarchive').click();
      await deleteOpenAccount(page);
      await expect(page.getByTestId('accounts-add')).toBeVisible();
      await captureBothThemes(page, 'accounts-list-empty');

      await page.getByTestId('accounts-add').click();
      await page.getByTestId('accounts-new-add').click();
      await captureBothThemes(page, 'accounts-add-name-error');
      await page.getByTestId('accounts-new-name').fill('New chequing');
      await page.getByTestId('accounts-new-provider').fill('Sample bank');
      await page.getByTestId('accounts-new-balance').fill('75');
      await page.getByTestId('accounts-new-add').click();
      await expect(page.getByTestId('accounts-list')).toBeVisible();
      await captureBothThemes(page, 'accounts-list-after-add');
    });
  });

  test.describe('accountsPageWithHouseholdOff', () => {
    test('capturesTheListTheFormAndTheDetail', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await openSetup(page);
      await page.getByTestId('setup-module-household').click();
      await page.getByTestId('dialog-setup-next').click();
      await addAccount(page, 'Everyday', 'Chequing');
      await page.getByTestId('dialog-setup-next').click();
      await expect(page.getByTestId('dialog-setup')).toHaveCount(0);
      await page.getByTestId('nav-accounts').click();
      await captureBothThemes(page, 'household-off-accounts-list');
      await page.getByTestId('accounts-add').click();
      await captureBothThemes(page, 'household-off-accounts-add-form');
      await page.getByTestId('accounts-new-cancel').click();
      await openAccount(page, 'Everyday');
      await captureBothThemes(page, 'household-off-accounts-detail');
    });
  });

  test.describe('importDialog', () => {
    test('capturesEachStepItsWarningsAndErrors', async () => {
      const bankFile = join(folder, 'bank.csv');
      const useFile = (fixture: string): Promise<void> =>
        copyFile(join(CSV_FIXTURES, fixture), bankFile);
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: {
          FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio'),
          FOLIO_AUTOMATION_OPEN_PATH: bankFile,
        },
      });
      const { page } = running;
      await dragFilesOver(page, [bankFile]);
      await captureAsItIs(page, 'import-0-drag-no-budget');
      await expect(page.getByTestId('import-drop-overlay')).toBeVisible();
      await endDrag(page);
      await createBudget(page, [
        ['Everyday chequing', 'Chequing'],
        ['Rainy day savings', 'Savings'],
      ]);
      const chooseFile = async (): Promise<void> => {
        await page.getByTestId('import-choose-file').click();
        await expect(page.getByTestId('import-provider')).toBeVisible();
      };
      const chooseAccount = async (name: string): Promise<void> => {
        await page.getByTestId('import-account').click();
        await page.getByRole('option', { name, exact: true }).click();
      };

      const captureDrag = async (name: string): Promise<void> => {
        await dragFilesOver(page, [bankFile]);
        await captureAsItIs(page, name);
        await expect(page.getByTestId('import-drop-overlay')).toBeVisible();
        await endDrag(page);
        await expect(page.getByTestId('import-drop-overlay')).toHaveCount(0);
      };
      await useFile(join('providers', 'eq-bank.csv'));
      await captureDrag('import-0-drag');
      await page.getByTestId('topbar-import-csv').click();
      await captureBothThemes(page, 'import-1-choose');
      await captureDrag('import-1-drag-over-dialog');
      await useFile('malformed-date.csv');
      await page.getByTestId('import-choose-file').click();
      await expect(page.getByTestId('import-file-problem')).toBeVisible();
      await captureBothThemes(page, 'import-1-file-error');

      await useFile('unmatched-layout.csv');
      await page.getByTestId('import-choose-file').click();
      await expect(page.getByTestId('import-format-samples')).toBeVisible();
      await captureBothThemes(page, 'import-2-match-columns');
      await page.getByTestId('dialog-import-next').click();
      await page.getByTestId('import-format-field-amount-column').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'import-2-match-columns-errors');
      await page.getByTestId('import-format-field-name').fill('My credit union');
      for (const [field, column] of [
        ['date-column', 'Posting'],
        ['amount-column', 'Value'],
      ] as const) {
        await page.getByTestId(`import-format-field-${field}`).click();
        await page.getByRole('option', { name: column, exact: true }).click();
      }
      await page.getByTestId('import-format-description-column-1').click();
      await page.getByTestId('import-format-field-date-format').click();
      await page.getByRole('option').nth(1).click();
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-format-unreadable')).toBeInViewport();
      await captureBothThemes(page, 'import-2-match-columns-unreadable');
      await page.getByTestId('import-format-field-date-format').click();
      await page.getByRole('option').first().click();
      await page.getByTestId('dialog-import-next').click();
      await expect(page.getByTestId('import-provider')).toBeVisible();
      await chooseAccount('Rainy day savings');
      await captureBothThemes(page, 'import-3-new-format');
      await page.getByTestId('dialog-import-back').click();
      await page.getByTestId('dialog-import-back').click();

      await useFile(join('providers', 'eq-bank.csv'));
      await chooseFile();
      await captureBothThemes(page, 'import-2-no-account');
      await chooseAccount('Rainy day savings');
      await captureBothThemes(page, 'import-2-preview');
      await page.getByTestId('dialog-import-next').click();
      await captureBothThemes(page, 'import-3-done');
      await page.getByTestId('dialog-import-next').click();

      await page.getByTestId('topbar-import-csv').click();
      await chooseFile();
      await page.getByTestId('import-keep-2').click();
      await captureBothThemes(page, 'import-2-duplicates-one-kept');
      await page.getByTestId('dialog-import-back').click();

      await writeFile(bankFile, SUSPICIOUS_CSV);
      await chooseFile();
      await page.getByTestId('import-row-2').getByRole('note').focus();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await captureBothThemes(page, 'import-2-gap-and-suspicious');
      await page.getByTestId('dialog-import-back').click();

      await useFile(join('providers', 'td.csv'));
      await chooseFile();
      await chooseAccount('Rainy day savings');
      await captureBothThemes(page, 'import-2-provider-mismatch');
      await page.getByTestId('dialog-import-back').click();
      await writeFile(bankFile, TRANSFER_CSV);
      await chooseFile();
      await chooseAccount('Everyday chequing');
      await captureBothThemes(page, 'import-2-likely-transfer');
      await page.keyboard.press('Escape');

      await page.getByTestId('nav-accounts').click();
      await openAccount(page, 'Rainy day savings');
      await captureBothThemes(page, 'accounts-detail-after-import');

      await dropFiles(page, [
        join(CSV_FIXTURES, 'providers', 'eq-bank.csv'),
        join(CSV_FIXTURES, 'providers', 'td.csv'),
      ]);
      await page.getByTestId('import-keep-2').click();
      await captureBothThemes(page, 'import-2-another-file-waiting');
      await page.getByTestId('dialog-import-next').click();
      await captureBothThemes(page, 'import-3-next-file');
    });
  });

  test.describe('pendingTransactions', () => {
    test('capturesTheMarksTheChoicesTheListAndTheSettings', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await createBudget(page, [['Everyday chequing', 'Chequing']]);
      await dropFiles(page, [join(CSV_FIXTURES, 'pending-first.csv')]);
      await matchPendingColumns(page);
      await page.getByTestId('import-account').click();
      await page.getByRole('option', { name: 'Everyday chequing', exact: true }).click();
      await page.getByTestId('import-rows').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'pending-1-first-file');
      await page.getByTestId('dialog-import-next').click();
      await page.getByTestId('dialog-import-next').click();

      await page.clock.setFixedTime(Date.now() + 6 * DAY_MS);
      await dropFiles(page, [join(CSV_FIXTURES, 'pending-then-posted.csv')]);
      await expect(page.getByTestId('import-replace-5')).toBeVisible();
      await captureBothThemes(page, 'pending-2-posted-file');
      await page.getByTestId('import-row-3').getByRole('note').focus();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await captureBothThemes(page, 'pending-2-mark-details');
      await page.getByTestId('import-clear-0').click();
      await captureBothThemes(page, 'pending-2-missing-kept');
      await page.getByTestId('import-replace-5').click();
      await page.getByTestId('import-replace-5').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'pending-2-possible-chosen');
      await page.getByTestId('dialog-import-next').click();
      await captureBothThemes(page, 'pending-3-done');
      await page.getByTestId('dialog-import-next').click();

      await page.getByTestId('nav-accounts').click();
      await openAccount(page, 'Everyday chequing');
      await page.getByTestId('account-pending').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'pending-4-account-list');
      await page.getByTestId('account-pending-keep-1').click();
      await expect(page.getByTestId('account-pending')).toHaveCount(0);
      await captureBothThemes(page, 'pending-4-account-settled');

      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-pending-wait').fill('91');
      await page.getByTestId('settings-pending-save').click();
      await page.getByTestId('settings-pending-reset').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'pending-5-settings-error');
      await page.getByTestId('settings-pending-wait').fill('14');
      await page.getByTestId('settings-pending-save').click();
      await expect(page.getByTestId('settings-pending-saved')).toContainText('Saved');
      await page.getByTestId('settings-pending-saved').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'pending-5-settings-saved');
      await page.getByTestId('settings-pending-clearing').click();
      await captureBothThemes(page, 'pending-5-settings-clearing-off');
    });
  });

  test.describe('transfers', () => {
    test('capturesTheListTheChoicesAndTheWindow', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await page.getByTestId('nav-transactions').click();
      await captureBothThemes(page, 'transfers-no-budget');
      const accounts = Object.values(TRANSFER_ACCOUNT);
      await createBudget(
        page,
        accounts.map(({ name }) => [name, 'Savings'] as const),
      );
      await captureBothThemes(page, 'transfers-none-yet');
      for (const { id, name } of accounts) {
        const bankFile = join(folder, 'bank.csv');
        await writeFile(bankFile, bankFileOf(id));
        await dropFiles(page, [bankFile]);
        await page.getByTestId('import-account').click();
        await page.getByRole('option', { name, exact: true }).click();
        await page.getByTestId('dialog-import-next').click();
        await page.getByTestId('dialog-import-next').click();
      }
      await expect(page.getByTestId('transfers-list')).toBeVisible();
      await page.getByTestId('topbar-month').click();
      await page.getByRole('option', { name: 'November 2026' }).click();
      await captureBothThemes(page, 'transfers-suggested');

      await page.getByTestId('transfers-open-5').click();
      await captureBothThemes(page, 'transfers-mark-out');
      await page.getByTestId('transfers-counts-as-spending').click();
      await page.getByTestId('transfers-mark').click();
      await page.getByTestId('transfers-confirm-1').click();
      await captureBothThemes(page, 'transfers-decided');
      await page.getByTestId('transfers-open-1').click();
      await captureBothThemes(page, 'transfers-pair-by-hand');

      await page.getByTestId('nav-settings').click();
      await page.getByTestId('settings-transfer-window').fill('90');
      await page.getByTestId('settings-transfer-window-save').click();
      await page.getByTestId('settings-transfer-window').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'settings-transfer-window-error');
      await page.getByTestId('settings-transfer-window').fill('1');
      await page.getByTestId('settings-transfer-window-save').click();
      await captureBothThemes(page, 'settings-transfer-window-saved');
    });
  });

  test.describe('budgetSettings', () => {
    test('capturesTheFormatsTheEditorAndTheLimits', async () => {
      running = await launchApp(findPackagedApp(), {
        userDataDirectory,
        environment: { FOLIO_AUTOMATION_DIALOG_PATH: join(folder, 'Sample household.folio') },
      });
      const { page } = running;
      await createBudget(page, [['Everyday chequing', 'Chequing']]);
      await page.getByTestId('nav-accounts').click();
      await page.getByTestId('accounts-add').click();
      await page.getByTestId('accounts-new-name').fill('Rainy day savings');
      await page.getByTestId('accounts-new-provider').fill('EQ Bank');
      await page.getByTestId('accounts-new-add').click();
      await page.getByTestId('nav-settings').click();
      await captureBothThemes(page, 'settings-budget-open');

      await page.getByTestId('settings-profile-eq-bank').click();
      await captureBothThemes(page, 'settings-format-built-in');
      await page.getByTestId('settings-profile-copy').click();
      await captureBothThemes(page, 'settings-format-edit');
      await page.getByTestId('settings-profile-takes-accounts').scrollIntoViewIfNeeded();
      await captureBothThemes(page, 'settings-format-edit-end');
      await page.getByTestId('settings-profile-field-column-names').fill('Posted,Details');
      await page.getByTestId('settings-profile-field-name').fill('');
      await page.getByTestId('settings-profile-save').click();
      await captureBothThemes(page, 'settings-format-errors');
      await page.getByTestId('settings-profile-cancel').click();
      await page.getByTestId('settings-profile-copy').click();
      await page.getByTestId('settings-profile-save').click();
      await captureBothThemes(page, 'settings-format-own');
      await page.getByTestId('settings-profile-delete').click();
      await expect(page.getByTestId('dialog-delete-profile')).toBeVisible();
      await captureBothThemes(page, 'settings-format-delete');
      await page.keyboard.press('Escape');
      await page.getByTestId('settings-profile-back').click();

      await page.getByTestId('settings-threshold-repeat-count').fill('1');
      await page.getByTestId('settings-threshold-save').click();
      await captureBothThemes(page, 'settings-limits-error');
      await page.getByTestId('settings-threshold-repeat-count').fill('5');
      await page.getByTestId('settings-threshold-save').click();
      await expect(page.getByTestId('settings-threshold-saved')).not.toBeEmpty();
      await captureBothThemes(page, 'settings-limits-saved');
    });
  });
});
