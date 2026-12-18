// ------------------------------
// profile-table.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { unwrapResult } from '../../../support/result.js';
import { SIGNED_CSV, SIGNED_PROFILE } from '../../../../../../tests/support/csv-import-profiles.js';
import { readCsv } from './csv-reader.js';
import { profileTable } from './profile-table.js';
import { LAYOUT_KIND, type ProviderProfile } from './provider-profile.js';

const NO_HEADER_PROFILE: ProviderProfile = {
  ...SIGNED_PROFILE,
  layout: {
    kind: LAYOUT_KIND.noHeader,
    columns: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'],
  },
};
const table = unwrapResult(readCsv(SIGNED_CSV));

describe('profileTable', () => {
  describe('headerLayout', () => {
    it('usesTheFileHeaderAndRows', () => {
      expect(profileTable(table, SIGNED_PROFILE)).toEqual({
        header: table.header.fields,
        rows: table.rows,
      });
    });
  });

  describe('noHeaderLayout', () => {
    it('usesTheProfileNamesAndReadsTheFirstRecordAsARow', () => {
      expect(profileTable(table, NO_HEADER_PROFILE)).toEqual({
        header: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'],
        rows: [table.header, ...table.rows],
      });
    });
  });

  describe('headerOnlyFile', () => {
    it('returnsNoRows', () => {
      const headerOnly = { ...table, rows: [] };
      expect(profileTable(headerOnly, SIGNED_PROFILE).rows).toEqual([]);
    });
  });
});
