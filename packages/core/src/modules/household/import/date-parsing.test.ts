// ------------------------------
// date-parsing.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { parseDateCell, parseDateColumns } from './date-parsing.js';
import { DATE_FORMAT } from './provider-profile.js';

describe('parseDateCell', () => {
  describe('isoDate', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('2026-01-31', DATE_FORMAT.isoDate)).toBe('2026-01-31');
    });
  });

  describe('slashYearFirst', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('2026/1/5', DATE_FORMAT.slashYearFirst)).toBe('2026-01-05');
    });
  });

  describe('compact', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('20260105', DATE_FORMAT.compact)).toBe('2026-01-05');
    });
  });

  describe('slashMonthFirst', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell(' 1/6/2026 ', DATE_FORMAT.slashMonthFirst)).toBe('2026-01-06');
    });
  });

  describe('slashDayFirst', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('06/01/2026', DATE_FORMAT.slashDayFirst)).toBe('2026-01-06');
    });
  });

  describe('dashMonthFirst', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('12-31-2026', DATE_FORMAT.dashMonthFirst)).toBe('2026-12-31');
    });
  });

  describe('dashDayFirst', () => {
    it('returnsTheDate', () => {
      expect(parseDateCell('31-12-2026', DATE_FORMAT.dashDayFirst)).toBe('2026-12-31');
    });
  });

  describe('dayThatDoesNotExist', () => {
    it('returnsNull', () => {
      expect(parseDateCell('2026-02-30', DATE_FORMAT.isoDate)).toBeNull();
    });
  });

  describe('otherFormat', () => {
    it('returnsNull', () => {
      expect(parseDateCell('2026-01-05', DATE_FORMAT.slashMonthFirst)).toBeNull();
    });
  });

  describe('twoDigitYear', () => {
    it('returnsNull', () => {
      expect(parseDateCell('1/5/26', DATE_FORMAT.slashMonthFirst)).toBeNull();
    });
  });

  describe('nonDigits', () => {
    it('returnsNull', () => {
      expect(parseDateCell('2026-0a-05', DATE_FORMAT.isoDate)).toBeNull();
    });
  });

  describe('emptyInput', () => {
    it('returnsNull', () => {
      expect(parseDateCell('', DATE_FORMAT.isoDate)).toBeNull();
    });
  });
});

describe('parseDateColumns', () => {
  const cells: Readonly<Record<string, string>> = {
    M: '11',
    D: '9',
    Y: '2026',
    When: '2026-11-09',
  };
  const cell = (name: string): string => cells[name] ?? '';

  describe('splitParts', () => {
    it('returnsTheDate', () => {
      expect(parseDateColumns({ year: 'Y', month: 'M', day: 'D' }, cell)).toBe('2026-11-09');
    });
  });

  describe('singleColumn', () => {
    it('returnsTheDate', () => {
      expect(parseDateColumns({ column: 'When', format: DATE_FORMAT.isoDate }, cell)).toBe(
        '2026-11-09',
      );
    });
  });

  describe('splitMonthOutOfRange', () => {
    it('returnsNull', () => {
      expect(parseDateColumns({ year: 'Y', month: 'Y', day: 'D' }, cell)).toBeNull();
    });
  });

  describe('emptyInput', () => {
    it('returnsNull', () => {
      expect(parseDateColumns({ year: 'X', month: 'X', day: 'X' }, cell)).toBeNull();
    });
  });
});
