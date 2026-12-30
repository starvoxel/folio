// ------------------------------
// model-check.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Checks the household part of an opened budget for what a schema cannot: unique ids, valid parents,
 * the Income category, settings and transactions that belong to accounts, and no line in two
 * transfers.
 */

import type { BudgetModel } from '../../budget/model.js';
import type { ReportIssue } from '../../file/module-registry.js';
import { INCOME_CATEGORY_ID } from './category.js';
import { lineKey } from './transaction.js';
import { decidedBy } from './transfer-decision.js';

/**
 * @param model - A model whose parts each passed their schema.
 * @param add - Reports a broken rule, with the part and position and no value.
 */
export function checkHousehold(model: BudgetModel, add: ReportIssue): void {
  const accountIds = new Set<string>(model.accounts.map((account) => account.id));
  const seenSettings = new Set<string>();
  model.householdAccounts.forEach((settings, index) => {
    if (seenSettings.has(settings.id)) {
      add('account-settings', String(index), 'Duplicate id');
    }
    seenSettings.add(settings.id);
    if (!accountIds.has(settings.id)) {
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
    if (!accountIds.has(transaction.accountId)) {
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
}
