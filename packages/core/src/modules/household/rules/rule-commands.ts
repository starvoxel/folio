// ------------------------------
// rule-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands on categorization rules (C1.17), with their refusal codes and planners, and the
 * preview of what one would recategorize (C1.9).
 */

import type { BudgetModel } from '../../../budget/model.js';
import { GLOBAL_SCOPE, type ChangePart } from '../../../commands/change-set.js';
import { FAILURE, type PlainFailureCode } from '../../../commands/failure.js';
import type { PlanContext, Planned, Planners } from '../../../commands/planner.js';
import type { Id } from '../../../domain/id.js';
import type { YearMonth } from '../../../domain/local-date.js';
import { err, ok, type Result } from '../../../support/result.js';
import { liveCategoryProblem, type CategoryFailureCode } from '../category-commands.js';
import { HOUSEHOLD_CHANGE } from '../changes.js';
import { profilesOf } from '../import/bundled-profiles.js';
import { PREFERENCE_FAILURE, type PreferenceFailureCode } from '../preference-commands.js';
import { planWithLines, type RecategorizedLine } from '../recategorize.js';
import { compilePattern } from './pattern.js';
import { linesChangedByRules } from './rule-impact.js';
import { ruleSchema } from './rule-schema.js';
import { CONDITION_KIND, TEXT_MATCH, type Rule } from './rule.js';

/** The kinds of the rule commands. */
export const RULE_COMMAND = {
  addRule: 'addRule',
  editRule: 'editRule',
  reorderRules: 'reorderRules',
  setRuleDisabled: 'setRuleDisabled',
  deleteRule: 'deleteRule',
} as const;

/** Why only a rule command can be refused. */
export const RULE_FAILURE = {
  unknownRule: 'unknownRule',
  /** A condition is missing, repeated, too long or not a range. */
  invalidRule: 'invalidRule',
  /** The pattern engine refuses a pattern; `compilePattern` says why. */
  invalidPattern: 'invalidPattern',
  /** A new order must name every rule once. */
  incompleteOrder: 'incompleteOrder',
} as const;

/** One of the values of `RULE_FAILURE`. */
export type RuleFailureCode = (typeof RULE_FAILURE)[keyof typeof RULE_FAILURE];

/** What the person writes in a rule. */
type RuleContent = Pick<Rule, 'id' | 'profileId' | 'conditions' | 'categoryId'>;

/** The commands on rules. */
export type RuleCommand =
  | ({ readonly kind: typeof RULE_COMMAND.addRule } & RuleContent)
  | ({ readonly kind: typeof RULE_COMMAND.editRule } & RuleContent)
  | {
      readonly kind: typeof RULE_COMMAND.reorderRules;
      /** Every rule, the one that wins a tie first (C1.7). */
      readonly ids: readonly Id<'Rule'>[];
    }
  | {
      readonly kind: typeof RULE_COMMAND.setRuleDisabled;
      readonly id: Id<'Rule'>;
      readonly isDisabled: boolean;
    }
  | { readonly kind: typeof RULE_COMMAND.deleteRule; readonly id: Id<'Rule'> };

/** One rule command. */
type CommandOf<K extends RuleCommand['kind']> = Extract<RuleCommand, { readonly kind: K }>;

/** Every code that only a household command refuses a rule command with. */
type RuleRefusalCode = RuleFailureCode | CategoryFailureCode | PreferenceFailureCode;

/** A step's result, or the code that refuses the command. */
type Checked<T> = Result<
  T,
  { readonly code: PlainFailureCode } | { readonly code: RuleRefusalCode }
>;

/** The rules a command leaves, and whether past lines follow the change. */
interface RuleChange {
  readonly rules: readonly Rule[];
  /** False when lines keep the categories they have: a rule is switched off or deleted. */
  readonly recategorizes: boolean;
}

/** The function that works out each command's change. */
const RULE_CHANGES: {
  readonly [K in RuleCommand['kind']]: (
    model: BudgetModel,
    command: CommandOf<K>,
  ) => Checked<RuleChange>;
} = {
  [RULE_COMMAND.addRule]: addRule,
  [RULE_COMMAND.editRule]: editRule,
  [RULE_COMMAND.reorderRules]: reorderRules,
  [RULE_COMMAND.setRuleDisabled]: setRuleDisabled,
  [RULE_COMMAND.deleteRule]: deleteRule,
};

