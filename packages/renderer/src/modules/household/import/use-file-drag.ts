// ------------------------------
// use-file-drag.ts
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Tells whether files are being dragged over the window. The files stay unread until dropped. */

import { useEffect, useState } from 'react';

// The page gets none of these during a drag, so one of them means a drag ended without saying so.
const DRAG_IS_OVER = ['drop', 'pointermove', 'pointerdown', 'keydown'] as const;

/**
 * Follow a drag of files over the window. Drags inside the page carry no files and do not count.
 * @returns True from when the files enter the window until they leave it or are dropped.
 */
export function useFileDrag(): boolean {
  const [isDragging, setDragging] = useState(false);
  useEffect(() => {
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener(
      'dragover',
      (event) => {
        setDragging(event.dataTransfer?.types.includes('Files') ?? false);
      },
      options,
    );
    window.addEventListener(
      'dragleave',
      (event) => {
        // Moving between two elements names the next one; leaving the window names none.
        if (event.relatedTarget === null) {
          setDragging(false);
        }
      },
      options,
    );
    for (const type of DRAG_IS_OVER) {
      window.addEventListener(
        type,
        () => {
          setDragging(false);
        },
        options,
      );
    }
    return () => {
      listening.abort();
    };
  }, []);
  return isDragging;
}
