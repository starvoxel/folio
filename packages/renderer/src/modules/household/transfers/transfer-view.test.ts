// ------------------------------
// transfer-view.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { findTransfers, id, TRANSFER_COMMAND, TRANSFER_DESTINATION, yearMonth } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { run } from '#tests/support/run-command.js';
import {
  TRANSFER_ACCOUNT,
  TRANSFER_TRANSACTION,
  transferBudget,
} from '#tests/support/transfer-budget.js';
import { lineLookup, openLinesOf, TRANSFER_ROW, transferRows } from './transfer-view.js';

const NOVEMBER = yearMonth('2026-11');
const { sent, received, receivedLater, rent, receivedLate } = TRANSFER_TRANSACTION;
const budget = transferBudget();
const PAIR_ID = id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000001');
const MARK_ID = id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000002');
const refOf = (transaction: typeof sent) => ({ transactionId: transaction.id, line: 0 });
const pair = { id: PAIR_ID, from: refOf(sent), to: refOf(received) };
const decided = run(run(budget, { kind: TRANSFER_COMMAND.confirmPair, ...pair }), {
  kind: TRANSFER_COMMAND.markTransferOut,
  id: MARK_ID,
  from: refOf(rent),
  destination: { kind: TRANSFER_DESTINATION.savings },
});

describe('transferRows', () => {
  describe('nothingDecided', () => {
    it('listsTheClosestMatchThenTheOtherWithBothAccounts', () => {
      const rows = transferRows(budget, findTransfers(budget, []), lineLookup(budget));
      expect(rows).toMatchObject([
        {
          kind: TRANSFER_ROW.suggested,
          from: { accountName: TRANSFER_ACCOUNT.chequing.name, description: sent.description },
          to: { accountName: TRANSFER_ACCOUNT.savings.name, description: received.description },
        },
        { kind: TRANSFER_ROW.alternative, to: { description: receivedLater.description } },
      ]);
    });
  });

  describe('aSideInAClosedMonth', () => {
    it('namesTheMonth', () => {
      const [match] = findTransfers(budget, []);
      const locked = match === undefined ? [] : [{ ...match, lockedMonth: NOVEMBER }];
      expect(transferRows(budget, locked, lineLookup(budget))).toMatchObject([
        { kind: TRANSFER_ROW.locked, month: NOVEMBER },
      ]);
    });
  });

  describe('decisions', () => {
    it('areListedNewestFirstAfterTheSuggestions', () => {
      const rows = transferRows(decided, [], lineLookup(decided));
      expect(rows.map(({ kind, key }) => [kind, key])).toEqual([
        [TRANSFER_ROW.confirmed, PAIR_ID],
        [TRANSFER_ROW.markedOut, MARK_ID],
      ]);
    });

    it('leaveOutADismissedPair', () => {
      const dismissed = run(budget, { kind: TRANSFER_COMMAND.dismissPair, ...pair });
      expect(transferRows(dismissed, [], lineLookup(dismissed))).toEqual([]);
    });

    it('keepAPairWhoseOtherSideADamagedFileLost', () => {
      const damaged = {
        ...decided,
        transactions: decided.transactions.filter((row) => row.id !== received.id),
      };
      const [row] = transferRows(damaged, [], lineLookup(damaged));
      expect(row).toMatchObject({ kind: TRANSFER_ROW.confirmed, to: null });
    });
  });
});

describe('openLinesOf', () => {
  describe('aMonth', () => {
    it('listsItsUndecidedLinesNewestFirst', () => {
      const open = openLinesOf(decided, NOVEMBER, lineLookup(decided));
      expect(open.map(({ ref }) => ref.transactionId)).toEqual([receivedLate.id, receivedLater.id]);
    });
  });
});
