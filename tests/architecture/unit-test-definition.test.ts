// ------------------------------
// unit-test-definition.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createRequire } from 'node:module';

import type { IConfiguration } from 'dependency-cruiser';
import { describe, expect, it } from 'vitest';

import { isUnitTest } from './support/test-kinds.js';

const require = createRequire(import.meta.url);
const config = require('../../.dependency-cruiser.cjs') as IConfiguration;
/** The parts of a cruiser rule this test reads. */
interface PathRule {
  readonly name: string;
  readonly from: { readonly path?: string | string[]; readonly pathNot?: string | string[] };
  readonly to: { readonly path?: string | string[] };
}
const rule = ((config.forbidden ?? []) as unknown as PathRule[]).find(
  (candidate) => candidate.name === 'unit-tests-import-no-real-io',
);

/**
 * @param condition - A path condition of the cruiser: one pattern or a list.
 * @returns The patterns as regular expressions.
 */
function patterns(condition: string | readonly string[] | undefined): RegExp[] {
  if (condition === undefined) {
    return [];
  }
  return (typeof condition === 'string' ? [condition] : [...condition]).map(
    (source) => new RegExp(source, 'u'),
  );
}

/**
 * @param file - A repository-relative path.
 * @returns Whether the cruiser rule treats it as a unit test.
 */
function cruiserSaysUnitTest(file: string): boolean {
  const from = rule?.from;
  return (
    patterns(from?.path).some((pattern) => pattern.test(file)) &&
    !patterns(from?.pathNot).some((pattern) => pattern.test(file))
  );
}

/**
 * @param module - A Node module name as it is imported.
 * @returns Whether the cruiser rule bans it from unit tests.
 */
function cruiserBans(module: string): boolean {
  return patterns(rule?.to.path).some((pattern) => pattern.test(module));
}

describe('theUnitTestDefinition', () => {
  describe('theDependencyCruiserRule', () => {
    it('exists', () => {
      expect(rule).toBeDefined();
    });

    it('agreesWithTheTestRunnerOnWhichFilesAreUnitTests', () => {
      for (const file of [
        'packages/core/src/a.test.ts',
        'packages/renderer/src/a.test.tsx',
        'tools/privacy-capture/src/a.test.ts',
        'tests/support/a.test.ts',
        'scripts/a.test.ts',
        'tests/architecture/a.test.ts',
        'tests/integration/a.test.ts',
        'tests/e2e/a.test.ts',
        'packages/core/src/a.ts',
        'apps/desktop/dist/a.test.ts',
        'tests/fixtures/generated/a.test.ts',
        'packages/core/node_modules/x/a.test.ts',
      ]) {
        expect({ file, unit: cruiserSaysUnitTest(file) }).toEqual({ file, unit: isUnitTest(file) });
      }
    });
  });

  describe('theBannedNodeModules', () => {
    it('coverTheRealFileSystemNetworkAndProcessesInEveryForm', () => {
      for (const module of [
        'fs',
        'node:fs',
        'fs/promises',
        'node:fs/promises',
        'child_process',
        'node:net',
        'node:dns',
        'node:dns/promises',
        'node:http2',
        'node:worker_threads',
        'node:sqlite',
        'node:inspector',
      ]) {
        expect({ module, banned: cruiserBans(module) }).toEqual({ module, banned: true });
      }
    });

    it('leaveTheModulesAUnitTestMayUse', () => {
      for (const module of [
        'path',
        'node:path',
        'node:os',
        'node:crypto',
        'node:url',
        'node:assert',
        'node:stream',
        'node:zlib',
        'node:readline',
        'node:util',
      ]) {
        expect({ module, banned: cruiserBans(module) }).toEqual({ module, banned: false });
      }
    });
  });
});
