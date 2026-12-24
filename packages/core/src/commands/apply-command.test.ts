// ------------------------------
// apply-command.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { SHIPPED_REGISTRY } from '../file/module-registry.js';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { INCOME_CATEGORY_ID, type Category } from '../modules/household/category.js';
import { createBudget, type BudgetModel } from '../budget/model.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate, yearMonth } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import { instantiateTemplate } from '../modules/household/category-templates.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { applyCommand } from './apply-command.js';
import { applyChangeSet, invertChangeSet } from './change-set.js';
import {
  COMMAND_KIND,
  FAILURE,
  type Command,
  type CommandContext,
  type CommandFailure,
} from './command.js';

const clock = fixedClock(localDate('2026-11-27'));
const accountId = (n: number): ReturnType<typeof id<'Account'>> =>
  id<'Account'>(`aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`);
const categoryId = (n: number): ReturnType<typeof id<'Category'>> =>
  id<'Category'>(`cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`);
const noContext: CommandContext = {
  lockedMonths: [],
  accountHasTransactions: () => false,
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
};

/**
 * @param model - The starting model.
 * @param command - The command to run.
 * @param context - The context, by default one with no locks and no transactions.
 * @returns The new model; the test fails if the command was refused.
 */
function run(model: BudgetModel, command: Command, context = noContext): BudgetModel {
  const result = applyCommand(model, command, context);
  if (!result.ok) {
    throw new Error(`Refused: ${result.error.code}`);
  }
  return result.value.model;
}

/**
 * @param model - The starting model.
 * @param command - The command to run.
 * @param context - The context.
 * @returns The refusal code; the test fails if the command was accepted.
 */
function refusal(model: BudgetModel, command: Command, context = noContext): CommandFailure {
  const result = applyCommand(model, command, context);
  if (result.ok) {
    throw new Error('Expected a refusal');
  }
  return result.error;
}

const empty = createBudget('Household 2027', clock);
const withChequing = run(empty, {
  kind: COMMAND_KIND.addAccount,
  id: accountId(1),
  name: 'Everyday',
  type: 'chequing',
});

