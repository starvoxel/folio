// ------------------------------
// file-ref.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { parseFileRef } from './file-ref.js';

const file = { path: '/data/a.folio', name: 'a.folio' };

describe('parseFileRef', () => {
  describe('aWellFormedReference', () => {
    it('isReturned', () => {
      expect(parseFileRef(file)).toEqual(file);
    });
  });

  describe('malformedReferences', () => {
    it('areRejected', () => {
      const long = 'x'.repeat(5000);
      for (const bad of [
        null,
        'a',
        [],
        {},
        { path: '', name: 'a' },
        { path: 'a\0b', name: 'a' },
        { path: long, name: 'a' },
        { path: 'a', name: 7 },
      ]) {
        expect(parseFileRef(bad)).toBeNull();
      }
    });
  });
});
