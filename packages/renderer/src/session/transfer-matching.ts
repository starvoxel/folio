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
  type TransferMatch,
  type TransfersSeam,
  type YearMonth,
} from '@folio/core';

import type { FileSession } from './file-session.js';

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
 * Make the searches of a budget, logged through its session.
 * @param session - The file session, which logs.
 * @param search - The searches to run.
 * @returns The searches that log and never throw.
 */
export function createTransferMatching(
  session: Pick<FileSession, 'reportTransferMatch'>,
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
      session.reportTransferMatch({
        suggested,
        locked: matches.length - suggested,
        milliseconds: Math.round(performance.now() - started),
      });
      return found;
    } catch {
      session.reportTransferMatch(null);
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
