// ------------------------------
// file-events.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The one list of every file event the page may tell the host to log (AD-10), from the shared core
 * and each module. An event not in it is refused.
 */

import { CORE_EVENT_KIND, CORE_EVENT_PARSERS, type CoreEvent } from './core-events.js';
import {
  HOUSEHOLD_EVENT_KIND,
  HOUSEHOLD_EVENT_PARSERS,
  type HouseholdEvent,
} from './modules/household-events.js';
import { isRecord, knownValue, type EventParsers, type NameChecks } from './value-checks.js';

/** The kind of every file event. */
export const FILE_EVENT_KIND = { ...CORE_EVENT_KIND, ...HOUSEHOLD_EVENT_KIND } as const;

/**
 * What the page tells the host to log. It is a closed list of facts, never text, names or amounts,
 * so a log line cannot carry financial data whatever the page sends.
 */
export type FileEvent = CoreEvent | HouseholdEvent;

const PARSERS: EventParsers<FileEvent> = { ...CORE_EVENT_PARSERS, ...HOUSEHOLD_EVENT_PARSERS };

/**
 * Check a file event from the page against the closed list the log accepts.
 * @param value - Untrusted input.
 * @param names - The shapes of the names an event may carry.
 * @returns The event, or null when it is not one of the known events.
 */
export function checkFileEvent(value: unknown, names: NameChecks): FileEvent | null {
  if (!isRecord(value)) {
    return null;
  }
  const kind = knownValue(FILE_EVENT_KIND, value['kind']);
  return kind === undefined ? null : PARSERS[kind](value, names);
}
