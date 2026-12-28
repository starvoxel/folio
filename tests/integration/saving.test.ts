// ------------------------------
// saving.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Browser, Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { launchBrowser } from './support/browser.js';
import { buildMockApp } from './support/build-mock-app.js';
import { serveDirectory, type StaticServer } from './support/static-server.js';
import '../support/window-types.js';

// The longest a task on the page's thread may run while a save is under way (H1.6.5). The plan's
// proposal, checked on many accounts and on a household of 30,000 transactions.
const LONG_TASK_LIMIT_MS = 50;
const ACCOUNTS = 60;
const TRANSACTIONS = 30_000;
const DAYS = 700;
const DAY_MS = 86_400_000;
const SAVE_WAIT_MS = 20_000;
const BANK_FILE = { path: '/data/bank.csv', name: 'bank.csv' };

let workDirectory = '';
let server: StaticServer;
let browser: Browser;

beforeAll(async () => {
  workDirectory = await mkdtemp(join(tmpdir(), 'folio-saving-'));
  const outDirectory = join(workDirectory, 'app');
  await buildMockApp(outDirectory);
  server = await serveDirectory(outDirectory);
  browser = await launchBrowser();
});

afterAll(async () => {
  await browser.close();
  await server.close();
  await rm(workDirectory, { recursive: true, force: true });
});

/**
 * Make a budget through the setup dialog with many accounts, and wait until it is saved.
 * @param page - The app page.
 */
async function makeLargeBudget(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.folioMockControls?.queueSaveDialog({ path: '/data/Large.folio', name: 'Large.folio' });
  });
  await page.getByTestId('topbar-menu').click();
  await page.getByTestId('topbar-menu-new').click();
  await page.getByTestId('dialog-setup-next').click();
  for (let index = 1; index <= ACCOUNTS; index += 1) {
    await page.getByTestId('setup-account-name').fill(`Account ${String(index)}`);
    await page.getByTestId('setup-account-add').click();
  }
  await page.getByTestId('dialog-setup-close').click();
  await expect.poll(() => page.getByTestId('topbar-save-status').textContent()).toBe('Saved');
}

/**
 * Write an invented EQ Bank file, its rows spread over two years.
 * @param rows - How many rows.
 * @returns The file's text.
 */
function largeBankFile(rows: number): string {
  const lastDay = Date.UTC(2026, 10, 12);
  const lines = Array.from({ length: rows }, (_, index) => {
    const day = new Date(lastDay - (index % DAYS) * DAY_MS).toISOString().slice(0, 10);
    const cents = String(index % 100).padStart(2, '0');
    return `${day},Example Shop ${String(index)},-$${String((index % 90) + 1)}.${cents},$1500.00`;
  });
  return ['Transfer date,Description,Amount,Balance', ...lines, ''].join('\n');
}

/**
 * Import a file into the first account through the import dialog.
 * @param page - The app page.
 * @param text - The file's text.
 */
async function importFile(page: Page, text: string): Promise<void> {
  await page.evaluate(
    ({ file, contents }) => {
      window.folioMockControls?.putFile(file.path, new TextEncoder().encode(contents));
      window.folioMockControls?.emitFilesDropped([file]);
    },
    { file: BANK_FILE, contents: text },
  );
  await page.getByTestId('import-account').click();
  await page.getByRole('option').first().click();
  await page.getByTestId('dialog-import-next').click();
  await page.getByTestId('import-added').waitFor();
  await page.getByTestId('dialog-import-next').click();
}

/**
 * Save with Ctrl+S and measure the page's long tasks until it is done.
 * @param page - The app page, with unsaved changes.
 * @returns How long each long task took, in milliseconds.
 */
async function longTasksOfASave(page: Page): Promise<readonly number[]> {
  await page.evaluate(() => {
    const durations: number[] = [];
    Object.assign(window, { longTasks: durations });
    new PerformanceObserver((list) => {
      durations.push(...list.getEntries().map((entry) => entry.duration));
    }).observe({ type: 'longtask' });
  });
  await page.keyboard.press('Control+s');
  await expect
    .poll(() => page.getByTestId('topbar-save-status').textContent(), { timeout: SAVE_WAIT_MS })
    .toBe('Saved');
  return page.evaluate(() => (window as unknown as { longTasks: number[] }).longTasks);
}

describe('saving', () => {
  describe('aHouseholdOf30000Transactions', () => {
    it('isSavedWithNoLongTaskOnThePage', async () => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      try {
        await page.goto(server.url);
        await page.waitForFunction(() => window.__folio?.getState().ready === true);
        await makeLargeBudget(page);
        await importFile(page, largeBankFile(TRANSACTIONS));
        expect(await page.getByTestId('topbar-save-status').textContent()).toBe('Unsaved changes');
        const longTasks = await longTasksOfASave(page);
        expect(longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);
      } finally {
        await context.close();
      }
    });
  });

  describe('aLargeBudgetSavedWithCtrlS', () => {
    it('encodesInTheWorkerWithNoLongTaskOnThePage', async () => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      try {
        await page.goto(server.url);
        await page.waitForFunction(() => window.__folio?.getState().ready === true);
        expect(
          page
            .workers()
            .map((worker) => worker.url())
            .join(' '),
        ).toContain('save-worker');
        await makeLargeBudget(page);

        await page.getByTestId('nav-accounts').click();
        await page.getByRole('button', { name: 'Open Account 1', exact: true }).click();
        await page.getByTestId('account-balance-input').fill('120.50');
        await page.getByTestId('account-balance-save').click();
        expect(await page.getByTestId('topbar-save-status').textContent()).toBe('Unsaved changes');

        await page.evaluate(() => document.activeElement?.setAttribute('data-focus-probe', ''));
        const longTasks = await longTasksOfASave(page);
        expect(longTasks.filter((duration) => duration > LONG_TASK_LIMIT_MS)).toEqual([]);
        expect(
          await page.evaluate(() => document.activeElement?.hasAttribute('data-focus-probe')),
        ).toBe(true);
        expect(await page.evaluate(() => window.__folio?.getState().shell.saveStatus)).toBe(
          'saved',
        );
      } finally {
        await context.close();
      }
    });
  });
});
