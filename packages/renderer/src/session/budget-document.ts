// ------------------------------
// budget-document.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Holds the open budget between open and save. Every edit passes through `applyCommand`, so locked
 * months and undo stay in one place (AD-1, AD-4).
 */

import {
  applyCommand,
  COMMAND_KIND,
  createStore,
  FAILURE,
  NULL_SEAMS,
  TRANSFER_COMMAND,
  type BudgetModel,
  type Command,
  type CommandContext,
  type CommandFailure,
  type CommandOutcome,
  type ImportSeams,
  type Result,
  type Store,
  type TransferMatch,
  type YearMonth,
} from '@folio/core';
import type { SaveTrigger } from '@folio/host-api';

import type { FileSession, OpenedFile, SaveFailure } from './file-session.js';
import { createTransferMatching } from './transfer-matching.js';

/** What screens read of the open budget. */
export interface BudgetDocumentState {
  readonly model: BudgetModel;
  /** True when the model has changes the file does not have. */
  readonly dirty: boolean;
  /** True while a save runs. */
  readonly saving: boolean;
  /** Why the last save wrote nothing; null once a save succeeds. */
  readonly saveFailure: SaveFailure | null;
}

/** What the save indicator shows (H1.6.1, H1.6.5). */
export const SAVE_STATUS = {
  saved: 'saved',
  unsaved: 'unsaved',
  saving: 'saving',
  failed: 'failed',
} as const;

/** What the save indicator shows. */
export type SaveStatus = (typeof SAVE_STATUS)[keyof typeof SAVE_STATUS];

/**
 * Say what the save indicator shows. A failed save keeps saying so until a save succeeds, so a
 * refused save never looks clean.
 * @param state - The document's state.
 * @returns Saving, failed, unsaved or saved, in that order of precedence.
 */
export function saveStatusOf(state: BudgetDocumentState): SaveStatus {
  if (state.saving) {
    return SAVE_STATUS.saving;
  }
  if (state.saveFailure !== null) {
    return SAVE_STATUS.failed;
  }
  return state.dirty ? SAVE_STATUS.unsaved : SAVE_STATUS.saved;
}

/**
 * The open budget (AD-1, AD-4): the model held in a store, changed only through commands, and
 * saved through the file session. Screens read the store and call `dispatch` and `save`; they
 * never see bytes.
 */
export interface BudgetDocument {
  readonly store: Store<BudgetDocumentState>;
  /** The months a command must not change, which an import lists and skips (I1.11). */
  lockedMonths(): readonly YearMonth[];
  /** What staging an import asks the rest of the household: transfer matching (I1.14). */
  importSeams(): ImportSeams;
  /** Every likely transfer in a state of the budget. Nothing about them is stored (T1.1). */
  findTransfers(model: BudgetModel): readonly TransferMatch[];
  /** Run a command. A refused command changes nothing. */
  dispatch(command: Command): Result<CommandOutcome, CommandFailure>;
  /**
   * Write the model to the file; the document stays dirty if it changed meanwhile or the save
   * failed. Callers go through the save coordinator, which runs one save at a time.
   */
  save(trigger: SaveTrigger): Promise<Result<null, SaveFailure>>;
}

const TRANSFER_KINDS: ReadonlySet<string> = new Set(Object.values(TRANSFER_COMMAND));

/**
 * @param command - A command.
 * @returns True when it decides something about a transfer.
 */
function isTransferCommand(command: Command): boolean {
  return TRANSFER_KINDS.has(command.kind);
}

/**
 * Make the document for a file that was just opened or created.
 * @param session - The file session that holds the file.
 * @param opened - What the session returned.
 * @param context - Supplies the locked months and the checks a command needs, read on every command.
 * @returns The document, clean.
 */
export function createBudgetDocument(
  session: FileSession,
  opened: OpenedFile,
  context: () => CommandContext,
): BudgetDocument {
  const store = createStore<BudgetDocumentState>({
    model: opened.model,
    dirty: false,
    saving: false,
    saveFailure: null,
  });
  const matching = createTransferMatching(session);
  return {
    store,
    lockedMonths: () => context().lockedMonths,
    importSeams: () => ({
      ...NULL_SEAMS,
      transfers: matching.seam(store.getState().model, context().lockedMonths),
    }),
    findTransfers: (model) => matching.find(model, context().lockedMonths),
    dispatch: (command) => {
      const result = applyCommand(store.getState().model, command, context());
      if (result.ok) {
        store.setState((state) => ({ ...state, model: result.value.model, dirty: true }));
      } else if (
        result.error.code === FAILURE.referencedByModule &&
        command.kind === COMMAND_KIND.deleteAccount
      ) {
        session.reportReferenceRefused(command.id, result.error.modules);
      } else if (result.error.code === FAILURE.monthLocked && isTransferCommand(command)) {
        session.reportTransferRefused();
      }
      return result;
    },
    save: async (trigger) => {
      const saving = store.getState().model;
      store.setState((state) => ({ ...state, saving: true }));
      const saved = await session.save(saving, trigger);
      store.setState((state) => ({
        ...state,
        saving: false,
        dirty: state.dirty && !(saved.ok && state.model === saving),
        saveFailure: saved.ok ? null : saved.error,
      }));
      return saved;
    },
  };
}
