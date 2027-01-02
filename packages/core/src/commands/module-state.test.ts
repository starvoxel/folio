// ------------------------------
// module-state.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { createBudget } from '../budget/create-budget.js';
import type { BudgetModel } from '../budget/model.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import { decodeFolio, encodeFolio, type DecodeOutcome } from '../file/codec.js';
import { createModuleRegistry } from '../file/module-registry.js';
import { testDigest } from '../file/test-digest.js';
import { HOUSEHOLD_PLANNERS } from '../modules/household/commands.js';
import { HOUSEHOLD_MODULE } from '../modules/household/module-name.js';
import { NETWORTH_MODULE } from '../modules/networth/module-name.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import { applyCommand } from './apply-command.js';
import { COMMAND_KIND } from './command-kind.js';
import type { Command, CommandContext, CoreCommand } from './command.js';
import { FAILURE } from './failure.js';

const digest = testDigest;
const today = localDate('2026-12-31');
const HELD = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const FREE = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const NEW = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000003');
const SEEN = id<'Observation'>('dddddddd-0000-4000-8000-000000000001');
const NOTED = id<'Observation'>('dddddddd-0000-4000-8000-000000000002');

/** A later Folio, whose Household this build cannot read. */
const LATER_REGISTRY = createModuleRegistry(
  SHIPPED_REGISTRY.definitions.map((definition) =>
    definition.name === HOUSEHOLD_MODULE
      ? { ...definition, version: definition.version + 1 }
      : definition,
  ),
);

/**
 * @returns A budget as the later Folio wrote it: one account with transactions, one that Household
 * holds nothing of, and net worth off.
 */
function laterBudget(): BudgetModel {
  const accounts = [
    { kind: COMMAND_KIND.addAccount, id: HELD, name: 'Everyday', type: 'chequing' },
    { kind: COMMAND_KIND.addAccount, id: FREE, name: 'Cash', type: 'chequing', household: null },
    {
      kind: COMMAND_KIND.addObservation,
      id: SEEN,
      subject: FREE,
      date: today,
      value: money(1000),
      source: 'entered',
    },
  ] as const;
  const model = accounts.reduce<BudgetModel>(
    (held, command) => run(held, command),
    createBudget('Home', fixedClock(today), SHIPPED_REGISTRY, [HOUSEHOLD_MODULE]),
  );
  return { ...model, transactions: [inventedTransaction(0, HELD)] };
}

/**
 * @param bytes - A file.
 * @param registry - The modules of the app that opens it.
 * @returns What it opened as.
 * @throws {Error} When it does not open.
 */
async function opened(bytes: Uint8Array, registry = SHIPPED_REGISTRY): Promise<DecodeOutcome> {
  const result = await decodeFolio(bytes, { digest, registry });
  if (!result.ok) {
    throw new Error(`Did not open: ${result.error.code}`);
  }
  return result.value;
}

/**
 * @returns The later budget opened by this build, with Household carried.
 */
async function carriedBudget(): Promise<{
  readonly file: DecodeOutcome;
  readonly context: CommandContext;
}> {
  const file = await opened(await encodeFolio(laterBudget(), { digest, registry: LATER_REGISTRY }));
  return { file, context: { ...contextWith(), carriedModules: file.carriedModules } };
}

