// ------------------------------
// read-chosen-file.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { BUNDLED_PROFILES, IMPORT_FAILURE_CODE } from '@folio/core';
import { createMockHost, type FileRef } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import unmatchedCsv from '#tests/fixtures/csv/unmatched-layout.csv?raw';
import { SIGNED_CSV, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { asciiBytes } from '#tests/support/import-budget.js';
import { webDigest } from '../../../session/web-digest.js';
import { FILE_PROBLEM_KIND } from './import-flow.js';
import { readChosenFile } from './read-chosen-file.js';

const FILE: FileRef = { path: '/data/bank.csv', name: 'bank.csv' };

describe('readChosenFile', () => {
  describe('aKnownBanksFile', () => {
    it('keepsItsNameAndTheHashOfItsBytes', async () => {
      const host = createMockHost();
      const bytes = asciiBytes(eqBankCsv);
      host.controls.putFile(FILE.path, bytes);
      const read = await readChosenFile(host, webDigest, FILE, BUNDLED_PROFILES);
      expect(read.ok && read.value).toMatchObject({
        name: FILE.name,
        hash: await webDigest(bytes),
        contents: { profile: { id: 'eq-bank' } },
      });
    });
  });

  describe('aFileThatIsGone', () => {
    it('saysItWasNotFound', async () => {
      const read = await readChosenFile(createMockHost(), webDigest, FILE, BUNDLED_PROFILES);
      expect(!read.ok && read.error).toEqual({ kind: FILE_PROBLEM_KIND.notFound });
    });
  });

  describe('aFileTheHostCannotRead', () => {
    it('saysItIsUnreadable', async () => {
      const host = { readFile: () => Promise.reject(new Error('denied')) };
      const read = await readChosenFile(host, webDigest, FILE, BUNDLED_PROFILES);
      expect(!read.ok && read.error).toEqual({ kind: FILE_PROBLEM_KIND.unreadable });
    });
  });

  describe('aLayoutNoProfileKnows', () => {
    it('keepsItsTableAndTheHashOfItsBytes', async () => {
      const host = createMockHost();
      const bytes = asciiBytes(unmatchedCsv);
      host.controls.putFile(FILE.path, bytes);
      const read = await readChosenFile(host, webDigest, FILE, BUNDLED_PROFILES);
      expect(read.ok && read.value).toMatchObject({
        name: FILE.name,
        hash: await webDigest(bytes),
        table: { header: { fields: ['Posting', 'Details', 'Value'] } },
      });
    });
  });

  describe('aLayoutTwoProfilesKnowEqually', () => {
    it('saysWhy', async () => {
      const host = createMockHost();
      host.controls.putFile(FILE.path, asciiBytes(SIGNED_CSV));
      const twins = [SIGNED_PROFILE, { ...SIGNED_PROFILE, id: 'invented-twin' }];
      const read = await readChosenFile(host, webDigest, FILE, twins);
      expect(!read.ok && read.error).toEqual({
        kind: FILE_PROBLEM_KIND.invalid,
        failure: { code: IMPORT_FAILURE_CODE.severalLayouts },
      });
    });
  });
});
