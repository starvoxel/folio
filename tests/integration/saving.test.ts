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
// proposal, checked on the largest budget the model holds today; the 30,000-transaction run follows
// once transactions exist (CSV import plan).
const LONG_TASK_LIMIT_MS = 50;
const ACCOUNTS = 60;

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

describe('saving', () => {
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

        await page.evaluate(() => {
          const durations: number[] = [];
          Object.assign(window, { longTasks: durations });
          new PerformanceObserver((list) => {
            durations.push(...list.getEntries().map((entry) => entry.duration));
          }).observe({ type: 'longtask' });
        });
        await page.evaluate(() => document.activeElement?.setAttribute('data-focus-probe', ''));
        await page.keyboard.press('Control+s');
        await expect.poll(() => page.getByTestId('topbar-save-status').textContent()).toBe('Saved');
        const longTasks = await page.evaluate(
          () => (window as unknown as { longTasks: number[] }).longTasks,
        );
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
