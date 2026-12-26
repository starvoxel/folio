// ------------------------------
// drop-files.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Drops real files on the app window, for the end-to-end tests. */

import type { Page } from '@playwright/test';

/** The steps of a drag, as the protocol names them. */
type DragStep = 'dragEnter' | 'dragOver' | 'drop';

/**
 * Send steps of a drag through Chromium's drag protocol, which makes trusted events with real file
 * paths, the way the operating system does.
 * @param page - The app page.
 * @param paths - The files.
 * @param steps - The steps, in order.
 */
async function sendDrag(page: Page, paths: string[], steps: readonly DragStep[]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files: paths, dragOperationsMask: 1 };
  for (const type of steps) {
    await session.send('Input.dispatchDragEvent', { type, x: 400, y: 300, data });
  }
}

/**
 * Drop real files on the window.
 * @param page - The app page.
 * @param paths - The files to drop.
 */
export async function dropFiles(page: Page, paths: string[]): Promise<void> {
  await sendDrag(page, paths, ['dragEnter', 'dragOver', 'drop']);
}

/**
 * Hold real files over the window without dropping them.
 * @param page - The app page.
 * @param paths - The files.
 */
export async function dragFilesOver(page: Page, paths: string[]): Promise<void> {
  await sendDrag(page, paths, ['dragEnter', 'dragOver']);
}

/**
 * End a drag held over the window, by moving the mouse: the protocol's own cancel never tells the
 * page that the files left.
 * @param page - The app page.
 */
export async function endDrag(page: Page): Promise<void> {
  await page.mouse.move(10, 10);
  await page.mouse.move(20, 20);
}
