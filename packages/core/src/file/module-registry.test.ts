// ------------------------------
// module-registry.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { applyCommand } from '../commands/apply-command.js';
import { invertChangeSet, applyChangeSet } from '../commands/change-set.js';
import { COMMAND_KIND } from '../commands/command-kind.js';
import type { Command, CommandContext } from '../commands/command.js';
import { FAILURE } from '../commands/failure.js';
import type { BudgetModel } from '../budget/model.js';
import { createBudget } from '../budget/create-budget.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import { HOUSEHOLD_PLANNERS } from '../modules/household/commands.js';
import { decodeFolio, encodeFolio } from './codec.js';
import { modulesMentioning } from './carried-references.js';
import { FIXTURE_KEY, FIXTURE_MODULE, FIXTURE_PART, FIXTURE_REGISTRY } from './fixture-module.js';
import { HOUSEHOLD_MODULE } from '../modules/household/module-name.js';
import { NETWORTH_MODULE } from '../modules/networth/module-name.js';
import { closeItemsFor, createModuleRegistry, publishedFunction } from './module-registry.js';
import { REFERENCEABLE_KIND } from '../shared/module-contract.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import { testDigest } from './test-digest.js';
import { DECODE_FAILURE_CODE } from './failures.js';
import { entryText, unzipEntries, zipEntries } from './zip-bytes.js';

const digest = testDigest;
const clock = fixedClock(localDate('2026-12-02'));
const ACCOUNT = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const OTHER = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const GARDEN = FIXTURE_MODULE.name;
const context: CommandContext = {
  lockedMonths: [],
  carriedModules: {},
  registry: FIXTURE_REGISTRY,
};

/**
 * @param model - The starting model.
 * @param command - The command to run.
 * @returns The new model; the test fails if the command was refused.
 */
function run(model: BudgetModel, command: Command): BudgetModel {
  const result = applyCommand(model, command, context);
  if (!result.ok) {
    throw new Error(`Refused: ${result.error.code}`);
  }
  return result.value.model;
}

/**
 * @param bytes - A saved file.
 * @returns The names of its files.
 */
function fileNames(bytes: Uint8Array): string[] {
  const unzipped = unzipEntries(bytes);
  return unzipped.ok ? [...unzipped.value.keys()] : [];
}

const withAccounts = [ACCOUNT, OTHER].reduce(
  (model, account, index) =>
    run(model, {
      kind: COMMAND_KIND.addAccount,
      id: account,
      name: `Account ${String(index)}`,
      type: 'chequing',
    }),
  createBudget('Home', clock, SHIPPED_REGISTRY),
);
const gardenOn = run(withAccounts, { kind: COMMAND_KIND.enableModule, module: GARDEN });
const planted: BudgetModel = {
  ...gardenOn,
  moduleParts: { [FIXTURE_KEY]: [{ plot: 'north', account: ACCOUNT }] },
};

