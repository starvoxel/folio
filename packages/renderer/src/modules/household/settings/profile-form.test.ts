// ------------------------------
// profile-form.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { AMOUNT_KIND, BUNDLED_PROFILES, DATE_FORMAT, LAYOUT_KIND } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import {
  DATE_KIND,
  PROFILE_PROBLEM,
  profileForm,
  readProfileForm,
  type ProfileForm,
} from './profile-form.js';

const form = profileForm(SIGNED_PROFILE);

/**
 * @param changes - What differs from the signed profile's form.
 * @returns The problems of the form.
 */
function problemsWith(changes: Partial<ProfileForm>): unknown {
  const read = readProfileForm({ ...form, ...changes });
  return !read.ok && read.error;
}

describe('readProfileForm', () => {
  describe('aProfileNobodyChanged', () => {
    it('comesBackAsItWas', () => {
      for (const profile of [...BUNDLED_PROFILES, SIGNED_PROFILE]) {
        const { id, version, ...contents } = profile;
        const read = readProfileForm(profileForm(profile));
        expect(read.ok && { id, version, ...read.value }).toEqual({ id, version, ...contents });
      }
    });
  });

  describe('otherKindsOfDateAndAmount', () => {
    it('readTheirOwnColumns', () => {
      const read = readProfileForm({
        ...form,
        hasHeaderRow: false,
        columnNames: 'Y;M;D;What;Out;In',
        dateKind: DATE_KIND.split,
        yearColumn: 'Y',
        monthColumn: 'M',
        dayColumn: 'D',
        descriptionColumns: ['What'],
        amountKind: AMOUNT_KIND.debitCredit,
        debitColumn: 'Out',
        creditColumn: 'In',
        pendingColumn: '',
      });
      expect(read.ok && read.value).toEqual({
        name: SIGNED_PROFILE.name,
        layout: { kind: LAYOUT_KIND.noHeader, columns: ['Y', 'M', 'D', 'What', 'Out', 'In'] },
        columns: {
          date: { year: 'Y', month: 'M', day: 'D' },
          description: ['What'],
          amount: { kind: AMOUNT_KIND.debitCredit, debit: 'Out', credit: 'In' },
        },
      });
    });
  });

  describe('columnNamesInAnotherCaseThanTheLayout', () => {
    it('takeTheLayoutsNames', () => {
      const date = { column: ' posted  date', format: DATE_FORMAT.isoDate };
      const columns = { ...SIGNED_PROFILE.columns, date };
      expect(profileForm({ ...SIGNED_PROFILE, columns }).dateColumn).toBe('Posted Date');
    });
  });

  describe('emptyFields', () => {
    it('areAllNamedAtOnce', () => {
      expect(
        problemsWith({ name: ' ', dateColumn: '', descriptionColumns: [], pendingValues: ',' }),
      ).toEqual({
        name: PROFILE_PROBLEM.required,
        dateColumn: PROFILE_PROBLEM.chooseColumn,
        descriptionColumns: PROFILE_PROBLEM.chooseDescription,
        pendingValues: PROFILE_PROBLEM.required,
      });
    });
  });

  describe('aColumnTheFileNoLongerHas', () => {
    it('mustBeChosenAgain', () => {
      const columnNames = form.columnNames.replace('Amount', 'Value');
      expect(problemsWith({ columnNames })).toEqual({ amountColumn: PROFILE_PROBLEM.chooseColumn });
    });
  });

  describe('columnNamesThatCannotBeUsed', () => {
    it('saysWhy', () => {
      expect(problemsWith({ columnNames: '' })).toMatchObject({
        columnNames: PROFILE_PROBLEM.required,
      });
      const problemWithoutHeader = (extra: string): unknown =>
        problemsWith({ hasHeaderRow: false, columnNames: `${form.columnNames},${extra}` });
      expect(problemWithoutHeader(',Last')).toEqual({ columnNames: PROFILE_PROBLEM.unnamedColumn });
      expect(problemWithoutHeader('amount')).toEqual({
        columnNames: PROFILE_PROBLEM.repeatedColumn,
      });
    });

    it('acceptsARepeatedOrEmptyNameInAHeaderRow', () => {
      expect(problemsWith({ columnNames: `${form.columnNames},,amount` })).toBe(false);
    });
  });
});
