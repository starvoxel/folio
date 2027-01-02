// ------------------------------
// household-events.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The file events of the household module: their fields, and the check of each. */

import { isCount, knownValue, type EventParsers } from '../value-checks.js';

/** The kind of every event of the household module. */
export const HOUSEHOLD_EVENT_KIND = {
  transfersMatched: 'transfersMatched',
  transferMatchFailed: 'transferMatchFailed',
  transferRefused: 'transferRefused',
  rulesRun: 'rulesRun',
  rulesRunFailed: 'rulesRunFailed',
  ruleSkipped: 'ruleSkipped',
  pendingImported: 'pendingImported',
  pendingSettled: 'pendingSettled',
  pendingRefused: 'pendingRefused',
} as const;

/** Why a decision about a transfer was refused, as the log may say it. */
export const TRANSFER_REFUSAL_REASON = { monthLocked: 'monthLocked' } as const;

/** Why a decision about a transfer was refused. */
export type TransferRefusalReason =
  (typeof TRANSFER_REFUSAL_REASON)[keyof typeof TRANSFER_REFUSAL_REASON];

/** What became of a pending transaction the person settled, as the log may say it. */
export const PENDING_OUTCOME = { removed: 'removed', kept: 'kept' } as const;

/** What became of a pending transaction the person settled. */
export type PendingOutcome = (typeof PENDING_OUTCOME)[keyof typeof PENDING_OUTCOME];

/** Why a change to a pending transaction was refused, as the log may say it. */
export const PENDING_REFUSAL_REASON = {
  monthLocked: 'monthLocked',
  notPending: 'notPending',
} as const;

/** Why a change to a pending transaction was refused. */
export type PendingRefusalReason =
  (typeof PENDING_REFUSAL_REASON)[keyof typeof PENDING_REFUSAL_REASON];

/** What an import did with pending transactions, as the log may say it. */
export interface PendingImportLog {
  readonly added: number;
  /** Pending transactions a row of the file took the place of. */
  readonly replaced: number;
  /** Pending transactions removed because the file no longer had them. */
  readonly cleared: number;
  /** Pending rows that could not be read or that the person skipped. */
  readonly leftOut: number;
}

/** What one search for transfers found and how long it took, as the log may say it. */
export interface TransferMatchLog {
  readonly suggested: number;
  /** Matches with a side in a closed month. */
  readonly locked: number;
  readonly milliseconds: number;
}

/** What one run of the rules did and how long it took, as the log may say it. */
export interface RulesRunLog {
  readonly rows: number;
  readonly categorized: number;
  readonly milliseconds: number;
}

/** Why a rule could not be tried, as the log may say it. */
export const RULE_SKIP_REASON = {
  /** Some descriptions were too long for its pattern. */
  tooLong: 'tooLong',
  /** The pattern engine refuses its pattern. */
  unusable: 'unusable',
} as const;

/** Why a rule could not be tried. */
export type RuleSkipReason = (typeof RULE_SKIP_REASON)[keyof typeof RULE_SKIP_REASON];

/** An event of the household module: a closed list of facts, never text, names or amounts. */
export type HouseholdEvent =
  | ({ readonly kind: typeof HOUSEHOLD_EVENT_KIND.transfersMatched } & TransferMatchLog)
  | { readonly kind: typeof HOUSEHOLD_EVENT_KIND.transferMatchFailed }
  | {
      readonly kind: typeof HOUSEHOLD_EVENT_KIND.transferRefused;
      readonly reason: TransferRefusalReason;
    }
  | ({ readonly kind: typeof HOUSEHOLD_EVENT_KIND.rulesRun } & RulesRunLog)
  | { readonly kind: typeof HOUSEHOLD_EVENT_KIND.rulesRunFailed }
  | {
      /** Names the rule by id only, never by its pattern. */
      readonly kind: typeof HOUSEHOLD_EVENT_KIND.ruleSkipped;
      readonly id: string;
      readonly reason: RuleSkipReason;
    }
  | ({ readonly kind: typeof HOUSEHOLD_EVENT_KIND.pendingImported } & PendingImportLog)
  | { readonly kind: typeof HOUSEHOLD_EVENT_KIND.pendingSettled; readonly outcome: PendingOutcome }
  | {
      readonly kind: typeof HOUSEHOLD_EVENT_KIND.pendingRefused;
      readonly reason: PendingRefusalReason;
    };

/** The check of each event of the household module. */
export const HOUSEHOLD_EVENT_PARSERS: EventParsers<HouseholdEvent> = {
  transfersMatched: (fields) => {
    const { suggested, locked, milliseconds } = fields;
    return isCount(suggested) && isCount(locked) && isCount(milliseconds)
      ? { kind: HOUSEHOLD_EVENT_KIND.transfersMatched, suggested, locked, milliseconds }
      : null;
  },
  transferMatchFailed: () => ({ kind: HOUSEHOLD_EVENT_KIND.transferMatchFailed }),
  transferRefused: (fields) => {
    const reason = knownValue(TRANSFER_REFUSAL_REASON, fields['reason']);
    return reason === undefined ? null : { kind: HOUSEHOLD_EVENT_KIND.transferRefused, reason };
  },
  rulesRun: (fields) => {
    const { rows, categorized, milliseconds } = fields;
    return isCount(rows) && isCount(categorized) && isCount(milliseconds)
      ? { kind: HOUSEHOLD_EVENT_KIND.rulesRun, rows, categorized, milliseconds }
      : null;
  },
  rulesRunFailed: () => ({ kind: HOUSEHOLD_EVENT_KIND.rulesRunFailed }),
  ruleSkipped: (fields, names) => {
    const { id } = fields;
    const reason = knownValue(RULE_SKIP_REASON, fields['reason']);
    return names.isId(id) && reason !== undefined
      ? { kind: HOUSEHOLD_EVENT_KIND.ruleSkipped, id, reason }
      : null;
  },
  pendingImported: (fields) => {
    const { added, replaced, cleared, leftOut } = fields;
    return isCount(added) && isCount(replaced) && isCount(cleared) && isCount(leftOut)
      ? { kind: HOUSEHOLD_EVENT_KIND.pendingImported, added, replaced, cleared, leftOut }
      : null;
  },
  pendingSettled: (fields) => {
    const outcome = knownValue(PENDING_OUTCOME, fields['outcome']);
    return outcome === undefined ? null : { kind: HOUSEHOLD_EVENT_KIND.pendingSettled, outcome };
  },
  pendingRefused: (fields) => {
    const reason = knownValue(PENDING_REFUSAL_REASON, fields['reason']);
    return reason === undefined ? null : { kind: HOUSEHOLD_EVENT_KIND.pendingRefused, reason };
  },
};