describe('fixtureModule', () => {
  describe('registered', () => {
    it('saveAndReopenItsPartsWithoutChangingTheShippedModules', async () => {
      const bytes = await encodeFolio(planted, { digest, registry: FIXTURE_REGISTRY });
      const opened = await decodeFolio(bytes, { digest, registry: FIXTURE_REGISTRY });
      expect(opened.ok && opened.value.model).toEqual(planted);
      expect(fileNames(bytes)).toContain(`garden/${FIXTURE_PART}.json`);
    });

    it('refuseDeletingAnAccountItNames', () => {
      const refused = applyCommand(
        planted,
        { kind: COMMAND_KIND.deleteAccount, id: ACCOUNT },
        context,
      );
      expect(!refused.ok && refused.error).toEqual({
        code: FAILURE.referencedByModule,
        modules: [GARDEN],
      });
    });

    it('deleteAnAccountNoPlotNames', () => {
      const result = applyCommand(
        planted,
        { kind: COMMAND_KIND.deleteAccount, id: OTHER },
        context,
      );
      expect(result.ok).toBe(true);
    });

    it('notGetInTheWayWhileItHoldsNothing', () => {
      const result = applyCommand(
        withAccounts,
        { kind: COMMAND_KIND.deleteAccount, id: ACCOUNT },
        context,
      );
      expect(result.ok).toBe(true);
    });

    it('refuseDeletingAnAccountATypedPartNames', () => {
      const [household, ...others] = SHIPPED_REGISTRY.definitions;
      if (household === undefined) {
        throw new Error('Expected a module');
      }
      const part = household.parts.find(({ field }) => field === 'householdAccounts');
      const reference = {
        kind: REFERENCEABLE_KIND.account,
        part: part?.name ?? '',
        idsIn: (content: unknown) =>
          [...JSON.stringify(content).matchAll(/"id":"([^"]+)"/gu)].map((found) => found[1] ?? ''),
      };
      const declaring = { ...household, references: [reference] };
      const refused = applyCommand(
        withAccounts,
        { kind: COMMAND_KIND.deleteAccount, id: ACCOUNT },
        { ...context, registry: createModuleRegistry([declaring, ...others]) },
      );
      expect(!refused.ok && refused.error).toEqual({
        code: FAILURE.referencedByModule,
        modules: [HOUSEHOLD_MODULE],
      });
    });

    it('stillRefuseWhileDisabledButPopulated', () => {
      const off = run(planted, { kind: COMMAND_KIND.disableModule, module: GARDEN });
      const refused = applyCommand(off, { kind: COMMAND_KIND.deleteAccount, id: ACCOUNT }, context);
      expect(!refused.ok && refused.error.code).toBe(FAILURE.referencedByModule);
    });

    it('writeObservationsOfAccounts', () => {
      const observed = run(planted, {
        kind: COMMAND_KIND.addObservation,
        id: id<'Observation'>('dddddddd-0000-4000-8000-000000000001'),
        subject: ACCOUNT,
        date: localDate('2026-12-01'),
        value: money(1000),
        source: 'entered',
      });
      expect(observed.observations).toHaveLength(1);
    });
  });

  describe('close', () => {
    it('addItemsOnlyWhileEnabled', () => {
      const month = { year: 2026, month: 12 } as never;
      expect(closeItemsFor(FIXTURE_REGISTRY.definitions, month, planted)).toEqual([
        { code: 'waterPlots' },
      ]);
      expect(closeItemsFor(SHIPPED_REGISTRY.definitions, month, planted)).toEqual([]);
    });
  });

  describe('published', () => {
    it('beAbsentWhileTheModuleIsOff', () => {
      expect(publishedFunction([], GARDEN, 'plotCount')).toBeUndefined();
      expect(publishedFunction([FIXTURE_MODULE], GARDEN, 'plotCount')).toBeTypeOf('function');
    });
  });

  describe('carried', () => {
    it('beKeptByteForByteByABuildThatDoesNotRegisterIt', async () => {
      const bytes = await encodeFolio(planted, { digest, registry: FIXTURE_REGISTRY });
      const opened = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });
      expect(opened.ok && Object.keys(opened.value.carriedModules)).toEqual([GARDEN]);
      if (!opened.ok) {
        return;
      }
      const resaved = await encodeFolio(opened.value.model, {
        registry: SHIPPED_REGISTRY,
        digest,
        carriedModules: opened.value.carriedModules,
      });
      const back = await decodeFolio(resaved, { digest, registry: FIXTURE_REGISTRY });
      expect(back.ok && back.value.model.moduleParts).toEqual(planted.moduleParts);
      expect(modulesMentioning(opened.value.carriedModules, [ACCOUNT])).toEqual([GARDEN]);
    });
  });
});

