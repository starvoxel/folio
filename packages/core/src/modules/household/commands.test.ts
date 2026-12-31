// ------------------------------
// commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  CATEGORIZED_BUDGET,
  CATEGORY,
  NOVEMBER,
  SHOP,
  addRule,
  lineOf,
  transactionId,
} from '#tests/support/categorized-budget.js';
import { describedAs, inventedRuleId } from '#tests/support/invented-rules.js';
import { contextWith } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../budget/model.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import type { Command } from '../../commands/command.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import { money, sumMoney } from '../../domain/money.js';
import { SHIPPED_REGISTRY } from '../../startup.js';
import { CATEGORY_COMMAND } from './category-commands.js';
import { LINE_COMMAND } from './line-commands.js';
import { RULE_COMMAND } from './rules/rule-commands.js';
import { CATEGORY_SET_BY, type Transaction } from './transaction.js';

const category = fc.constantFrom(...Object.values(CATEGORY));
const shop = fc.constantFrom(...Object.values(SHOP));
const ruleNumber = fc.integer({ min: 1, max: 4 });
const conditions = fc
  .constantFrom('maple lane', 'grocer', '#0142', 'cafe', 'transit', 'a')
  .map((text) => [describedAs(text)]);
const profile = fc.constantFrom(null, 'eq-bank', 'td');
const anyCommand: fc.Arbitrary<Command> = fc.oneof(
  fc
    .tuple(ruleNumber, category, conditions, profile)
    .map(([n, to, when, from]) => addRule(n, to, when, from)),
  fc.tuple(ruleNumber, category, conditions, profile).map(([n, to, when, from]): Command => ({
    ...addRule(n, to, when, from),
    kind: RULE_COMMAND.editRule,
  })),
  fc
    .shuffledSubarray([1, 2, 3, 4])
    .map((order): Command => ({ kind: RULE_COMMAND.reorderRules, ids: order.map(inventedRuleId) })),
  fc.tuple(ruleNumber, fc.boolean()).map(([n, isDisabled]): Command => ({
    kind: RULE_COMMAND.setRuleDisabled,
    id: inventedRuleId(n),
    isDisabled,
  })),
  ruleNumber.map((n): Command => ({ kind: RULE_COMMAND.deleteRule, id: inventedRuleId(n) })),
  fc.tuple(category, fc.option(category)).map(([id, moveTo]): Command => ({
    kind: CATEGORY_COMMAND.archiveCategory,
    id,
    moveTo,
  })),
  category.map((id): Command => ({ kind: CATEGORY_COMMAND.unarchiveCategory, id })),
  fc.tuple(shop, category).map(([at, categoryId]): Command => ({
    kind: LINE_COMMAND.setLineCategory,
    line: lineOf(at),
    categoryId,
  })),
  fc
    .tuple(shop, fc.integer({ min: -9_999, max: -1 }), fc.option(category))
    .map(([at, cents, categoryId]): Command => ({
      kind: LINE_COMMAND.splitTransaction,
      id: transactionId(at),
      lines: [
        { amount: money(cents), categoryId },
        { amount: money(-10_000 - cents), categoryId: null },
      ],
    })),
  fc.tuple(shop, fc.constantFrom('', 'a note')).map(([at, note]): Command => ({
    kind: LINE_COMMAND.setTransactionNote,
    id: transactionId(at),
    note,
  })),
);
const anySequence = fc.array(anyCommand, { maxLength: 15 });

/**
 * Run commands one after another, leaving out the refused ones.
 * @param commands - The commands.
 * @param lockedMonths - The locked months.
 * @param check - Called for each that ran, with the model before and its outcome.
 */
function runAll(
  commands: readonly Command[],
  lockedMonths: readonly YearMonth[],
  check: (
    before: BudgetModel,
    outcome: Extract<ReturnType<typeof applyCommand>, { ok: true }>['value'],
    command: Command,
  ) => void,
): void {
  let model = CATEGORIZED_BUDGET;
  for (const command of commands) {
    const result = applyCommand(model, command, contextWith(lockedMonths));
    if (result.ok) {
      check(model, result.value, command);
      ({ model } = result.value);
    }
  }
}

describe('categorizationCommands', () => {
  describe('anySequence', () => {
    it('isUndoneStepByStepToTheExactStart', () => {
      fc.assert(
        fc.property(anySequence, (commands) => {
          runAll(commands, [], (before, { model, changeSet }) => {
            const undone = applyChangeSet(model, invertChangeSet(changeSet), SHIPPED_REGISTRY);
            expect(undone).toEqual(before);
          });
        }),
      );
    });

    it('neverChangesALockedMonth', () => {
      const inNovember = (model: BudgetModel): readonly Transaction[] =>
        model.transactions.filter((row) => yearMonthOf(row.date) === NOVEMBER);
      fc.assert(
        fc.property(anySequence, (commands) => {
          runAll(commands, [NOVEMBER], (before, { model }) => {
            expect(inNovember(model)).toEqual(inNovember(before));
          });
        }),
      );
    });

    it('keepsEveryTotalAndGivesNoOpenLineAnArchivedCategory', () => {
      fc.assert(
        fc.property(anySequence, (commands) => {
          runAll(commands, [], (_before, { model }) => {
            const live = new Set(
              model.categories.filter((each) => !each.isArchived).map((each) => each.id),
            );
            for (const { amount, lines } of model.transactions) {
              expect(sumMoney(lines.map((line) => line.amount))).toBe(amount);
              expect(
                lines.every(({ categoryId }) => categoryId === null || live.has(categoryId)),
              ).toBe(true);
            }
          });
        }),
      );
    });

    it('neverLetsARuleCommandChangeALineSetByHand', () => {
      const ruleKinds = new Set<string>(Object.values(RULE_COMMAND));
      fc.assert(
        fc.property(anySequence, (commands) => {
          runAll(commands, [], (before, { model }, command) => {
            const byHand = (held: BudgetModel): unknown =>
              held.transactions.map(({ lines }) =>
                lines.filter((line) => line.setBy === CATEGORY_SET_BY.manual),
              );
            if (ruleKinds.has(command.kind)) {
              expect(byHand(model)).toEqual(byHand(before));
            }
          });
        }),
      );
    });
  });
});
