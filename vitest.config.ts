// ------------------------------
// vitest.config.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Defines the architecture, unit and integration test projects (AD-14), so each kind runs alone with
 * `--project`.
 */

import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

import { unitTestGlobs } from './tests/architecture/support/test-kinds.js';

/**
 * One Vitest project per kind of test (AD-14), each runnable on its own with
 * `vitest run --project <name>`. End-to-end tests run under Playwright, not here.
 */
export default defineConfig({
  plugins: [react()],
  // Matches `paths` in tsconfig.base.json, so tests anywhere import shared test files by one name.
  resolve: { alias: { '#tests': fileURLToPath(new URL('tests', import.meta.url)) } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'architecture',
          include: ['tests/architecture/**/*.test.ts'],
          exclude: ['tests/architecture/fixtures/**'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'unit',
          ...unitTestGlobs(),
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          testTimeout: 60_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