describe('moduleSwitch', () => {
  describe('aFileWithOnlyNetWorth', () => {
    const only = createBudget('Net worth', clock, SHIPPED_REGISTRY, [NETWORTH_MODULE]);

    it('holdNoHouseholdPartAndOpen', async () => {
      const bytes = await encodeFolio(only, { registry: SHIPPED_REGISTRY, digest });
      expect(fileNames(bytes).some((name) => name.startsWith('household/'))).toBe(false);
      const opened = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });
      expect(opened.ok && opened.value.model).toEqual(only);
      expect(opened.ok && opened.value.modules.map((m) => m.name)).toEqual([NETWORTH_MODULE]);
    });
  });

  describe('enabling', () => {
    it('createTheModulesEmptyParts', async () => {
      const bare = createBudget('Home', clock, SHIPPED_REGISTRY, []);
      const enabled = run(bare, { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE });
      expect(enabled.categories).toHaveLength(1);
      const bytes = await encodeFolio(enabled, { registry: SHIPPED_REGISTRY, digest });
      expect(fileNames(bytes)).toContain('household/categories.json');
    });

    it('beUndoneByItsInverse', () => {
      const bare = createBudget('Home', clock, SHIPPED_REGISTRY, []);
      const result = applyCommand(
        bare,
        { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE },
        context,
      );
      expect(
        result.ok &&
          applyChangeSet(
            result.value.model,
            invertChangeSet(result.value.changeSet),
            SHIPPED_REGISTRY,
          ),
      ).toEqual(bare);
    });

    it('saveAnEnabledModuleWhoseContentWasNeverSet', async () => {
      const bare = createBudget('Home', clock, SHIPPED_REGISTRY, [GARDEN]);
      const bytes = await encodeFolio(bare, { digest, registry: FIXTURE_REGISTRY });
      const opened = await decodeFolio(bytes, { digest, registry: FIXTURE_REGISTRY });
      expect(opened.ok).toBe(true);
    });

    it('refuseAnUnknownOrAlreadyEnabledModule', () => {
      const codes = [
        { kind: COMMAND_KIND.enableModule, module: 'nursery' },
        { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE },
        { kind: COMMAND_KIND.disableModule, module: 'nursery' },
        { kind: COMMAND_KIND.disableModule, module: GARDEN },
      ].map((command) => {
        const result = applyCommand(withAccounts, command, context);
        return !result.ok && result.error.code;
      });
      expect(codes).toEqual([
        FAILURE.unknownModule,
        FAILURE.alreadyEnabled,
        FAILURE.unknownModule,
        FAILURE.notEnabled,
      ]);
    });
  });

  describe('disabling', () => {
    it('keepTheDataAndALaterEnableRestoresIt', async () => {
      const off = run(planted, { kind: COMMAND_KIND.disableModule, module: GARDEN });
      expect(off.settings.enabledModules).not.toContain(GARDEN);
      const bytes = await encodeFolio(off, { digest, registry: FIXTURE_REGISTRY });
      const opened = await decodeFolio(bytes, { digest, registry: FIXTURE_REGISTRY });
      expect(opened.ok && opened.value.model.moduleParts).toEqual(planted.moduleParts);
      const on = run(off, { kind: COMMAND_KIND.enableModule, module: GARDEN });
      expect(on.moduleParts).toEqual(planted.moduleParts);
    });

    it('beUndoneByItsInverse', () => {
      const result = applyCommand(
        planted,
        { kind: COMMAND_KIND.disableModule, module: GARDEN },
        context,
      );
      expect(
        result.ok &&
          applyChangeSet(
            result.value.model,
            invertChangeSet(result.value.changeSet),
            SHIPPED_REGISTRY,
          ),
      ).toEqual(planted);
    });
  });

  describe('aFileThatEnablesWhatItLacks', () => {
    it('beRefusedNamingTheSettings', async () => {
      const bytes = await encodeFolio(createBudget('Home', clock, SHIPPED_REGISTRY), {
        registry: SHIPPED_REGISTRY,
        digest,
      });
      const unzipped = unzipEntries(bytes);
      const manifest = JSON.parse(
        entryText(
          unzipped.ok
            ? (unzipped.value.get('manifest.json') ?? new Uint8Array())
            : new Uint8Array(),
        ),
      ) as { modules: Record<string, unknown>; parts: { module: string }[] };
      const lacking = {
        ...manifest,
        modules: { networth: manifest.modules['networth'] },
        parts: manifest.parts.filter((part) => part.module !== HOUSEHOLD_MODULE),
      };
      const entries = unzipped.ok
        ? [...unzipped.value]
            .filter(([name]) => name !== 'manifest.json' && !name.startsWith('household/'))
            .map(([name, data]) => ({ name, bytes: data }))
        : [];
      const opened = await decodeFolio(
        zipEntries([{ name: 'manifest.json', text: JSON.stringify(lacking) }, ...entries]),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(!opened.ok && opened.error).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'shared/settings',
      });
    });
  });
});

describe('createModuleRegistry', () => {
  describe('twoModulesWithTheSameCommand', () => {
    it('areRefused', () => {
      const clashing = { ...FIXTURE_MODULE, planners: HOUSEHOLD_PLANNERS };
      expect(() => createModuleRegistry([...SHIPPED_REGISTRY.definitions, clashing])).toThrow(
        RangeError,
      );
      expect(() => createModuleRegistry([clashing])).not.toThrow();
    });
  });

  describe('aModuleWithACommandOfTheSharedCore', () => {
    it('isRefused', () => {
      const { renameCategory } = HOUSEHOLD_PLANNERS;
      const planners = { renameCategory, [COMMAND_KIND.addAccount]: renameCategory };
      expect(() => createModuleRegistry([{ ...FIXTURE_MODULE, planners }])).toThrow(RangeError);
    });
  });

  describe('aCommandKindTheLogCouldNotName', () => {
    it('isRefused', () => {
      const { renameCategory } = HOUSEHOLD_PLANNERS;
      const planners = { renameCategory, 'Rename category': renameCategory };
      expect(() => createModuleRegistry([{ ...FIXTURE_MODULE, planners }])).toThrow(RangeError);
    });
  });

  describe('aDefinitionThatCannotBeRegistered', () => {
    it('beRefused', () => {
      const dupe = [...SHIPPED_REGISTRY.definitions, SHIPPED_REGISTRY.definitions[0]];
      const sharedName = { ...FIXTURE_MODULE, name: 'shared' };
      const repeatsAPart = {
        ...FIXTURE_MODULE,
        parts: [...FIXTURE_MODULE.parts, ...FIXTURE_MODULE.parts],
      };
      const badPartName = {
        ...FIXTURE_MODULE,
        parts: [{ ...FIXTURE_MODULE.parts[0], name: 'a/b' }],
        references: [],
      };
      const unknownPart = {
        ...FIXTURE_MODULE,
        references: [{ ...FIXTURE_MODULE.references[0], part: 'missing' }],
      };
      const alone = [sharedName, repeatsAPart, badPartName, unknownPart].map((one) => [one]);
      for (const definitions of [dupe, ...alone]) {
        expect(() => createModuleRegistry(definitions as never)).toThrow(RangeError);
      }
    });
  });
});
