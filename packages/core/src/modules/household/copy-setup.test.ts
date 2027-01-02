// ------------------------------
// copy-setup.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  BANK_ACCOUNT,
  CATEGORIZED_BUDGET,
  CATEGORY,
  addRule,
} from '#tests/support/categorized-budget.js';
import { OWN_PROFILE } from '#tests/support/csv-import-profiles.js';
import { describedAs, inventedRule, inventedRuleId } from '#tests/support/invented-rules.js';
import { run } from '#tests/support/run-command.js';
import { SHIPPED_REGISTRY } from '../../startup.js';
import type { Command } from '../../commands/command.js';
import { unwrapResult } from '../../support/result.js';
import { PREFERENCE_COMMAND } from './preference-commands.js';
import { RULE_COMMAND } from './rules/rule-commands.js';
import { orderRules } from './rules/rule-order.js';
import { CONDITION_KIND, TEXT_MATCH } from './rules/rule.js';
import { applyCommand } from '../../commands/apply-command.js';
import { CATEGORY_COMMAND } from './category-commands.js';
import { COMMAND_KIND } from '../../commands/command-kind.js';
import type { BudgetModel } from '../../budget/model.js';
import { createBudget } from '../../budget/create-budget.js';
import { fixedClock } from '../../domain/clock.js';
import { id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import { encodeFolio } from '../../file/codec.js';
import { testDigest } from '../../file/test-digest.js';
import { zipEntries } from '../../file/zip-bytes.js';
import { copyCommands, setupFromFile, type CopiedSetup } from './copy-setup.js';
import { instantiateTemplate } from './category-templates.js';
import { DECODE_FAILURE_CODE } from '../../file/failures.js';

const digest = testDigest;

/**
 * @param start - Where the counter starts, so two sources never overlap.
 * @returns A source of distinct UUIDs.
 */
function counter(start: number): () => string {
  let n = start;
  return () => `dddddddd-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;
}

/**
 * @returns A source file with accounts, a template and an archived account.
 */
function sourceModel(): BudgetModel {
  let model = createBudget('Source', fixedClock(localDate('2026-02-01')), SHIPPED_REGISTRY);
  const context = {
    lockedMonths: [],
    carriedModules: {},
    registry: SHIPPED_REGISTRY,
  };
  const applied = applyCommand(
    model,
    {
      kind: CATEGORY_COMMAND.applyTemplate,
      categories: instantiateTemplate('simple', counter(1000)),
    },
    context,
  );
  model = applied.ok ? applied.value.model : model;
  for (const [n, name] of ['Everyday', 'Visa'].entries()) {
    const added = applyCommand(
      model,
      {
        kind: COMMAND_KIND.addAccount,
        id: id<'Account'>(`aaaaaaaa-0000-4000-8000-00000000000${String(n)}`),
        name,
        type: 'chequing',
      },
      context,
    );
    model = added.ok ? added.value.model : model;
  }
  return model;
}

describe('setupFromFile', () => {
  describe('aValidFile', () => {
    it('givesItsCategoriesWithFreshIdsAndTheSameShape', async () => {
      const source = sourceModel();
      const bytes = await encodeFolio(source, { registry: SHIPPED_REGISTRY, digest });
      const copied = await setupFromFile(bytes, {
        registry: SHIPPED_REGISTRY,
        digest,
        ids: counter(5000),
      });
      expect(copied.ok).toBe(true);
      if (copied.ok) {
        expect(copied.value.categories.map((category) => category.name)).toEqual(
          source.categories.map((category) => category.name),
        );
        const oldIds = new Set(source.categories.map((category) => category.id));
        const fresh = copied.value.categories.filter((category) => category.name !== 'Income');
        expect(fresh.every((category) => !oldIds.has(category.id))).toBe(true);
        expect(copied.value.categories[0]?.parentId).toBeNull();
      }
    });

    it('givesOnlyCategoriesNeverAccountsOrAnythingElse', async () => {
      const bytes = await encodeFolio(sourceModel(), { registry: SHIPPED_REGISTRY, digest });
      const copied = await setupFromFile(bytes, {
        registry: SHIPPED_REGISTRY,
        digest,
        ids: counter(5000),
      });
      const text = JSON.stringify(copied);
      expect(text).not.toContain('Everyday');
      expect(text).not.toContain('Visa');
      expect(text).not.toContain('archivePeriods');
    });

    it('leavesArchivedOnesBehind', async () => {
      const source = sourceModel();
      const [income, ...others] = source.categories;
      const archived = others.map((category) => ({ ...category, isArchived: true }));
      const categories = income === undefined ? [] : [income, ...archived];
      const bytes = await encodeFolio(
        { ...source, categories },
        { registry: SHIPPED_REGISTRY, digest },
      );
      const copied = await setupFromFile(bytes, {
        registry: SHIPPED_REGISTRY,
        digest,
        ids: counter(5000),
      });
      expect(copied.ok && copied.value.categories).toEqual([income]);
    });

    it('canBeAppliedToANewBudget', async () => {
      const bytes = await encodeFolio(sourceModel(), { registry: SHIPPED_REGISTRY, digest });
      const copied = await setupFromFile(bytes, {
        registry: SHIPPED_REGISTRY,
        digest,
        ids: counter(5000),
      });
      const target = createBudget('Target', fixedClock(localDate('2026-11-28')), SHIPPED_REGISTRY);
      const applied = copied.ok
        ? applyCommand(
            target,
            { kind: CATEGORY_COMMAND.applyTemplate, categories: copied.value.categories },
            {
              lockedMonths: [],
              carriedModules: {},
              registry: SHIPPED_REGISTRY,
            },
          )
        : null;
      expect(applied?.ok && applied.value.model.categories).toEqual(
        copied.ok ? copied.value.categories : null,
      );
      expect(applied?.ok && applied.value.model.accounts).toEqual([]);
    });
  });

  describe('aDamagedFile', () => {
    it('failsWithTheCodecsFailureAndGivesNothing', async () => {
      const bytes = await encodeFolio(sourceModel(), { registry: SHIPPED_REGISTRY, digest });
      const damaged = bytes.slice(0, bytes.length - 40);
      expect(
        await setupFromFile(damaged, { registry: SHIPPED_REGISTRY, digest, ids: counter(5000) }),
      ).toEqual({
        ok: false,
        error: { code: DECODE_FAILURE_CODE.notAZip },
      });
    });
  });

  describe('aFileFromANewerFormat', () => {
    it('failsWithNewerFormat', async () => {
      const newer = zipEntries([
        { name: 'manifest.json', text: JSON.stringify({ formatVersion: 2, parts: [] }) },
      ]);
      expect(
        await setupFromFile(newer, { registry: SHIPPED_REGISTRY, digest, ids: counter(5000) }),
      ).toEqual({
        ok: false,
        error: { code: DECODE_FAILURE_CODE.newerFormat, formatVersion: 2 },
      });
    });
  });

  describe('aFileWithRules', () => {
    const { groceries, dining, travel } = CATEGORY;
    const grocer = describedAs('maple lane');
    const inAccount = { kind: CONDITION_KIND.account, accountId: BANK_ACCOUNT.eq };
    const commands: readonly Command[] = [
      { kind: PREFERENCE_COMMAND.saveProviderProfile, profile: OWN_PROFILE },
      addRule(1, groceries, [grocer]),
      addRule(2, dining, [describedAs('cafe')], OWN_PROFILE.id),
      addRule(3, travel, [describedAs('transit'), inAccount]),
      addRule(4, travel, [describedAs('ferry')]),
      { kind: RULE_COMMAND.setRuleDisabled, id: inventedRuleId(1), isDisabled: true },
    ];
    const source = commands.reduce((model, command) => run(model, command), CATEGORIZED_BUDGET);
    const target = createBudget('Target', fixedClock(localDate('2026-12-29')), SHIPPED_REGISTRY);
    const copyOf = async (model: BudgetModel): Promise<CopiedSetup> =>
      unwrapResult(
        await setupFromFile(await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }), {
          registry: SHIPPED_REGISTRY,
          digest,
          ids: counter(5000),
        }),
      );
    const applied = (copied: CopiedSetup): BudgetModel =>
      copyCommands(copied).reduce((model, command) => run(model, command), target);

    it('givesThemWithTheirBankFormatAndNoTransactionOrAccount', async () => {
      const model = applied(await copyOf(source));
      const nameOf = new Map(model.categories.map((category) => [category.id, category.name]));
      expect(
        orderRules(model.rules).map((rule) => [
          nameOf.get(rule.categoryId),
          rule.profileId,
          rule.isDisabled,
        ]),
      ).toEqual([
        ['Dining', OWN_PROFILE.id, false],
        ['Groceries', null, true],
        ['Travel', null, false],
      ]);
      expect(model.householdPreferences.providerProfiles).toEqual([OWN_PROFILE]);
      expect([model.transactions, model.accounts]).toEqual([[], []]);
    });

    it('leavesOutARuleWhoseCategoryWasTakenOut', async () => {
      const copied = await copyOf(source);
      const categories = copied.categories.filter((category) => category.name !== 'Travel');
      expect(applied({ ...copied, categories }).rules).toHaveLength(2);
    });

    it('leavesOutARuleThisBudgetWouldRefuse', async () => {
      const broken = inventedRule(5, [describedAs('(', TEXT_MATCH.pattern)], {
        categoryId: travel,
      });
      const lost = inventedRule(6, [grocer], { categoryId: travel, profileId: 'no-such-bank' });
      const copied = await copyOf({ ...source, rules: [broken, lost] });
      expect(copied.rules).toEqual([]);
    });

    it('leavesOutABankFormatNamedLikeABuiltInOneWithItsRules', async () => {
      const profile = { ...OWN_PROFILE, name: 'TD' };
      const householdPreferences = {
        ...source.householdPreferences,
        providerProfiles: [profile],
      };
      const copied = await copyOf({ ...source, householdPreferences });
      expect(copied.providerProfiles).toEqual([]);
      expect(copied.rules.map((rule) => rule.profileId)).toEqual([null, null]);
    });
  });
});
