// ------------------------------
// household-event-log.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** How each file event of the household module is logged. */

import { HOUSEHOLD_EVENT_KIND, type HouseholdEvent } from '@folio/host-api';

import type { EventLogTable } from '../event-log-table.js';

/** The level, text and fields of each event of the household module. */
export const HOUSEHOLD_EVENT_LOG: EventLogTable<HouseholdEvent> = {
  [HOUSEHOLD_EVENT_KIND.transfersMatched]: {
    level: 'debug',
    message: 'searched for transfers',
    fields: (event) => ({
      suggested: event.suggested,
      locked: event.locked,
      milliseconds: event.milliseconds,
    }),
  },
  [HOUSEHOLD_EVENT_KIND.transferMatchFailed]: {
    level: 'warn',
    message: 'could not search for transfers',
    fields: () => ({}),
  },
  [HOUSEHOLD_EVENT_KIND.transferRefused]: {
    level: 'info',
    message: 'refused a decision about a transfer',
    fields: (event) => ({ reason: event.reason }),
  },
  [HOUSEHOLD_EVENT_KIND.rulesRun]: {
    level: 'debug',
    message: 'ran the categorization rules',
    fields: (event) => ({
      rows: event.rows,
      categorized: event.categorized,
      milliseconds: event.milliseconds,
    }),
  },
  [HOUSEHOLD_EVENT_KIND.rulesRunFailed]: {
    level: 'warn',
    message: 'could not run the categorization rules',
    fields: () => ({}),
  },
  [HOUSEHOLD_EVENT_KIND.ruleSkipped]: {
    level: 'warn',
    message: 'skipped a categorization rule',
    fields: (event) => ({ rule: event.id, reason: event.reason }),
  },
  [HOUSEHOLD_EVENT_KIND.pendingImported]: {
    level: 'info',
    message: 'imported pending transactions',
    fields: (event) => ({
      added: event.added,
      replaced: event.replaced,
      cleared: event.cleared,
      leftOut: event.leftOut,
    }),
  },
  [HOUSEHOLD_EVENT_KIND.pendingSettled]: {
    level: 'info',
    message: 'settled a pending transaction',
    fields: (event) => ({ outcome: event.outcome }),
  },
  [HOUSEHOLD_EVENT_KIND.pendingRefused]: {
    level: 'info',
    message: 'refused a change to a pending transaction',
    fields: (event) => ({ reason: event.reason }),
  },
};
