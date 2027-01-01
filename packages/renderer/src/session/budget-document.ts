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
  activeModules,
  applyCommand,
  COMMAND_KIND,
  createStore,
  FAILURE,
  type BudgetModel,
  type Command,
  type CommandContext,
  type CommandFailure,
  type CommandOutcome,
  type Result,
  type Store,
  type YearMonth,
} from '@folio/core';
import { FILE_EVENT_KIND, LOGGED_RECORD, type FileEvent, type SaveTrigger } from '@folio/host-api';

import type { FileSession, OpenedFile, SaveFailure } from './file-session.js';

/** What a module logs when a command was refused, or null when it is not one it logs. */
export type RefusalEvent = (command: Command, failure: CommandFailure) => FileEvent | null;

/** What a command needs besides the model and the file it came from. */
export type DocumentContext = Omit<CommandContext, 'carriedModules'>;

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
  /** The names of the modules active in this budget now. */
  activeModules(): readonly string[];
  /** Log something a module did with this budget, as a closed event. */
  report(event: FileEvent): void;
  /** Run a command. A refused command changes nothing. */
  dispatch(command: Command): Result<CommandOutcome, CommandFailure>;
  /**
   * Write the model to the file; the document stays dirty if it changed meanwhile or the save
   * failed. Callers go through the save coordinator, which runs one save at a time.
   */
  save(trigger: SaveTrigger): Promise<Result<null, SaveFailure>>;
}

/**
 * Make the document for a file that was just opened or created.
 * @param session - The file session that holds the file.
 * @param opened - What the session returned.
 * @param context - Supplies the locked months and the registered modules, read on every command. The
 * carried modules come from `opened`, so no caller can leave them out.
 * @param refusalEvents - What the modules log of a refused command.
 * @returns The document, clean.
 */
export function createBudgetDocument(
  session: FileSession,
  opened: OpenedFile,
  context: () => DocumentContext,
  refusalEvents: readonly RefusalEvent[],
): BudgetDocument {
  const store = createStore<BudgetDocumentState>({
    model: opened.model,
    dirty: false,
    saving: false,
    saveFailure: null,
  });
  const commandContext = (): CommandContext => ({
    ...context(),
    carriedModules: opened.carriedModules,
  });
  const logSwitch = (command: Command): void => {
    if (command.kind === COMMAND_KIND.enableModule || command.kind === COMMAND_KIND.disableModule) {
      const on = command.kind === COMMAND_KIND.enableModule;
      session.report({ kind: FILE_EVENT_KIND.moduleSwitched, module: command.module, on });
    }
  };
  const logRefusal = (command: Command, failure: CommandFailure): void => {
    if (failure.code === FAILURE.moduleNotActive || failure.code === FAILURE.moduleCarried) {
      const { module } = failure;
      session.report({ kind: FILE_EVENT_KIND.commandRefused, module, command: command.kind });
    } else if (failure.code === FAILURE.referencedByModule) {
      if (command.kind === COMMAND_KIND.deleteAccount) {
        session.reportReferenceRefused(LOGGED_RECORD.account, command.id, failure.modules);
      } else if (command.kind === COMMAND_KIND.removeObservation) {
        session.reportReferenceRefused(LOGGED_RECORD.observation, command.id, failure.modules);
      }
    } else {
      for (const eventOf of refusalEvents) {
        const event = eventOf(command, failure);
        if (event !== null) {
          session.report(event);
        }
      }
    }
  };
  return {
    store,
    lockedMonths: () => context().lockedMonths,
    activeModules: () =>
      activeModules(store.getState().model, commandContext()).map(({ name }) => name),
    report: (event) => {
      session.report(event);
    },
    dispatch: (command) => {
      const result = applyCommand(store.getState().model, command, commandContext());
      if (result.ok) {
        store.setState((state) => ({ ...state, model: result.value.model, dirty: true }));
        logSwitch(command);
      } else {
        logRefusal(command, result.error);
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
