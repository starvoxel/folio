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
import type { ModelCheck, ReportIssue } from './module-registry.js';

/**
 * Check what a schema cannot: ids are unique, archive periods are in order, and whatever the modules
 * check of their own records. A file that breaks a rule was not written by Folio.
 * @param model - A model whose parts each passed their schema.
 * @param checks - The checks of the modules that were read; a carried module's parts are empty.
 * @returns Where it breaks a rule, with the part and position and no value; empty when sound.
 */
export function checkModel(
  model: BudgetModel,
  checks: readonly ModelCheck[],
): Map<string, ValidationIssue[]> {
  const issues = new Map<string, ValidationIssue[]>();
  const add: ReportIssue = (part, path, message) => {
    issues.set(part, [...(issues.get(part) ?? []), { path, message }]);
  };
  const seenAccounts = new Set<string>();
  model.accounts.forEach((account, index) => {
    if (seenAccounts.has(account.id)) {
      add('accounts', String(index), 'Duplicate id');
    }
    seenAccounts.add(account.id);
    if (new Set(account.owners).size !== account.owners.length) {
      add('accounts', `${index}.owners`, 'Duplicate owner');
    }
    account.archivePeriods.forEach((period, at) => {
      const open = period.unarchivedOn === null;
      if (
        (open && at !== account.archivePeriods.length - 1) ||
        (!open && period.unarchivedOn < period.archivedFrom)
      ) {
        add('accounts', `${index}.archivePeriods.${at}`, 'Archive periods out of order');
      }
    });
  });
  const seenObservations = new Set<string>();
  model.observations.forEach((observation, index) => {
    if (seenObservations.has(observation.id)) {
      add('observations', String(index), 'Duplicate id');
    }
    seenObservations.add(observation.id);
  });
  for (const check of checks) {
    check(model, add);
  }
  return issues;
}
