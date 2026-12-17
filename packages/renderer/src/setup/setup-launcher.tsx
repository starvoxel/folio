// ------------------------------
// setup-launcher.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Shows the setup dialog while the app state says it is open, and makes the file when it is
 * finished or closed.
 */

import { useRef, useState, type ReactElement } from 'react';

import type { Result } from '@folio/core';

import { useAppServices } from '../app/app-services.js';
import { showOpenFile, showSetup } from '../app/app-state.js';
import { useAppState } from '../app/use-app-state.js';
import {
  SETUP_FAILURE_KIND,
  type CreatedBudget,
  type SetupFailure,
} from '../session/document-controller.js';
import { CREATE_FAILURE_KIND } from '../session/file-session.js';
import { describeCreateFailure, describeSaveFailure } from '../session/session-messages.js';
import { SETUP_EXIT, SetupDialog, type SetupExit } from './setup-dialog.js';
import { draftToCommands, type SetupDraft } from './setup-draft.js';
import { SETUP_TEXT } from './setup-messages.js';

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
 * @param failure - Why the budget was not made.
 * @returns True when the person cancelled the save location.
 */
function wasCancelled(failure: SetupFailure): boolean {
  return (
    failure.kind === SETUP_FAILURE_KIND.create &&
    failure.failure.kind === CREATE_FAILURE_KIND.cancelled
  );
}

/**
 * Shows the setup dialog while the app state says it is open, and makes the file when it is
 * finished or closed. A failure keeps it open with the reason; a failed save is retried without
 * asking for a location again. A cancelled location keeps it open after Finish and closes it,
 * with no file, after a close: with nowhere to keep what was entered, the person is leaving.
 * @returns The dialog while open, nothing otherwise.
 */
export function SetupLauncher(): ReactElement | null {
  const { store, clock, ids, documents } = useAppServices();
  const { setupOpen } = useAppState(store);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const unsaved = useRef(false);

  if (!setupOpen) {
    return null;
  }

  const run = async (draft: SetupDraft, exit: SetupExit): Promise<void> => {
    working.current = true;
    setBusy(true);
    try {
      const made = await attempt(draft);
      if (made.ok) {
        unsaved.current = false;
        setError(null);
        store.setState((state) => showSetup(showOpenFile(state, made.value.fileName), false));
      } else if (wasCancelled(made.error) && exit === SETUP_EXIT.close) {
        setError(null);
        store.setState((state) => showSetup(state, false));
      } else {
        unsaved.current = made.error.kind === SETUP_FAILURE_KIND.save;
        setError(failureText(made.error));
      }
    } catch {
      setError(SETUP_TEXT.failed);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const attempt = (draft: SetupDraft): Promise<Result<CreatedBudget, SetupFailure>> =>
    unsaved.current
      ? documents.retrySave()
      : documents.createBudget(draft.name.trim(), draft.modules, draftToCommands(draft));

  const finish = (draft: SetupDraft, exit: SetupExit): void => {
    if (!working.current) {
      void run(draft, exit);
    }
  };

  return <SetupDialog clock={clock} ids={ids} onDone={finish} busy={busy} error={error} />;
}
