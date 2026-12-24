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
import { recorded, unrecorded, type AuditChange, type AuditedEntity } from './audited-entity.js';
import type { ModuleChangeHandlers } from './change-handler.js';
import {
  PART_KIND,
  type ChangePart,
  type ChangeSet,
  type ModuleChangeKind,
  type PartOf,
  type PartScope,
} from './change-set.js';
import type { CommandKind } from './command.js';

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

/** Where the modules' audit rules are found; a `ModuleRegistry` is one. */
interface ChangeAudits {
  readonly changes: Partial<ModuleChangeHandlers>;
}

/** What the audit log records of one kind of part. */
interface ChangeAudit<K extends ChangePart['kind']> {
  readonly audit: (part: PartOf<K>) => AuditedEntity;
}

/** What the audit log records of the shared core's parts; only money-relevant fields are kept. */
const CORE_AUDITS: {
  readonly [K in Exclude<ChangePart['kind'], ModuleChangeKind>]: ChangeAudit<K>;
} = {
  [PART_KIND.observation]: {
    audit: (part) => recorded(part, (observation) => ({ value: observation.value })),
  },
  [PART_KIND.account]: {
    audit: (part) =>
      recorded(part, (account) => ({ startingBalance: account.startingBalance?.amount ?? null })),
  },
  [PART_KIND.enabledModules]: { audit: unrecorded },
  [PART_KIND.setupProgress]: { audit: unrecorded },
  [PART_KIND.modulePart]: { audit: unrecorded },
};

/**
 * Build the audit entry for a command that was applied, or undone.
 * @param command - The command's kind.
 * @param changeSet - The change set that was applied: the command's, or its inverse for an undo.
 * @param clock - Supplies the instant.
 * @param modules - The registered modules, for their own kinds of part.
 * @param undo - True when the change set undid the command.
 * @returns The entry.
 */
export function auditEntryFor(
  command: CommandKind,
  changeSet: ChangeSet,
  clock: Clock,
  modules: ChangeAudits,
  undo = false,
): AuditEntry {
  const scoped = changeSet.parts.map((part) => ({
    scope: part.scope,
    entity: audited(part, modules),
  }));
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
 * @param modules - The registered modules.
 * @returns What the audit log records of it.
 * @throws {RangeError} When no registered module audits the part, which is a bug.
 */
function audited<K extends ChangePart['kind']>(
  part: PartOf<K>,
  modules: ChangeAudits,
): AuditedEntity {
  const audits: { readonly [P in ChangePart['kind']]?: ChangeAudit<P> } = {
    ...modules.changes,
    ...CORE_AUDITS,
  };
  const audit = audits[part.kind];
  if (audit === undefined) {
    throw new RangeError(`No module audits a ${part.kind} change`);
  }
  return audit.audit(part);
}
