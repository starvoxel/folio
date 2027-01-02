// ------------------------------
// damage-folio-file.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { DECODE_FAILURE_CODE, decodeFolio } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { buildFolioFile, buildModel, nodeDigest } from './build-folio-file.js';
import {
  corruptChecksum,
  corruptJsonlLine,
  markNewerFormat,
  plainTextFile,
  truncate,
} from './damage-folio-file.js';

const FILE = await buildFolioFile(buildModel());
const options = { digest: nodeDigest, registry: SHIPPED_REGISTRY };

describe('corruptChecksum', () => {
  describe('aPartOfTheFile', () => {
    it('makesOpeningFailWithAChecksumMismatch', async () => {
      const outcome = await decodeFolio(corruptChecksum(FILE, 'shared/settings.json'), options);
      expect(outcome.ok).toBe(false);
      expect(!outcome.ok && outcome.error.code).toBe(DECODE_FAILURE_CODE.checksumMismatch);
    });
  });

  describe('aNameTheFileDoesNotHave', () => {
    it('throws', () => {
      expect(() => corruptChecksum(FILE, 'shared/nothing.json')).toThrow(/no entry/u);
    });
  });
});

describe('truncate', () => {
  describe('aValidFile', () => {
    it('makesOpeningFailAsNotAZip', async () => {
      const outcome = await decodeFolio(truncate(FILE), options);
      expect(!outcome.ok && outcome.error.code).toBe(DECODE_FAILURE_CODE.notAZip);
    });
  });

  describe('noBytes', () => {
    it('givesNoBytes', () => {
      expect(truncate(new Uint8Array())).toEqual(new Uint8Array());
    });
  });
});

describe('corruptJsonlLine', () => {
  describe('aPartWithNoLines', () => {
    it('throws', () => {
      expect(() => corruptJsonlLine(FILE, 'shared/observations.jsonl')).toThrow(/no line/u);
    });
  });
});

describe('markNewerFormat', () => {
  describe('aValidFile', () => {
    it('makesOpeningFailAsNewerFormat', async () => {
      const outcome = await decodeFolio(markNewerFormat(FILE), options);
      expect(!outcome.ok && outcome.error.code).toBe(DECODE_FAILURE_CODE.newerFormat);
    });
  });
});

describe('plainTextFile', () => {
  describe('emptyText', () => {
    it('givesNoBytes', () => {
      expect(plainTextFile('')).toEqual(new Uint8Array());
    });
  });
});
