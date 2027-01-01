// ------------------------------
// test-ids.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The `data-testid` values the UI exposes to tests, defined once so a label change never breaks a
 * test (AD-15).
 */

import type { ThemePreference } from '@folio/core';

import type { PageId } from './pages.js';

/** The ids of the add-account form, which the setup dialog and the Accounts page both show. */
export interface AccountFormIds {
  readonly name: string;
  readonly provider: string;
  readonly type: string;
  readonly balance: string;
  readonly analysis: string;
  readonly analysisOption: (choice: string) => string;
  readonly add: string;
  readonly save: string;
  readonly cancel: string;
}

/**
 * @param prefix - The area and the form, such as `setup-account`.
 * @returns The ids of each field and button of one add-account form.
 */
function accountFormIds(prefix: string): AccountFormIds {
  return {
    name: `${prefix}-name`,
    provider: `${prefix}-provider`,
    type: `${prefix}-type`,
    balance: `${prefix}-balance`,
    analysis: `${prefix}-analysis`,
    analysisOption: (choice) => `${prefix}-analysis-${choice}`,
    add: `${prefix}-add`,
    save: `${prefix}-save`,
    cancel: `${prefix}-cancel`,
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

/**
 * The `data-testid` convention: lower-case kebab-case, area first, then the thing, for example
 * `nav-overview`, `topbar-undo`, `settings-theme-dark`, `dialog-reset-settings-confirm`. Ids are
 * stable names for test tooling (AD-15); they never change because a label does. A control that
 * tests need gets one id in this file and nowhere else.
 */
export const testIds = {
  nav: (page: PageId): string => `nav-${page}`,
  page: (page: PageId): string => `page-${page}`,
  topBar: {
    menu: 'topbar-menu',
    navigation: 'topbar-navigation',
    menuItem: (command: string): string => `topbar-menu-${command}`,
    fileName: 'topbar-file-name',
    saveStatus: 'topbar-save-status',
    saveNotice: 'topbar-save-notice',
    undo: 'topbar-undo',
    redo: 'topbar-redo',
    importCsv: 'topbar-import-csv',
    month: 'topbar-month',
  },
  settings: {
    theme: 'settings-theme',
    themeOption: (theme: ThemePreference): string => `settings-theme-${theme}`,
    reset: 'settings-reset',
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
    dialog: 'dialog-setup',
    name: 'setup-name',
    module: (module: string): string => `setup-module-${module}`,
    accountForm: accountFormIds('setup-account'),
    accounts: 'setup-accounts',
    accountRemove: (id: string): string => `setup-account-remove-${id}`,
    accountEdit: (id: string): string => `setup-account-edit-${id}`,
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
    error: 'setup-error',
  },
  importCsv: {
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
  accounts: {
    add: 'accounts-add',
    addForm: accountFormIds('accounts-new'),
    addError: 'accounts-new-error',
    list: 'accounts-list',
    row: (id: string): string => `accounts-row-${id}`,
    archived: 'accounts-archived',
    archivedList: 'accounts-archived-list',
    detail: {
      back: 'account-back',
      importCsv: 'account-import-csv',
      pending: 'account-pending',
      pendingRemove: (row: number): string => `account-pending-remove-${String(row)}`,
      pendingKeep: (row: number): string => `account-pending-keep-${String(row)}`,
      pendingError: 'account-pending-error',
      pendingStatus: 'account-pending-status',
      error: 'account-error',
      type: 'account-type',
      balance: 'account-balance',
      dataThrough: 'account-data-through',
      provider: 'account-provider',
      analysis: 'account-analysis',
      treatment: 'account-treatment',
      status: 'account-status',
      balanceInput: 'account-balance-input',
      balanceSave: 'account-balance-save',
      balanceChange: 'account-balance-change',
      balanceCancel: 'account-balance-cancel',
      action: (action: string): string => `account-action-${action}`,
      manage: 'account-manage',
      analysisSettings: 'account-analysis-settings',
      choice: {
        analysis: 'account-choice-analysis',
        analysisOption: (choice: string): string => `account-choice-analysis-${choice}`,
        save: 'account-choice-save',
      },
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
  dialog: {
    resetSettings: 'dialog-reset-settings',
    deleteAccount: 'dialog-delete-account',
    deleteProfile: 'dialog-delete-profile',
    closePrompt: 'dialog-close-prompt',
  },
} as const;
