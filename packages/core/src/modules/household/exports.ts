// ------------------------------
// exports.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the household module offers the app outside the core: the renderer and the tests. */

export {
  TRANSFER_TREATMENT,
  accountDefaults,
  type CountsAs,
  type AccountDefaults,
  type HouseholdAccount,
  type TransferTreatment,
} from './household-account.js';
export { INCOME_CATEGORY_ID, INCOME_CATEGORY_NAME, type Category } from './category.js';
export {
  BALANCE_KIND,
  BALANCE_SOURCE,
  accountDetail,
  coveredThrough,
  currentBalance,
  pickableAccounts,
  snapshotAccountSettings,
  type AccountActivity,
  type AccountDetail,
  type AccountSettingsSnapshot,
  type BalanceSource,
  type CurrentBalance,
  type KnownBalance,
  type PostedAmount,
} from './account-balance.js';
export {
  PREFERENCE_COMMAND,
  PREFERENCE_FAILURE,
  type PreferenceCommand,
} from './preference-commands.js';
export {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  MAX_TRANSFER_WINDOW_DAYS,
  type HouseholdPreferences,
} from './household-preferences.js';
export {
  TRANSFER_COMMAND,
  TRANSFER_FAILURE,
  type TransferCommand,
  type TransferFailureCode,
} from './transfer-commands.js';
export {
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  type PairDecision,
  type TransferDecision,
  type TransferDestination,
  type TransferOut,
} from './transfer-decision.js';
export { transferAnswers, type TransferAnswers } from './transfer-answers.js';
export {
  suggestPairs,
  undecidedLines,
  type FileLine,
  type PairableLine,
  type PairSearch,
  type PairSuggestion,
} from './suggest-pairs.js';
export { CATEGORY_COMMAND, CATEGORY_FAILURE, type CategoryCommand } from './category-commands.js';
export {
  TRANSACTION_COMMAND,
  TRANSACTION_FAILURE,
  type TransactionCommand,
} from './transaction-commands.js';
export {
  EXCLUDED_REASON,
  TREATMENT,
  classifyMonth,
  type ClassifiedLine,
  type ExcludedReason,
  type Treatment,
} from './classify.js';
export type { LineRef } from './transaction.js';
export {
  CATEGORY_TEMPLATES,
  TEMPLATE_IDS,
  instantiateTemplate,
  type CategoryTemplate,
  type TemplateCategory,
  type TemplateId,
} from './category-templates.js';
export {
  COPY_FROM_FILE_COPIES_RULES,
  categoriesFromFile,
  type CopyOptions,
} from './copy-categories.js';
export {
  ACCOUNT_SETTINGS_FAILURE,
  type AccountSettingsFailureCode,
  type HouseholdAccountInput,
} from './account-settings.js';
export { HOUSEHOLD_CHANGE } from './changes.js';
export { HOUSEHOLD_MODULE } from './module-name.js';
