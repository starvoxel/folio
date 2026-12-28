// ------------------------------
// use-dropped-files.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Listens for CSV files dropped on the window, which only the host can read (I1.1). */

import { useEffect, useEffectEvent } from 'react';

import type { FileRef } from '@folio/host-api';

import { useAppServices } from '../../../app/app-services.js';

/**
 * Call a handler with the files of each drop while the component is shown.
 * @param onDropped - Takes the dropped files.
 */
export function useDroppedFiles(onDropped: (files: readonly FileRef[]) => void): void {
  const { host } = useAppServices();
  const handle = useEffectEvent(onDropped);
  useEffect(
    () =>
      host.onFilesDropped((files) => {
        handle(files);
      }),
    [host],
  );
}
