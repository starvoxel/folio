// ------------------------------
// messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text the household module adds to the setup dialog and the Accounts page. */

import type { TemplateId, TransferTreatment } from '@folio/core';

import { CATEGORY_INPUT_FAILURE, type CategoryInputFailure } from './setup-categories.js';

/** The fixed texts of the module's fields, screen and account facts. */
export const HOUSEHOLD_TEXT = {
  label: 'Household budget',
  transactions: 'Transactions',
  reporting: 'Reporting',
  rules: 'Rules & categories',
  importCsv: 'Import CSV',
  holdsTransactions: 'This account has transactions, so it can only be archived.',
  categoriesTitle: 'Choose your categories',
  templateLabel: 'Start from',
  noTemplate: 'Choose a set of categories to start from.',
  addCategoryTitle: 'Add a category',
  categoryName: 'Category name',
  categoryParent: 'Inside',
  noParent: 'A main category',
  categoriesList: 'Categories',
  useCategory: (name: string): string => `Use ${name}`,
  categoryNameOf: (name: string): string => `Name of ${name}`,
  accountProvider: 'Bank or provider (optional)',
  accountAnalysis: 'Include this account in spending analysis',
  analysisNotChosen: 'Not chosen',
  analysisYes: 'Yes',
  analysisSavings: 'No, money moved in is savings',
  analysisSpending: 'No, money moved in is spending',
  columnProvider: 'Provider',
  columnAnalysis: 'Month-end analysis',
  columnTreatment: 'Money moved in counts as',
  noProvider: 'None',
  needsChoice: 'Needs a choice',
  saveChoice: 'Save',
  included: 'Included',
  excluded: 'Excluded',
  analysisTitle: 'Analysis settings',
  analysisMissing: 'Say whether this account counts in spending analysis.',
} as const;

/** The label of each category set; the title the template itself carries is shown elsewhere. */
export const TEMPLATE_LABEL: Readonly<Record<TemplateId, string>> = {
  simple: 'Simple',
  detailed: 'Detailed household',
};

/** How money moved into an account counts, as the list and detail view say it. */
export const TREATMENT_LABEL: Readonly<Record<TransferTreatment, string>> = {
  notApplicable: 'Paired automatically',
  savings: 'Savings',
  spending: 'Spending',
};

/** The message for each reason a category was refused. */
export const CATEGORY_FAILURE_TEXT: Readonly<Record<CategoryInputFailure, string>> = {
  [CATEGORY_INPUT_FAILURE.nameEmpty]: 'Give the category a name.',
  [CATEGORY_INPUT_FAILURE.unknownParent]: 'Choose a main category to put it in.',
};
