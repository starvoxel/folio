// ------------------------------
// vite-glob-for-tsx.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { globJson } from '../support/vite-glob-for-tsx.js';

let directory = '';
let moduleUrl = '';

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'folio-glob-'));
  moduleUrl = pathToFileURL(join(directory, 'module.ts')).href;
  await mkdir(join(directory, 'banks'));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('globJson', () => {
  describe('aFolderOfFiles', () => {
    it('readsEveryJsonFileInNameOrder', async () => {
      await writeFile(join(directory, 'banks', 'b.json'), '{"id":"b"}');
      await writeFile(join(directory, 'banks', 'a.json'), '{"id":"a"}');
      await writeFile(join(directory, 'banks', 'README.md'), 'text');
      expect(Object.entries(globJson(moduleUrl, './banks/*.json'))).toEqual([
        ['./banks/a.json', { id: 'a' }],
        ['./banks/b.json', { id: 'b' }],
      ]);
    });
  });

  describe('anotherPattern', () => {
    it('isRefused', () => {
      expect(() => globJson(moduleUrl, '../**/*.json')).toThrow('supported outside Vite');
    });
  });
});
