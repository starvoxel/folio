// ------------------------------
// transfer-matching.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Runs the search for transfers for an import or on demand (I1.14). It logs counts and the time, and
 * a search that fails only means no suggestions, so an import can still go on.
 */

import {
  findTransfers,
  transfersSeam,
  type BudgetModel,
  type ImportSeams,
  type TransferMatch,
  type TransfersSeam,
  type YearMonth,
} from '@folio/core';
import { FILE_EVENT_KIND } from '@folio/host-api';

import type { BudgetDocument } from '../../session/budget-document.js';
import { loggedRulesSeam } from './import/rules-run.js';

/** What every kind of match says about locks; null stands for a row with no match. */
type Found = Pick<TransferMatch, 'lockedMonth'> | null;

/** The two searches, which tests replace to make them fail. */
export interface TransferSearch {
  readonly find: typeof findTransfers;
  readonly seam: typeof transfersSeam;
}

/** The searches of one open budget. */
export interface TransferMatching {
  /**
   * Every likely transfer in a state of the budget. The last answer is kept, so asking again
   * about the same state neither searches nor logs again.
   */
  find(model: BudgetModel, lockedMonths: readonly YearMonth[]): readonly TransferMatch[];
  /** The transfers part of staging an import. */
  seam(model: BudgetModel, lockedMonths: readonly YearMonth[]): TransfersSeam;
}

/**
 * Make the searches of a budget, logged through it.
 * @param report - Takes each log event.
 * @param search - The searches to run.
 * @returns The searches that log and never throw.
 */
export function createTransferMatching(
  report: BudgetDocument['report'],
  search: TransferSearch = { find: findTransfers, seam: transfersSeam },
): TransferMatching {
  const measured = <T extends Found>(
    run: () => readonly T[],
    whenFailed: readonly T[],
  ): readonly T[] => {
    const started = performance.now();
    try {
      const found = run();
      const matches = found.filter((match) => match !== null);
      const suggested = matches.filter((match) => match.lockedMonth === null).length;
      report({
        kind: FILE_EVENT_KIND.transfersMatched,
        suggested,
        locked: matches.length - suggested,
        milliseconds: Math.round(performance.now() - started),
      });
      return found;
    } catch {
      report({ kind: FILE_EVENT_KIND.transferMatchFailed });
      return whenFailed;
    }
  };
  let last: {
    readonly model: BudgetModel;
    readonly months: string;
    readonly found: readonly TransferMatch[];
  } | null = null;
  return {
    find: (model, lockedMonths) => {
      const months = lockedMonths.join();
      if (last?.model !== model || last.months !== months) {
        last = { model, months, found: measured(() => search.find(model, lockedMonths), []) };
      }
      return last.found;
    },
    seam: (model, lockedMonths) => ({
      suggestTransfers: (rows) =>
        measured(
          () => search.seam(model, lockedMonths).suggestTransfers(rows),
          rows.map(() => null),
        ),
    }),
  };
}

// Kept with each open budget, so opening the Transfers view again does not search again.
const matchings = new WeakMap<BudgetDocument, TransferMatching>();

/**
 * @param document - The open budget.
 * @returns Its searches, logged through it.
 */
function matchingOf(document: BudgetDocument): TransferMatching {
  const made =
    matchings.get(document) ??
    createTransferMatching((event) => {
      document.report(event);
    });
  matchings.set(document, made);
  return made;
}

/**
 * @param document - The open budget.
 * @param model - A state of it.
 * @returns Every likely transfer in that state. Nothing about them is stored (T1.1).
 */
export function likelyTransfers(
  document: BudgetDocument,
  model: BudgetModel,
): readonly TransferMatch[] {
  return matchingOf(document).find(model, document.lockedMonths());
}

/**
 * @param document - The open budget.
 * @returns What staging an import into it asks the rest of the household (I1.14).
 */
export function importSeamsOf(document: BudgetDocument): ImportSeams {
  const { model } = document.store.getState();
  return {
    rules: loggedRulesSeam(model, (event) => {
      document.report(event);
    }),
    transfers: matchingOf(document).seam(model, document.lockedMonths()),
  };
}
