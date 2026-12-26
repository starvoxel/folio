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

import { useState, type ReactElement } from 'react';

import {
  confirmImportCommand,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  importAccounts,
  NULL_SEAMS,
  stageForAccount,
  suggestAccount,
} from '@folio/core';

import { useAppServices } from '../../../app/app-services.js';
import { closeImport } from '../../../app/app-state.js';
import { useAppState } from '../../../app/use-app-state.js';
import { useOpenBudget } from '../../../app/use-open-budget.js';
import type { OpenBudget } from '../../../session/open-budget.js';
import { webDigest } from '../../../session/web-digest.js';
import { ImportDialog } from './import-dialog.js';
import {
  chooseAccount,
  chooseRow,
  draftOf,
  IMPORT_FLOW_KIND,
  IMPORT_START,
  settleImport,
  settleReading,
  type ImportFlow,
  type StageFile,
} from './import-flow.js';
import { IMPORT_TEXT } from './import-messages.js';
import { IMPORT_PROFILES, readChosenFile } from './read-chosen-file.js';

/**
 * Shows the import dialog while it is open and a budget is.
 * @returns The dialog while open, nothing otherwise.
 */
export function ImportLauncher(): ReactElement | null {
  const { store } = useAppServices();
  const { importOpen } = useAppState(store);
  const open = useOpenBudget();
  return importOpen && open !== null ? <OpenImport open={open} /> : null;
}

/**
 * The dialog over one budget. Its step is kept here rather than in the app state, because the rows
 * of the file are household data; it is dropped when the dialog closes.
 * @param props - The open budget.
 * @param props.open - The document and its state.
 * @returns The dialog element.
 */
function OpenImport(props: { readonly open: OpenBudget }): ReactElement {
  const { host, store, ids } = useAppServices();
  const { document, state } = props.open;
  const [flow, setFlow] = useState<ImportFlow>(IMPORT_START);
  const accounts = importAccounts(state.model, IMPORT_PROFILES);

  const stage: StageFile = (file, into) =>
    stageForAccount(state.model, file.contents, into, {
      lockedMonths: document.lockedMonths(),
      thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
      seams: NULL_SEAMS,
    });

  const chooseFile = async (): Promise<void> => {
    const chosen = await host.showOpenDialog({
      title: IMPORT_TEXT.chooseFile,
      filters: [{ name: IMPORT_TEXT.dialogFilter, extensions: ['csv'] }],
    });
    if (chosen === null) {
      return;
    }
    setFlow({ kind: IMPORT_FLOW_KIND.reading });
    const read = await readChosenFile(host, webDigest, chosen);
    const suggested = read.ok ? suggestAccount(accounts, read.value.contents.profile) : null;
    setFlow(settleReading(read, suggested, stage));
  };

  const confirm = (): void => {
    const draft = draftOf(flow);
    if (flow.kind !== IMPORT_FLOW_KIND.preview || draft === null) {
      return;
    }
    const applied = document.dispatch(confirmImportCommand(draft, flow.file.hash, ids));
    setFlow(settleImport(flow, applied.ok ? null : applied.error));
  };

  return (
    <ImportDialog
      flow={flow}
      accounts={accounts}
      categories={state.model.categories}
      onChooseFile={() => {
        void chooseFile();
      }}
      onChooseAccount={(accountId) => {
        const into = accounts.find(({ account }) => account.id === accountId);
        if (into !== undefined) {
          setFlow(chooseAccount(flow, into, stage));
        }
      }}
      onChooseRow={(line, isIncluded) => {
        setFlow(chooseRow(flow, line, isIncluded));
      }}
      onBack={() => {
        setFlow(IMPORT_START);
      }}
      onImport={confirm}
      onClose={() => {
        store.setState(closeImport);
      }}
    />
  );
}
