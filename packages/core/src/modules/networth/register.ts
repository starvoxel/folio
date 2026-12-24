// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Registers the net worth module with the shared core. */

import type { CoreModule } from '../../module-host/module-host.js';
import { NETWORTH_MODULE } from './module-name.js';
import { NETWORTH_DECLARATIONS } from './parts.js';

/** The net worth module; only its part exists until the net worth plan lands. */
export const networthModule: CoreModule = {
  name: NETWORTH_MODULE,
  version: 1,
  register: (host) => {
    host.addParts(NETWORTH_DECLARATIONS);
  },
};
