// ------------------------------
// pending-refusal.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the log says when a change to a pending transaction was refused. */

import { PENDING_COMMAND, TRANSACTION_COMMAND, type Command } from '@folio/core';
import { FILE_EVENT_KIND, PENDING_REFUSAL_REASON } from '@folio/host-api';

import type { RefusalEvent } from '../../session/budget-document.js';

/**
 * @param command - The refused command.
 * @param failure - Why it was refused.
 * @returns The event for a change to a pending transaction, otherwise null.
 */
export const pendingRefusalEvent: RefusalEvent = (command, failure) => {
  const reason = Object.values(PENDING_REFUSAL_REASON).find((known) => known === failure.code);
  return reason !== undefined && changesPending(command)
    ? { kind: FILE_EVENT_KIND.pendingRefused, reason }
    : null;
};

/**
 * @param command - A command.
 * @returns True when it settles or replaces a pending transaction.
 */
function changesPending(command: Command): boolean {
  return (
    command.kind === PENDING_COMMAND.removePending ||
    command.kind === PENDING_COMMAND.keepPending ||
    (command.kind === TRANSACTION_COMMAND.confirmImport && command.replacements.length > 0)
  );
}