describe('applyCommand', () => {
  describe('addAccountOfAKnownType', () => {
    it('usesTheTypeDefaultsForTheHouseholdSettings', () => {
      const model = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: '  Visa  ',
        type: 'creditCard',
        household: { provider: 'RBC' },
      });
      expect(model.accounts).toEqual([
        {
          id: accountId(1),
          name: 'Visa',
          type: 'creditCard',
          owners: [],
          archivePeriods: [],
          startingBalance: null,
        },
      ]);
      expect(model.householdAccounts).toEqual([
        {
          id: accountId(1),
          provider: 'RBC',
          includeInAnalysis: true,
          transferTreatment: 'notApplicable',
        },
      ]);
    });
  });

  describe('addAccountWithNoHouseholdSettings', () => {
    it('existsAndArchivesWithNone', () => {
      const added = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Cash',
        type: 'other',
        household: null,
      });
      const archived = run(added, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-03-15'),
      });
      expect(added.householdAccounts).toEqual([]);
      expect(archived.accounts[0]?.archivePeriods).toHaveLength(1);
    });

    it('refusesHouseholdEditsBecauseThereAreNoSettings', () => {
      const added = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Cash',
        type: 'chequing',
        household: null,
      });
      expect(
        refusal(added, {
          kind: COMMAND_KIND.updateAccount,
          id: accountId(1),
          changes: { household: { provider: 'RBC' } },
        }),
      ).toEqual({ code: FAILURE.noHouseholdSettings });
    });
  });

  describe('owners', () => {
    it('listTwoIdsForAJointAccountAndKeepAnIdNothingExplains', () => {
      const [a, b] = [
        id<'Person'>('bbbbbbbb-0000-4000-8000-000000000001'),
        id<'Person'>('bbbbbbbb-0000-4000-8000-000000000002'),
      ];
      const added = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Joint',
        type: 'chequing',
        owners: [a, b],
      });
      expect(added.accounts[0]?.owners).toEqual([a, b]);
      const changed = run(added, {
        kind: COMMAND_KIND.updateAccount,
        id: accountId(1),
        changes: { owners: [b] },
      });
      expect(changed.accounts[0]?.owners).toEqual([b]);
    });

    it('refuseTheSamePersonTwice', () => {
      const a = id<'Person'>('bbbbbbbb-0000-4000-8000-000000000001');
      expect(
        refusal(empty, {
          kind: COMMAND_KIND.addAccount,
          id: accountId(1),
          name: 'Joint',
          type: 'chequing',
          owners: [a, a],
        }),
      ).toEqual({ code: FAILURE.duplicateOwner });
    });
  });

  describe('deleteAccount', () => {
    it('removesTheHouseholdSettingsWithTheAccount', () => {
      expect(
        run(withChequing, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) }).householdAccounts,
      ).toEqual([]);
    });
  });

  describe('addAccountOfTypeOther', () => {
    it('requiresAChoice', () => {
      const command: Command = {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Cash',
        type: 'other',
      };
      expect(refusal(empty, command)).toEqual({ code: FAILURE.choiceRequired });
      expect(refusal(empty, { ...command, household: { includeInAnalysis: false } })).toEqual({
        code: FAILURE.choiceRequired,
      });
    });

    it('acceptsAChoice', () => {
      const model = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Cash',
        type: 'other',
        household: { includeInAnalysis: false, transferTreatment: 'spending' },
      });
      expect(model.householdAccounts[0]?.transferTreatment).toBe('spending');
    });
  });

  describe('addAccountThatIsIncluded', () => {
    it('hasNoTransferTreatment', () => {
      const model = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId(1),
        name: 'Cash',
        type: 'other',
        household: { includeInAnalysis: true, transferTreatment: 'spending' },
      });
      expect(model.householdAccounts[0]?.transferTreatment).toBe('notApplicable');
    });
  });

  describe('addAccountWithBadInput', () => {
    it('refusesAnEmptyNameAndADuplicateId', () => {
      expect(
        refusal(empty, {
          kind: COMMAND_KIND.addAccount,
          id: accountId(1),
          name: '   ',
          type: 'chequing',
        }),
      ).toEqual({ code: FAILURE.nameEmpty });
      expect(
        refusal(withChequing, {
          kind: COMMAND_KIND.addAccount,
          id: accountId(1),
          name: 'B',
          type: 'savings',
        }),
      ).toEqual({ code: FAILURE.duplicateId });
    });
  });

  describe('updateAccountTypeBeforeImport', () => {
    it('changesTheTypeAndKeepsTheAnalysisSettings', () => {
      const model = run(withChequing, {
        kind: COMMAND_KIND.updateAccount,
        id: accountId(1),
        changes: { type: 'savings' },
      });
      expect(model.accounts[0]?.type).toBe('savings');
      expect(model.householdAccounts[0]).toMatchObject({
        includeInAnalysis: true,
        transferTreatment: 'notApplicable',
      });
    });
  });

  describe('updateAccountTypeAfterImport', () => {
    it('isRefusedButOtherEditsAreNot', () => {
      const context: CommandContext = { ...noContext, accountHasTransactions: () => true };
      expect(
        refusal(
          withChequing,
          { kind: COMMAND_KIND.updateAccount, id: accountId(1), changes: { type: 'savings' } },
          context,
        ),
      ).toEqual({ code: FAILURE.typeLocked });
      const renamed = run(
        withChequing,
        { kind: COMMAND_KIND.updateAccount, id: accountId(1), changes: { name: 'Main' } },
        context,
      );
      expect(renamed.accounts[0]?.name).toBe('Main');
    });
  });

  describe('updateAccountToExcluded', () => {
    it('needsASavingsOrSpendingTreatment', () => {
      const command: Command = {
        kind: COMMAND_KIND.updateAccount,
        id: accountId(1),
        changes: { household: { includeInAnalysis: false } },
      };
      expect(refusal(withChequing, command)).toEqual({ code: FAILURE.choiceRequired });
      const model = run(withChequing, {
        ...command,
        changes: { household: { includeInAnalysis: false, transferTreatment: 'savings' } },
      });
      expect(model.householdAccounts[0]).toMatchObject({
        includeInAnalysis: false,
        transferTreatment: 'savings',
      });
    });
  });

  describe('archiveThenUnarchive', () => {
    it('recordsTheDatesAndKeepsTheAccount', () => {
      const archived = run(withChequing, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-03-15'),
      });
      const restored = run(archived, {
        kind: COMMAND_KIND.unarchiveAccount,
        id: accountId(1),
        on: localDate('2026-05-01'),
      });
      expect(restored.accounts[0]?.archivePeriods).toEqual([
        { archivedFrom: '2026-03-15', unarchivedOn: '2026-05-01' },
      ]);
    });

    it('allowsASecondArchiveAfterwards', () => {
      let model = withChequing;
      for (const [kind, on] of [
        [COMMAND_KIND.archiveAccount, '2026-03-15'],
        [COMMAND_KIND.unarchiveAccount, '2026-05-01'],
        [COMMAND_KIND.archiveAccount, '2026-07-01'],
      ] as const) {
        model = run(model, { kind, id: accountId(1), on: localDate(on) });
      }
      expect(model.accounts[0]?.archivePeriods).toHaveLength(2);
    });
  });

  describe('archiveWrongWay', () => {
    it('refusesRepeatsAndDatesBeforeTheLastChange', () => {
      const archived = run(withChequing, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-03-15'),
      });
      const on = localDate('2026-03-20');
      expect(
        refusal(archived, { kind: COMMAND_KIND.archiveAccount, id: accountId(1), on }),
      ).toEqual({
        code: FAILURE.alreadyArchived,
      });
      expect(
        refusal(withChequing, { kind: COMMAND_KIND.unarchiveAccount, id: accountId(1), on }),
      ).toEqual({
        code: FAILURE.notArchived,
      });
      expect(
        refusal(archived, {
          kind: COMMAND_KIND.unarchiveAccount,
          id: accountId(1),
          on: localDate('2026-03-01'),
        }),
      ).toEqual({ code: FAILURE.dateOutOfOrder });
    });
  });

  describe('editingAnArchivedAccount', () => {
    it('isRefused', () => {
      const archived = run(withChequing, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-03-15'),
      });
      expect(
        refusal(archived, {
          kind: COMMAND_KIND.updateAccount,
          id: accountId(1),
          changes: { name: 'X' },
        }),
      ).toEqual({ code: FAILURE.accountArchived });
    });
  });

  describe('deleteAccount', () => {
    it('removesAnAccountWithNoTransactions', () => {
      expect(
        run(withChequing, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) }).accounts,
      ).toEqual([]);
    });

    it('refusesAnAccountWithTransactions', () => {
      const context: CommandContext = { ...noContext, accountHasTransactions: () => true };
      expect(
        refusal(withChequing, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) }, context),
      ).toEqual({
        code: FAILURE.hasTransactions,
      });
    });
  });

  describe('deleteAccountWithTransactionsInTheModel', () => {
    it('isRefusedWithoutAskingTheContext', () => {
      const model = { ...withChequing, transactions: [inventedTransaction(0, accountId(1))] };
      expect(refusal(model, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) })).toEqual({
        code: FAILURE.hasTransactions,
      });
    });
  });

  describe('updateAccountTypeWithTransactionsInTheModel', () => {
    it('isRefused', () => {
      const model = { ...withChequing, transactions: [inventedTransaction(0, accountId(1))] };
      expect(
        refusal(model, {
          kind: COMMAND_KIND.updateAccount,
          id: accountId(1),
          changes: { type: 'savings' },
        }),
      ).toEqual({ code: FAILURE.typeLocked });
    });
  });

  describe('deleteAccountReferencedByACarriedModule', () => {
    it('isRefusedNamingTheModules', () => {
      const context: CommandContext = { ...noContext, modulesReferencing: () => ['garden'] };
      expect(
        refusal(withChequing, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) }, context),
      ).toEqual({ code: FAILURE.referencedByModule, modules: ['garden'] });
    });

    it('stillAllowsArchiving', () => {
      const context: CommandContext = { ...noContext, modulesReferencing: () => ['garden'] };
      const result = applyCommand(
        withChequing,
        { kind: COMMAND_KIND.archiveAccount, id: accountId(1), on: localDate('2026-03-15') },
        context,
      );
      expect(result.ok).toBe(true);
    });
  });

  describe('addObservation', () => {
    const observationId = id<'Observation'>('cccccccc-0000-4000-8000-000000000001');
    const add: Command = {
      kind: COMMAND_KIND.addObservation,
      id: observationId,
      subject: accountId(1),
      date: localDate('2026-03-31'),
      value: money(120_00),
      source: 'imported',
    };

    it('storesTheValueAndTagsTheMonthOfItsDate', () => {
      const result = applyCommand(empty, add, noContext);
      expect(result.ok && result.value.model.observations).toEqual([
        {
          id: observationId,
          subject: accountId(1),
          date: '2026-03-31',
          value: 120_00,
          source: 'imported',
        },
      ]);
      expect(result.ok && result.value.changeSet.touchedMonths).toEqual(['2026-03']);
    });

    it('isRefusedInALockedMonthAndForARepeatedId', () => {
      const locked: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-03')] };
      expect(refusal(empty, add, locked)).toEqual({
        code: FAILURE.monthLocked,
        months: ['2026-03'],
      });
      expect(refusal(run(empty, add), add)).toEqual({ code: FAILURE.duplicateId });
    });
  });

  describe('removeObservation', () => {
    const observationId = id<'Observation'>('cccccccc-0000-4000-8000-000000000001');
    const add: Command = {
      kind: COMMAND_KIND.addObservation,
      id: observationId,
      subject: accountId(1),
      date: localDate('2026-03-31'),
      value: money(120_00),
      source: 'confirmed',
    };

    it('removesItAndIsRefusedInALockedMonthOrWhenUnknown', () => {
      const withOne = run(empty, add);
      const remove: Command = { kind: COMMAND_KIND.removeObservation, id: observationId };
      expect(run(withOne, remove).observations).toEqual([]);
      const locked: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-03')] };
      expect(refusal(withOne, remove, locked)).toEqual({
        code: FAILURE.monthLocked,
        months: ['2026-03'],
      });
      expect(refusal(empty, remove)).toEqual({ code: FAILURE.unknownObservation });
    });

    it('goesWithAnAccountThatIsDeletedAndLocksItsMonths', () => {
      const withOne = run(withChequing, add);
      const deleted = run(withOne, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) });
      expect(deleted.observations).toEqual([]);
      const locked: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-03')] };
      expect(
        refusal(withOne, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) }, locked),
      ).toEqual({ code: FAILURE.monthLocked, months: ['2026-03'] });
    });
  });

  describe('unknownAccount', () => {
    it('isRefusedByEveryAccountCommand', () => {
      const unknown = accountId(9);
      const on = localDate('2026-03-15');
      const commands: Command[] = [
        { kind: COMMAND_KIND.updateAccount, id: unknown, changes: {} },
        { kind: COMMAND_KIND.archiveAccount, id: unknown, on },
        { kind: COMMAND_KIND.unarchiveAccount, id: unknown, on },
        { kind: COMMAND_KIND.deleteAccount, id: unknown },
      ];
      expect(commands.map((command) => refusal(withChequing, command).code)).toEqual(
        Array.from({ length: 4 }, () => FAILURE.unknownAccount),
      );
    });
  });

  describe('categoryEdits', () => {
    it('addsMainAndSubCategoriesAndRenamesThem', () => {
      let model = run(empty, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      model = run(model, {
        kind: COMMAND_KIND.renameCategory,
        id: categoryId(2),
        name: ' Supermarket ',
      });
      expect(model.categories.map((category) => category.name)).toEqual([
        'Income',
        'Food',
        'Supermarket',
      ]);
    });

    it('refusesAThirdLevelAndAMissingParent', () => {
      let model = run(empty, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      const third: Command = {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(3),
        name: 'Deep',
        parentId: categoryId(2),
      };
      expect(refusal(model, third)).toEqual({ code: FAILURE.invalidParent });
      expect(refusal(model, { ...third, parentId: categoryId(9) })).toEqual({
        code: FAILURE.invalidParent,
      });
    });

    it('removesAMainCategoryWithItsSubcategories', () => {
      let model = run(empty, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      model = run(model, { kind: COMMAND_KIND.removeCategory, id: categoryId(1) });
      expect(model.categories.map((category) => category.name)).toEqual(['Income']);
    });
  });

  describe('theIncomeCategory', () => {
    it('canBeRenamedButNotRemoved', () => {
      const renamed = run(empty, {
        kind: COMMAND_KIND.renameCategory,
        id: INCOME_CATEGORY_ID,
        name: 'Pay and other',
      });
      expect(renamed.categories[0]?.name).toBe('Pay and other');
      expect(
        refusal(renamed, { kind: COMMAND_KIND.removeCategory, id: INCOME_CATEGORY_ID }),
      ).toEqual({
        code: FAILURE.incomeProtected,
      });
    });
  });

  describe('categoryWithBadInput', () => {
    it('refusesEmptyNamesDuplicatesAndUnknowns', () => {
      expect(
        refusal(empty, {
          kind: COMMAND_KIND.addCategory,
          id: categoryId(1),
          name: ' ',
          parentId: null,
        }),
      ).toEqual({ code: FAILURE.nameEmpty });
      expect(
        refusal(empty, {
          kind: COMMAND_KIND.addCategory,
          id: INCOME_CATEGORY_ID,
          name: 'X',
          parentId: null,
        }),
      ).toEqual({ code: FAILURE.duplicateId });
      expect(
        refusal(empty, { kind: COMMAND_KIND.renameCategory, id: categoryId(9), name: 'X' }),
      ).toEqual({
        code: FAILURE.unknownCategory,
      });
      expect(
        refusal(empty, { kind: COMMAND_KIND.renameCategory, id: INCOME_CATEGORY_ID, name: ' ' }),
      ).toEqual({ code: FAILURE.nameEmpty });
      expect(refusal(empty, { kind: COMMAND_KIND.removeCategory, id: categoryId(9) })).toEqual({
        code: FAILURE.unknownCategory,
      });
    });
  });

  describe('unarchiveInALockedMonth', () => {
    it('isRefusedAndOneInAnOpenMonthIsNot', () => {
      const archived = run(withChequing, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-02-10'),
      });
      const context: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-03')] };
      const command: Command = {
        kind: COMMAND_KIND.unarchiveAccount,
        id: accountId(1),
        on: localDate('2026-03-05'),
      };
      expect(refusal(archived, command, context)).toEqual({
        code: FAILURE.monthLocked,
        months: ['2026-03'],
      });
      const restored = run(archived, { ...command, on: localDate('2026-04-05') }, context);
      expect(restored.accounts[0]?.archivePeriods[0]?.unarchivedOn).toBe('2026-04-05');
    });
  });

  describe('aChangeInALockedMonth', () => {
    it('isRefusedAndLeavesTheModelAlone', () => {
      const context: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-03')] };
      expect(
        refusal(
          withChequing,
          {
            kind: COMMAND_KIND.archiveAccount,
            id: accountId(1),
            on: localDate('2026-03-15'),
          },
          context,
        ),
      ).toEqual({ code: FAILURE.monthLocked, months: ['2026-03'] });
      const open = run(
        withChequing,
        {
          kind: COMMAND_KIND.archiveAccount,
          id: accountId(1),
          on: localDate('2026-04-02'),
        },
        context,
      );
      expect(open.accounts[0]?.archivePeriods).toHaveLength(1);
    });
  });

  describe('everyCommand', () => {
    it('leavesTheInputModelUnchanged', () => {
      const before = JSON.stringify(withChequing);
      run(withChequing, { kind: COMMAND_KIND.deleteAccount, id: accountId(1) });
      expect(JSON.stringify(withChequing)).toBe(before);
    });
  });
});

