// ------------------------------
// rules-run.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Runs the household's rules on the rows of an import (I1.14) and logs the run. A run that fails
 * only means no suggestions, so an import can still go on.
 */

import { runRules, type BudgetModel, type RulesSeam } from '@folio/core';
import { FILE_EVENT_KIND, RULE_SKIP_REASON } from '@folio/host-api';

import type { BudgetDocument } from '../../../session/budget-document.js';

/**
 * Make the rules part of staging an import.
 * @param model - The budget.
 * @param report - Takes each log event; none holds a description, a pattern or an amount.
 * @param run - Runs the rules; tests replace it to make it fail.
 * @returns The seam, which never throws.
 */
export function loggedRulesSeam(
  model: BudgetModel,
  report: BudgetDocument['report'],
  run: typeof runRules = runRules,
): RulesSeam {
  return {
    suggestCategories: (rows) => {
      const started = performance.now();
      try {
        const { matches, limited, unusable } = run(model, rows);
        report({
          kind: FILE_EVENT_KIND.rulesRun,
          rows: rows.length,
          categorized: matches.filter((match) => match !== null).length,
          milliseconds: Math.round(performance.now() - started),
        });
        for (const id of limited) {
          report({ kind: FILE_EVENT_KIND.ruleSkipped, id, reason: RULE_SKIP_REASON.tooLong });
        }
        for (const id of unusable) {
          report({ kind: FILE_EVENT_KIND.ruleSkipped, id, reason: RULE_SKIP_REASON.unusable });
        }
        return matches;
      } catch {
        report({ kind: FILE_EVENT_KIND.rulesRunFailed });
        return rows.map(() => null);
      }
    },
  };
}
