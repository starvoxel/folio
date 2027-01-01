// ------------------------------
// event-log-table.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The type of a table that says how file events are logged. */

import type { LogFields } from './logger.js';

interface AnyEvent {
  readonly kind: string;
}

/** How one kind of file event is logged: its level, its fixed text and its fields. */
export interface EventLogEntry<Event extends AnyEvent> {
  readonly level: 'debug' | 'info' | 'warn';
  readonly message: string;
  readonly fields: (event: Event) => LogFields;
}

/** An entry for every kind of a group of events. */
export type EventLogTable<Events extends AnyEvent> = {
  readonly [K in Events['kind']]: EventLogEntry<Extract<Events, { readonly kind: K }>>;
};