const accountTypes = fc.constantFrom('chequing', 'savings', 'creditCard');
const observationId = (n: number): ReturnType<typeof id<'Observation'>> =>
  id<'Observation'>(`cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`);
const ownerPool = [1, 2, 3].map((n) =>
  id<'Person'>(`bbbbbbbb-0000-4000-8000-00000000000${String(n)}`),
);
const owners = fc.subarray(ownerPool);
const dayOfYear = fc
  .record({ month: fc.integer({ min: 1, max: 12 }), day: fc.integer({ min: 1, max: 28 }) })
  .map(({ month, day }) =>
    localDate(`2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`),
  );

/** Commands that mostly apply, built from small id pools so that they interact. */
/**
 * @returns A source of distinct UUIDs for a template.
 */
function templateIds(): () => string {
  let n = 0;
  return () => `ffffffff-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;
}

const anyCommand: fc.Arbitrary<Command> = fc.oneof(
  fc.record({
    kind: fc.constant(COMMAND_KIND.addAccount),
    id: fc.integer({ min: 1, max: 4 }).map(accountId),
    name: fc.constantFrom('A', 'B', ' '),
    type: accountTypes,
    owners,
    household: fc.oneof(
      fc.constant(null),
      fc.record({ provider: fc.constantFrom('RBC', null) }, { requiredKeys: [] }),
    ),
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.updateAccount),
    id: fc.integer({ min: 1, max: 4 }).map(accountId),
    changes: fc.record(
      {
        name: fc.constantFrom('X', 'Y'),
        type: accountTypes,
        owners,
        household: fc.record(
          {
            provider: fc.constantFrom('TD', null),
            includeInAnalysis: fc.boolean(),
            transferTreatment: fc.constantFrom('savings', 'spending'),
          },
          { requiredKeys: [] },
        ),
      },
      { requiredKeys: [] },
    ),
  }),
  fc.record({
    kind: fc.constantFrom(COMMAND_KIND.archiveAccount, COMMAND_KIND.unarchiveAccount),
    id: fc.integer({ min: 1, max: 4 }).map(accountId),
    on: dayOfYear,
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.deleteAccount),
    id: fc.integer({ min: 1, max: 4 }).map(accountId),
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.addObservation),
    id: fc.integer({ min: 1, max: 4 }).map(observationId),
    subject: fc.integer({ min: 1, max: 4 }).map(accountId),
    date: dayOfYear,
    value: fc.integer({ min: -9_999, max: 9_999 }).map(money),
    source: fc.constantFrom('imported', 'confirmed', 'entered'),
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.removeObservation),
    id: fc.integer({ min: 1, max: 4 }).map(observationId),
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.addCategory),
    id: fc.integer({ min: 1, max: 6 }).map(categoryId),
    name: fc.constantFrom('Food', 'Fun'),
    parentId: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 6 }).map(categoryId)),
  }),
  fc.record({
    kind: fc.constant(COMMAND_KIND.removeCategory),
    id: fc.integer({ min: 1, max: 6 }).map(categoryId),
  }),
  fc.constantFrom('simple', 'detailed').map((template): Command => ({
    kind: COMMAND_KIND.applyTemplate,
    categories: instantiateTemplate(template, templateIds()),
  })),
);

describe('invertChangeSet', () => {
  describe('anySequenceOfCommands', () => {
    it('restoresTheModelWhenEveryChangeSetIsUndoneNewestFirst', () => {
      fc.assert(
        fc.property(fc.array(anyCommand, { maxLength: 25 }), (commands) => {
          let model = empty;
          const applied = [];
          for (const command of commands) {
            const result = applyCommand(model, command, noContext);
            if (result.ok) {
              model = result.value.model;
              applied.push(result.value.changeSet);
            }
          }
          for (const changeSet of applied.reverse()) {
            model = applyChangeSet(model, invertChangeSet(changeSet));
          }
          expect(model).toEqual(empty);
        }),
      );
    });

    it('restoresTheModelAfterEachSingleCommand', () => {
      fc.assert(
        fc.property(fc.array(anyCommand, { maxLength: 25 }), anyCommand, (setup, command) => {
          let model = empty;
          for (const earlier of setup) {
            const result = applyCommand(model, earlier, noContext);
            model = result.ok ? result.value.model : model;
          }
          const result = applyCommand(model, command, noContext);
          if (result.ok) {
            expect(
              applyChangeSet(result.value.model, invertChangeSet(result.value.changeSet)),
            ).toEqual(model);
          }
        }),
      );
    });
  });
});

describe('applyTemplate', () => {
  const ids = (): (() => string) => {
    let n = 0;
    return () => `eeeeeeee-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;
  };
  const simple = instantiateTemplate('simple', ids());
  const apply = (categories: readonly Category[]): Command => ({
    kind: COMMAND_KIND.applyTemplate,
    categories,
  });

  describe('aTemplateOnAModelWithOtherCategories', () => {
    it('replacesThemAndUndoRestoresThem', () => {
      const edited = run(
        run(empty, {
          kind: COMMAND_KIND.addCategory,
          id: categoryId(1),
          name: 'Mine',
          parentId: null,
        }),
        { kind: COMMAND_KIND.addCategory, id: categoryId(2), name: 'Sub', parentId: categoryId(1) },
      );
      const result = applyCommand(edited, apply(simple), noContext);
      expect(result.ok && result.value.model.categories).toEqual(simple);
      if (result.ok) {
        const undone = applyChangeSet(result.value.model, invertChangeSet(result.value.changeSet));
        expect(undone).toEqual(edited);
      }
    });
  });

  describe('aTemplateThatRenamesIncome', () => {
    it('isUndoneToTheOldName', () => {
      const renamed = simple.map((category) =>
        category.id === INCOME_CATEGORY_ID ? { ...category, name: 'Pay and other' } : category,
      );
      const result = applyCommand(empty, apply(renamed), noContext);
      expect(result.ok && result.value.model.categories[0]?.name).toBe('Pay and other');
      if (result.ok) {
        const undone = applyChangeSet(result.value.model, invertChangeSet(result.value.changeSet));
        expect(undone).toEqual(empty);
      }
    });

    it('keepsIncomeInPlaceWithTheNewName', () => {
      const renamed = simple.map((category) =>
        category.id === INCOME_CATEGORY_ID ? { ...category, name: ' Pay and other ' } : category,
      );
      const model = run(empty, apply(renamed));
      expect(model.categories[0]).toEqual({
        id: INCOME_CATEGORY_ID,
        name: 'Pay and other',
        parentId: null,
      });
    });
  });

  describe('aSetThatIsNotSound', () => {
    it('isRefusedAndChangesNothing', () => {
      const withoutIncome = simple.filter((category) => category.id !== INCOME_CATEGORY_ID);
      expect(refusal(empty, apply(withoutIncome))).toEqual({ code: FAILURE.incomeProtected });
      const blank = simple.map((category, at) =>
        at === 1 ? { ...category, name: ' ' } : category,
      );
      expect(refusal(empty, apply(blank))).toEqual({ code: FAILURE.nameEmpty });
      const twice = [...simple, ...simple.slice(1, 2)];
      expect(refusal(empty, apply(twice))).toEqual({ code: FAILURE.duplicateId });
      const orphan = [...simple, { id: categoryId(9), name: 'Lost', parentId: categoryId(8) }];
      expect(refusal(empty, apply(orphan))).toEqual({ code: FAILURE.invalidParent });
      const deep = [
        ...simple,
        { id: categoryId(9), name: 'Deep', parentId: simple[1]?.id ?? null },
      ];
      const third = [...deep, { id: categoryId(10), name: 'Deeper', parentId: categoryId(9) }];
      expect(refusal(empty, apply(third))).toEqual({ code: FAILURE.invalidParent });
    });
  });

  describe('editsAfterApplyingATemplate', () => {
    it('renameAddAndRemoveWorkAtBothLevelsAndIncomeStays', () => {
      const named = (name: string): Category | undefined =>
        simple.find((category) => category.name === name);
      const [income, housing, food, groceries] = [
        named('Income'),
        named('Housing'),
        named('Food'),
        named('Groceries'),
      ];
      let model = run(empty, apply(simple));
      model = run(model, {
        kind: COMMAND_KIND.renameCategory,
        id: housing?.id ?? categoryId(0),
        name: 'Home',
      });
      model = run(model, {
        kind: COMMAND_KIND.addCategory,
        id: categoryId(20),
        name: 'Rent',
        parentId: housing?.id ?? null,
      });
      model = run(model, {
        kind: COMMAND_KIND.removeCategory,
        id: groceries?.id ?? categoryId(0),
      });
      model = run(model, { kind: COMMAND_KIND.removeCategory, id: food?.id ?? categoryId(0) });
      const names = model.categories.map((category) => category.name);
      expect(names).toContain('Home');
      expect(names).toContain('Rent');
      expect(names).not.toContain('Groceries');
      expect(names).not.toContain('Food');
      expect(
        refusal(model, { kind: COMMAND_KIND.removeCategory, id: income?.id ?? categoryId(0) }),
      ).toEqual({ code: FAILURE.incomeProtected });
    });
  });
});

