// ------------------------------
// match-pending-columns.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Says what the columns of the invented file with pending rows are, in the import dialog. */

import type { Page } from '@playwright/test';

/** The list fields to answer, with the option of each. */
const CHOICES = [
  ['date-column', 'Posted Date'],
  ['amount-column', 'Amount'],
  ['pending-column', 'Status'],
] as const;

/**
 * Match the columns, name the format and go on to the preview.
 * @param page - The app page, with the file in the matching step.
 */
export async function matchPendingColumns(page: Page): Promise<void> {
  await page.getByTestId('import-format-field-name').fill('Invented signed bank');
  for (const [field, column] of CHOICES) {
    await page.getByTestId(`import-format-field-${field}`).click();
    await page.getByRole('option', { name: column, exact: true }).click();
  }
  await page.getByTestId('import-format-field-pending-values').fill('Pending');
  await page.getByTestId('import-format-description-column-1').click();
  await page.getByTestId('import-format-field-date-format').click();
  await page.getByRole('option', { name: 'YYYY-MM-DD', exact: true }).click();
  await page.getByTestId('dialog-import-next').click();
}
