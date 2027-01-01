// ------------------------------
// import-drop-overlay.tsx
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Shows what dropping files will do while they are dragged over the window (I1.1). */

import type { ReactElement } from 'react';

import { useAppServices } from '../../../app/app-services.js';
import { householdIds } from '../test-ids.js';
import { useAppState } from '../../../app/use-app-state.js';
import { DropOverlay } from '../../../ui/fluent/index.js';
import { DROP_OUTCOME, dropOutcome } from './drop-outcome.js';
import { DROP_TEXT } from './import-messages.js';
import { useFileDrag } from './use-file-drag.js';

/**
 * The overlay for dragged files. `ImportLauncher` takes the drop.
 * @returns The overlay during a drag, nothing otherwise.
 */
export function ImportDropOverlay(): ReactElement | null {
  const { store } = useAppServices();
  const outcome = dropOutcome(useAppState(store));
  return useFileDrag() ? (
    <DropOverlay
      accepts={outcome === DROP_OUTCOME.import}
      {...DROP_TEXT[outcome]}
      testId={householdIds.importCsv.dropOverlay}
    />
  ) : null;
}