describe('setStartingBalance', () => {
  const visaId = accountId(7);
  const withVisa = run(withChequing, {
    kind: COMMAND_KIND.addAccount,
    id: visaId,
    name: 'Visa',
    type: 'creditCard',
  });

  describe('anAssetAccount', () => {
    it('storesTheAmountAsTyped', () => {
      const model = run(withChequing, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: money(1_234_56),
      });
      expect(model.accounts[0]?.startingBalance).toEqual({ amount: 1_234_56, on: null });
    });
  });

  describe('aCreditCard', () => {
    it('storesAnAmountOwedAsNegative', () => {
      const model = run(withVisa, {
        kind: COMMAND_KIND.setStartingBalance,
        id: visaId,
        entered: money(800_00),
      });
      expect(model.accounts[1]?.startingBalance).toEqual({ amount: -800_00, on: null });
    });

    it('storesATypedNegativeAsACredit', () => {
      const model = run(withVisa, {
        kind: COMMAND_KIND.setStartingBalance,
        id: visaId,
        entered: money(-50_00),
      });
      expect(model.accounts[1]?.startingBalance?.amount).toBe(50_00);
    });
  });

  describe('skipping', () => {
    it('clearsAnEarlierEntry', () => {
      const set = run(withChequing, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: money(5_00),
      });
      const skipped = run(set, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: null,
      });
      expect(skipped.accounts[0]?.startingBalance).toBeNull();
    });
  });

  describe('aBalanceThatWasDated', () => {
    it('cannotBeChangedAnyMore', () => {
      const set = run(withChequing, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: money(5_00),
      });
      const dated = run(set, {
        kind: COMMAND_KIND.dateStartingBalance,
        id: accountId(1),
        on: localDate('2026-02-28'),
      });
      expect(
        refusal(dated, {
          kind: COMMAND_KIND.setStartingBalance,
          id: accountId(1),
          entered: money(6_00),
        }),
      ).toEqual({ code: FAILURE.startingBalanceDated });
    });
  });

  describe('anArchivedOrUnknownAccount', () => {
    it('isRefused', () => {
      const archived = run(withChequing, {
        kind: COMMAND_KIND.archiveAccount,
        id: accountId(1),
        on: localDate('2026-03-10'),
      });
      expect(
        refusal(archived, {
          kind: COMMAND_KIND.setStartingBalance,
          id: accountId(1),
          entered: money(1),
        }),
      ).toEqual({ code: FAILURE.accountArchived });
      expect(
        refusal(withChequing, {
          kind: COMMAND_KIND.setStartingBalance,
          id: accountId(9),
          entered: money(1),
        }),
      ).toEqual({ code: FAILURE.unknownAccount });
    });
  });
});

