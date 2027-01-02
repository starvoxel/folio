// ------------------------------
// setup-dialog.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  CATEGORY_TEMPLATES,
  fixedClock,
  localDate,
  yearMonth,
  type IdSource,
  HOUSEHOLD_MODULE,
} from '@folio/core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FILLED_BUTTON } from '../ui/fluent/index.js';
import { SetupDialog, type SetupDialogProps } from './setup-dialog.js';
import { TEMPLATE_LABEL } from '../modules/household/messages.js';
import { IMPORT_ENTRY_TEXT } from '../modules/household/import/import-messages.js';
import { IMPORT_STEP } from '../modules/household/register.js';
import { initialAppState, showOpenFile } from '../app/app-state.js';
import { CATEGORIES_STEP } from '../modules/household/setup-categories.js';
import { SETUP_STEP_ID } from './setup-draft.js';
import { SETUP_EXIT } from './setup-flow.js';
import { ACCOUNT_FAILURE_TEXT, ACCOUNT_TYPE_LABEL, SETUP_TEXT } from './setup-messages.js';
import { ModulesProvider } from '../module-host/active-modules.js';
import { UI_REGISTRY } from '../ui-startup.js';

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
 * @param busy - Whether the file is being made.
 * @returns The handler that receives the draft.
 */
