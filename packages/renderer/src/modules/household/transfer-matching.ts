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
  NULL_SEAMS,
  transfersSeam,
  type BudgetModel,
  type ImportSeams,
  type TransferMatch,
  type TransfersSeam,
  type YearMonth,
} from '@folio/core';
import { FILE_EVENT_KIND } from '@folio/host-api';

import type { BudgetDocument } from '../../session/budget-document.js';

/** What every kind of match says about locks; null stands for a row with no match. */
type Found = Pick<TransferMatch, 'lockedMonth'> | null;

/** The two searches, which tests replace to make them fail. */
export interface TransferSearch {
  readonly find: typeof findTransfers;
  readonly seam: typeof transfersSeam;
}

/** The searches of one open budget. */
export interface TransferMatching {
  /** Every likely transfer in the budget now. */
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
  return {
    find: (model, lockedMonths) => measured(() => search.find(model, lockedMonths), []),
    seam: (model, lockedMonths) => ({
      suggestTransfers: (rows) =>
        measured(
          () => search.seam(model, lockedMonths).suggestTransfers(rows),
          rows.map(() => null),
        ),
    }),
  };
}

/**
 * @param document - The open budget.
 * @returns What staging an import into it asks the rest of the household (I1.14).
 */
export function importSeamsOf(document: BudgetDocument): ImportSeams {
  const { model } = document.store.getState();
  return {
    ...NULL_SEAMS,
    transfers: createTransferMatching((event) => {
      document.report(event);
    }).seam(model, document.lockedMonths()),
  };
}
