// ------------------------------
// rule-impact.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Runs a budget's rules: on the rows of an import (I1.14), and on past lines when the rules change
 * (C1.8, C1.9). The command and its preview use the same function, so they cannot disagree.
 */

import type { BudgetModel } from '../../../budget/model.js';
import type { Id } from '../../../domain/id.js';
import type { YearMonth } from '../../../domain/local-date.js';
import type { Category } from '../category.js';
import { profilesOf } from '../import/bundled-profiles.js';
import { foldHeader } from '../import/header-matching.js';
import { profileOfProvider } from '../import/import-account.js';
import type { RuleRow } from '../import/import-seams.js';
import { recategorizeOpenLines, type RecategorizedLine } from '../recategorize.js';
import {
  CATEGORY_SET_BY,
  lineByRule,
  type RuleMatch,
  type SourceCell,
  type Transaction,
  type TransactionLine,
} from '../transaction.js';
import { createRuleEngine, type RuleEngine, type RuleLine } from './rule-engine.js';
import type { Rule } from './rule.js';

/**
 * Prepare rules to run against a budget. A rule whose category is archived or missing, which only a
 * damaged file can have enabled, is left out so it never categorizes anything.
 * @param rules - The rules.
 * @param categories - The budget's categories.
 * @returns The engine.
 */
export function engineFor(rules: readonly Rule[], categories: readonly Category[]): RuleEngine {
  const usable = new Set(categories.filter((each) => !each.isArchived).map((each) => each.id));
  return createRuleEngine(rules.filter((rule) => usable.has(rule.categoryId)));
}

/** What the rules say about the rows of an import. */
export interface RulesRun {
  /** The rule that fits each row, in their order; null where none does. */
  readonly matches: readonly (RuleMatch | null)[];
  /** Rules with a pattern that some description was too long for, for the log. */
  readonly limited: readonly Id<'Rule'>[];
  /** Rules whose pattern cannot be used, which only a file from elsewhere can hold, for the log. */
  readonly unusable: readonly Id<'Rule'>[];
}

/**
 * Suggest a category for each row of an import (C1.5, I1.14).
 * @param model - The budget.
 * @param rows - The rows.
 * @returns The rule that fits each, and what the log needs.
 */
export function runRules(
  model: Pick<BudgetModel, 'rules' | 'categories'>,
  rows: readonly RuleRow[],
): RulesRun {
  const engine = engineFor(model.rules, model.categories);
  const outcomes = rows.map(({ accountId, profileId, description, amount, cells }) =>
    engine.evaluate({
      accountId,
      profileId,
      description,
      amount,
      fields: fieldsOf(cells),
      setBy: CATEGORY_SET_BY.none,
    }),
  );
  return {
    matches: outcomes.map((outcome) => outcome.match),
    limited: [...new Set(outcomes.flatMap((outcome) => outcome.limited))],
    unusable: engine.unusable.map((rule) => rule.ruleId),
  };
}

/** What a change of the rules does to past lines. */
export interface RuleImpact {
  readonly lines: readonly RecategorizedLine[];
  /** Changed rules with a pattern that some description was too long for, for the log. */
  readonly limited: readonly Id<'Rule'>[];
}

/**
 * Find the lines that change when the rules do: those a different rule now wins, or the same rule
 * with another category. A line that loses the rule that categorized it, with no other to take over,
 * becomes uncategorized. Every other line stays, even one whose own rule was deleted.
 * @param model - The model, with the rules as they are.
 * @param rules - The rules as they would be.
 * @param lockedMonths - The months left as they are (C1.12).
 * @returns The lines, before and after, and what the log needs.
 */
export function linesChangedByRules(
  model: BudgetModel,
  rules: readonly Rule[],
  lockedMonths: readonly YearMonth[],
): RuleImpact {
  const { categories } = model;
  const kept = new Set(rules);
  const held = new Set(model.rules);
  // Only a line that a changed rule fits can change, so the rest never run every rule.
  const replaced = engineFor(
    model.rules.filter((rule) => !kept.has(rule)),
    categories,
  );
  const changed = engineFor(
    rules.filter((rule) => !held.has(rule)),
    categories,
  );
  const before = engineFor(model.rules, categories);
  const after = engineFor(rules, categories);
  const profileOf = profilesByAccount(model);
  const limited = new Set<Id<'Rule'>>();
  const lines = recategorizeOpenLines(model, lockedMonths, (line, transaction) => {
    const read = ruleLineOf(line, transaction, profileOf.get(transaction.accountId) ?? null);
    const outcome = changed.evaluate(read);
    outcome.limited.forEach((rule) => limited.add(rule));
    if (outcome.match === null && replaced.evaluate(read).match === null) {
      return line;
    }
    return changedLine(line, before.evaluate(read).match, after.evaluate(read).match);
  });
  return { lines, limited: [...limited] };
}

/**
 * @param line - A line not set by hand.
 * @param before - The rule that won it, or null.
 * @param after - The rule that wins it now, or null.
 * @returns The line's new state, or the same line when it does not change.
 */
function changedLine(
  line: TransactionLine,
  before: RuleMatch | null,
  after: RuleMatch | null,
): TransactionLine {
  if (after === null) {
    const isLost = line.setBy === CATEGORY_SET_BY.rule && line.ruleId === before?.ruleId;
    return isLost ? lineByRule(line.amount, null) : line;
  }
  const isSameWinner = before?.ruleId === after.ruleId && before.categoryId === after.categoryId;
  const isAsSet = line.ruleId === after.ruleId && line.categoryId === after.categoryId;
  return isSameWinner || isAsSet ? line : lineByRule(line.amount, after);
}

/**
 * @param line - A line.
 * @param transaction - Its transaction.
 * @param profileId - The provider profile its account uses, or null.
 * @returns What the engine reads of it.
 */
function ruleLineOf(
  line: TransactionLine,
  transaction: Transaction,
  profileId: string | null,
): RuleLine {
  const { accountId, description, source } = transaction;
  const { amount, setBy } = line;
  return { accountId, profileId, description, amount, fields: fieldsOf(source.cells), setBy };
}

/**
 * @param cells - The cells of an imported row.
 * @returns Them by folded column name; of two columns with one name, the first.
 */
function fieldsOf(cells: readonly SourceCell[]): ReadonlyMap<string, string> {
  return new Map(cells.map(({ column, value }) => [foldHeader(column), value] as const).reverse());
}

/**
 * @param model - The model.
 * @returns The provider profile of each account that has one.
 */
function profilesByAccount(model: BudgetModel): ReadonlyMap<string, string> {
  const profiles = profilesOf(model.householdPreferences);
  return new Map(
    model.householdAccounts.flatMap(({ id, provider }) => {
      const profile = profileOfProvider(provider, profiles);
      return profile === null ? [] : [[id, profile.id] as const];
    }),
  );
}
