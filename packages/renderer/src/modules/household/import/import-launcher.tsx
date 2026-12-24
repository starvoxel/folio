// ------------------------------
// import-launcher.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Shows the import dialog while the app state says it is open: asks the host for a file, stages it
 * against the open budget, and applies the import when the person confirms it.
 */

import { useEffect, useEffectEvent, useState, type ReactElement } from 'react';

import {
  confirmImportCommand,
  importAccounts,
  profilesOf,
  stageForAccount,
  suggestAccount,
  type Result,
} from '@folio/core';
import { SAVE_TRIGGER, type FileRef } from '@folio/host-api';

import { useAppServices } from '../../../app/app-services.js';
import { closeImport, openImport, type ImportRequest } from '../../../app/app-state.js';
import { useAppState } from '../../../app/use-app-state.js';
import { useOpenBudget } from '../../../app/use-open-budget.js';
import type { OpenBudget } from '../../../session/open-budget.js';
import { webDigest } from '../../../session/web-digest.js';
import { importSeamsOf } from '../transfer-matching.js';
import { ImportDialog } from './import-dialog.js';
import {
  chooseAccount,
  chooseRow,
  draftOf,
  IMPORT_FLOW_KIND,
  IMPORT_START,
  settleImport,
  settleReading,
  type ChosenFile,
  type FileProblem,
  type ImportFlow,
  type StageFile,
} from './import-flow.js';
import { IMPORT_TEXT } from './import-messages.js';
import { addFiles, moveFile, nextFile, startQueue } from './import-queue.js';
import { readChosenFile } from './read-chosen-file.js';
import { useDroppedFiles } from './use-dropped-files.js';

/**
 * Shows the import dialog while it is open and a budget is, and opens it when CSV files are dropped
 * on the window (I1.1).
 * @returns The dialog while open, nothing otherwise.
 */
export function ImportLauncher(): ReactElement | null {
  const { store } = useAppServices();
  const { importRequest } = useAppState(store);
  const open = useOpenBudget();
  // While a dialog is open this changes nothing; an open import dialog takes the files itself.
  useDroppedFiles((files) => {
    store.setState((state) => openImport(state, { files, accountId: null }));
  });
  return importRequest !== null && open !== null ? (
    <OpenImport open={open} request={importRequest} />
  ) : null;
}

/**
 * The dialog over one budget. Its step is kept here rather than in the app state, because the rows
 * of the file are household data; it is dropped when the dialog closes.
 * @param props - The open budget and what the dialog opened with.
 * @param props.open - The document and its state.
 * @param props.request - The files and account to start with.
 * @returns The dialog element.
 */
function OpenImport(props: {
  readonly open: OpenBudget;
  readonly request: ImportRequest;
}): ReactElement {
  const { host, store, ids, documents } = useAppServices();
  const { document, state } = props.open;
  const [queue, setQueue] = useState(() => startQueue(props.request.files));
  const { flow } = queue;
  const preferences = state.model.householdPreferences;
  const profiles = profilesOf(preferences);
  const accounts = importAccounts(state.model, profiles);

  const stage: StageFile = (file, into) =>
    stageForAccount(state.model, file.contents, into, {
      lockedMonths: document.lockedMonths(),
      thresholds: preferences.suspiciousThresholds,
      seams: importSeamsOf(document),
    });

  const move = (step: (flow: ImportFlow) => ImportFlow): void => {
    // Staging searches and logs, so it runs here, once; React may run an updater twice.
    const next = step(flow);
    setQueue((before) => moveFile(before, (current) => (current === flow ? next : current)));
  };
  const take = (files: readonly FileRef[]): void => {
    setQueue((before) => addFiles(before, files));
  };
  useDroppedFiles(take);

  const settle = useEffectEvent((read: Result<ChosenFile, FileProblem>): void => {
    const asked = accounts.find(({ account }) => account.id === props.request.accountId) ?? null;
    const suggested = read.ok ? suggestAccount(accounts, read.value.contents) : null;
    move((before) => settleReading(before, read, asked ?? suggested, stage));
  });
  const readFile = useEffectEvent((file: FileRef) =>
    readChosenFile(host, webDigest, file, profiles),
  );
  // Reading follows from the step, so a file is read once however it was added.
  useEffect(() => {
    if (flow.kind !== IMPORT_FLOW_KIND.reading) {
      return undefined;
    }
    let isCurrent = true;
    const read = async (file: FileRef): Promise<void> => {
      const result = await readFile(file);
      if (isCurrent) {
        settle(result);
      }
    };
    void read(flow.file);
    return () => {
      isCurrent = false;
    };
  }, [flow]);

  const chooseFiles = async (): Promise<void> => {
    take(
      await host.showOpenDialog({
        title: IMPORT_TEXT.chooseFile,
        filters: [{ name: IMPORT_TEXT.dialogFilter, extensions: ['csv'] }],
        multiple: true,
      }),
    );
  };

  const confirm = (): void => {
    const draft = draftOf(flow);
    if (flow.kind !== IMPORT_FLOW_KIND.preview || draft === null) {
      return;
    }
    const applied = document.dispatch(confirmImportCommand(draft, flow.file.hash, ids));
    if (applied.ok) {
      // Timed, so several imports in a row become one save (H1.6.4); the top bar shows a failure.
      void documents.requestSave(SAVE_TRIGGER.import);
    }
    move((before) => settleImport(before, applied.ok ? null : applied.error));
  };

  return (
    <ImportDialog
      flow={flow}
      waiting={queue.waiting.length}
      accounts={accounts}
      categories={state.model.categories}
      onChooseFile={() => {
        void chooseFiles();
      }}
      onChooseAccount={(accountId) => {
        const into = accounts.find(({ account }) => account.id === accountId);
        if (into !== undefined) {
          move((before) => chooseAccount(before, into, stage));
        }
      }}
      onChooseRow={(line, isIncluded) => {
        move((before) => chooseRow(before, line, isIncluded, importSeamsOf(document).transfers));
      }}
      onBack={() => {
        move(() => IMPORT_START);
      }}
      onNextFile={() => {
        setQueue(nextFile);
      }}
      onImport={confirm}
      onClose={() => {
        store.setState(closeImport);
      }}
    />
  );
}
