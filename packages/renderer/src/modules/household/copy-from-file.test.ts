// ------------------------------
// copy-from-file.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { createBudget, encodeFolio, fixedClock, localDate } from '@folio/core';
import { createHostFileStore, createMockHost, type FileRef } from '@folio/host-api';

import { copySetupFromFile, describeCopyFailure } from './copy-from-file.js';
import { webDigest } from '../../session/web-digest.js';
import { DECODE_FAILURE_CODE } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { COPY_FAILURE_KIND } from './copy-from-file.js';

const source: FileRef = { path: '/data/Source.folio', name: 'Source.folio' };

/**
 * @returns A source of distinct UUIDs.
 */
function counter(): () => string {
  let n = 0;
  return () => `dddddddd-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;
}

describe('copySetupFromFile', () => {
  describe('aValidFile', () => {
    it('givesItsCategoriesAndLocksNothing', async () => {
      const bytes = await encodeFolio(
        createBudget('Source', fixedClock(localDate('2026-01-01')), SHIPPED_REGISTRY),
        { registry: SHIPPED_REGISTRY, digest: webDigest },
      );
      const host = createMockHost({ files: { [source.path]: bytes } });
      const copied = await copySetupFromFile(createHostFileStore(host), source, {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
        ids: counter(),
      });
      expect(copied.ok && copied.value.categories.map((category) => category.name)).toEqual([
        'Income',
      ]);
      expect(host.controls.heldLocks).toEqual([]);
      expect(host.controls.backups).toEqual([]);
    });
  });

  describe('aMissingFile', () => {
    it('failsWithNotFound', async () => {
      const copied = await copySetupFromFile(createHostFileStore(createMockHost()), source, {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
        ids: counter(),
      });
      expect(copied).toEqual({ ok: false, error: { kind: COPY_FAILURE_KIND.notFound } });
    });
  });

  describe('aDamagedFile', () => {
    it('failsWithInvalidFile', async () => {
      const host = createMockHost({ files: { [source.path]: new Uint8Array([1, 2, 3]) } });
      const copied = await copySetupFromFile(createHostFileStore(host), source, {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
        ids: counter(),
      });
      expect(copied).toEqual({
        ok: false,
        error: {
          kind: COPY_FAILURE_KIND.invalidFile,
          failure: { code: DECODE_FAILURE_CODE.notAZip },
        },
      });
    });
  });
});

describe('describeCopyFailure', () => {
  describe('everyKind', () => {
    it('hasATitleAndRepeatsNothingFromTheFile', () => {
      const failures = [
        { kind: COPY_FAILURE_KIND.notFound },
        { kind: COPY_FAILURE_KIND.unreadable },
        { kind: COPY_FAILURE_KIND.invalidFile, failure: { code: DECODE_FAILURE_CODE.notAZip } },
        {
          kind: COPY_FAILURE_KIND.invalidFile,
          failure: { code: DECODE_FAILURE_CODE.newerFormat, formatVersion: 3 },
        },
      ] as const;
      for (const failure of failures) {
        expect(describeCopyFailure(failure).title).not.toBe('');
      }
      expect(describeCopyFailure(failures[3]).title).toBe('This file needs a newer Folio');
    });
  });
});
