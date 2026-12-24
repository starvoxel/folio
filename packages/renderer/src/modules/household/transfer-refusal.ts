// ------------------------------
// transfer-refusal.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the log says when a decision about a transfer was refused. */

import { FAILURE, TRANSFER_COMMAND } from '@folio/core';
import { FILE_EVENT_KIND, TRANSFER_REFUSAL_REASON } from '@folio/host-api';

import type { RefusalEvent } from '../../session/budget-document.js';

const TRANSFER_KINDS: ReadonlySet<string> = new Set(Object.values(TRANSFER_COMMAND));

/**
 * @param command - The refused command.
 * @param failure - Why it was refused.
 * @returns The event for a transfer decision that a closed month refused, otherwise null.
 */
export const transferRefusalEvent: RefusalEvent = (command, failure) =>
  failure.code === FAILURE.monthLocked && TRANSFER_KINDS.has(command.kind)
    ? { kind: FILE_EVENT_KIND.transferRefused, reason: TRANSFER_REFUSAL_REASON.monthLocked }
    : null;
