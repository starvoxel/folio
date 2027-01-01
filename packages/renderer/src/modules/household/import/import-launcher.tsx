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
  isProfileNameTaken,
  ownProfileId,
  PREFERENCE_COMMAND,
  ok,
  profilesOf,
  stageForAccount,
  suggestAccount,
  type ImportAccount,
  type ImportFile,
  type ProviderProfile,
  type Result,
} from '@folio/core';
import { FILE_EVENT_KIND, SAVE_TRIGGER, type FileRef } from '@folio/host-api';

import { useAppServices } from '../../../app/app-services.js';
import { closeModuleDialog } from '../../../app/app-state.js';
import { useAppState } from '../../../app/use-app-state.js';
import { useOpenBudget } from '../../../app/use-open-budget.js';
import type { OpenBudget } from '../../../session/open-budget.js';
import { webDigest } from '../../../session/web-digest.js';
import { importSeamsOf } from '../transfer-matching.js';
import { ImportDialog } from './import-dialog.js';
import {
  chooseAccount,
  chooseClearing,
  chooseReplacing,
  chooseRow,
  draftOf,
  goBack,
  IMPORT_FLOW_KIND,
  pendingLogOf,
  settleImport,
  settleReading,
  type ChosenFile,
  type FileProblem,
  type ImportFlow,
  type StageFile,
  type UnknownFile,
} from './import-flow.js';
import { IMPORT_TEXT } from './import-messages.js';
import { unresolvedAfter } from './import-rows.js';
import { addFiles, moveFile, nextFile, startQueue } from './import-queue.js';
import { changeMapping, finishMapping, newProfileOf, startMapping } from './mapping-step.js';
import { importRequestOf, openImport, type ImportRequest } from './import-request.js';
import { readChosenFile } from './read-chosen-file.js';
import { useDroppedFiles } from './use-dropped-files.js';

/**
 * Shows the import dialog while it is open and a budget is, and opens it when CSV files are dropped
 * on the window (I1.1).
 * @returns The dialog while open, nothing otherwise.
 */
export function ImportLauncher(): ReactElement | null {
  const { store } = useAppServices();
  const importRequest = importRequestOf(useAppState(store));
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
  const { host, store, ids, clock, documents } = useAppServices();
  const { document, state } = props.open;
  const [queue, setQueue] = useState(() => startQueue(props.request.files));
  const { flow } = queue;
  const preferences = state.model.householdPreferences;
  const profiles = profilesOf(preferences);
  /**
   * @param added - The format made for this file, which the budget does not hold until the import.
   * @returns The accounts, each with the format its provider names.
   */
  const accountsWith = (added: ProviderProfile | null): readonly ImportAccount[] =>
    importAccounts(
      state.model,
      added === null ? profiles : [...profiles.filter(({ id }) => id !== added.id), added],
    );
  const accounts = accountsWith(newProfileOf(flow));
  const asked = accounts.find(({ account }) => account.id === props.request.accountId) ?? null;

  const stage: StageFile = (file, into) =>
    stageForAccount(state.model, file.contents, into, {
      importedOn: clock.today(),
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

  const settle = useEffectEvent((read: Result<ChosenFile | UnknownFile, FileProblem>): void => {
    if (!read.ok) {
      move((before) => settleReading(before, read, null, stage));
      return;
    }
    const file = read.value;
    if ('table' in file) {
      // The account already says which bank it is with, in words no format has.
      const name = asked?.profile === null ? (asked.provider ?? '') : '';
      const id = ownProfileId(ids);
      move((before) => startMapping(before, file, { id, name }));
      return;
    }
    const into = asked ?? suggestAccount(accounts, file.contents);
    move((before) => settleReading(before, ok(file), into, stage));
  });
  const finish = (): void => {
    const accountFor = (file: ImportFile): ImportAccount | null => {
      const known = accountsWith(file.profile);
      return (
        known.find(({ account }) => account.id === asked?.account.id) ?? suggestAccount(known, file)
      );
    };
    const isNameTaken = (profile: ProviderProfile): boolean =>
      isProfileNameTaken(preferences, profile);
    move((before) => finishMapping(before, { isNameTaken, accountFor, stage }));
  };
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
    const added = newProfileOf(flow);
    if (added !== null && !profiles.includes(added)) {
      const saved = document.dispatch({
        kind: PREFERENCE_COMMAND.saveProviderProfile,
        profile: added,
      });
      if (!saved.ok) {
        move((before) => settleImport(before, saved.error));
        return;
      }
    }
    const applied = document.dispatch(confirmImportCommand(draft, flow.file.hash, ids));
    if (applied.ok) {
      const pending = pendingLogOf(draft);
      if (pending !== null) {
        document.report({ kind: FILE_EVENT_KIND.pendingImported, ...pending });
      }
      // Timed, so several imports in a row become one save (H1.6.4); the top bar shows a failure.
      void documents.requestSave(SAVE_TRIGGER.import);
    }
    move((before) => settleImport(before, applied.ok ? null : applied.error));
  };

  const draft = draftOf(flow);
  const into = accounts.find(({ account }) => account.id === draft?.accountId);
  return (
    <ImportDialog
      flow={flow}
      unresolved={
        draft === null ? 0 : unresolvedAfter(draft, state.model, into?.coveredThrough ?? null)
      }
      waiting={queue.waiting.length}
      accounts={accounts}
      categories={state.model.categories}
      rules={state.model.rules}
      onChooseFile={() => {
        void chooseFiles();
      }}
      onChangeMapping={(changes) => {
        move((before) => changeMapping(before, changes));
      }}
      onFinishMapping={finish}
      onChooseAccount={(accountId) => {
        const into = accounts.find(({ account }) => account.id === accountId);
        if (into !== undefined) {
          move((before) => chooseAccount(before, into, stage));
        }
      }}
      onChooseRow={(line, isIncluded) => {
        move((before) => chooseRow(before, line, isIncluded, importSeamsOf(document).transfers));
      }}
      onChooseReplacing={(line, isReplacing) => {
        move((before) =>
          chooseReplacing(before, line, isReplacing, importSeamsOf(document).transfers),
        );
      }}
      onChooseClearing={(id, isCleared) => {
        move((before) => chooseClearing(before, id, isCleared));
      }}
      onBack={() => {
        move(goBack);
      }}
      onNextFile={() => {
        setQueue(nextFile);
      }}
      onImport={confirm}
      onClose={() => {
        store.setState(closeModuleDialog);
      }}
    />
  );
}
