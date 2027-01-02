// ------------------------------
// file-event-log.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The table of every file event kind and its log line, so a new kind or field cannot be logged
 * without an entry here.
 */

import { FILE_EVENT_KIND, type FileEvent } from '@folio/host-api';

import type { LogFields, Logger } from './logger.js';

type EventKind = FileEvent['kind'];
type EventOf<K extends EventKind> = Extract<FileEvent, { kind: K }>;

/** How one kind of file event is logged: its level, its fixed text and its fields. */
export interface FileEventLogEntry<K extends EventKind> {
  readonly level: 'debug' | 'info' | 'warn';
  readonly message: string;
  readonly fields: (event: EventOf<K>) => LogFields;
}

/**
 * Every file event and how it is logged. The text is fixed here and the fields come from a closed
 * list, so a line carries no name, path or amount whatever the page sent (AD-10). Tests read the
 * level and message from this map, and a new event kind needs an entry.
 */
export const FILE_EVENT_LOG: { readonly [K in EventKind]: FileEventLogEntry<K> } = {
  [FILE_EVENT_KIND.created]: {
    level: 'info',
    message: 'created a budget file',
    fields: () => ({}),
  },
  [FILE_EVENT_KIND.opened]: {
    level: 'info',
    message: 'opened a budget file',
    fields: (event) => ({
      damagedLines: event.damagedLines,
      fromBackup: event.fromBackup,
      modules: event.modules.map((module) => `${module.name}@${String(module.version)}`).join(','),
    }),
  },
  [FILE_EVENT_KIND.openFailed]: {
    level: 'warn',
    message: 'could not open a budget file',
    fields: (event) => ({ reason: event.reason }),
  },
  [FILE_EVENT_KIND.moduleCarried]: {
    level: 'warn',
    message: 'carried a module this app cannot read',
    fields: (event) => ({ module: event.name, version: event.version }),
  },
  [FILE_EVENT_KIND.referenceRefused]: {
    level: 'info',
    message: 'refused to delete a record a carried module refers to',
    fields: (event) => ({ record: event.record, id: event.id, module: event.module }),
  },
  [FILE_EVENT_KIND.moduleSwitched]: {
    level: 'info',
    message: 'switched a module on or off',
    fields: (event) => ({ module: event.module, on: event.on }),
  },
  [FILE_EVENT_KIND.commandRefused]: {
    level: 'info',
    message: 'refused a command of a module that is not active',
    fields: (event) => ({ module: event.module, command: event.command }),
  },
  [FILE_EVENT_KIND.saved]: {
    level: 'info',
    message: 'saved a budget file',
    fields: (event) => ({ trigger: event.trigger }),
  },
  [FILE_EVENT_KIND.saveRefused]: {
    level: 'warn',
    message: 'did not save a budget file',
    fields: (event) => ({ trigger: event.trigger, reason: event.reason }),
  },
  [FILE_EVENT_KIND.transfersMatched]: {
    level: 'debug',
    message: 'searched for transfers',
    fields: (event) => ({
      suggested: event.suggested,
      locked: event.locked,
      milliseconds: event.milliseconds,
    }),
  },
  [FILE_EVENT_KIND.transferMatchFailed]: {
    level: 'warn',
    message: 'could not search for transfers',
    fields: () => ({}),
  },
  [FILE_EVENT_KIND.transferRefused]: {
    level: 'info',
    message: 'refused a decision about a transfer',
    fields: (event) => ({ reason: event.reason }),
  },
  [FILE_EVENT_KIND.rulesRun]: {
    level: 'debug',
    message: 'ran the categorization rules',
    fields: (event) => ({
      rows: event.rows,
      categorized: event.categorized,
      milliseconds: event.milliseconds,
    }),
  },
  [FILE_EVENT_KIND.rulesRunFailed]: {
    level: 'warn',
    message: 'could not run the categorization rules',
    fields: () => ({}),
  },
  [FILE_EVENT_KIND.ruleSkipped]: {
    level: 'warn',
    message: 'skipped a categorization rule',
    fields: (event) => ({ rule: event.id, reason: event.reason }),
  },
  [FILE_EVENT_KIND.pendingImported]: {
    level: 'info',
    message: 'imported pending transactions',
    fields: (event) => ({
      added: event.added,
      replaced: event.replaced,
      cleared: event.cleared,
      leftOut: event.leftOut,
    }),
  },
  [FILE_EVENT_KIND.pendingSettled]: {
    level: 'info',
    message: 'settled a pending transaction',
    fields: (event) => ({ outcome: event.outcome }),
  },
  [FILE_EVENT_KIND.pendingRefused]: {
    level: 'info',
    message: 'refused a change to a pending transaction',
    fields: (event) => ({ reason: event.reason }),
  },
};

/**
 * Write the log line for a file event the page reported.
 * @param logger - The logger.
 * @param event - A validated event.
 */
export function logFileEvent<K extends EventKind>(logger: Logger, event: EventOf<K>): void {
  const entry: FileEventLogEntry<K> = FILE_EVENT_LOG[event.kind];
  logger[entry.level](entry.message, entry.fields(event));
}