/** The function that plans each rule command. */
export const RULE_PLANNERS: Planners<RuleCommand, RuleRefusalCode> = {
  [RULE_COMMAND.addRule]: planRules,
  [RULE_COMMAND.editRule]: planRules,
  [RULE_COMMAND.reorderRules]: planRules,
  [RULE_COMMAND.setRuleDisabled]: planRules,
  [RULE_COMMAND.deleteRule]: planRules,
};

/**
 * List the past lines a rule command would recategorize, without running it (C1.8, C1.9).
 * @param model - The model.
 * @param command - The command.
 * @param lockedMonths - The locked months, whose lines never change.
 * @returns The lines before and after, or why the command would be refused.
 */
export function previewRules(
  model: BudgetModel,
  command: RuleCommand,
  lockedMonths: readonly YearMonth[],
): Checked<readonly RecategorizedLine[]> {
  const change = changeOf(model, command);
  return change.ok ? ok(linesOf(model, change.value, lockedMonths)) : change;
}

/**
 * Plan a rule command: the rules that change, and the open-month lines that follow.
 * @param model - The model.
 * @param command - The command.
 * @param context - The locked months, whose lines never change (C1.12).
 * @returns The plan.
 */
function planRules(
  model: BudgetModel,
  command: RuleCommand,
  context: PlanContext,
): Planned<RuleRefusalCode> {
  const change = changeOf(model, command);
  return change.ok
    ? planWithLines(
        model,
        ruleParts(model.rules, change.value.rules),
        linesOf(model, change.value, context.lockedMonths),
      )
    : change;
}

/**
 * @param model - The model.
 * @param command - A command.
 * @returns What it does to the rules, or why it is refused.
 */
// K ties the command to its function; without it the map lookup does not typecheck.

function changeOf<K extends RuleCommand['kind']>(
  model: BudgetModel,
  command: CommandOf<K>,
): Checked<RuleChange> {
  return RULE_CHANGES[command.kind](model, command);
}

/**
 * @param model - The model.
 * @param change - What a command does to the rules.
 * @param lockedMonths - The locked months.
 * @returns The lines it recategorizes.
 */
function linesOf(
  model: BudgetModel,
  change: RuleChange,
  lockedMonths: readonly YearMonth[],
): readonly RecategorizedLine[] {
  return change.recategorizes ? linesChangedByRules(model, change.rules, lockedMonths) : [];
}

/**
 * A new rule loses every tie until it is moved up (C1.7).
 * @param model - The model.
 * @param command - The add command.
 * @returns The change.
 */
function addRule(
  model: BudgetModel,
  command: CommandOf<typeof RULE_COMMAND.addRule>,
): Checked<RuleChange> {
  if (model.rules.some((rule) => rule.id === command.id)) {
    return err({ code: FAILURE.duplicateId });
  }
  const { id, profileId, conditions, categoryId } = command;
  const priority = Math.max(-1, ...model.rules.map((rule) => rule.priority)) + 1;
  const rule = { id, profileId, conditions, categoryId, priority, isDisabled: false };
  const checked = checkRule(model, rule);
  return checked.ok ? ok({ rules: [...model.rules, rule], recategorizes: true }) : checked;
}

/**
 * @param model - The model.
 * @param command - The edit command.
 * @returns The change.
 */
function editRule(
  model: BudgetModel,
  command: CommandOf<typeof RULE_COMMAND.editRule>,
): Checked<RuleChange> {
  const { profileId, conditions, categoryId } = command;
  return replaceRule(model, command.id, (rule) => ({ ...rule, profileId, conditions, categoryId }));
}

/**
 * Switch a rule on or off. Off, its lines keep their category; on, it takes the lines it wins.
 * @param model - The model.
 * @param command - The command.
 * @returns The change.
 */
function setRuleDisabled(
  model: BudgetModel,
  command: CommandOf<typeof RULE_COMMAND.setRuleDisabled>,
): Checked<RuleChange> {
  const { id, isDisabled } = command;
  if (!isDisabled) {
    return replaceRule(model, id, (rule) => ({ ...rule, isDisabled }));
  }
  return model.rules.some((rule) => rule.id === id)
    ? ok({
        rules: model.rules.map((rule) => (rule.id === id ? { ...rule, isDisabled } : rule)),
        recategorizes: false,
      })
    : err({ code: RULE_FAILURE.unknownRule });
}

/**
 * Put the rules in a new order, which decides only ties (C1.7).
 * @param model - The model.
 * @param command - The command.
 * @returns The change.
 */
