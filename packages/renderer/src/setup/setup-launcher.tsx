// ------------------------------
// setup-launcher.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { useState, type ReactElement } from 'react';

import { useAppServices } from '../app/app-services.js';
import { showOpenFile, showSetup } from '../app/app-state.js';
import { useAppState } from '../app/use-app-state.js';
import { SETUP_FAILURE_KIND, type SetupFailure } from '../session/document-controller.js';
import { describeCreateFailure, describeSaveFailure } from '../session/session-messages.js';
import { SetupDialog } from './setup-dialog.js';
import { draftToCommands, type SetupDraft } from './setup-draft.js';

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
 * Shows the setup dialog while the app state says it is open. Finishing or closing it asks where to
 * save, makes the file from what was entered and opens it; when that fails the dialog stays open
 * with the reason, and when the person cancels the save location it stays open without one.
 * @returns The dialog while open, nothing otherwise.
 */
export function SetupLauncher(): ReactElement | null {
  const { store, clock, ids, documents } = useAppServices();
  const { setupOpen } = useAppState(store);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!setupOpen) {
    return null;
  }

  const finish = (draft: SetupDraft): void => {
    if (busy) {
      return;
    }
    setBusy(true);
    const run = async (): Promise<void> => {
      try {
        const made = await documents.createBudget(
          draft.name.trim(),
          draft.modules,
          draftToCommands(draft),
        );
        if (made.ok) {
          setError(null);
          store.setState((state) => showSetup(showOpenFile(state, made.value.fileName), false));
        } else {
          setError(failureText(made.error));
        }
      } finally {
        setBusy(false);
      }
    };
    void run();
  };

  return <SetupDialog clock={clock} ids={ids} onDone={finish} error={error} />;
}
