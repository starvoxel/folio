// ------------------------------
// make-budget.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Makes an empty budget through the setup dialog, for a test that only needs one open. */

import type { Page } from '@playwright/test';

/**
 * Make a budget with every module on, and wait until it is open.
 * @param page - The app page; its next save dialog must have an answer.
 */
export async function makeEmptyBudget(page: Page): Promise<void> {
  await page.getByTestId('topbar-menu').click();
  await page.getByTestId('topbar-menu-new').click();
  await page.getByTestId('dialog-setup-close').click();
  await page.getByTestId('dialog-setup').waitFor({ state: 'detached' });
}
