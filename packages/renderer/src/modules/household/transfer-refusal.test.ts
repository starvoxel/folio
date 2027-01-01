// ------------------------------
// transfer-refusal.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  COMMAND_KIND,
  FAILURE,
  fixedClock,
  id,
  localDate,
  money,
  TRANSFER_COMMAND,
  yearMonth,
  type BudgetModel,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import {
  createHostFileStore,
  createMockHost,
  FILE_EVENT_KIND,
  TRANSFER_REFUSAL_REASON,
  type FileEvent,
  type FileRef,
} from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { IMPORT_ACCOUNT, importBudget } from '#tests/support/import-budget.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { contextWith } from '#tests/support/run-command.js';
import { unwrapResult } from '../../../../core/src/support/result.js';
import { createBudgetDocument, type BudgetDocument } from '../../session/budget-document.js';
import { createFileSession } from '../../session/file-session.js';
import { webDigest } from '../../session/web-digest.js';
import { UI_REGISTRY } from '../../ui-startup.js';
import { transferRefusalEvent } from './transfer-refusal.js';

const monthLocked = { code: FAILURE.monthLocked, months: [yearMonth('2026-11')] } as const;
const unpair = {
  kind: TRANSFER_COMMAND.unpair,
  id: id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000009'),
} as const;

/**
 * @param model - What the budget holds.
 * @param report - Takes each event the session logs.
 * @returns A document over it with November closed, logging what the shipped modules log.
 */
async function openDocument(
  model: BudgetModel,
  report: (event: FileEvent) => void,
): Promise<BudgetDocument> {
  const file: FileRef = { path: '/data/Household 2027.folio', name: 'Household 2027.folio' };
  const session = createFileSession({
    registry: SHIPPED_REGISTRY,
    store: createHostFileStore(createMockHost()),
    digest: webDigest,
    clock: fixedClock(localDate('2026-12-24')),
    appVersion: '0.0.0-test',
    chooseSaveLocation: () => Promise.resolve(file),
    report,
  });
  const opened = unwrapResult(await session.create('Household 2027'));
  const context = { ...contextWith(), lockedMonths: [yearMonth('2026-11')] };
  return createBudgetDocument(
    session,
    { ...opened, model },
    () => context,
    UI_REGISTRY.refusalEvents,
  );
}

describe('transferRefusalEvent', () => {
  describe('aPairAcrossAClosedMonth', () => {
    it('isRefusedAndLogsOnlyTheReason', async () => {
      const events: FileEvent[] = [];
      const from = inventedTransaction(1, IMPORT_ACCOUNT.other.id, localDate('2026-11-30'));
      const to = inventedTransaction(2, IMPORT_ACCOUNT.matching.id, localDate('2026-12-01'));
      const amount = money(from.amount * -1);
      const received = { ...to, amount, lines: to.lines.map((line) => ({ ...line, amount })) };
      const document = await openDocument(
        { ...importBudget(), transactions: [from, received] },
        (event) => events.push(event),
      );
      const refused = document.dispatch({
        kind: TRANSFER_COMMAND.confirmPair,
        id: unpair.id,
        from: { transactionId: from.id, line: 0 },
        to: { transactionId: received.id, line: 0 },
      });
      expect(!refused.ok && refused.error.code).toBe(FAILURE.monthLocked);
      expect(events.at(-1)).toEqual({
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      });
    });
  });

  describe('aTransferDecisionInAClosedMonth', () => {
    it('logsOnlyTheReason', () => {
      expect(transferRefusalEvent(unpair, monthLocked)).toEqual({
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      });
    });
  });

  describe('anotherCommandOrAnotherReason', () => {
    it('isNotLogged', () => {
      const other = {
        kind: COMMAND_KIND.deleteAccount,
        id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
      } as const;
      expect(transferRefusalEvent(other, monthLocked)).toBeNull();
      expect(transferRefusalEvent(unpair, { code: FAILURE.unknownAccount })).toBeNull();
    });
  });
});
