// ------------------------------
// model-checks.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Checks a decoded model for what a schema cannot: unique ids, valid parents, the Income category
 * and transactions that belong to accounts.
 */

import type { BudgetModel } from '../budget/model.js';
import { INCOME_CATEGORY_ID } from '../modules/household/category.js';
import { lineKey } from '../modules/household/transaction.js';
import { decidedBy } from '../modules/household/transfer-decision.js';
import type { ValidationIssue } from '../support/schema.js';

/**
 * Check what a schema cannot: ids are unique, every subcategory has a main parent, Income exists,
 * archive periods are in order, no line is in two transfers and every account setting and transaction belongs to an account. A
 * file that breaks them was not written by Folio.
 * @param model - A model whose parts each passed their schema.
 * @param read - What was read.
 * @param read.household - False when the household module is carried, so its parts are empty.
 * @returns Where it breaks a rule, with the part and position and no value; empty when sound.
 */
export function checkModel(
  model: BudgetModel,
  read: { readonly household: boolean } = { household: true },
): Map<string, ValidationIssue[]> {
  const issues = new Map<string, ValidationIssue[]>();
  const add = (part: string, path: string, message: string): void => {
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
  if (!read.household) {
    return issues;
  }
  const seenSettings = new Set<string>();
  model.householdAccounts.forEach((settings, index) => {
    if (seenSettings.has(settings.id)) {
      add('account-settings', String(index), 'Duplicate id');
    }
    seenSettings.add(settings.id);
    if (!seenAccounts.has(settings.id)) {
      add('account-settings', `${index}.id`, 'No such account');
    }
  });
  const mains = new Set(model.categories.filter((c) => c.parentId === null).map((c) => c.id));
  const seenCategories = new Set<string>();
  model.categories.forEach((category, index) => {
    if (seenCategories.has(category.id)) {
      add('categories', String(index), 'Duplicate id');
    }
    seenCategories.add(category.id);
    if (category.parentId !== null && !mains.has(category.parentId)) {
      add('categories', `${index}.parentId`, 'Parent is not a main category');
    }
  });
  if (!mains.has(INCOME_CATEGORY_ID)) {
    add('categories', '', 'Income is missing');
  }
  const seenRules = new Set<string>();
  model.rules.forEach((rule, index) => {
    if (seenRules.has(rule.id)) {
      add('rules', String(index), 'Duplicate id');
    }
    seenRules.add(rule.id);
  });
  const seenTransactions = new Set<string>();
  model.transactions.forEach((transaction, index) => {
    if (seenTransactions.has(transaction.id)) {
      add('transactions', String(index), 'Duplicate id');
    }
    seenTransactions.add(transaction.id);
    if (!seenAccounts.has(transaction.accountId)) {
      add('transactions', `${index}.accountId`, 'No such account');
    }
  });
  const seenDecisions = new Set<string>();
  const decidedLines = new Set<string>();
  model.transfers.forEach((decision, index) => {
    if (seenDecisions.has(decision.id)) {
      add('transfers', String(index), 'Duplicate id');
    }
    seenDecisions.add(decision.id);
    const lines = decidedBy(decision);
    // A decision whose transaction a damaged line lost decides nothing, so its other line may be
    // in a later one.
    if (!lines.every((line) => seenTransactions.has(line.transactionId))) {
      return;
    }
    for (const line of lines.map(lineKey)) {
      if (decidedLines.has(line)) {
        add('transfers', String(index), 'Line in two transfers');
      }
      decidedLines.add(line);
    }
  });
  return issues;
}
