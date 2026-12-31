// ------------------------------
// pending-refusal.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  FAILURE,
  id,
  PENDING_COMMAND,
  PENDING_FAILURE,
  TRANSACTION_COMMAND,
  yearMonth,
  localDate,
} from '@folio/core';
import { FILE_EVENT_KIND, PENDING_REFUSAL_REASON } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { pendingRefusalEvent } from './pending-refusal.js';

const monthLocked = { code: FAILURE.monthLocked, months: [yearMonth('2026-11')] } as const;
const notPending = { code: PENDING_FAILURE.notPending } as const;
const transactionId = id<'Transaction'>('7a000000-0000-4000-8000-000000000001');
const importing = {
  kind: TRANSACTION_COMMAND.confirmImport,
  accountId: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
  providerId: 'td',
  transactions: [],
  importedOn: localDate('2026-12-31'),
  relisted: [],
  cleared: [],
  replacements: [],
  knownBalances: [],
} as const;

describe('pendingRefusalEvent', () => {
  describe('settlingOneThatCannotChange', () => {
    it('logsOnlyTheReason', () => {
      for (const kind of Object.values(PENDING_COMMAND)) {
        expect(pendingRefusalEvent({ kind, id: transactionId }, monthLocked)).toEqual({
          kind: FILE_EVENT_KIND.pendingRefused,
          reason: PENDING_REFUSAL_REASON.monthLocked,
        });
        expect(pendingRefusalEvent({ kind, id: transactionId }, notPending)).toEqual({
          kind: FILE_EVENT_KIND.pendingRefused,
          reason: PENDING_REFUSAL_REASON.notPending,
        });
      }
    });
  });

  describe('anImportThatReplacesNothing', () => {
    it('isNotLogged', () => {
      expect(pendingRefusalEvent(importing, monthLocked)).toBeNull();
    });
  });

  describe('anotherReason', () => {
    it('isNotLogged', () => {
      const settle = { kind: PENDING_COMMAND.keepPending, id: transactionId } as const;
      expect(pendingRefusalEvent(settle, { code: FAILURE.unknownAccount })).toBeNull();
    });
  });
});
