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
  accountActivity,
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
  isProfileNameTaken,
  type PreferenceCommand,
  type PreferenceFailureCode,
} from './preference-commands.js';
export {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  DEFAULT_PENDING_CLEAR_DAYS,
  DEFAULT_PENDING_DAYS,
  isPendingDays,
  isTransferWindow,
  MAX_PENDING_DAYS,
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
export {
  compilePattern,
  MAX_PATTERN_LENGTH,
  PATTERN_FAILURE,
  type PatternFailure,
} from './rules/pattern.js';
export {
  CONDITION_KIND,
  TEXT_MATCH,
  type Rule,
  type RuleCondition,
  type TextMatch,
} from './rules/rule.js';
export {
  createRuleEngine,
  type RuleEngine,
  type RuleLine,
  type RuleOutcome,
  type UnusableRule,
} from './rules/rule-engine.js';
export { orderRules, shadowedRules } from './rules/rule-order.js';
export {
  previewRules,
  RULE_COMMAND,
  RULE_FAILURE,
  type RuleCommand,
} from './rules/rule-commands.js';
export { runRules, type RuleImpact, type RulesRun } from './rules/rule-impact.js';
export type { RecategorizedLine } from './recategorize.js';
export { LINE_COMMAND, LINE_FAILURE, type LineCommand, type SplitLine } from './line-commands.js';
export { lineKey } from './transaction.js';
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
export type { LineRef, RuleMatch, Transaction, TransactionLine } from './transaction.js';
export { BUNDLED_PROFILES, profilesOf } from './import/bundled-profiles.js';
export { confirmImportCommand } from './import/confirm-import.js';
export {
  accountsUsing,
  importAccounts,
  profileOfProvider,
  stageForAccount,
  suggestAccount,
  type ImportAccount,
} from './import/import-account.js';
export { sameColumn } from './import/header-matching.js';
export { formatNameList, parseNameList } from './import/name-list.js';
export {
  readImportFile,
  readTableToMatch,
  readWithProfile,
  type ImportFile,
} from './import/import-file.js';
export {
  fileColumns,
  hasUnlistedColumn,
  seemsToNameColumns,
  type FileColumn,
} from './import/column-mapping.js';
export type { CsvTable } from './import/csv-reader.js';
export {
  IMPORT_FAILURE_CODE,
  STAGING_FAILURE_MESSAGES,
  SUSPICIOUS_MESSAGES,
  describeImportFailure,
  type ImportFailure,
  type StagingFailure,
} from './import/import-failures.js';
export {
  NULL_SEAMS,
  type ImportSeams,
  type RuleRow,
  type RulesSeam,
  type TransfersSeam,
  type TransferSuggestion,
} from './import/import-seams.js';
export {
  findTransfers,
  openLines,
  pairCandidates,
  transfersSeam,
  type TransferMatch,
} from './match-transfers.js';
export {
  AMOUNT_KIND,
  copyProfile,
  DATE_FORMAT,
  isOwnProfile,
  originOf,
  ownProfile,
  ownProfileId,
  LAYOUT_KIND,
  layoutColumns,
  MONEY_OUT_SIGN,
  type DateFormat,
  type ProfileContents,
  type ProviderProfile,
} from './import/provider-profile.js';
export {
  COVERAGE_KIND,
  canReplace,
  clearMissing,
  includeRow,
  replaceWithRow,
  keepsCategory,
  ROW_FATE,
  rowFate,
  type Coverage,
  type DraftRow,
  type ImportDraft,
  type MonthSummary,
  type RowFate,
} from './import/stage-import.js';
export type { MissingPending } from './import/missing-pending.js';
export type { PendingMatch } from './import/pending-match.js';
export { PENDING_COMMAND, PENDING_FAILURE, type PendingCommand } from './pending-commands.js';
export {
  isUnresolvedAt,
  pendingTransactions,
  type PendingTransaction,
} from './pending-transactions.js';
export {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  MAX_THRESHOLD,
  SUSPICIOUS_CODE,
  thresholdProblems,
  type SuspiciousThresholds,
  type ThresholdName,
  type SuspiciousCode,
} from './import/suspicious-checks.js';
export {
  CATEGORY_TEMPLATES,
  TEMPLATE_IDS,
  instantiateTemplate,
  type CategoryTemplate,
  type TemplateCategory,
  type TemplateId,
} from './category-templates.js';
export { copyCommands, setupFromFile, type CopiedSetup, type CopyOptions } from './copy-setup.js';
export {
  ACCOUNT_SETTINGS_FAILURE,
  type AccountSettingsFailureCode,
  type HouseholdAccountInput,
} from './account-settings.js';
export { HOUSEHOLD_CHANGE } from './changes.js';
export { HOUSEHOLD_MODULE } from './module-name.js';
