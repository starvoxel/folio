// ------------------------------
// import-failures.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  IMPORT_FAILURE_CODE,
  IMPORT_FAILURE_MESSAGES,
  STAGING_FAILURE,
  STAGING_FAILURE_MESSAGES,
  SUSPICIOUS_MESSAGES,
  describeImportFailure,
  importFailure,
} from './import-failures.js';
import { SUSPICIOUS_CODE } from './suspicious-checks.js';

describe('importFailure', () => {
  describe('noPosition', () => {
    it('leavesOutRowAndColumn', () => {
      expect(importFailure(IMPORT_FAILURE_CODE.noRows)).toEqual({
        code: IMPORT_FAILURE_CODE.noRows,
      });
    });
  });

  describe('rowAndColumn', () => {
    it('keepsBoth', () => {
      expect(importFailure(IMPORT_FAILURE_CODE.badDate, 4, 'Date')).toEqual({
        code: IMPORT_FAILURE_CODE.badDate,
        row: 4,
        column: 'Date',
      });
    });
  });
});

describe('describeImportFailure', () => {
  describe('noPosition', () => {
    it('returnsTheMessage', () => {
      const failure = importFailure(IMPORT_FAILURE_CODE.noRows);
      expect(describeImportFailure(failure)).toBe(IMPORT_FAILURE_MESSAGES.noRows);
    });
  });

  describe('rowAndColumn', () => {
    it('appendsWhere', () => {
      const failure = importFailure(IMPORT_FAILURE_CODE.badDate, 4, 'Date');
      expect(describeImportFailure(failure)).toBe(
        `${IMPORT_FAILURE_MESSAGES.badDate} Row 4, column Date.`,
      );
    });
  });

  describe('rowOnly', () => {
    it('appendsTheRow', () => {
      const failure = importFailure(IMPORT_FAILURE_CODE.wrongColumnCount, 9);
      expect(describeImportFailure(failure)).toBe(
        `${IMPORT_FAILURE_MESSAGES.wrongColumnCount} Row 9.`,
      );
    });
  });

  describe('everyCode', () => {
    it('hasASentence', () => {
      expect(
        Object.values(IMPORT_FAILURE_CODE).filter((code) =>
          IMPORT_FAILURE_MESSAGES[code].endsWith('.'),
        ),
      ).toEqual(Object.values(IMPORT_FAILURE_CODE));
    });
  });
});

describe('STAGING_FAILURE_MESSAGES', () => {
  describe('everyCode', () => {
    it('hasASentence', () => {
      expect(
        Object.values(STAGING_FAILURE).filter((code) =>
          STAGING_FAILURE_MESSAGES[code].endsWith('.'),
        ),
      ).toEqual(Object.values(STAGING_FAILURE));
    });
  });
});

describe('SUSPICIOUS_MESSAGES', () => {
  describe('everyCode', () => {
    it('hasAShortReasonOfItsOwn', () => {
      const reasons = Object.values(SUSPICIOUS_CODE).map((code) => SUSPICIOUS_MESSAGES[code]);
      expect(reasons.filter((reason) => reason.length > 20)).toEqual([]);
      expect(new Set(reasons).size).toBe(reasons.length);
    });
  });
});
