// ------------------------------
// document-controller.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Holds the open budget document and makes a new budget file from the setup dialog's commands,
 * retrying a failed save without asking for a location again.
 */

import {
  err,
  ok,
  SHIPPED_REGISTRY,
  type Command,
  type CommandContext,
  type Result,
} from '@folio/core';
import { SAVE_TRIGGER } from '@folio/host-api';

import { createBudgetDocument, type BudgetDocument } from './budget-document.js';
import {
  SAVE_FAILURE_KIND,
  type CreateFailure,
  type FileSession,
  type SaveFailure,
} from './file-session.js';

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
}

const context: CommandContext = {
  lockedMonths: [],
  accountHasTransactions: () => false,
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
};

/**
 * Make the controller of the open budget.
 * @param session - The file session that holds the file; a promise because it asks the host.
 * @returns A controller with no budget open.
 */
export function createDocumentController(session: Promise<FileSession>): DocumentController {
  let current: BudgetDocument | null = null;
  const listeners = new Set<() => void>();
  let unsaved: { readonly document: BudgetDocument; readonly fileName: string } | null = null;
  const saveUnsaved = async (): Promise<Result<CreatedBudget, SetupFailure>> => {
    if (unsaved === null) {
      return err({ kind: SETUP_FAILURE_KIND.save, failure: { kind: SAVE_FAILURE_KIND.noFile } });
    }
    const { document, fileName } = unsaved;
    const saved = await document.save(SAVE_TRIGGER.setup);
    if (!saved.ok) {
      return err({ kind: SETUP_FAILURE_KIND.save, failure: saved.error });
    }
    unsaved = null;
    return ok({ fileName });
  };
  return {
    get current() {
      return current;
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
      const document = createBudgetDocument(files, created.value, () => context);
      for (const command of commands) {
        const applied = document.dispatch(command);
        if (!applied.ok) {
          // The dialog only produces commands the model accepts, so a refusal is a bug, not input.
          throw new Error(`The setup commands were refused: ${applied.error.code}`);
        }
      }
      current = document;
      for (const listener of [...listeners]) {
        listener();
      }
      unsaved = { document, fileName: created.value.file.name };
      return saveUnsaved();
    },
    retrySave: saveUnsaved,
  };
}
