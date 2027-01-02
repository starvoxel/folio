// ------------------------------
// core-event-log.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** How each file event of the shared core is logged. */

import { CORE_EVENT_KIND, type CoreEvent } from '@folio/host-api';

import type { EventLogTable } from './event-log-table.js';

/** The level, text and fields of each event of the shared core. */
export const CORE_EVENT_LOG: EventLogTable<CoreEvent> = {
  [CORE_EVENT_KIND.created]: {
    level: 'info',
    message: 'created a budget file',
    fields: () => ({}),
  },
  [CORE_EVENT_KIND.opened]: {
    level: 'info',
    message: 'opened a budget file',
    fields: (event) => ({
      damagedLines: event.damagedLines,
      fromBackup: event.fromBackup,
      modules: event.modules.map((module) => `${module.name}@${String(module.version)}`).join(','),
    }),
  },
  [CORE_EVENT_KIND.openFailed]: {
    level: 'warn',
    message: 'could not open a budget file',
    fields: (event) => ({ reason: event.reason }),
  },
  [CORE_EVENT_KIND.moduleCarried]: {
    level: 'warn',
    message: 'carried a module this app cannot read',
    fields: (event) => ({ module: event.name, version: event.version }),
  },
  [CORE_EVENT_KIND.referenceRefused]: {
    level: 'info',
    message: 'refused to delete a record a carried module refers to',
    fields: (event) => ({ record: event.record, id: event.id, module: event.module }),
  },
  [CORE_EVENT_KIND.moduleSwitched]: {
    level: 'info',
    message: 'switched a module on or off',
    fields: (event) => ({ module: event.module, on: event.on }),
  },
  [CORE_EVENT_KIND.commandRefused]: {
    level: 'info',
    message: 'refused a command of a module that is not active',
    fields: (event) => ({ module: event.module, command: event.command }),
  },
  [CORE_EVENT_KIND.saved]: {
    level: 'info',
    message: 'saved a budget file',
    fields: (event) => ({ trigger: event.trigger }),
  },
  [CORE_EVENT_KIND.saveRefused]: {
    level: 'warn',
    message: 'did not save a budget file',
    fields: (event) => ({ trigger: event.trigger, reason: event.reason }),
  },
};
