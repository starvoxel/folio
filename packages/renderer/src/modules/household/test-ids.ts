// ------------------------------
// test-ids.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The `data-testid` values of the household module, by the convention of the app's `testIds`. */

import type { ModuleFieldId } from '../../app/test-ids.js';

/** The ids of the module's fields in an account form. */
export interface AccountFieldIds {
  readonly provider: string;
  readonly analysis: string;
  readonly analysisOption: (choice: string) => string;
}

/**
 * @param field - Names a field of the form.
 * @returns The ids of the module's fields in it.
 */
export function accountFieldIds(field: ModuleFieldId): AccountFieldIds {
  return {
    provider: field('provider'),
    analysis: field('analysis'),
    analysisOption: (choice) => field(`analysis-${choice}`),
  };
}

/** The ids of the fields of a provider profile, which Settings and the import dialog both show. */
export interface ProfileFieldIds {
  readonly field: (name: string) => string;
  readonly descriptionColumn: (index: number) => string;
}

/**
 * @param prefix - The area and the form, such as `settings-profile`.
 * @returns The ids of the fields of one form.
 */
function profileFieldIds(prefix: string): ProfileFieldIds {
  return {
    field: (name) => `${prefix}-field-${kebab(name)}`,
    descriptionColumn: (index) => `${prefix}-description-column-${String(index)}`,
  };
}

/**
 * @param name - A camelCase name, such as a field's.
 * @returns The name in kebab-case.
 */
function kebab(name: string): string {
  return name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
}

/** Every test id of the module, apart from its fields in an account form. */
export const householdIds = {
  settings: {
    thresholds: {
      field: (name: string): string => `settings-threshold-${kebab(name)}`,
      save: 'settings-threshold-save',
      reset: 'settings-threshold-reset',
      saved: 'settings-threshold-saved',
      error: 'settings-threshold-error',
    },
    transfers: {
      window: 'settings-transfer-window',
      save: 'settings-transfer-window-save',
      saved: 'settings-transfer-window-saved',
    },
    pending: {
      match: 'settings-pending-match',
      wait: 'settings-pending-wait',
      clearing: 'settings-pending-clearing',
      clear: 'settings-pending-clear',
      save: 'settings-pending-save',
      reset: 'settings-pending-reset',
      saved: 'settings-pending-saved',
      error: 'settings-pending-error',
    },
    profile: {
      list: 'settings-profiles',
      row: (id: string): string => `settings-profile-${id}`,
      back: 'settings-profile-back',
      source: 'settings-profile-source',
      fact: (name: string): string => `settings-profile-fact-${name}`,
      ...profileFieldIds('settings-profile'),
      copy: 'settings-profile-copy',
      edit: 'settings-profile-edit',
      delete: 'settings-profile-delete',
      save: 'settings-profile-save',
      cancel: 'settings-profile-cancel',
      notSaved: 'settings-profile-not-saved',
      takesAccounts: 'settings-profile-takes-accounts',
      error: 'settings-profile-error',
    },
  },
  setup: {
    template: 'setup-template',
    templateOption: (template: string): string => `setup-template-${template}`,
    categories: 'setup-categories',
    categoryToggle: (id: string): string => `setup-category-toggle-${id}`,
    categoryName: (id: string): string => `setup-category-name-${id}`,
    categoryRemove: (id: string): string => `setup-category-remove-${id}`,
    newCategoryName: 'setup-new-category-name',
    newCategoryParent: 'setup-new-category-parent',
    newCategoryAdd: 'setup-new-category-add',
    importNow: 'setup-import-now',
  },
  importCsv: {
    command: 'topbar-import-csv',
    dialog: 'dialog-import',
    dropOverlay: 'import-drop-overlay',
    chooseFile: 'import-choose-file',
    fileProblem: 'import-file-problem',
    file: 'import-file',
    mapping: {
      ...profileFieldIds('import-format'),
      samples: 'import-format-samples',
      unreadable: 'import-format-unreadable',
      notReady: 'import-format-not-ready',
    },
    provider: 'import-provider',
    account: 'import-account',
    noAccounts: 'import-no-accounts',
    refused: 'import-refused',
    warning: (warning: string): string => `import-warning-${warning}`,
    summary: 'import-summary',
    transactions: 'import-transactions',
    months: 'import-months',
    rows: 'import-rows',
    row: (line: number): string => `import-row-${String(line)}`,
    keep: (line: number): string => `import-keep-${String(line)}`,
    replace: (line: number): string => `import-replace-${String(line)}`,
    missing: 'import-missing',
    clear: (index: number): string => `import-clear-${String(index)}`,
    added: 'import-added',
    waiting: 'import-waiting',
  },
  account: {
    importCsv: 'account-import-csv',
    pending: 'account-pending',
    pendingRemove: (row: number): string => `account-pending-remove-${String(row)}`,
    pendingKeep: (row: number): string => `account-pending-keep-${String(row)}`,
    pendingError: 'account-pending-error',
    pendingStatus: 'account-pending-status',
    provider: 'account-provider',
    analysis: 'account-analysis',
    treatment: 'account-treatment',
    analysisSettings: 'account-analysis-settings',
    choice: {
      analysis: 'account-choice-analysis',
      analysisOption: (choice: string): string => `account-choice-analysis-${choice}`,
      save: 'account-choice-save',
    },
  },
  transfers: {
    list: 'transfers-list',
    status: 'transfers-status',
    error: 'transfers-error',
    confirm: (row: number): string => `transfers-confirm-${String(row)}`,
    dismiss: (row: number): string => `transfers-dismiss-${String(row)}`,
    undo: (row: number): string => `transfers-undo-${String(row)}`,
    lines: 'transfers-lines',
    open: (row: number): string => `transfers-open-${String(row)}`,
    back: 'transfers-back',
    fact: (name: string): string => `transfers-fact-${name}`,
    candidates: 'transfers-candidates',
    pair: (row: number): string => `transfers-pair-${String(row)}`,
    countsAs: 'transfers-counts-as',
    countsAsOption: (choice: string): string => `transfers-counts-as-${choice}`,
    mark: 'transfers-mark',
  },
  deleteProfile: 'dialog-delete-profile',
} as const;