function renderDialog(
  error: string | null = null,
  busy = false,
): ReturnType<typeof vi.fn<SetupDialogProps['onDone']>> {
  const onDone = vi.fn<SetupDialogProps['onDone']>();
  render(
    <ModulesProvider registry={UI_REGISTRY} active={[]}>
      <SetupDialog
        month={yearMonth('2026-12')}
        ids={sequentialIds()}
        onDone={onDone}
        busy={busy}
        error={error}
      />
    </ModulesProvider>,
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

/**
 * @returns The test ids of the filled buttons on screen.
 */
function filledButtons(): (string | null)[] {
  return [...document.querySelectorAll(FILLED_BUTTON)].map((button) =>
    button.getAttribute('data-testid'),
  );
}

/**
 * Add one account on the accounts screen, which Next requires.
 */
function addAccount(): void {
  type('setup-account-name', 'Everyday');
  press('setup-account-add');
}

/**
 * Go to the categories screen and choose the simple template.
 */
function openCategories(): void {
  press('dialog-setup-next');
  addAccount();
  press('dialog-setup-next');
  press('setup-template-simple');
}

describe('SetupDialog', () => {
  describe('opening', () => {
    it('movesFocusIntoTheDialogAndSuggestsAName', () => {
      renderDialog();
      const dialog = screen.getByRole('dialog');
      expect(dialog.contains(document.activeElement)).toBe(true);
      expect(screen.getByTestId<HTMLInputElement>('setup-name').value).toContain('2026');
    });
  });

  describe('theBasicsScreen', () => {
    it('fillsOnlyNext', () => {
      renderDialog();
      expect(filledButtons()).toEqual(['dialog-setup-next']);
    });
  });

  describe('theAccountsScreenWithAnAccount', () => {
    it('fillsOnlyNext', () => {
      renderDialog();
      press('dialog-setup-next');
      addAccount();
      expect(filledButtons()).toEqual(['dialog-setup-next']);
    });
  });

  describe('theAccountsScreen', () => {
    it('drawsMildAttentionToAddAlone', () => {
      renderDialog();
      press('dialog-setup-next');
      const marked = [...document.querySelectorAll('[data-emphasis="attention"]')];
      expect(marked.map((button) => button.getAttribute('data-testid'))).toEqual([
        'setup-account-add',
      ]);
    });
  });

  describe('theCategoriesScreen', () => {
    it('fillsOnlyNext', () => {
      renderDialog();
      openCategories();
      expect(filledButtons()).toEqual(['dialog-setup-next']);
    });
  });

  describe('theLastScreen', () => {
    it('fillsOnlyFinish', () => {
      renderDialog();
      openCategories();
      press('dialog-setup-next');
      expect(filledButtons()).toEqual(['dialog-setup-next']);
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
    it('handsOverEverythingEnteredWithFinishOrImport', () => {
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
      expect(screen.getByText(IMPORT_ENTRY_TEXT.setupNote)).toBeDefined();
      press('setup-import-now');
      expect(onDone.mock.calls[0]?.[1]).toBe(SETUP_EXIT.finish);
      const next = onDone.mock.calls[0]?.[2];
      const open = showOpenFile(initialAppState(fixedClock(localDate('2026-12-24'))), 'Plan.folio');
      expect(next?.(open).moduleDialog).toEqual({ csvImport: { files: [], accountId: null } });
      press('dialog-setup-next');
      expect(onDone.mock.calls[1]?.slice(1)).toEqual([SETUP_EXIT.finish]);
      const draft = onDone.mock.calls[1]?.[0];
      expect(onDone.mock.calls[0]?.[0]).toEqual(draft);
      expect(draft?.accounts.map((account) => account.name)).toEqual(['Everyday']);
      expect(draft?.finished).toEqual([
        SETUP_STEP_ID.basics,
        SETUP_STEP_ID.accounts,
        CATEGORIES_STEP,
        IMPORT_STEP,
      ]);
    });
  });

  describe('theAccountsScreenWithNoAccount', () => {
    it('disablesNext', () => {
      renderDialog();
      press('dialog-setup-next');
      expect(screen.getByTestId<HTMLButtonElement>('dialog-setup-next').disabled).toBe(true);
    });
  });

  describe('householdSwitchedOff', () => {
    it('skipsTheCategoriesAndImportScreens', () => {
      renderDialog();
      fireEvent.click(screen.getByTestId(`setup-module-${HOUSEHOLD_MODULE}`));
      press('dialog-setup-next');
      addAccount();
      press('dialog-setup-next');
      expect(screen.getByText(/Step 2 of 2/u)).toBeDefined();
      expect(screen.queryByTestId('setup-import-now')).toBeNull();
      expect(screen.queryByTestId('setup-template')).toBeNull();
    });
  });

  describe('theAccountsScreenAsTheLastWithNoAccount', () => {
    it('disablesFinish', () => {
      renderDialog();
      fireEvent.click(screen.getByTestId(`setup-module-${HOUSEHOLD_MODULE}`));
      press('dialog-setup-next');
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Finish' }).disabled).toBe(true);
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

  describe('anAccountWithAnInvalidBalance', () => {
    it('marksTheBalanceFieldNotTheName', () => {
      renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      type('setup-account-balance', 'twelve');
      press('setup-account-add');
      expect(screen.getByTestId('setup-account-balance').getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByTestId('setup-account-name').getAttribute('aria-invalid')).toBeNull();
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
      expect(onDone.mock.calls[0]?.[1]).toBe(SETUP_EXIT.close);
    });

    it('saysWhatClosingDoesBesideTheCloseButton', () => {
      renderDialog();
      const close = screen.getByTestId('dialog-setup-close');
      const noteId = close.getAttribute('aria-describedby') ?? '';
      expect(document.getElementById(noteId)?.textContent).toBe(SETUP_TEXT.closeNote);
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

  describe('whileTheFileIsBeingMade', () => {
    it('switchesEveryButtonOffAndIgnoresEscape', () => {
      const onDone = renderDialog(null, true);
      for (const id of ['dialog-setup-close', 'dialog-setup-next']) {
        expect(screen.getByTestId<HTMLButtonElement>(id).disabled).toBe(true);
      }
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      expect(onDone).not.toHaveBeenCalled();
    });
  });

  describe('theOtherAccountType', () => {
    it('refusesTheAccountUntilUseInAnalysisIsChosen', () => {
      renderDialog();
      press('dialog-setup-next');
      fireEvent.click(screen.getByTestId('setup-account-type'));
      fireEvent.click(screen.getByRole('option', { name: 'Other' }));
      type('setup-account-name', 'Cash');
      press('setup-account-add');
      expect(
        screen.getByText('Say whether this account counts in spending analysis.'),
      ).toBeDefined();
      press('setup-account-analysis-yes');
      press('setup-account-add');
      expect(screen.getByTestId('setup-accounts').textContent).toContain('Cash');
    });
  });

  describe('pressingEnterInAnAccountField', () => {
    it('addsTheAccount', () => {
      renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      fireEvent.keyDown(screen.getByTestId('setup-account-name'), { key: 'Enter' });
      expect(screen.getByTestId('setup-accounts').textContent).toContain('Everyday');
    });
  });

  describe('anAddedAccount', () => {
    it('showsItsNameBankTypeAndBalanceInTheirOwnColumns', () => {
      renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      type('setup-account-provider', 'Sample bank');
      type('setup-account-balance', '1250.50');
      press('setup-account-add');
      const table = screen.getByRole('table', { name: SETUP_TEXT.accountsList });
      const headers = within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent);
      const [row] = within(table).getAllByRole('row').slice(1);
      const cells = within(row ?? table)
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
      expect(headers.slice(0, 3)).toEqual([
        SETUP_TEXT.columnAccount,
        SETUP_TEXT.columnType,
        SETUP_TEXT.columnBalance,
      ]);
      expect(cells.slice(0, 3)).toEqual([
        'EverydaySample bank',
        ACCOUNT_TYPE_LABEL.chequing,
        '$1,250.50',
      ]);
    });
  });

  describe('aRowOfTheAccountList', () => {
    it('hasARemoveButtonNamedAfterTheAccount', () => {
      renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      press('setup-account-add');
      fireEvent.click(screen.getByRole('button', { name: 'Remove Everyday' }));
      expect(screen.queryByTestId('setup-accounts')).toBeNull();
    });
  });

  describe('editingAnAccount', () => {
    /**
     * Add two accounts, then choose the pencil of the first.
     */
    function editFirstOfTwo(): void {
      renderDialog();
      press('dialog-setup-next');
      type('setup-account-name', 'Everyday');
      type('setup-account-balance', '100.50');
      press('setup-account-add');
      type('setup-account-name', 'Savings');
      press('setup-account-add');
      fireEvent.click(screen.getByRole('button', { name: SETUP_TEXT.editNamed('Everyday') }));
    }

    /**
     * @returns The account names in the list, in order.
     */
    function listedNames(): (string | null)[] {
      const table = screen.getByRole('table', { name: SETUP_TEXT.accountsList });
      return within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0]?.firstChild?.textContent ?? null);
    }

    it('fillsTheFormWithTheAccountAndOffersSaveInsteadOfAdd', () => {
      editFirstOfTwo();
      expect([
        screen.getByTestId<HTMLInputElement>('setup-account-name').value,
        screen.getByTestId<HTMLInputElement>('setup-account-balance').value,
        screen.queryByTestId('setup-account-add'),
        screen.getByTestId('setup-account-save').textContent,
      ]).toEqual(['Everyday', '100.50', null, SETUP_TEXT.save]);
    });

    it('fillsOnlyNext', () => {
      editFirstOfTwo();
      expect(filledButtons()).toEqual(['dialog-setup-next']);
    });

    it('marksTheRowBeingEdited', () => {
      editFirstOfTwo();
      const current = screen
        .getByRole('table', { name: SETUP_TEXT.accountsList })
        .querySelector('[aria-current="true"]');
      expect(current?.textContent).toContain(SETUP_TEXT.editing);
      expect(current?.textContent).toContain('Everyday');
    });

    it('replacesTheAccountInPlaceOnSave', () => {
      editFirstOfTwo();
      type('setup-account-name', 'Renamed');
      press('setup-account-save');
      expect([listedNames(), screen.getByTestId('setup-account-add').textContent]).toEqual([
        ['Renamed', 'Savings'],
        SETUP_TEXT.add,
      ]);
    });

    it('refusesAnEditWithTheSameChecksAsAdd', () => {
      editFirstOfTwo();
      type('setup-account-name', ' ');
      press('setup-account-save');
      expect([screen.queryAllByText(ACCOUNT_FAILURE_TEXT.nameEmpty).length, listedNames()]).toEqual(
        [1, ['Everyday', 'Savings']],
      );
    });

    it('leavesTheAccountUnchangedOnCancel', () => {
      editFirstOfTwo();
      type('setup-account-name', 'Renamed');
      press('setup-account-cancel');
      expect([
        listedNames(),
        screen.getByTestId<HTMLInputElement>('setup-account-name').value,
      ]).toEqual([['Everyday', 'Savings'], '']);
    });

    it('stopsEditingWhenTheAccountIsRemoved', () => {
      editFirstOfTwo();
      fireEvent.click(screen.getByRole('button', { name: SETUP_TEXT.removeNamed('Everyday') }));
      expect([listedNames(), screen.queryByTestId('setup-account-save')]).toEqual([
        ['Savings'],
        null,
      ]);
    });
  });

  describe('theTemplateChoice', () => {
    it('namesEachTemplateByItsLabelAndDescribesItWithItsText', () => {
      renderDialog();
      press('dialog-setup-next');
      addAccount();
      press('dialog-setup-next');
      const simple = screen.getByRole('radio', { name: TEMPLATE_LABEL.simple });
      const description = document.getElementById(simple.getAttribute('aria-describedby') ?? '');
      expect(description?.textContent).toBe(CATEGORY_TEMPLATES.simple.description);
    });
  });

  describe('theCategoriesReview', () => {
    it('keepsIncomeOnAndLetsOtherCategoriesBeSwitchedOffRenamedAndRemoved', () => {
      renderDialog();
      openCategories();
      const income = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Use Income' });
      expect(income.disabled).toBe(true);
      expect(income.checked).toBe(true);
      expect(screen.queryByRole('button', { name: 'Remove Income' })).toBeNull();

      fireEvent.click(screen.getByRole('checkbox', { name: 'Use Housing' }));
      expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Use Housing' }).checked).toBe(
        false,
      );

      const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of Housing' });
      fireEvent.change(name, { target: { value: '  Home  ' } });
      fireEvent.blur(name);
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of Home' }).value).toBe(
        'Home',
      );

      fireEvent.click(screen.getByRole('button', { name: 'Remove Home' }));
      expect(screen.queryByRole('textbox', { name: 'Name of Home' })).toBeNull();
    });

    it('putsTheOldNameBackWhenTheBoxIsLeftBlank', () => {
      renderDialog();
      openCategories();
      const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of Housing' });
      fireEvent.change(name, { target: { value: '   ' } });
      fireEvent.blur(name);
      expect(name.value).toBe('Housing');
    });

    it('commitsARenameWhenEnterIsPressed', () => {
      renderDialog();
      openCategories();
      const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name of Housing' });
      fireEvent.change(name, { target: { value: 'Home' } });
      fireEvent.keyDown(name, { key: 'Enter' });
      expect(screen.getByRole('textbox', { name: 'Name of Home' })).toBeDefined();
    });

    it('addsACategoryWithEnterAndRefusesABlankOne', () => {
      renderDialog();
      openCategories();
      fireEvent.keyDown(screen.getByTestId('setup-new-category-name'), { key: 'Enter' });
      expect(screen.getByText('Give the category a name.')).toBeDefined();
      type('setup-new-category-name', 'Pets');
      fireEvent.keyDown(screen.getByTestId('setup-new-category-name'), { key: 'Enter' });
      expect(screen.getByRole('textbox', { name: 'Name of Pets' })).toBeDefined();
    });
  });
});
