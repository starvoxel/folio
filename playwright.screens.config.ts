// ------------------------------
// playwright.screens.config.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Runs only the screen catalog in `tests/e2e`, which captures PR review screenshots. */

import { defineConfig } from '@playwright/test';

// The screens build their budgets with core, which finds its bank formats with Vite's glob.
import './tests/support/glob-outside-vite.js';

/**
 * The screen catalog: it drives the packaged app through every reachable state and writes a light
 * and a dark PNG of each to `test-results/screens`. It asserts little and takes a minute, so the
 * regular end-to-end run skips it. Run it with `npm run screens`; on Linux, under
 * `xvfb-run -s "-screen 0 1920x1080x24"` so the window gets its preferred size.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/screens.e2e.ts',
  outputDir: 'test-results/screens-run',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 5 * 60_000,
  reporter: [['list']],
  use: { trace: 'off' },
});
