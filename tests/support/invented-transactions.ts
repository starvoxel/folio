// ------------------------------
// invented-transactions.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Invented transaction records for tests: valid by the part schema, with no real data. */

import { id, type Id } from '../../packages/core/src/domain/id.js';
import { localDate, type LocalDate } from '../../packages/core/src/domain/local-date.js';
import { money } from '../../packages/core/src/domain/money.js';
import {
  lineByRule,
  type Transaction,
} from '../../packages/core/src/modules/household/transaction.js';

/** The file hash invented transactions carry. */
export const INVENTED_FILE_HASH = 'a'.repeat(64);

/**
 * Invent an unsplit, uncategorized transaction.
 * @param index - Makes the id, line and amount distinct.
 * @param accountId - Its account.
 * @param date - Its date.
 * @returns The transaction.
 */
export function inventedTransaction(
  index: number,
  accountId: Id<'Account'>,
  date: LocalDate = localDate('2026-11-15'),
): Transaction {
  const amount = money(-(index + 1) * 7);
  return {
    id: id<'Transaction'>(`7a000000-0000-4000-8000-${String(index).padStart(12, '0')}`),
    accountId,
    date,
    description: `Invented shop ${String(index)}`,
    merchantCategory: null,
    amount,
    source: { fileHash: INVENTED_FILE_HASH, line: index + 2, raw: `row ${String(index)}` },
    pending: false,
    pendingSeenOn: null,
    lines: [lineByRule(amount, null)],
    suspicious: null,
    fraud: null,
    note: null,
  };
}
