// ------------------------------
// import-queue.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The files of one import dialog (I1.1): the one being checked and those waiting for their turn.
 * Files are checked and imported one at a time, in the order they were added.
 */

import type { FileRef } from '@folio/host-api';

import { IMPORT_FLOW_KIND, IMPORT_START, type ImportFlow } from './import-flow.js';

/** The step of the file being checked, and the files after it. */
export interface ImportQueue {
  readonly flow: ImportFlow;
  readonly waiting: readonly FileRef[];
}

/** An import dialog with no file yet. */
const EMPTY_QUEUE: ImportQueue = { flow: IMPORT_START, waiting: [] };

/**
 * Start an import dialog.
 * @param files - The files it opens with, which may be none.
 * @returns The queue, reading the first file if there is one.
 */
export function startQueue(files: readonly FileRef[]): ImportQueue {
  return addFiles(EMPTY_QUEUE, files);
}

/**
 * Add files the person chose or dropped. On the first step they come before the files already
 * waiting and the first is read at once; on any other step they wait at the end.
 * @param queue - The queue.
 * @param files - The files; none, as after a cancelled file dialog, changes nothing.
 * @returns The new queue.
 */
export function addFiles(queue: ImportQueue, files: readonly FileRef[]): ImportQueue {
  if (files.length === 0) {
    return queue;
  }
  return queue.flow.kind === IMPORT_FLOW_KIND.choosing
    ? nextFile({ ...queue, waiting: [...files, ...queue.waiting] })
    : { ...queue, waiting: [...queue.waiting, ...files] };
}

/**
 * Leave the current file and read the next one.
 * @param queue - The queue.
 * @returns The queue reading its next file; the same one when none is waiting.
 */
export function nextFile(queue: ImportQueue): ImportQueue {
  const [file, ...waiting] = queue.waiting;
  return file === undefined ? queue : { flow: { kind: IMPORT_FLOW_KIND.reading, file }, waiting };
}

/**
 * Move the current file to another step.
 * @param queue - The queue.
 * @param move - One of the moves of `import-flow`.
 * @returns The new queue, with the same files waiting.
 */
export function moveFile(queue: ImportQueue, move: (flow: ImportFlow) => ImportFlow): ImportQueue {
  return { ...queue, flow: move(queue.flow) };
}
