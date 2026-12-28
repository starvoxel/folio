// ------------------------------
// write-fixtures.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FIXTURES, FIXTURE_NAME } from '../support/folio-fixtures.js';
import { writeFixtures } from '../support/write-fixtures.js';

let directory = '';

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'folio-fixtures-'));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('writeFixtures', () => {
  describe('aFolderThatDoesNotExistYet', () => {
    it('writesOneFileForEveryFixture', async () => {
      const target = join(directory, 'nested', 'generated');
      await writeFixtures(target);
      expect((await readdir(target)).sort()).toEqual(
        Object.values(FIXTURE_NAME)
          .map((name) => FIXTURES[name].file)
          .sort(),
      );
    });
  });

  describe('theScriptOutsideVite', () => {
    it('loads', async () => {
      const script = new URL('../support/write-fixtures.ts', import.meta.url).href;
      const load = `await import(${JSON.stringify(script)})`;
      const run = promisify(execFile)(process.execPath, [
        '--import',
        'tsx',
        '--import',
        new URL('../support/glob-outside-vite.ts', import.meta.url).href,
        '--input-type=module',
        '--eval',
        load,
      ]);
      await expect(run).resolves.toMatchObject({ stderr: '' });
    });
  });

  describe('runTwice', () => {
    it('overwritesWithoutError', async () => {
      await writeFixtures(directory);
      await expect(writeFixtures(directory)).resolves.toHaveLength(Object.keys(FIXTURES).length);
    });
  });
});
