// ------------------------------
// index.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The public entry point of `core`: everything other packages may import from it. */

export { FolioError, type FolioErrorOptions } from './support/folio-error.js';
export { type Brand } from './support/brand.js';
export {
  err,
  mapResult,
  ok,
  unwrapResult,
  type Err,
  type Ok,
  type ParseFailure,
  type Result,
} from './support/result.js';
export {
  idSchema,
  localDateSchema,
  moneySchema,
  parseWithSchema,
  yearMonthSchema,
  type ValidationFailure,
  type ValidationIssue,
} from './support/schema.js';
export { currentMonth, fixedClock, type Clock } from './domain/clock.js';
export { systemClock } from './domain/system-clock.js';
export { id, newId, parseId, type Id, type IdSource } from './domain/id.js';
export {
  addMonths,
  daysInMonth,
  firstDayOf,
  isLeapYear,
  lastDayOf,
  localDate,
  localDateParts,
  parseLocalDate,
  parseYearMonth,
  yearMonth,
  yearMonthFromParts,
  yearMonthOf,
  type DateParseCode,
  type DateParts,
  type LocalDate,
  type YearMonth,
} from './domain/local-date.js';
export {
  MAX_MONEY_CENTS,
  ZERO_MONEY,
  addMoney,
  isMoney,
  money,
  moneyToDecimalString,
  negateMoney,
  parseMoney,
  subtractMoney,
  sumMoney,
  type Money,
  type MoneyParseCode,
} from './domain/money.js';
export { createStore, type Store } from './state/store.js';
export {
  DEFAULT_MACHINE_SETTINGS,
  THEME_PREFERENCES,
  readMachineSettings,
  type MachineSettings,
  type ThemePreference,
} from './settings/machine-settings.js';
export {
  ACCOUNT_TYPES,
  enteredBalance,
  isArchived,
  isLiability,
  storedBalance,
  type Account,
  type AccountType,
  type ArchivePeriod,
  type StartingBalance,
} from './shared/account.js';
export {
  TRANSFER_TREATMENT,
  accountDefaults,
  type CountsAs,
  type AccountDefaults,
  type HouseholdAccount,
  type TransferTreatment,
} from './modules/household/household-account.js';
export {
  latestAtOrBefore,
  OBSERVATION_SOURCE,
  observationsFor,
  type Observation,
  type ObservationSource,
  type ObservationSubject,
} from './shared/observation.js';
export { isIncludedInMonth } from './shared/account-rules.js';
export {
  INCOME_CATEGORY_ID,
  INCOME_CATEGORY_NAME,
  type Category,
} from './modules/household/category.js';
export {
  createBudget,
  type BudgetModel,
  type HouseholdSettings,
  type SetupState,
  type SetupStep,
} from './budget/model.js';
export {
  applyChangeSet,
  invertChangeSet,
  monthsStoppingUndo,
  PART_KIND,
  type ChangePart,
  type ChangeSet,
  type EntityChange,
  type Placed,
} from './commands/change-set.js';
export { COMMAND_KIND } from './commands/command-kind.js';
export {
  type AccountChanges,
  type HouseholdAccountInput,
  type Command,
  type CommandContext,
  type CommandFailure,
  type CommandKind,
} from './commands/command.js';
export { FAILURE } from './commands/failure.js';
export { applyCommand, type CommandOutcome } from './commands/apply-command.js';
export { checkLocks, type MonthLockedFailure } from './commands/lock-guard.js';
export { decodeFolio, encodeFolio } from './file/codec.js';
export type {
  CarriedModule,
  CarriedModulePart,
  CarriedModules,
  CarriedParts,
  DecodeOptions,
  DecodeOutcome,
  EncodeOptions,
  ModuleReport,
} from './file/codec.js';
export type { Digest } from './file/digest.js';
export { DECODE_FAILURE_CODE, type DamagedLine, type DecodeFailure } from './file/failures.js';
export {
  FORMAT_VERSION,
  MAX_MODULES,
  MODULE_NAME_PATTERN,
  SHARED_MODULE,
} from './file/manifest.js';
export { modulesMentioning } from './file/carried-references.js';
export { KNOWN_MODULES, MODULE, type ModuleSupport } from './file/modules.js';
export { MIGRATIONS, runMigrations, type MigrationStep, type RawParts } from './file/migrations.js';
export {
  closeItemsFor,
  createModuleRegistry,
  definitionOf,
  modulesReferencing,
  PART_REGISTRY,
  publishedFunction,
  SHIPPED_REGISTRY,
  type ModuleDefinition,
  type ModuleRegistry,
} from './file/module-registry.js';
export {
  REFERENCEABLE_KIND,
  type CloseItem,
  type CloseParticipant,
  type PublishedFunction,
  type ReferenceableKind,
  type ReferenceDeclaration,
} from './shared/module-contract.js';
export { type PartKind, type PartSpec } from './file/parts.js';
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
} from './modules/household/account-balance.js';
export {
  PREFERENCE_COMMAND,
  PREFERENCE_FAILURE,
  type PreferenceCommand,
  type PreferenceFailureCode,
} from './modules/household/preference-commands.js';
export {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  isTransferWindow,
  MAX_TRANSFER_WINDOW_DAYS,
  type HouseholdPreferences,
} from './modules/household/household-preferences.js';
export {
  TRANSFER_COMMAND,
  TRANSFER_FAILURE,
  type TransferCommand,
  type TransferFailureCode,
} from './modules/household/transfer-commands.js';
export {
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  type PairDecision,
  type TransferDecision,
  type TransferDestination,
  type TransferOut,
} from './modules/household/transfer-decision.js';
export {
  compilePattern,
  MAX_PATTERN_LENGTH,
  PATTERN_FAILURE,
  type PatternFailure,
} from './modules/household/rules/pattern.js';
export {
  CONDITION_KIND,
  TEXT_MATCH,
  type Rule,
  type RuleCondition,
  type TextMatch,
} from './modules/household/rules/rule.js';
export {
  createRuleEngine,
  type RuleEngine,
  type RuleLine,
  type RuleMatch,
  type RuleOutcome,
  type UnusableRule,
} from './modules/household/rules/rule-engine.js';
export { orderRules, shadowedRules } from './modules/household/rules/rule-order.js';
export { lineKey } from './modules/household/transaction.js';
export { transferAnswers, type TransferAnswers } from './modules/household/transfer-answers.js';
export {
  suggestPairs,
  undecidedLines,
  type FileLine,
  type PairableLine,
  type PairSearch,
  type PairSuggestion,
} from './modules/household/suggest-pairs.js';
export {
  CATEGORY_COMMAND,
  CATEGORY_FAILURE,
  type CategoryCommand,
} from './modules/household/category-commands.js';
export {
  TRANSACTION_COMMAND,
  TRANSACTION_FAILURE,
  type TransactionCommand,
} from './modules/household/transaction-commands.js';
export {
  EXCLUDED_REASON,
  TREATMENT,
  classifyMonth,
  type ClassifiedLine,
  type ExcludedReason,
  type Treatment,
} from './modules/household/classify.js';
export type { LineRef, Transaction } from './modules/household/transaction.js';
export { BUNDLED_PROFILES, profilesOf } from './modules/household/import/bundled-profiles.js';
export { confirmImportCommand } from './modules/household/import/confirm-import.js';
export {
  accountsUsing,
  importAccounts,
  profileOfProvider,
  stageForAccount,
  suggestAccount,
  type ImportAccount,
} from './modules/household/import/import-account.js';
export { sameColumn } from './modules/household/import/header-matching.js';
export { formatNameList, parseNameList } from './modules/household/import/name-list.js';
export { readImportFile, type ImportFile } from './modules/household/import/import-file.js';
export {
  IMPORT_FAILURE_CODE,
  STAGING_FAILURE_MESSAGES,
  SUSPICIOUS_MESSAGES,
  describeImportFailure,
  type ImportFailure,
  type StagingFailure,
} from './modules/household/import/import-failures.js';
export {
  NULL_SEAMS,
  type ImportSeams,
  type TransfersSeam,
  type TransferSuggestion,
} from './modules/household/import/import-seams.js';
export {
  findTransfers,
  openLines,
  pairCandidates,
  transfersSeam,
  type TransferMatch,
} from './modules/household/match-transfers.js';
export {
  AMOUNT_KIND,
  copyProfile,
  DATE_FORMAT,
  isOwnProfile,
  originOf,
  LAYOUT_KIND,
  layoutColumns,
  MONEY_OUT_SIGN,
  type DateFormat,
  type ProviderProfile,
} from './modules/household/import/provider-profile.js';
export {
  COVERAGE_KIND,
  includeRow,
  type Coverage,
  type DraftRow,
  type ImportDraft,
  type MonthSummary,
} from './modules/household/import/stage-import.js';
export {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  MAX_THRESHOLD,
  SUSPICIOUS_CODE,
  thresholdProblems,
  type SuspiciousThresholds,
  type ThresholdName,
  type SuspiciousCode,
} from './modules/household/import/suspicious-checks.js';
export {
  CATEGORY_TEMPLATES,
  TEMPLATE_IDS,
  instantiateTemplate,
  type CategoryTemplate,
  type TemplateCategory,
  type TemplateId,
} from './modules/household/category-templates.js';
export {
  COPY_FROM_FILE_COPIES_RULES,
  categoriesFromFile,
  type CopyOptions,
} from './modules/household/copy-categories.js';
