// ------------------------------
// audit.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Builds audit-log entries from a command's change set (AD-10): what changed, in which months, and
 * the money-relevant fields before and after. Never a description, a note or raw file text.
 */

import type { Clock } from '../domain/clock.js';
import type { YearMonth } from '../domain/local-date.js';
import type { Money } from '../domain/money.js';
import type { TransferTreatment } from '../modules/household/household-account.js';
import {
  TRANSFER_DECISION,
  type TransferDecision,
  type TransferDestination,
} from '../modules/household/transfer-decision.js';
import {
  PART_KIND,
  type ChangePart,
  type ChangeSet,
  type EntityChange,
  type PartScope,
} from './change-set.js';
import type { CommandKind } from './command.js';

/** How an entity changed. */
export const AUDIT_CHANGE = { added: 'added', removed: 'removed', changed: 'changed' } as const;

/** One of the values of `AUDIT_CHANGE`. */
export type AuditChange = (typeof AUDIT_CHANGE)[keyof typeof AUDIT_CHANGE];

/** The money-relevant fields of an entity (AD-10); a field the entity lacks is left out. */
export interface AuditFields {
  readonly amount?: Money;
  readonly categories?: readonly (string | null)[];
  readonly fraud?: boolean;
  readonly value?: Money;
  readonly startingBalance?: Money | null;
  readonly includeInAnalysis?: boolean;
  readonly transferTreatment?: TransferTreatment;
  readonly transfer?: TransferDecision['kind'];
  readonly transferTo?: TransferDestination['kind'];
}

/** One entity a change set touched. */
export interface AuditedEntity {
  readonly kind: ChangePart['kind'];
  /** Null for a part that is not one record, such as the enabled modules. */
  readonly id: string | null;
  readonly change: AuditChange;
  readonly before: AuditFields | null;
  readonly after: AuditFields | null;
}

/** How many entities of one kind, in one scope, changed one way: one line of an entry's summary. */
export interface AuditCount {
  readonly kind: ChangePart['kind'];
  /** A month, or `global` for records no month owns, so an import's rows read per month. */
  readonly scope: PartScope;
  readonly change: AuditChange;
  readonly count: number;
}

/** One line of the audit log (AD-10). It is never replayed and never feeds diagnostic logging. */
export interface AuditEntry {
  /** When, from the injected `Clock`, in milliseconds since the Unix epoch. */
  readonly at: number;
  readonly command: CommandKind;
  /** True when the entry records undoing the command. */
  readonly undo: boolean;
  readonly months: readonly YearMonth[];
  readonly entities: readonly AuditedEntity[];
  /** Counts only, never record content, in the order each line first appears. */
  readonly summary: readonly AuditCount[];
}

/** One part of a given kind. */
type PartOf<K extends ChangePart['kind']> = Extract<ChangePart, { readonly kind: K }>;

/** What the audit log records of each kind of part; only money-relevant fields are kept. */
const AUDIT: { readonly [K in ChangePart['kind']]: (part: PartOf<K>) => AuditedEntity } = {
  [PART_KIND.transaction]: (part) =>
    recorded(part, (transaction) => ({
      amount: transaction.amount,
      categories: transaction.lines.map((line) => line.categoryId),
      fraud: transaction.fraud !== null,
    })),
  [PART_KIND.observation]: (part) =>
    recorded(part, (observation) => ({ value: observation.value })),
  [PART_KIND.account]: (part) =>
    recorded(part, (account) => ({ startingBalance: account.startingBalance?.amount ?? null })),
  [PART_KIND.householdAccount]: (part) =>
    recorded(part, (settings) => ({
      includeInAnalysis: settings.includeInAnalysis,
      transferTreatment: settings.transferTreatment,
    })),
  [PART_KIND.transferDecision]: (part) =>
    recorded(part, (decision) => ({
      transfer: decision.kind,
      ...(decision.kind === TRANSFER_DECISION.markedOut
        ? { transferTo: decision.destination.kind }
        : {}),
    })),
  [PART_KIND.category]: (part) => recorded(part, () => null),
  [PART_KIND.householdPreferences]: unrecorded,
  [PART_KIND.enabledModules]: unrecorded,
  [PART_KIND.setupProgress]: unrecorded,
  [PART_KIND.modulePart]: unrecorded,
};

/**
 * Build the audit entry for a command that was applied, or undone.
 * @param command - The command's kind.
 * @param changeSet - The change set that was applied: the command's, or its inverse for an undo.
 * @param clock - Supplies the instant.
 * @param undo - True when the change set undid the command.
 * @returns The entry.
 */
export function auditEntryFor(
  command: CommandKind,
  changeSet: ChangeSet,
  clock: Clock,
  undo = false,
): AuditEntry {
  const scoped = changeSet.parts.map((part) => ({ scope: part.scope, entity: audited(part) }));
  return {
    at: clock.nowEpochMs(),
    command,
    undo,
    months: changeSet.touchedMonths,
    entities: scoped.map(({ entity }) => entity),
    summary: summaryOf(scoped),
  };
}

/**
 * @param scoped - Each audited entity with its part's scope.
 * @returns The entities counted by kind, scope and change.
 */
function summaryOf(
  scoped: readonly { readonly scope: PartScope; readonly entity: AuditedEntity }[],
): readonly AuditCount[] {
  const counts = new Map<string, AuditCount>();
  scoped.forEach(({ scope, entity }) => {
    const key = `${entity.kind}|${scope}|${entity.change}`;
    const count = counts.get(key)?.count ?? 0;
    counts.set(key, { kind: entity.kind, scope, change: entity.change, count: count + 1 });
  });
  return [...counts.values()];
}

/**
 * @param part - One part of a change set.
 * @returns What the audit log records of it.
 */
function audited<K extends ChangePart['kind']>(part: PartOf<K>): AuditedEntity {
  return AUDIT[part.kind](part);
}

/**
 * @param part - A part that changes one record.
 * @param fields - Picks the record's money-relevant fields.
 * @returns The audited entity.
 */
function recorded<T extends { readonly id: string }>(
  part: { readonly kind: ChangePart['kind'] } & EntityChange<T>,
  fields: (value: T) => AuditFields | null,
): AuditedEntity {
  const before = part.before?.value ?? null;
  const after = part.after?.value ?? null;
  return {
    kind: part.kind,
    id: (after ?? before)?.id ?? null,
    change: changeOf(before, after),
    before: before === null ? null : fields(before),
    after: after === null ? null : fields(after),
  };
}

/**
 * @param part - A part that does not hold one record.
 * @returns It recorded by its kind alone.
 */
function unrecorded(part: ChangePart): AuditedEntity {
  return {
    kind: part.kind,
    id: null,
    change: changeOf(part.before, part.after),
    before: null,
    after: null,
  };
}

/**
 * @param before - What there was, or null.
 * @param after - What there is, or null.
 * @returns How it changed.
 */
function changeOf(before: unknown, after: unknown): AuditChange {
  if (before === null) {
    return AUDIT_CHANGE.added;
  }
  return after === null ? AUDIT_CHANGE.removed : AUDIT_CHANGE.changed;
}
