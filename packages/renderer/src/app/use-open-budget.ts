// ------------------------------
// use-open-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The bridge from the open budget to React, so pages never touch `useSyncExternalStore`. */

import { useState, useSyncExternalStore } from 'react';

import { watchOpenBudget, type OpenBudget } from '../session/open-budget.js';
import { useAppServices } from './app-services.js';

/**
 * Read the open budget and re-render when it, or which budget is open, changes.
 * @returns The open budget and its state, or null while none is open.
 */
export function useOpenBudget(): OpenBudget | null {
  const { documents } = useAppServices();
  // One source per mounted component: it caches the last snapshot, which React needs stable.
  const [source] = useState(() => watchOpenBudget(documents));
  return useSyncExternalStore(source.subscribe, source.getSnapshot);
}
