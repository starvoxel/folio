// ------------------------------
// core-events.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The file events of the shared core: their fields, and the check of each. */

import {
  isCount,
  isRecord,
  knownValue,
  type EventParsers,
  type NameChecks,
} from './value-checks.js';

/** Why opening a budget file failed, as the host logs it; a closed list, so no text crosses over. */
export const OPEN_FAILURE_REASON = {
  locked: 'locked',
  notFound: 'notFound',
  unreadable: 'unreadable',
  notAZip: 'notAZip',
  manifestMissing: 'manifestMissing',
  manifestInvalid: 'manifestInvalid',
  newerFormat: 'newerFormat',
  partMissing: 'partMissing',
  checksumMismatch: 'checksumMismatch',
  schemaInvalid: 'schemaInvalid',
  migrationFailed: 'migrationFailed',
} as const;

/** One of the open failure reasons. */
export type OpenFailureReason = (typeof OPEN_FAILURE_REASON)[keyof typeof OPEN_FAILURE_REASON];

/** The kind of every event of the shared core. */
export const CORE_EVENT_KIND = {
  created: 'created',
  opened: 'opened',
  openFailed: 'openFailed',
  moduleCarried: 'moduleCarried',
  referenceRefused: 'referenceRefused',
  commandRefused: 'commandRefused',
  moduleSwitched: 'moduleSwitched',
  saved: 'saved',
  saveRefused: 'saveRefused',
} as const;

/** What started a save, as the log may say it (H1.6 to H1.6.4). */
export const SAVE_TRIGGER = {
  autosave: 'autosave',
  manual: 'manual',
  close: 'close',
  monthChange: 'monthChange',
  import: 'import',
  setup: 'setup',
} as const;

/** What started a save. */
export type SaveTrigger = (typeof SAVE_TRIGGER)[keyof typeof SAVE_TRIGGER];

/** Why a save wrote nothing, as the log may say it (AD-12). */
export const SAVE_REFUSAL_REASON = {
  changedOnDisk: 'changedOnDisk',
  fileGone: 'fileGone',
  failed: 'failed',
} as const;

/** Why a save wrote nothing. */
export type SaveRefusalReason = (typeof SAVE_REFUSAL_REASON)[keyof typeof SAVE_REFUSAL_REASON];

/** The kinds of record a log line may name when a delete is refused. */
export const LOGGED_RECORD = { account: 'account', observation: 'observation' } as const;

/** One of the kinds of record a log line may name. */
export type LoggedRecord = (typeof LOGGED_RECORD)[keyof typeof LOGGED_RECORD];

/** A module found in a file, as the log may say it: its name and version, nothing else. */
export interface ModuleLog {
  readonly name: string;
  readonly version: number;
}

/** An event of the shared core: a closed list of facts, never text, names or amounts. */
export type CoreEvent =
  | { readonly kind: typeof CORE_EVENT_KIND.created }
  | {
      readonly kind: typeof CORE_EVENT_KIND.opened;
      readonly damagedLines: number;
      readonly fromBackup: boolean;
      readonly modules: readonly ModuleLog[];
    }
  | { readonly kind: typeof CORE_EVENT_KIND.openFailed; readonly reason: OpenFailureReason }
  | ({ readonly kind: typeof CORE_EVENT_KIND.moduleCarried } & ModuleLog)
  | {
      /** A delete was refused because a carried module refers to the record. */
      readonly kind: typeof CORE_EVENT_KIND.referenceRefused;
      readonly record: LoggedRecord;
      readonly id: string;
      readonly module: string;
    }
  | {
      /** A command was refused because its module is not active in this budget. */
      readonly kind: typeof CORE_EVENT_KIND.commandRefused;
      readonly module: string;
      /** The command's kind, never what it held. */
      readonly command: string;
    }
  | {
      /** A module was switched on or off in the open budget. */
      readonly kind: typeof CORE_EVENT_KIND.moduleSwitched;
      readonly module: string;
      readonly on: boolean;
    }
  | { readonly kind: typeof CORE_EVENT_KIND.saved; readonly trigger: SaveTrigger }
  | {
      readonly kind: typeof CORE_EVENT_KIND.saveRefused;
      readonly trigger: SaveTrigger;
      readonly reason: SaveRefusalReason;
    };

/**
 * @param value - Untrusted input.
 * @param names - The shapes of names.
 * @returns A module's name and version when the name is a module name and the version a positive
 * integer, so a log line can carry it; otherwise null.
 */
function parseModuleLog(value: unknown, names: NameChecks): ModuleLog | null {
  if (!isRecord(value)) {
    return null;
  }
  const { name, version } = value;
  return names.isModuleName(name) && isCount(version) && version >= 1 ? { name, version } : null;
}

/**
 * @param value - Untrusted input.
 * @param names - The shapes of names, and how many modules a file can list.
 * @returns The list of modules, or null when it is not a short list of valid ones.
 */
function parseModuleLogs(value: unknown, names: NameChecks): readonly ModuleLog[] | null {
  if (!Array.isArray(value) || value.length > names.maxModules) {
    return null;
  }
  const modules = value.map((module) => parseModuleLog(module, names));
  return modules.every((module) => module !== null) ? modules : null;
}

/** The check of each event of the shared core. */
export const CORE_EVENT_PARSERS: EventParsers<CoreEvent> = {
  created: () => ({ kind: CORE_EVENT_KIND.created }),
  opened: (fields, names) => {
    const { damagedLines, fromBackup } = fields;
    const modules = parseModuleLogs(fields['modules'], names);
    return isCount(damagedLines) && typeof fromBackup === 'boolean' && modules !== null
      ? { kind: CORE_EVENT_KIND.opened, damagedLines, fromBackup, modules }
      : null;
  },
  openFailed: (fields) => {
    const reason = knownValue(OPEN_FAILURE_REASON, fields['reason']);
    return reason === undefined ? null : { kind: CORE_EVENT_KIND.openFailed, reason };
  },
  moduleCarried: (fields, names) => {
    const module = parseModuleLog(fields, names);
    return module === null ? null : { kind: CORE_EVENT_KIND.moduleCarried, ...module };
  },
  referenceRefused: (fields, names) => {
    const { id, module } = fields;
    const record = knownValue(LOGGED_RECORD, fields['record']);
    return record !== undefined && names.isId(id) && names.isModuleName(module)
      ? { kind: CORE_EVENT_KIND.referenceRefused, record, id, module }
      : null;
  },
  commandRefused: (fields, names) => {
    const { module, command } = fields;
    return names.isModuleName(module) && names.isCommandKind(command)
      ? { kind: CORE_EVENT_KIND.commandRefused, module, command }
      : null;
  },
  moduleSwitched: (fields, names) => {
    const { module, on } = fields;
    return names.isModuleName(module) && typeof on === 'boolean'
      ? { kind: CORE_EVENT_KIND.moduleSwitched, module, on }
      : null;
  },
  saved: (fields) => {
    const trigger = knownValue(SAVE_TRIGGER, fields['trigger']);
    return trigger === undefined ? null : { kind: CORE_EVENT_KIND.saved, trigger };
  },
  saveRefused: (fields) => {
    const trigger = knownValue(SAVE_TRIGGER, fields['trigger']);
    const reason = knownValue(SAVE_REFUSAL_REASON, fields['reason']);
    return trigger === undefined || reason === undefined
      ? null
      : { kind: CORE_EVENT_KIND.saveRefused, trigger, reason };
  },
};
