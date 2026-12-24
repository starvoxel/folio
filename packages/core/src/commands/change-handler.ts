// ------------------------------
// change-handler.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What a module registers for each kind of change part it adds: how to apply it and audit it. */

import type { AuditedEntity } from './audited-entity.js';
import type { ChangeApplier, ModuleChangeKind, PartOf } from './change-set.js';

/** One kind of change part of a module. Undoing needs nothing: before and after swap. */
export interface ChangeHandler<K extends ModuleChangeKind> extends ChangeApplier<K> {
  /** What the audit log records of it. */
  readonly audit: (part: PartOf<K>) => AuditedEntity;
}

/** The handler of every kind of change part the modules add. */
export type ModuleChangeHandlers = { readonly [K in ModuleChangeKind]: ChangeHandler<K> };
