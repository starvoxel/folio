// ------------------------------
// setup-dialog.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { fixedClock, localDate, MODULE, type IdSource } from '@folio/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SetupDialog } from './setup-dialog.js';
import { SETUP_STEP_ID, type SetupDraft } from './setup-draft.js';

/**
 * @returns A source of distinct ids.
 */
function sequentialIds(): IdSource {
  let next = 0;
  return () => {
    next += 1;
    return `bbbbbbbb-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

/**
 * @param error - The error to show, if any.
 * @returns The handler that receives the draft.
 */
function renderDialog(
  error: string | null = null,
): ReturnType<typeof vi.fn<(draft: SetupDraft) => void>> {
  const onDone = vi.fn<(draft: SetupDraft) => void>();
  render(
    <SetupDialog
      clock={fixedClock(localDate('2026-12-16'))}
      ids={sequentialIds()}
      onDone={onDone}
      error={error}
    />,
  );
  return onDone;
}

/**
 * @param testId - The id of a text box.
 * @param value - What to type.
 */
function type(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

/**
 * @param testId - The id of a button.
 */
function press(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

afterEach(cleanup);

describe('SetupDialog', () => {
  describe('opening', () => {
    it('movesFocusIntoTheDialogAndSuggestsAName', () => {
      renderDialog();
      const dialog = screen.getByRole('dialog');
      expect(dialog.contains(document.activeElement)).toBe(true);
      expect(screen.getByTestId<HTMLInputElement>('setup-name').value).toBe('Household 2027');
    });
  });

  describe('aBlankName', () => {
    it('disablesNext', () => {
      renderDialog();
      type('setup-name', '   ');
      expect(screen.getByTestId<HTMLButtonElement>('dialog-setup-next').disabled).toBe(true);
    });
  });

  describe('walkingThroughEveryScreen', () => {
    it('handsOverEverythingEnteredWhenFinishIsChosen', () => {
      const onDone = renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      type('setup-account-balance', '100.50');
      press('setup-account-add');
      expect(screen.getByTestId('setup-accounts').textContent).toContain('Everyday');
      press('dialog-setup-next');
      press('setup-template-simple');
      expect(screen.getByTestId('setup-categories').children.length).toBeGreaterThan(0);
      press('dialog-setup-next');
      expect(screen.getByRole('button', { name: 'Finish' })).toBeDefined();
      expect(screen.getByText(/not available yet/u)).toBeDefined();
      press('dialog-setup-next');
      const draft = onDone.mock.calls[0]?.[0];
      expect(draft?.accounts.map((account) => account.name)).toEqual(['Everyday']);
      expect(draft?.finished).toEqual([
        SETUP_STEP_ID.basics,
        SETUP_STEP_ID.accounts,
        SETUP_STEP_ID.categories,
        SETUP_STEP_ID.import,
      ]);
    });
  });

  describe('householdSwitchedOff', () => {
    it('skipsTheCategoriesScreen', () => {
      renderDialog();
      fireEvent.click(screen.getByTestId(`setup-module-${MODULE.household}`));
      press('dialog-setup-next');
      press('dialog-setup-next');
      expect(screen.getByText(/Step 3 of 3/u)).toBeDefined();
      expect(screen.queryByTestId('setup-template')).toBeNull();
    });
  });

  describe('anAccountWithoutAName', () => {
    it('isRefusedWithAMessageAndNothingIsAdded', () => {
      renderDialog();
      press('dialog-setup-next');
      press('setup-account-add');
      expect(screen.getByText('Give the account a name.')).toBeDefined();
      expect(screen.queryByTestId('setup-accounts')).toBeNull();
    });
  });

  describe('anAccountWhoseUseInAnalysisIsNotChosen', () => {
    it('asksForTheChoiceOnlyForTheOtherType', () => {
      renderDialog();
      press('dialog-setup-next');
      expect(screen.queryByTestId('setup-account-analysis')).toBeNull();
    });
  });

  describe('backAfterNext', () => {
    it('keepsWhatWasEntered', () => {
      renderDialog();
      type('setup-name', 'Mine');
      press('dialog-setup-next');
      press('dialog-setup-back');
      expect(screen.getByTestId<HTMLInputElement>('setup-name').value).toBe('Mine');
    });
  });

  describe('closing', () => {
    it('handsOverWhatWasEnteredSoFar', () => {
      const onDone = renderDialog();
      type('setup-name', 'Mine');
      press('dialog-setup-close');
      expect(onDone.mock.calls[0]?.[0].name).toBe('Mine');
    });

    it('handsOverTheDraftWhenEscapeIsPressed', () => {
      const onDone = renderDialog();
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      expect(onDone).toHaveBeenCalledTimes(1);
    });
  });

  describe('anError', () => {
    it('isAnnouncedInTheDialog', () => {
      renderDialog('The file could not be created.');
      expect(screen.getByRole('alert').textContent).toBe('The file could not be created.');
    });
  });
});
