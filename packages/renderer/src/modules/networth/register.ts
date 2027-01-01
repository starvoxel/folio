// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Registers the net worth module's user interface: its switch and an empty page, until its plan lands. */

import { NETWORTH_MODULE } from '@folio/core';

import type { UiModule } from '../../module-host/ui-module-host.js';

const LABEL = 'Net worth';

/** The net worth module's user interface. */
export const networthUi: UiModule = {
  name: NETWORTH_MODULE,
  label: LABEL,
  register: (host) => {
    host.addPage({ id: 'net-worth', title: LABEL, icon: 'netWorth' });
  },
};
