// ------------------------------
// transfer-answers.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The answers the classifier and the pair search read from the stored transfer decisions. */

import type { BudgetModel } from '../../budget/model.js';
import { TRANSFER_ANSWER, type TransferAnswer } from './classify.js';
import { lineKey, type LineRef } from './transaction.js';
import {
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  type TransferDestination,
} from './transfer-decision.js';

/** What the stored decisions say, indexed for reading line by line. */
export interface TransferAnswers {
  /** The classifier's question (AD-3): null for a line in no confirmed or marked transfer. */
  readonly transferOf: (ref: LineRef) => TransferAnswer | null;
  /** True for a line that is paired or marked, so it is not suggested again. */
  readonly isDecided: (ref: LineRef) => boolean;
  readonly isDismissed: (from: LineRef, to: LineRef) => boolean;
}

/**
 * Index the model's decisions. A confirmed pair whose other line is gone, which only a damaged file
 * can cause, answers nothing, so the line left is suggested again.
 * @param model - The model.
 * @returns The answers.
 */
export function transferAnswers(model: BudgetModel): TransferAnswers {
  const accountOf = new Map(model.transactions.map((row) => [row.id, row.accountId]));
  const answers = new Map<string, TransferAnswer>();
  const dismissed = new Set<string>();
  for (const decision of model.transfers) {
    if (decision.kind === TRANSFER_DECISION.markedOut) {
      answers.set(lineKey(decision.from), markedAnswer(decision.destination));
    } else if (decision.kind === TRANSFER_DECISION.dismissed) {
      dismissed.add(pairKey(decision.from, decision.to));
    } else {
      const fromAccount = accountOf.get(decision.from.transactionId);
      const toAccount = accountOf.get(decision.to.transactionId);
      if (fromAccount !== undefined && toAccount !== undefined) {
        const kind = TRANSFER_ANSWER.paired;
        answers.set(lineKey(decision.from), { kind, otherAccountId: toAccount });
        answers.set(lineKey(decision.to), { kind, otherAccountId: fromAccount });
      }
    }
  }
  return {
    transferOf: (ref) => answers.get(lineKey(ref)) ?? null,
    isDecided: (ref) => answers.has(lineKey(ref)),
    isDismissed: (from, to) => dismissed.has(pairKey(from, to)),
  };
}

/**
 * @param destination - Where a marked transfer went.
 * @returns What the classifier is told.
 */
function markedAnswer(destination: TransferDestination): TransferAnswer {
  return destination.kind === TRANSFER_DESTINATION.investment
    ? { kind: TRANSFER_ANSWER.toInvestment, entryId: destination.entryId }
    : { kind: TRANSFER_ANSWER.markedOut, countsAs: destination.kind };
}

/**
 * @param from - The side the money left.
 * @param to - The side it reached.
 * @returns A key two equal pairs share.
 */
function pairKey(from: LineRef, to: LineRef): string {
  return `${lineKey(from)}>${lineKey(to)}`;
}
