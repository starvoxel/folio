// ------------------------------
// screens.e2e.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { findPackagedApp } from './support/app-path.js';
import { launchApp, type LaunchedApp } from './support/launch-app.js';
import { PAGES } from './support/pages.js';

/** Where the PNGs go; `test-results/` is ignored by git. */
const SCREENS_DIRECTORY = join(import.meta.dirname, '..', '..', 'test-results', 'screens');

/** Accounts is captured by its own PR (176) while it is built, so the catalog skips it. */
const SKIPPED_PAGES: readonly string[] = ['accounts'];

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
 */
async function captureBothThemes(page: Page, name: string): Promise<void> {
  await page.mouse.move(0, 0);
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
      running = await launchApp(findPackagedApp(), { userDataDirectory });
      const { page } = running;

      for (const [id, title] of PAGES.filter(([id]) => !SKIPPED_PAGES.includes(id))) {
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
      await page.getByTestId('setup-account-add').click();
      await addAccount(page, 'Sample credit card', 'Credit card');
      await captureBothThemes(page, 'setup-2-accounts-added');

      await page.getByTestId('dialog-setup-next').click();
      await captureBothThemes(page, 'setup-3-categories-no-template');
      await page.getByTestId('setup-template-simple').click();
      await captureBothThemes(page, 'setup-3-categories-simple');
      await page.getByTestId('setup-template-detailed').click();
      await captureBothThemes(page, 'setup-3-categories-detailed');
      await page.getByTestId('setup-new-category-add').scrollIntoViewIfNeeded();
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
});
