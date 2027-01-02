// ------------------------------
// model-checks.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Checks a decoded model for what a schema cannot, with the checks each module registers. */

import type { BudgetModel } from '../budget/model.js';
import type { ValidationIssue } from '../support/schema.js';
import { partKey, SHARED_MODULE, type PartKey } from './manifest.js';
import type { ModuleDefinition, ReportIssue } from './module-registry.js';
import { SHARED_PART } from './parts.js';

/**
 * Check what a schema cannot: ids are unique, archive periods are in order, and whatever the modules
 * check of their own records. A file that breaks a rule was not written by Folio.
 * @param model - A model whose parts each passed their schema.
 * @param definitions - The modules that were read, for their checks; a carried module's parts are empty.
 * @returns Where it breaks a rule, with the part and position and no value; empty when sound.
 */
export function checkModel(
  model: BudgetModel,
  definitions: readonly ModuleDefinition[],
): Map<PartKey, ValidationIssue[]> {
  const issues = new Map<PartKey, ValidationIssue[]>();
  const reporterFor =
    (module: string): ReportIssue =>
    (part, path, message) => {
      const key = partKey({ module, name: part });
      issues.set(key, [...(issues.get(key) ?? []), { path, message }]);
    };
  const add = reporterFor(SHARED_MODULE);
  const seenAccounts = new Set<string>();
  model.accounts.forEach((account, index) => {
    if (seenAccounts.has(account.id)) {
      add(SHARED_PART.accounts, String(index), 'Duplicate id');
    }
    seenAccounts.add(account.id);
    if (new Set(account.owners).size !== account.owners.length) {
      add(SHARED_PART.accounts, `${index}.owners`, 'Duplicate owner');
    }
    account.archivePeriods.forEach((period, at) => {
      const open = period.unarchivedOn === null;
      if (
        (open && at !== account.archivePeriods.length - 1) ||
        (!open && period.unarchivedOn < period.archivedFrom)
      ) {
        add(SHARED_PART.accounts, `${index}.archivePeriods.${at}`, 'Archive periods out of order');
      }
    });
  });
  const seenObservations = new Set<string>();
  model.observations.forEach((observation, index) => {
    if (seenObservations.has(observation.id)) {
      add(SHARED_PART.observations, String(index), 'Duplicate id');
    }
    seenObservations.add(observation.id);
  });
  for (const { name, checks } of definitions) {
    const report = reporterFor(name);
    checks.forEach((check) => {
      check(model, report);
    });
  }
  return issues;
}
