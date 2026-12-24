// ------------------------------
// transfer-window-section.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { findTransfers, MAX_TRANSFER_WINDOW_DAYS } from '@folio/core';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { click, showSection, type } from '#tests/support/show-section.js';
import { transferBudget } from '#tests/support/transfer-budget.js';
import { testIds } from '../../../app/test-ids.js';
import { TRANSFER_WINDOW_TEXT } from './settings-messages.js';
import { TransferWindowSection } from './transfer-window-section.js';

const ids = testIds.settings.transfers;

afterEach(cleanup);

describe('TransferWindowSection', () => {
  describe('aNarrowerWindow', () => {
    it('changesTheNextSuggestionsAndNoDecision', () => {
      const budget = transferBudget();
      const model = showSection(TransferWindowSection, budget, () => 'unused');
      type(ids.window, '1');
      click(ids.save);
      expect(findTransfers(budget, [])).toHaveLength(2);
      expect(findTransfers(model(), [])).toHaveLength(1);
      expect(model().transfers).toBe(budget.transfers);
      expect(screen.getByTestId(ids.saved).textContent).toBe(TRANSFER_WINDOW_TEXT.saved);
    });
  });

  describe('aNumberThatCannotBeUsed', () => {
    it('saysWhatToEnterAndSavesNothing', () => {
      const budget = transferBudget();
      const model = showSection(TransferWindowSection, budget, () => 'unused');
      for (const text of ['', '1.5', String(MAX_TRANSFER_WINDOW_DAYS + 1)]) {
        type(ids.window, text);
        click(ids.save);
        expect(
          screen.getByText(TRANSFER_WINDOW_TEXT.problem(MAX_TRANSFER_WINDOW_DAYS)),
        ).toBeDefined();
      }
      expect(model()).toBe(budget);
    });
  });
});
