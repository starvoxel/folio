// ------------------------------
// drop-files.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Drops real files on the app window, for the end-to-end tests. */

import type { Page } from '@playwright/test';

/**
 * Drop real files on the window through Chromium's drag protocol, which makes trusted events with
 * real file paths, the way the operating system does.
 * @param page - The app page.
 * @param paths - The files to drop.
 */
export async function dropFiles(page: Page, paths: string[]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files: paths, dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await session.send('Input.dispatchDragEvent', { type, x: 400, y: 300, data });
  }
}
