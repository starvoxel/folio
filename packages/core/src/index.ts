// ------------------------------
// index.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The public entry point of `core`: everything other packages may import from it. */

// Brings in the types each module adds to the core's own; it names no value, so nothing starts.
import type {} from './startup.js';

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
  latestAtOrBefore,
  OBSERVATION_SOURCE,
  observationsFor,
  type Observation,
  type ObservationSource,
  type ObservationSubject,
} from './shared/observation.js';
export { isIncludedInMonth } from './shared/account-rules.js';
export {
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
export { COMMAND_KIND, COMMAND_KIND_PATTERN } from './commands/command-kind.js';
export {
  type AccountChanges,
  type Command,
  type CommandContext,
  type CommandFailure,
  type CommandKind,
} from './commands/command.js';
export { FAILURE } from './commands/failure.js';
export { applyCommand, type CommandOutcome } from './commands/apply-command.js';
export { activeModules } from './commands/module-state.js';
export { checkLocks, type MonthLockedFailure } from './commands/lock-guard.js';
export { decodeFolio, encodeFolio } from './file/codec.js';
export type {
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
export type {
  CarriedModule,
  CarriedModulePart,
  CarriedModules,
  ModuleSupport,
} from './file/modules.js';
export { MIGRATIONS, runMigrations, type MigrationStep, type RawParts } from './file/migrations.js';
export {
  closeItemsFor,
  createModuleRegistry,
  definitionOf,
  modulesReferencing,
  publishedFunction,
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
export { createBudget } from './budget/create-budget.js';
export type { ModuleAccountInput } from './module-host/module-types.js';
export { startModules, type CoreModule, type ModuleHost } from './module-host/module-host.js';
export * from './modules/household/exports.js';
export * from './modules/networth/exports.js';