function reorderRules(
  model: BudgetModel,
  command: CommandOf<typeof RULE_COMMAND.reorderRules>,
): Checked<RuleChange> {
  const places = new Map(command.ids.map((id, place) => [id, place]));
  const isWhole =
    command.ids.length === model.rules.length &&
    places.size === model.rules.length &&
    model.rules.every((rule) => places.has(rule.id));
  if (!isWhole) {
    return err({ code: RULE_FAILURE.incompleteOrder });
  }
  const rules = model.rules.map((rule) => {
    const priority = places.get(rule.id) ?? rule.priority;
    return priority === rule.priority ? rule : { ...rule, priority };
  });
  return ok({ rules, recategorizes: true });
}

/**
 * Delete a rule. The lines it categorized keep their category.
 * @param model - The model.
 * @param command - The delete command.
 * @returns The change.
 */
function deleteRule(
  model: BudgetModel,
  command: CommandOf<typeof RULE_COMMAND.deleteRule>,
): Checked<RuleChange> {
  const rules = model.rules.filter((rule) => rule.id !== command.id);
  return rules.length === model.rules.length
    ? err({ code: RULE_FAILURE.unknownRule })
    : ok({ rules, recategorizes: false });
}

/**
 * Change one rule and check what it becomes.
 * @param model - The model.
 * @param id - The rule.
 * @param edit - Gives the rule's new state.
 * @returns The change.
 */
function replaceRule(
  model: BudgetModel,
  id: Id<'Rule'>,
  edit: (rule: Rule) => Rule,
): Checked<RuleChange> {
  const before = model.rules.find((rule) => rule.id === id);
  if (before === undefined) {
    return err({ code: RULE_FAILURE.unknownRule });
  }
  const after = edit(before);
  const checked = checkRule(model, after);
  return checked.ok
    ? ok({
        rules: model.rules.map((rule) => (rule === before ? after : rule)),
        recategorizes: true,
      })
    : checked;
}

/**
 * Check a rule before it is saved. Everything it names must be in the budget.
 * @param model - The model.
 * @param rule - The rule.
 * @returns Success, or why not.
 */
function checkRule(model: BudgetModel, rule: Rule): Checked<null> {
  if (!ruleSchema.safeParse(rule).success) {
    return err({ code: RULE_FAILURE.invalidRule });
  }
  const problem = liveCategoryProblem(model, rule.categoryId);
  if (problem !== null) {
    return err({ code: problem });
  }
  const profiles = profilesOf(model.householdPreferences);
  if (rule.profileId !== null && !profiles.some(({ id }) => id === rule.profileId)) {
    return err({ code: PREFERENCE_FAILURE.unknownProfile });
  }
  for (const condition of rule.conditions) {
    if (
      condition.kind === CONDITION_KIND.account &&
      !model.accounts.some((account) => account.id === condition.accountId)
    ) {
      return err({ code: FAILURE.unknownAccount });
    }
    if (
      condition.kind === CONDITION_KIND.description &&
      condition.match === TEXT_MATCH.pattern &&
      !compilePattern(condition.text).ok
    ) {
      return err({ code: RULE_FAILURE.invalidPattern });
    }
  }
  return ok(null);
}

/**
 * @param before - The rules as they are.
 * @param after - The rules as they become; at most one is added or removed, always at its place.
 * @returns A part for each rule that differs.
 */
function ruleParts(before: readonly Rule[], after: readonly Rule[]): readonly ChangePart[] {
  const placesAfter = new Map(after.map((value, index) => [value.id, { index, value }]));
  const known = new Set(before.map((rule) => rule.id));
  const changed = before.flatMap((value, index): ChangePart[] => {
    const next = placesAfter.get(value.id) ?? null;
    return next?.value === value ? [] : [rulePart({ index, value }, next)];
  });
  const added = after.flatMap((value, index) =>
    known.has(value.id) ? [] : [rulePart(null, { index, value })],
  );
  return [...changed, ...added];
}

/** A change to one rule. */
type RulePart = Extract<ChangePart, { readonly kind: typeof HOUSEHOLD_CHANGE.rule }>;

/**
 * @param before - The rule as it was, or null when it is new.
 * @param after - The rule as it becomes, or null when it is deleted.
 * @returns The part.
 */
function rulePart(before: RulePart['before'], after: RulePart['after']): RulePart {
  return { kind: HOUSEHOLD_CHANGE.rule, scope: GLOBAL_SCOPE, before, after };
}
