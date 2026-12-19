// ------------------------------
// open-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Joins the controller's choice of open budget and that budget's own store into one source that
 * React can read, so a page re-renders when either changes.
 */

import type { BudgetDocument, BudgetDocumentState } from './budget-document.js';
import type { DocumentController } from './document-controller.js';

/** The open budget and its state at one moment. */
export interface OpenBudget {
  readonly document: BudgetDocument;
  readonly state: BudgetDocumentState;
}

/** A source shaped for `useSyncExternalStore`. */
export interface OpenBudgetSource {
  readonly subscribe: (listener: () => void) => () => void;
  /** The same object is returned until the open budget or its state changes. */
  readonly getSnapshot: () => OpenBudget | null;
}

/**
 * Watch whichever budget is open.
 * @param controller - Holds the open budget.
 * @returns The source; null while no budget is open.
 */
export function watchOpenBudget(controller: DocumentController): OpenBudgetSource {
  let last: OpenBudget | null = null;
  return {
    subscribe: (listener) => {
      let watched = controller.current;
      let stopDocument = watched?.store.subscribe(listener);
      const stopController = controller.subscribe(() => {
        stopDocument?.();
        watched = controller.current;
        stopDocument = watched?.store.subscribe(listener);
        listener();
      });
      return () => {
        stopDocument?.();
        stopController();
      };
    },
    getSnapshot: () => {
      const document = controller.current;
      if (document === null) {
        last = null;
        return null;
      }
      const state = document.store.getState();
      if (last?.document !== document || last.state !== state) {
        last = { document, state };
      }
      return last;
    },
  };
}
