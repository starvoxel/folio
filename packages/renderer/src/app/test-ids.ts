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
  },
  setup: {
    dialog: 'dialog-setup',
    name: 'setup-name',
    module: (module: string): string => `setup-module-${module}`,
    accountName: 'setup-account-name',
    accountProvider: 'setup-account-provider',
    accountType: 'setup-account-type',
    accountBalance: 'setup-account-balance',
    accountAnalysis: 'setup-account-analysis',
    accountAnalysisOption: (choice: string): string => `setup-account-analysis-${choice}`,
    accountAdd: 'setup-account-add',
    accounts: 'setup-accounts',
    accountRemove: (id: string): string => `setup-account-remove-${id}`,
    template: 'setup-template',
    templateOption: (template: string): string => `setup-template-${template}`,
    categories: 'setup-categories',
    categoryToggle: (id: string): string => `setup-category-toggle-${id}`,
    categoryName: (id: string): string => `setup-category-name-${id}`,
    categoryRemove: (id: string): string => `setup-category-remove-${id}`,
    newCategoryName: 'setup-new-category-name',
    newCategoryParent: 'setup-new-category-parent',
    newCategoryAdd: 'setup-new-category-add',
    importNote: 'setup-import-note',
    error: 'setup-error',
  },
  accounts: {
    list: 'accounts-list',
    row: (id: string): string => `accounts-row-${id}`,
    archived: 'accounts-archived',
    archivedList: 'accounts-archived-list',
    detail: {
      back: 'account-back',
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
      action: (action: string): string => `account-action-${action}`,
      manage: 'account-manage',
      analysisSettings: 'account-analysis-settings',
    },
  },
  dialog: {
    resetSettings: 'dialog-reset-settings',
    deleteAccount: 'dialog-delete-account',
    closePrompt: 'dialog-close-prompt',
  },
} as const;