describe('dateStartingBalance', () => {
  describe('anEnteredBalance', () => {
    it('getsItsDateOnceAndKeepsItsAmount', () => {
      const set = run(withChequing, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: money(5_00),
      });
      const dated = run(set, {
        kind: COMMAND_KIND.dateStartingBalance,
        id: accountId(1),
        on: localDate('2026-02-28'),
      });
      expect(dated.accounts[0]?.startingBalance).toEqual({ amount: 5_00, on: '2026-02-28' });
      expect(
        refusal(dated, {
          kind: COMMAND_KIND.dateStartingBalance,
          id: accountId(1),
          on: localDate('2026-02-27'),
        }),
      ).toEqual({ code: FAILURE.startingBalanceDated });
    });
  });

  describe('noBalanceEntered', () => {
    it('isRefused', () => {
      expect(
        refusal(withChequing, {
          kind: COMMAND_KIND.dateStartingBalance,
          id: accountId(1),
          on: localDate('2026-02-28'),
        }),
      ).toEqual({ code: FAILURE.noStartingBalance });
    });
  });

  describe('aDateInALockedMonth', () => {
    it('isRefused', () => {
      const set = run(withChequing, {
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId(1),
        entered: money(5_00),
      });
      const context: CommandContext = { ...noContext, lockedMonths: [yearMonth('2026-02')] };
      expect(
        refusal(
          set,
          { kind: COMMAND_KIND.dateStartingBalance, id: accountId(1), on: localDate('2026-02-28') },
          context,
        ),
      ).toEqual({ code: FAILURE.monthLocked, months: ['2026-02'] });
    });
  });
});
