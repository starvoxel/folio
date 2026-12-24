// ------------------------------
// threshold-form.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { DEFAULT_SUSPICIOUS_THRESHOLDS, money } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { readThresholdFields, thresholdFields } from './threshold-form.js';

const DEFAULT_FIELDS = thresholdFields(DEFAULT_SUSPICIOUS_THRESHOLDS);

describe('readThresholdFields', () => {
  describe('theFieldsOfTheDefaults', () => {
    it('readBackAsTheDefaults', () => {
      const read = readThresholdFields(DEFAULT_FIELDS);
      expect(read.ok && read.value).toEqual(DEFAULT_SUSPICIOUS_THRESHOLDS);
    });
  });

  describe('typedWithSpacesAndAnotherCase', () => {
    it('isTidied', () => {
      const read = readThresholdFields({
        ...DEFAULT_FIELDS,
        largeAmount: ' 1250.50 ',
        normMultiple: ' 2.5 ',
        homeCurrency: ' usd ',
      });
      expect(read.ok && read.value).toMatchObject({
        largeAmount: money(125_050),
        normMultiple: 2.5,
        homeCurrency: 'USD',
      });
    });
  });

  describe('fieldsThatCannotBeUsed', () => {
    it('areAllNamedAtOnce', () => {
      const read = readThresholdFields({
        ...DEFAULT_FIELDS,
        largeAmount: 'a lot',
        repeatWindowDays: '',
        homeCurrency: 'dollars',
      });
      expect(!read.ok && read.error).toEqual(['largeAmount', 'repeatWindowDays', 'homeCurrency']);
    });
  });
});
