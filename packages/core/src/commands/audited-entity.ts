// ------------------------------
// audited-entity.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What the audit log records of one changed entity (AD-10), and the helpers that build it. A module
 * uses them for its own kinds of change.
 */

import type { Money } from '../domain/money.js';
import type { ModuleAuditFields } from '../module-host/module-types.js';
import type { ChangePart, EntityChange } from './change-set.js';

/** How an entity changed. */
export const AUDIT_CHANGE = { added: 'added', removed: 'removed', changed: 'changed' } as const;

/** One of the values of `AUDIT_CHANGE`. */
export type AuditChange = (typeof AUDIT_CHANGE)[keyof typeof AUDIT_CHANGE];

/** The money-relevant fields of an entity (AD-10); a field the entity lacks is left out. */
export interface AuditFields extends ModuleAuditFields {
  readonly value?: Money;
  readonly startingBalance?: Money | null;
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

/**
 * @param part - A part that changes one record.
 * @param fields - Picks the record's money-relevant fields.
 * @returns The audited entity.
 */
export function recorded<T extends { readonly id: string }>(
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
export function unrecorded(part: ChangePart): AuditedEntity {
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
