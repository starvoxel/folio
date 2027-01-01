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

import type { ReactElement } from 'react';

import { useAppServices } from '../app/app-services.js';
import { showOpenFile, updateSetup, type StateMove } from '../app/app-state.js';
import { useAppState } from '../app/use-app-state.js';
import { useAllModules } from '../module-host/active-modules.js';
import { SetupDialog } from './setup-dialog.js';
import { draftToCommands, type SetupDraft } from './setup-draft.js';
import {
  SETUP_FLOW_KIND,
  settleCreating,
  settleThrown,
  startCreating,
  type SetupExit,
} from './setup-flow.js';
import { SETUP_TEXT } from './setup-messages.js';

/**
 * Shows the setup dialog while the app state says it is open, and makes the file when it is
 * finished or closed. What happens next is decided by the moves of `setup-flow`.
 * @returns The dialog while open, nothing otherwise.
 */
export function SetupLauncher(): ReactElement | null {
  const { store, ids, documents } = useAppServices();
  const { setup, month } = useAppState(store);
  const modules = useAllModules();

  if (setup.kind === SETUP_FLOW_KIND.closed) {
    return null;
  }

  const run = async (
    draft: SetupDraft,
    exit: SetupExit,
    next: StateMove = (state) => state,
  ): Promise<void> => {
    const before = store.getState().setup;
    if (before.kind !== SETUP_FLOW_KIND.editing) {
      return;
    }
    store.setState((state) => updateSetup(state, startCreating));
    try {
      const made = before.fileUnsaved
        ? await documents.retrySave()
        : await documents.createBudget(
            draft.name.trim(),
            draft.modules,
            draftToCommands(draft, modules),
          );
      store.setState((state) => {
        const opened = made.ok ? showOpenFile(state, made.value.fileName) : state;
        const settled = updateSetup(opened, (flow) => settleCreating(flow, made, exit));
        return made.ok ? next(settled) : settled;
      });
    } catch {
      store.setState((state) =>
        updateSetup(state, (flow) => settleThrown(flow, SETUP_TEXT.failed)),
      );
    }
  };

  const finish = (draft: SetupDraft, exit: SetupExit, next?: StateMove): void => {
    void run(draft, exit, next);
  };

  return (
    <SetupDialog
      month={month}
      ids={ids}
      onDone={finish}
      busy={setup.kind === SETUP_FLOW_KIND.creating}
      error={setup.kind === SETUP_FLOW_KIND.editing ? setup.error : null}
    />
  );
}
