// ------------------------------
// document-controller.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Holds the open budget document and its saves, makes a new budget file from the setup dialog's
 * commands, retries a failed save without asking for a location again, and closes the file.
 */

import {
  DEFAULT_MACHINE_SETTINGS,
  err,
  ok,
  systemClock,
  type Command,
  type ModuleRegistry,
  type Result,
} from '@folio/core';
import { SAVE_TRIGGER, type SaveTrigger } from '@folio/host-api';

import {
  createBudgetDocument,
  type BudgetDocument,
  type DocumentContext,
  type RefusalEvent,
} from './budget-document.js';
import {
  SAVE_FAILURE_KIND,
  type CreateFailure,
  type FileSession,
  type SaveFailure,
} from './file-session.js';
import {
  createSaveCoordinator,
  type SaveCoordinator,
  type SaveCoordinatorDeps,
} from './save-coordinator.js';
import { minutesToMs } from './save-timing.js';

/** Why a budget could not be made from the setup dialog. */
export const SETUP_FAILURE_KIND = {
  create: 'create',
  save: 'save',
} as const;

/** The reason a budget was not made. */
export type SetupFailure =
  | { readonly kind: typeof SETUP_FAILURE_KIND.create; readonly failure: CreateFailure }
  | { readonly kind: typeof SETUP_FAILURE_KIND.save; readonly failure: SaveFailure };

/** A budget file that was made and is now open. */
export interface CreatedBudget {
  readonly fileName: string;
}

/** What the app does to the file that is open. */
export interface DocumentController {
  /** The open budget, or null while none is open. */
  readonly current: BudgetDocument | null;
  /** Call `listener` when another budget becomes the open one; returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /**
   * Make a new budget file, apply the commands the setup dialog produced and save it. The file
   * stays open when the save fails, so the person can try again.
   */
  createBudget(
    name: string,
    modules: readonly string[],
    commands: readonly Command[],
  ): Promise<Result<CreatedBudget, SetupFailure>>;
  /**
   * Save the budget `createBudget` left unsaved, without asking for a location again. Fails with
   * a save failure when there is none or the save fails again.
   */
  retrySave(): Promise<Result<CreatedBudget, SetupFailure>>;
  /** Ask the open budget's coordinator for a save; null when no budget is open or it is timed. */
  requestSave(trigger: SaveTrigger): Promise<Result<null, SaveFailure> | null>;
  /** Resolves once no save runs or waits to follow. */
  settled(): Promise<void>;
  /** Hold the open budget's timed saves (true), as while the close prompt asks, or release them. */
  holdTimedSaves(hold: boolean): void;
  /** Close the open budget without saving: its model is dropped and its lock released. */
  close(): Promise<void>;
}

/** How saves are timed; each part has a default for the running app. */
export type SaveTimingDeps = Omit<SaveCoordinatorDeps, 'document'>;

const DEFAULT_TIMING = {
  autosaveMs: minutesToMs(DEFAULT_MACHINE_SETTINGS.autosaveMinutes),
  minGapMs: minutesToMs(DEFAULT_MACHINE_SETTINGS.saveGapMinutes),
};

const DEFAULT_SAVE_TIMING: SaveTimingDeps = {
  nowMs: () => systemClock().nowEpochMs(),
  startTimer: (callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(handle);
    };
  },
  timing: () => DEFAULT_TIMING,
};

/**
 * Make the controller of the open budget.
 * @param session - The file session that holds the file; a promise because it asks the host.
 * @param registry - The modules the app registers.
 * @param refusalEvents - What the modules log of a refused command.
 * @param saveTiming - The clock, timer and settings saves use; the running app's when omitted.
 * @returns A controller with no budget open.
 */
export function createDocumentController(
  session: Promise<FileSession>,
  registry: ModuleRegistry,
  refusalEvents: readonly RefusalEvent[],
  saveTiming: Partial<SaveTimingDeps> = {},
): DocumentController {
  const context: DocumentContext = { lockedMonths: [], registry };
  const timing: SaveTimingDeps = { ...DEFAULT_SAVE_TIMING, ...saveTiming };
  let current: { readonly document: BudgetDocument; readonly saves: SaveCoordinator } | null = null;
  const listeners = new Set<() => void>();
  let unsavedFileName: string | null = null;
  const notify = (): void => {
    for (const listener of [...listeners]) {
      listener();
    }
  };
  const saveUnsaved = async (): Promise<Result<CreatedBudget, SetupFailure>> => {
    const fileName = unsavedFileName;
    if (current === null || fileName === null) {
      return err({ kind: SETUP_FAILURE_KIND.save, failure: { kind: SAVE_FAILURE_KIND.noFile } });
    }
    // A setup save is never timed, so the coordinator always answers with a result.
    const saved = (await current.saves.request(SAVE_TRIGGER.setup)) ?? ok(null);
    if (!saved.ok) {
      return err({ kind: SETUP_FAILURE_KIND.save, failure: saved.error });
    }
    unsavedFileName = null;
    return ok({ fileName });
  };
  return {
    get current() {
      return current?.document ?? null;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    createBudget: async (name, modules, commands) => {
      const files = await session;
      const created = await files.create(name, modules);
      if (!created.ok) {
        return err({ kind: SETUP_FAILURE_KIND.create, failure: created.error });
      }
      const document = createBudgetDocument(files, created.value, () => context, refusalEvents);
      for (const command of commands) {
        const applied = document.dispatch(command);
        if (!applied.ok) {
          // The dialog only produces commands the model accepts, so a refusal is a bug, not input.
          throw new Error(`The setup commands were refused: ${applied.error.code}`);
        }
      }
      current?.saves.dispose();
      current = { document, saves: createSaveCoordinator({ ...timing, document }) };
      notify();
      unsavedFileName = created.value.file.name;
      return saveUnsaved();
    },
    retrySave: saveUnsaved,
    requestSave: async (trigger) => (current === null ? null : current.saves.request(trigger)),
    settled: async () => {
      await current?.saves.settled();
    },
    holdTimedSaves: (hold) => {
      current?.saves.holdTimed(hold);
    },
    close: async () => {
      const closing = current;
      if (closing === null) {
        return;
      }
      // No save starts after this, but one already writing finishes before the lock is let go.
      closing.saves.dispose();
      current = null;
      unsavedFileName = null;
      notify();
      await closing.saves.settled();
      await (await session).close();
    },
  };
}