/** What this build accepts although Household is carried; a command that needs another follows it. */
const ACCEPTED: readonly (readonly CoreCommand[])[] = [
  [{ kind: COMMAND_KIND.addAccount, id: NEW, name: 'New', type: 'savings' }],
  [{ kind: COMMAND_KIND.updateAccount, id: HELD, changes: { name: 'Main' } }],
  [{ kind: COMMAND_KIND.updateAccount, id: FREE, changes: { type: 'savings' } }],
  [
    { kind: COMMAND_KIND.archiveAccount, id: HELD, on: today },
    { kind: COMMAND_KIND.unarchiveAccount, id: HELD, on: today },
  ],
  [{ kind: COMMAND_KIND.deleteAccount, id: FREE }],
  [
    { kind: COMMAND_KIND.setStartingBalance, id: HELD, entered: money(500) },
    { kind: COMMAND_KIND.dateStartingBalance, id: HELD, on: today },
  ],
  [{ kind: COMMAND_KIND.enableModule, module: NETWORTH_MODULE }],
  [{ kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE }],
  [{ kind: COMMAND_KIND.completeSetupStep, step: 'accounts' }],
  [
    {
      kind: COMMAND_KIND.addObservation,
      id: NOTED,
      subject: HELD,
      date: today,
      value: money(1),
      source: 'entered',
    },
  ],
  [{ kind: COMMAND_KIND.removeObservation, id: SEEN }],
];

describe('applyCommand', () => {
  describe('aCarriedHousehold', () => {
    it('keepsEverythingTheLaterVersionWroteWhateverCoreCommandIsAccepted', async () => {
      const { file, context } = await carriedBudget();
      const written = laterBudget();
      expect(new Set(ACCEPTED.flat().map(({ kind }) => kind))).toEqual(
        new Set(Object.values(COMMAND_KIND)),
      );
      for (const commands of ACCEPTED) {
        const model = commands.reduce<BudgetModel>(
          (held, command) => run(held, command, context),
          file.model,
        );
        const saved = await encodeFolio(model, {
          registry: SHIPPED_REGISTRY,
          digest,
          carriedModules: file.carriedModules,
        });
        const later = (await opened(saved, LATER_REGISTRY)).model;
        expect(later).toEqual({
          ...written,
          settings: model.settings,
          accounts: model.accounts,
          observations: model.observations,
        });
      }
    });

    it('refusesCoreCommandsThatWouldOrphanItsData', async () => {
      const { file, context } = await carriedBudget();
      expect(refusal(file.model, { kind: COMMAND_KIND.deleteAccount, id: HELD }, context)).toEqual({
        code: FAILURE.referencedByModule,
        modules: [HOUSEHOLD_MODULE],
      });
      expect(
        refusal(
          file.model,
          { kind: COMMAND_KIND.updateAccount, id: HELD, changes: { type: 'savings' } },
          context,
        ),
      ).toEqual({ code: FAILURE.typeLocked });
    });

    it('refusesEveryHouseholdCommand', async () => {
      const { file, context } = await carriedBudget();
      for (const kind of Object.keys(HOUSEHOLD_PLANNERS)) {
        // The refusal comes before the command is read, so its kind is all it needs.
        const result = applyCommand(file.model, { kind } as unknown as Command, context);
        expect(!result.ok && result.error).toEqual({
          code: FAILURE.moduleNotActive,
          module: HOUSEHOLD_MODULE,
        });
      }
    });

    it('refusesAnAccountsHouseholdFields', async () => {
      const { file, context } = await carriedBudget();
      const household = { provider: 'rbc' };
      const refused = { code: FAILURE.moduleNotActive, module: HOUSEHOLD_MODULE };
      const edit: Command = {
        kind: COMMAND_KIND.updateAccount,
        id: HELD,
        changes: { name: 'Main', household },
      };
      const add: Command = {
        kind: COMMAND_KIND.addAccount,
        id: NEW,
        name: 'New',
        type: 'savings',
        household,
      };
      expect(refusal(file.model, edit, context)).toEqual(refused);
      expect(refusal(file.model, add, context)).toEqual(refused);
    });

    it('cannotBeSwitchedOn', async () => {
      const { file, context } = await carriedBudget();
      const enable: Command = { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE };
      const off = run(
        file.model,
        { kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE },
        context,
      );
      const refused = { code: FAILURE.moduleCarried, module: HOUSEHOLD_MODULE };
      expect(refusal(file.model, enable, context)).toEqual(refused);
      expect(refusal(off, enable, context)).toEqual(refused);
    });
  });
});
