// ------------------------------
// setup-flow.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Where the setup dialog is in its life, as one value with pure moves between states, so no
 * combination of flags can say it is both closed and making a file.
 */

import type { Result } from '@folio/core';

import {
  SETUP_FAILURE_KIND,
  type CreatedBudget,
  type SetupFailure,
} from '../session/document-controller.js';
import { CREATE_FAILURE_KIND } from '../session/file-session.js';
import { describeCreateFailure, describeSaveFailure } from '../session/session-messages.js';

/** How the person left the dialog: Finish or Import on the last screen, or closing it earlier. */
export const SETUP_EXIT = {
  finish: 'finish',
  /** Finish, then open the import dialog over the new budget (S1.8). */
  import: 'import',
  close: 'close',
} as const;

/** One way of leaving the dialog. */
export type SetupExit = (typeof SETUP_EXIT)[keyof typeof SETUP_EXIT];

/** The states of the setup dialog. */
export const SETUP_FLOW_KIND = {
  closed: 'closed',
  editing: 'editing',
  creating: 'creating',
} as const;

/**
 * The setup dialog's state. `fileUnsaved` is true once a file was made but its save failed, so
 * the next attempt saves it again instead of asking for a location.
 */
export type SetupFlow =
  | { readonly kind: typeof SETUP_FLOW_KIND.closed }
  | {
      readonly kind: typeof SETUP_FLOW_KIND.editing;
      /** Why the last attempt failed, shown in the dialog; null when there is nothing to show. */
      readonly error: string | null;
      readonly fileUnsaved: boolean;
    }
  | { readonly kind: typeof SETUP_FLOW_KIND.creating; readonly fileUnsaved: boolean };

/** The dialog is not showing. */
export const SETUP_CLOSED: SetupFlow = { kind: SETUP_FLOW_KIND.closed };

/**
 * Show the dialog.
 * @param flow - The current state.
 * @returns Editing from scratch when closed; otherwise the same state, so a second New changes
 *   nothing.
 */
export function openSetup(flow: SetupFlow): SetupFlow {
  return flow.kind === SETUP_FLOW_KIND.closed
    ? { kind: SETUP_FLOW_KIND.editing, error: null, fileUnsaved: false }
    : flow;
}

/**
 * Start making the file.
 * @param flow - The current state.
 * @returns Creating when editing; otherwise the same state, so a second press starts nothing.
 */
export function startCreating(flow: SetupFlow): SetupFlow {
  return flow.kind === SETUP_FLOW_KIND.editing
    ? { kind: SETUP_FLOW_KIND.creating, fileUnsaved: flow.fileUnsaved }
    : flow;
}

/**
 * @param failure - Why the budget was not made.
 * @returns What to tell the person; null for a cancelled save location, which is not an error.
 */
function failureText(failure: SetupFailure): string | null {
  const described =
    failure.kind === SETUP_FAILURE_KIND.create
      ? describeCreateFailure(failure.failure)
      : describeSaveFailure(failure.failure);
  return described === null ? null : `${described.title}. ${described.message}`;
}

/**
 * Settle an attempt to make the file. Success closes the dialog. A cancelled location closes it
 * after a close, since with nowhere to keep what was entered the person is leaving, and keeps it
 * open after Finish or Import. Any other failure keeps it open with the reason.
 * @param flow - The current state; anything but creating is returned unchanged.
 * @param made - The result of the attempt.
 * @param exit - How the person left the dialog.
 * @returns The next state.
 */
export function settleCreating(
  flow: SetupFlow,
  made: Result<CreatedBudget, SetupFailure>,
  exit: SetupExit,
): SetupFlow {
  if (flow.kind !== SETUP_FLOW_KIND.creating) {
    return flow;
  }
  if (made.ok) {
    return SETUP_CLOSED;
  }
  const failure = made.error;
  const cancelled =
    failure.kind === SETUP_FAILURE_KIND.create &&
    failure.failure.kind === CREATE_FAILURE_KIND.cancelled;
  if (cancelled && exit === SETUP_EXIT.close) {
    return SETUP_CLOSED;
  }
  return {
    kind: SETUP_FLOW_KIND.editing,
    error: failureText(failure),
    fileUnsaved: failure.kind === SETUP_FAILURE_KIND.save,
  };
}

/**
 * Settle an attempt that threw: a bug, not a failure the session returns.
 * @param flow - The current state; anything but creating is returned unchanged.
 * @param error - What to tell the person.
 * @returns Editing with the message, keeping whether a file is waiting to be saved.
 */
export function settleThrown(flow: SetupFlow, error: string): SetupFlow {
  return flow.kind === SETUP_FLOW_KIND.creating
    ? { kind: SETUP_FLOW_KIND.editing, error, fileUnsaved: flow.fileUnsaved }
    : flow;
}
