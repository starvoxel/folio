// ------------------------------
// transfer-refusal.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { FAILURE, id, TRANSFER_COMMAND, yearMonth, COMMAND_KIND } from '@folio/core';
import { FILE_EVENT_KIND, TRANSFER_REFUSAL_REASON } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { transferRefusalEvent } from './transfer-refusal.js';

const monthLocked = { code: FAILURE.monthLocked, months: [yearMonth('2026-11')] } as const;
const unpair = {
  kind: TRANSFER_COMMAND.unpair,
  id: id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000009'),
} as const;

describe('transferRefusalEvent', () => {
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
