// ------------------------------
// test-kinds.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The folders that hold the other kinds of test. Everything else that matches `*.test.ts(x)` is a
 * unit test and sits next to the module it tests, wherever that module is (09.08).
 */
export const OTHER_KIND_DIRECTORIES = [
  'tests/architecture',
  'tests/integration',
  'tests/e2e',
] as const;

/** Folders whose contents are neither source nor tests; the unit project never looks in them. */
export const NOT_TESTED_DIRECTORIES = [
  'node_modules',
  'dist',
  'out',
  'release',
  'coverage',
  'test-results',
  'playwright-report',
  'fixtures',
] as const;

/**
 * Whether a file is a unit test.
 * @param file - A repository-relative path with forward slashes.
 * @returns True for a test file outside the folders of the other kinds.
 */
export function isUnitTest(file: string): boolean {
  return (
    /\.test\.tsx?$/u.test(file) &&
    !OTHER_KIND_DIRECTORIES.some((directory) => file.startsWith(`${directory}/`)) &&
    !file.split('/').some((part) => (NOT_TESTED_DIRECTORIES as readonly string[]).includes(part))
  );
}

/**
 * The globs the unit project of the test runner includes and excludes, built from the same lists.
 * @returns Both lists, relative to the repository root.
 */
export function unitTestGlobs(): { readonly include: string[]; readonly exclude: string[] } {
  return {
    include: ['**/*.test.{ts,tsx}'],
    exclude: [
      ...OTHER_KIND_DIRECTORIES.map((directory) => `${directory}/**`),
      ...NOT_TESTED_DIRECTORIES.map((directory) => `**/${directory}/**`),
    ],
  };
}
