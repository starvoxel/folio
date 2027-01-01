// ------------------------------
// file-event-log.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The one list of how every file event is logged, from the shared core and each module. */

import type { FileEvent } from '@folio/host-api';

import { CORE_EVENT_LOG } from './core-event-log.js';
import type { EventLogEntry, EventLogTable } from './event-log-table.js';
import type { Logger } from './logger.js';
import { HOUSEHOLD_EVENT_LOG } from './modules/household-event-log.js';

type EventKind = FileEvent['kind'];
type EventOf<K extends EventKind> = Extract<FileEvent, { kind: K }>;

/**
 * Every file event and how it is logged. The text is fixed and the fields come from a closed list,
 * so a line carries no name, path or amount whatever the page sent (AD-10).
 */
export const FILE_EVENT_LOG: EventLogTable<FileEvent> = {
  ...CORE_EVENT_LOG,
  ...HOUSEHOLD_EVENT_LOG,
};

/**
 * Write the log line for a file event the page reported.
 * @param logger - The logger.
 * @param event - A validated event.
 */
export function logFileEvent<K extends EventKind>(logger: Logger, event: EventOf<K>): void {
  const entry: EventLogEntry<EventOf<K>> = FILE_EVENT_LOG[event.kind];
  logger[entry.level](entry.message, entry.fields(event));
}
