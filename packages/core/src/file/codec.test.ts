// ------------------------------
// codec.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { applyCommand } from '../commands/apply-command.js';
import { CATEGORY_COMMAND } from '../modules/household/category-commands.js';
import { COMMAND_KIND } from '../commands/command-kind.js';
import type { Command } from '../commands/command.js';
import type { BudgetModel } from '../budget/model.js';
import { createBudget } from '../budget/create-budget.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  MAX_TRANSFER_WINDOW_DAYS,
  type HouseholdPreferences,
} from '../modules/household/household-preferences.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from '../modules/household/import/suspicious-checks.js';
import { decodeFolio, encodeFolio } from './codec.js';
import { err, ok } from '../support/result.js';
import { createModuleRegistry, type ModuleRegistry } from './module-registry.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import type { CarriedModulePart, CarriedModules, ModuleSupport } from './modules.js';
import { MAX_MODULES } from './manifest.js';
import type { MigrationStep } from './migrations.js';
import { PART_REGISTRY } from '../startup.js';
import { testDigest } from './test-digest.js';
import { entryText, unzipEntries, zipEntries } from './zip-bytes.js';
import type { DecodeFailure } from './failures.js';
import type { Account } from '../shared/account.js';
import { DECODE_FAILURE_CODE } from './failures.js';
import {
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  type TransferDecision,
} from '../modules/household/transfer-decision.js';
import { OWN_PROFILE } from '#tests/support/csv-import-profiles.js';
import { describedAs, inventedRule } from '#tests/support/invented-rules.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';

// It decodes the file once per byte, about 3 s alone, so a busy machine passes the default 5 s.
const FLIP_EVERY_BYTE_TIMEOUT_MS = 30_000;
const digest = testDigest;
const OWNER = 'bbbbbbbb-0000-4000-8000-000000000001';
const accountId = (n: number): ReturnType<typeof id<'Account'>> =>
  id<'Account'>(`aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`);
const categoryId = (n: number): ReturnType<typeof id<'Category'>> =>
  id<'Category'>(`cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`);
const context = {
  lockedMonths: [],
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};

/**
 * @param model - The starting model.
 * @param commands - Commands to apply; a refused one is skipped.
 * @returns The resulting model.
 */
function build(model: BudgetModel, commands: readonly Command[]): BudgetModel {
  let current = model;
  for (const command of commands) {
    const result = applyCommand(current, command, context);
    current = result.ok ? result.value.model : current;
  }
  return current;
}

const empty = createBudget('Household 2027', fixedClock(localDate('2026-11-27')), SHIPPED_REGISTRY);
const household = build(empty, [
  { kind: COMMAND_KIND.addAccount, id: accountId(1), name: 'Everyday', type: 'chequing' },
  {
    kind: COMMAND_KIND.addAccount,
    id: accountId(2),
    name: 'Visa',
    type: 'creditCard',
    household: { provider: 'RBC' },
  },
  {
    kind: COMMAND_KIND.addAccount,
    id: accountId(3),
    name: 'Joint savings',
    type: 'savings',
    owners: [
      id<'Person'>('bbbbbbbb-0000-4000-8000-000000000001'),
      id<'Person'>('bbbbbbbb-0000-4000-8000-000000000002'),
    ],
    household: null,
  },
  { kind: COMMAND_KIND.archiveAccount, id: accountId(3), on: localDate('2026-05-10') },
  { kind: CATEGORY_COMMAND.addCategory, id: categoryId(1), name: 'Food', parentId: null },
  {
    kind: CATEGORY_COMMAND.addCategory,
    id: categoryId(2),
    name: 'Groceries',
    parentId: categoryId(1),
  },
]);

/**
 * Make a valid file, change some of its parts, and fix the checksums, so a test can reach the
 * checks behind the checksum. A new `manifest.json` is written as given.
 * @param bytes - A valid file.
 * @param changes - New text by file name; `null` removes the file.
 * @returns The forged file.
 */
async function forge(
  bytes: Uint8Array,
  changes: Readonly<Record<string, string | null>>,
): Promise<Uint8Array> {
  const unzipped = unzipEntries(bytes);
  if (!unzipped.ok) {
    throw new Error('Not a zip');
  }
  const texts = new Map([...unzipped.value].map(([name, data]) => [name, entryText(data)]));
  for (const [name, text] of Object.entries(changes)) {
    if (text === null) {
      texts.delete(name);
    } else {
      texts.set(name, text);
    }
  }
  if (!('manifest.json' in changes)) {
    const manifest = JSON.parse(texts.get('manifest.json') ?? '{}') as {
      parts: { file: string; sha256: string }[];
    };
    for (const part of manifest.parts) {
      const text = texts.get(part.file);
      if (text !== undefined) {
        part.sha256 = await digest(strToU8(text));
      }
    }
    texts.set('manifest.json', JSON.stringify(manifest));
  }
  return zipEntries([...texts].map(([name, text]) => ({ name, text })));
}

/**
 * @param bytes - A file.
 * @returns The failure from opening it; the test fails if it opened.
 */
async function failureOf(bytes: Uint8Array): Promise<DecodeFailure> {
  const result = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });
  if (result.ok) {
    throw new Error('Expected a failure');
  }
  return result.error;
}

/**
 * Add a module to a valid file, with its parts as the exact bytes given.
 * @param bytes - A valid file.
 * @param module - The module's name.
 * @param version - The version it claims.
 * @param files - Its files by name inside the module's folder, as bytes.
 * @returns The file with the module listed, its parts checksummed.
 */
async function withModule(
  bytes: Uint8Array,
  module: string,
  version: number,
  files: Readonly<Record<string, Uint8Array>>,
): Promise<Uint8Array> {
  const unzipped = unzipEntries(bytes);
  if (!unzipped.ok) {
    throw new Error('Not a zip');
  }
  const manifest = JSON.parse(
    entryText(unzipped.value.get('manifest.json') ?? new Uint8Array()),
  ) as {
    modules: Record<string, { version: number }>;
    parts: Record<string, unknown>[];
  };
  manifest.modules[module] = { version };
  const added: { name: string; bytes: Uint8Array }[] = [];
  for (const [file, data] of Object.entries(files)) {
    const path = `${module}/${file}`;
    manifest.parts.push({
      name: file.replace(/\.[a-z]+$/u, ''),
      module,
      file: path,
      kind: file.endsWith('.jsonl') ? 'jsonl' : 'json',
      sha256: await digest(data),
    });
    added.push({ name: path, bytes: data });
  }
  const kept = [...unzipped.value]
    .filter(([name]) => name !== 'manifest.json')
    .map(([name, data]) => ({ name, bytes: data }));
  return zipEntries([{ name: 'manifest.json', text: JSON.stringify(manifest) }, ...kept, ...added]);
}

/**
 * @param bytes - A file.
 * @param file - A file inside it.
 * @returns That file's bytes.
 */
function entryBytes(bytes: Uint8Array, file: string): Uint8Array | undefined {
  const unzipped = unzipEntries(bytes);
  return unzipped.ok ? unzipped.value.get(file) : undefined;
}

interface Mutable {
  modules: Record<string, { version: number }>;
  parts: Record<string, unknown>[];
}

const withBom = (text: string): Uint8Array => new Uint8Array([0xef, 0xbb, 0xbf, ...strToU8(text)]);

const ACCOUNTS = 2_000;
const TRANSACTIONS = 30_000;
// Generous: the test timeout only has to catch a codec that is quadratic, which would take minutes.
const TIMEOUT_MS = 20_000;

/**
 * @param count - How many accounts.
 * @returns A model with that many accounts.
 */
function bigModel(count: number): BudgetModel {
  const base = createBudget('Stress', fixedClock(localDate('2026-11-27')), SHIPPED_REGISTRY);
  const accounts: Account[] = Array.from({ length: count }, (_, index) => ({
    id: id<'Account'>(`aaaaaaaa-0000-4000-8000-${String(index).padStart(12, '0')}`),
    name: `Account ${String(index)}`,
    type: 'chequing',
    owners: [],
    archivePeriods: [],
    startingBalance: null,
  }));
  return { ...base, accounts };
}

/** The shipped modules with some versions and chains replaced. */
function registryWith(changes: Readonly<Record<string, ModuleSupport>>): ModuleRegistry {
  return createModuleRegistry(
    SHIPPED_REGISTRY.definitions.map((definition) => ({
      ...definition,
      ...(changes[definition.name] ?? {}),
    })),
  );
}

describe('encodeFolio', () => {
  describe('theSameModelTwice', () => {
    it('givesIdenticalBytes', async () => {
      expect(await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest })).toEqual(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
      );
    });
  });

  describe('aFileThatWasDecoded', () => {
    it('encodesBackToTheSameBytes', async () => {
      const bytes = await encodeFolio(household, {
        registry: SHIPPED_REGISTRY,
        digest,
        appVersion: '0.0.0',
      });
      const decoded = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        const again = await encodeFolio(decoded.value.model, {
          registry: SHIPPED_REGISTRY,
          digest,
          appVersion: '0.0.0',
          carried: decoded.value.carried,
        });
        expect(again).toEqual(bytes);
      }
    });
  });

  describe('theNewFile', () => {
    it('hasTheManifestSummaryAndEveryPartInRegistryOrder', async () => {
      const unzipped = unzipEntries(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
      );
      expect(unzipped.ok && [...unzipped.value.keys()]).toEqual([
        'manifest.json',
        'summary.json',
        ...PART_REGISTRY.map((part) => part.fileName),
      ]);
    });

    it('writesASummaryTheStartScreenCanRead', async () => {
      const unzipped = unzipEntries(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
      );
      const summary = unzipped.ok
        ? entryText(unzipped.value.get('summary.json') ?? new Uint8Array())
        : '';
      expect(JSON.parse(summary)).toEqual({
        accountCount: 3,
        lastClosedMonth: null,
        name: 'Household 2027',
        openMonth: '2026-11',
      });
    });
  });

  describe('theManifestModules', () => {
    it('listsEveryKnownModuleAtItsVersionAndEachPartUnderItsModule', async () => {
      const bytes = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const manifest = JSON.parse(
        entryText(entryBytes(bytes, 'manifest.json') ?? new Uint8Array()),
      ) as {
        modules: unknown;
        parts: { name: string; module: string }[];
      };
      expect(manifest.modules).toEqual({
        household: { version: SHIPPED_REGISTRY.support['household']?.version },
        networth: { version: SHIPPED_REGISTRY.support['networth']?.version },
      });
      expect(manifest.parts.map((part) => [part.name, part.module])).toEqual([
        ['summary', 'shared'],
        ...PART_REGISTRY.map((part) => [part.name, part.module]),
      ]);
    });
  });

  describe('aCarriedModuleThatDoesNotFit', () => {
    it('throwsForASharedNameADottedNameAFileOutsideItsFolderAndOneThatClimbsOut', async () => {
      const cases: readonly (readonly [string, string])[] = [
        ['shared', 'shared/a.json'],
        ['a.b', 'a.b/a.json'],
        ['garden', 'other/a.json'],
        ['garden', 'garden/../a.json'],
        ['garden', 'garden/..'],
        ['garden', 'garden/.'],
      ];
      for (const [module, file] of cases) {
        const carriedModules = {
          [module]: {
            version: 1,
            parts: [{ name: 'a', file, kind: 'json' as const, bytes: strToU8('{}') }],
          },
        };
        await expect(
          encodeFolio(household, { registry: SHIPPED_REGISTRY, digest, carriedModules }),
        ).rejects.toThrow(RangeError);
      }
    });
  });

  describe('carriedPartsThatCollide', () => {
    it('throwForANameOrFileRepeatedInOneModuleAndABadVersion', async () => {
      const part = (name: string, file: string): CarriedModulePart => ({
        name,
        file,
        kind: 'json',
        bytes: strToU8('{}'),
      });
      const cases: CarriedModules[] = [
        { garden: { version: 1, parts: [part('a', 'garden/a.json'), part('a', 'garden/b.json')] } },
        { garden: { version: 1, parts: [part('a', 'garden/a.json'), part('b', 'garden/a.json')] } },
        { garden: { version: 0, parts: [] } },
        { garden: { version: 1.5, parts: [] } },
      ];
      for (const carriedModules of cases) {
        await expect(
          encodeFolio(household, { registry: SHIPPED_REGISTRY, digest, carriedModules }),
        ).rejects.toThrow(RangeError);
      }
    });
  });

  describe('aCarriedPartThatDoesNotFit', () => {
    it('throwsBecauseItIsABug', async () => {
      await expect(
        encodeFolio(household, {
          registry: SHIPPED_REGISTRY,
          digest,
          carried: { 'shared/audit': [42] },
        }),
      ).rejects.toThrow(RangeError);
    });
  });
});

describe('decodeFolio', () => {
  describe('aFileMadeByEncode', () => {
    it('returnsTheSameModel', async () => {
      const decoded = await decodeFolio(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded).toMatchObject({ ok: true, value: { model: household, damagedLines: [] } });
    });
  });

  describe('anyModelMadeOfCommands', () => {
    it('survivesEncodeThenDecode', async () => {
      const names = fc.constantFrom('A', 'Ünïcode ✓', 'with "quotes"', 'line\nbreak', '  spaced');
      const anyCommand: fc.Arbitrary<Command> = fc.oneof(
        fc.record({
          kind: fc.constant(COMMAND_KIND.addAccount),
          id: fc.integer({ min: 1, max: 5 }).map(accountId),
          name: names,
          type: fc.constantFrom('chequing', 'creditCard', 'savings'),
        }),
        fc.record({
          kind: fc.constant(COMMAND_KIND.archiveAccount),
          id: fc.integer({ min: 1, max: 5 }).map(accountId),
          on: fc.constantFrom(localDate('2026-02-03'), localDate('2026-09-30')),
        }),
        fc.record({
          kind: fc.constant(CATEGORY_COMMAND.addCategory),
          id: fc.integer({ min: 1, max: 5 }).map(categoryId),
          name: names,
          parentId: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 5 }).map(categoryId)),
        }),
      );
      await fc.assert(
        fc.asyncProperty(fc.array(anyCommand, { maxLength: 15 }), async (commands) => {
          const model = build(empty, commands);
          const decoded = await decodeFolio(
            await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
            { registry: SHIPPED_REGISTRY, digest },
          );
          expect(decoded.ok && decoded.value.model).toEqual(model);
        }),
        { numRuns: 40 },
      );
    });
  });

  describe('rules', () => {
    const rule = inventedRule(1, [describedAs('grocer')]);

    it('comeBackAsTheyWentIn', async () => {
      const model = { ...household, rules: [rule] };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value.model.rules).toEqual([rule]);
    });

    it.each([
      ['aRepeatedId', [rule, rule]],
      ['noConditions', [{ ...rule, conditions: [] }]],
    ])('failNamingThePartFor', async (_, rules) => {
      const model = { ...household, rules };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(!decoded.ok && decoded.error).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/rules',
      });
    });
  });

  describe('carriedParts', () => {
    it('comeBackAsTheyWentIn', async () => {
      const carried = {
        'shared/months': [{ m: true }],
        'shared/audit': [{ at: 'x' }, { b: [2, 3] }],
      };
      const decoded = await decodeFolio(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest, carried }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value.carried).toEqual({
        ...carried,
        'networth/networth': [],
      });
    });
  });

  describe('preferences', () => {
    it('comeBackAsTheyWentIn', async () => {
      const householdPreferences: HouseholdPreferences = {
        transferWindowDays: 9,
        pendingMatchDays: 21,
        pendingWaitDays: 30,
        pendingClearDays: 7,
        suspiciousThresholds: { ...DEFAULT_SUSPICIOUS_THRESHOLDS, repeatCount: 5 },
        providerProfiles: [OWN_PROFILE],
      };
      const model = { ...household, householdPreferences };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value.model.householdPreferences).toEqual(householdPreferences);
    });

    it('failNamingThePartWhenTheTransferWindowIsOutOfRange', async () => {
      const model = {
        ...household,
        householdPreferences: {
          ...DEFAULT_HOUSEHOLD_PREFERENCES,
          transferWindowDays: MAX_TRANSFER_WINDOW_DAYS + 1,
        },
      };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(!decoded.ok && decoded.error).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/preferences',
      });
    });
  });

  describe('transactions', () => {
    it('comeBackAsTheyWentIn', async () => {
      const model = { ...household, transactions: [inventedTransaction(0, accountId(1))] };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value.model.transactions).toEqual(model.transactions);
    });

    it('dropOnlyALineWhoseLinesDoNotSumToItsAmount', async () => {
      const sound = inventedTransaction(0, accountId(1));
      const broken = { ...inventedTransaction(1, accountId(1)), amount: money(1) };
      const model = { ...household, transactions: [broken, sound] };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value).toMatchObject({
        model: { transactions: [sound] },
        damagedLines: [{ part: 'household/transactions', line: 1 }],
      });
    });

    it('failNamingThePartWhenOneBelongsToNoAccount', async () => {
      const model = { ...household, transactions: [inventedTransaction(0, accountId(9))] };
      const decoded = await decodeFolio(
        await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(!decoded.ok && decoded.error).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/transactions',
      });
    });
  });

  describe('transfers', () => {
    const [out, back] = [
      inventedTransaction(0, accountId(1)),
      inventedTransaction(1, accountId(2)),
    ];
    const pair = (n: number): TransferDecision => ({
      id: id<'TransferDecision'>(`de000000-0000-4000-8000-00000000000${String(n)}`),
      kind: TRANSFER_DECISION.confirmed,
      from: { transactionId: out.id, line: 0 },
      to: { transactionId: back.id, line: 0 },
    });
    const marked: TransferDecision = {
      id: id<'TransferDecision'>('de000000-0000-4000-8000-000000000009'),
      kind: TRANSFER_DECISION.markedOut,
      from: { transactionId: out.id, line: 0 },
      destination: {
        kind: TRANSFER_DESTINATION.investment,
        entryId: id<'Entry'>('e7000000-0000-4000-8000-000000000001'),
      },
    };
    const reopened = async (model: BudgetModel): Promise<Awaited<ReturnType<typeof decodeFolio>>> =>
      decodeFolio(await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest }), {
        registry: SHIPPED_REGISTRY,
        digest,
      });

    it('comeBackAsTheyWentIn', async () => {
      for (const decision of [pair(1), marked]) {
        const model = { ...household, transactions: [out, back], transfers: [decision] };
        const decoded = await reopened(model);
        expect(decoded.ok && decoded.value.model.transfers).toEqual([decision]);
      }
    });

    it('failNamingThePartWhenALineIsInTwo', async () => {
      const model = { ...household, transactions: [out, back], transfers: [pair(1), marked] };
      const decoded = await reopened(model);
      expect(!decoded.ok && decoded.error).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/transfers',
      });
    });

    it('openWhenADamagedFileLostTheOtherLineOfAnEarlierPair', async () => {
      const model = { ...household, transactions: [out], transfers: [pair(1), marked] };
      expect((await reopened(model)).ok).toBe(true);
    });
  });

  describe('bytesThatAreNotAZip', () => {
    it('failsWithNotAZip', async () => {
      expect(await failureOf(new Uint8Array([9, 9, 9]))).toEqual({
        code: DECODE_FAILURE_CODE.notAZip,
      });
    });
  });

  describe('aTruncatedFile', () => {
    it('failsWithoutThrowing', async () => {
      const bytes = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      expect(await failureOf(bytes.slice(0, bytes.length - 40))).toEqual({
        code: DECODE_FAILURE_CODE.notAZip,
      });
    });
  });

  describe('aFlippedByteAnywhere', () => {
    it(
      'neverOpensAsIfNothingHappenedAndNeverThrows',
      async () => {
        const bytes = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
        const original = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });
        for (let at = 0; at < bytes.length; at += 1) {
          const damaged = bytes.slice();
          damaged[at] = (damaged[at] ?? 0) ^ 0xff;
          const result = await decodeFolio(damaged, { registry: SHIPPED_REGISTRY, digest });
          expect(result.ok ? result : null).toEqual(result.ok ? original : null);
        }
      },
      FLIP_EVERY_BYTE_TIMEOUT_MS,
    );
  });

  describe('aZipWithNoManifest', () => {
    it('failsWithManifestMissing', async () => {
      const bytes = await forge(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
        {
          'manifest.json': null,
        },
      );
      expect(await failureOf(bytes)).toEqual({ code: DECODE_FAILURE_CODE.manifestMissing });
    });
  });

  describe('aManifestThatIsNotAManifest', () => {
    it('failsWithManifestInvalid', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      for (const text of [
        'not json',
        '{}',
        '[]',
        'null',
        '{"format":"folio","formatVersion":0,"parts":[]}',
      ]) {
        expect(await failureOf(await forge(valid, { 'manifest.json': text }))).toEqual({
          code: DECODE_FAILURE_CODE.manifestInvalid,
        });
      }
    });
  });

  describe('aMissingPart', () => {
    it('failsWithPartMissingNamingIt', async () => {
      const bytes = await forge(
        await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest }),
        {
          'shared/accounts.json': null,
        },
      );
      expect(await failureOf(bytes)).toEqual({
        code: DECODE_FAILURE_CODE.partMissing,
        part: 'shared/accounts',
      });
    });
  });

  describe('aPartChangedAfterTheChecksum', () => {
    it('failsWithChecksumMismatchNamingIt', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const unzipped = unzipEntries(valid);
      const entries = unzipped.ok
        ? [...unzipped.value].map(([name, data]) => ({
            name,
            text:
              name === 'shared/accounts.json'
                ? entryText(data).replace('Everyday', 'Everydax')
                : entryText(data),
          }))
        : [];
      expect(await failureOf(zipEntries(entries))).toEqual({
        code: DECODE_FAILURE_CODE.checksumMismatch,
        part: 'shared/accounts',
      });
    });
  });

  describe('aPartThatDoesNotFitItsSchema', () => {
    it('failsWithSchemaInvalidNamingThePartAndPathButNoValue', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const bad = JSON.stringify([{ id: 'SecretMerchant', name: 'SecretName', type: 'nope' }]);
      const failure = await failureOf(await forge(valid, { 'shared/accounts.json': bad }));
      expect(failure).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'shared/accounts',
      });
      expect(JSON.stringify(failure)).not.toMatch(/Secret/u);
    });

    it('failsForJsonThatIsNotJson', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      expect(
        await failureOf(await forge(valid, { 'shared/settings.json': '{oops' })),
      ).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'shared/settings',
      });
    });
  });

  describe('observations', () => {
    const observed = build(household, [
      {
        kind: COMMAND_KIND.addObservation,
        id: id<'Observation'>('cccccccc-0000-4000-8000-000000000001'),
        subject: accountId(1),
        date: localDate('2026-03-31'),
        value: money(120_00),
        source: 'imported',
        note: 'March statement',
      },
      {
        kind: COMMAND_KIND.addObservation,
        id: id<'Observation'>('cccccccc-0000-4000-8000-000000000002'),
        subject: id<'Entry'>('dddddddd-0000-4000-8000-000000000001'),
        date: localDate('2026-04-30'),
        value: money(-5_00),
        source: 'entered',
      },
    ]);

    it('surviveEncodeThenDecode', async () => {
      const decoded = await decodeFolio(
        await encodeFolio(observed, { registry: SHIPPED_REGISTRY, digest }),
        { registry: SHIPPED_REGISTRY, digest },
      );
      expect(decoded.ok && decoded.value.model.observations).toEqual(observed.observations);
    });

    it('loseOnlyTheDamagedLine', async () => {
      const valid = await encodeFolio(observed, { registry: SHIPPED_REGISTRY, digest });
      const first = JSON.stringify(observed.observations[0]);
      const text = `${first}\n{"id": broken\n{"id":"not an id"}\n${JSON.stringify(observed.observations[1])}\n`;
      const decoded = await decodeFolio(await forge(valid, { 'shared/observations.jsonl': text }), {
        registry: SHIPPED_REGISTRY,
        digest,
      });
      expect(decoded.ok && decoded.value.model.observations).toEqual(observed.observations);
      expect(decoded.ok && decoded.value.damagedLines).toEqual([
        { part: 'shared/observations', line: 2 },
        { part: 'shared/observations', line: 3 },
      ]);
    });

    it('failWhenAnIdIsListedTwice', async () => {
      const valid = await encodeFolio(observed, { registry: SHIPPED_REGISTRY, digest });
      const line = JSON.stringify(observed.observations[0]);
      expect(
        await failureOf(await forge(valid, { 'shared/observations.jsonl': `${line}\n${line}\n` })),
      ).toMatchObject({ code: DECODE_FAILURE_CODE.schemaInvalid, part: 'shared/observations' });
    });
  });

  describe('aFileThatBreaksARuleNoSchemaChecks', () => {
    it('failsForAnOwnerListedTwiceAndForSettingsListedTwice', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const accounts = JSON.parse(
        entryText(entryBytes(valid, 'shared/accounts.json') ?? new Uint8Array()),
      ) as { owners: string[] }[];
      const twice = accounts.map((account) => ({
        ...account,
        owners: [OWNER, OWNER],
      }));
      expect(
        await failureOf(await forge(valid, { 'shared/accounts.json': JSON.stringify(twice) })),
      ).toMatchObject({ code: DECODE_FAILURE_CODE.schemaInvalid, part: 'shared/accounts' });
      const settings = JSON.parse(
        entryText(entryBytes(valid, 'household/account-settings.json') ?? new Uint8Array()),
      ) as unknown[];
      expect(
        await failureOf(
          await forge(valid, {
            'household/account-settings.json': JSON.stringify([...settings, ...settings]),
          }),
        ),
      ).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/account-settings',
      });
    });

    it('failsForHouseholdSettingsOfAnAccountThatDoesNotExist', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const orphan = JSON.stringify([
        {
          id: accountId(9),
          provider: null,
          includeInAnalysis: true,
          transferTreatment: 'notApplicable',
        },
      ]);
      expect(
        await failureOf(await forge(valid, { 'household/account-settings.json': orphan })),
      ).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/account-settings',
      });
    });

    it('failsForDuplicateIdsAndAMissingIncome', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const account = household.accounts[0];
      const duplicated = JSON.stringify([account, account]);
      expect(
        await failureOf(await forge(valid, { 'shared/accounts.json': duplicated })),
      ).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'shared/accounts',
      });
      expect(
        await failureOf(await forge(valid, { 'household/categories.json': '[]' })),
      ).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'household/categories',
      });
    });
  });

  describe('aFormatNewerThanThisCode', () => {
    it('isRefusedAsNewerFormatEvenIfTheRestIsUnreadable', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const text = JSON.stringify({ formatVersion: 2, parts: 'unknown shape' });
      expect(await failureOf(await forge(valid, { 'manifest.json': text }))).toEqual({
        code: DECODE_FAILURE_CODE.newerFormat,
        formatVersion: 2,
      });
    });
  });

  describe('aDamagedJsonlLine', () => {
    it('losesOnlyThatRecordAndReportsItsLine', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const audit = '{"a":1}\n{"b": broken\n\n{"c":3}\n[1,2]\n';
      const decoded = await decodeFolio(await forge(valid, { 'shared/audit.jsonl': audit }), {
        registry: SHIPPED_REGISTRY,
        digest,
      });
      expect(decoded.ok && decoded.value.carried['shared/audit']).toEqual([{ a: 1 }, { c: 3 }]);
      expect(decoded.ok && decoded.value.damagedLines).toEqual([
        { part: 'shared/audit', line: 2 },
        { part: 'shared/audit', line: 5 },
      ]);
      expect(decoded.ok && decoded.value.model).toEqual(household);
    });
  });

  describe('aModuleThisAppDoesNotKnow', () => {
    it('opensWithTheKnownModulesWorkingAndReportsTheModuleByNameAndVersion', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 3, { 'beds.json': strToU8('[1]') });
      const decoded = await decodeFolio(file, { registry: SHIPPED_REGISTRY, digest });

      expect(decoded.ok && decoded.value.model).toEqual(household);
      expect(decoded.ok && decoded.value.modules).toEqual([
        { name: 'garden', version: 3, carried: true },
        { name: 'household', version: 1, carried: false },
        { name: 'networth', version: 1, carried: false },
      ]);
    });

    it('isWrittenBackByteForByteWithAValidChecksum', async () => {
      const original = withBom('{ "a" :  1 }\n');
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 3, { 'beds.json': original });
      const decoded = await decodeFolio(file, { registry: SHIPPED_REGISTRY, digest });
      const carriedModules = decoded.ok ? decoded.value.carriedModules : {};

      const saved = await encodeFolio(household, {
        registry: SHIPPED_REGISTRY,
        digest,
        carriedModules,
      });
      const reopened = await decodeFolio(saved, { registry: SHIPPED_REGISTRY, digest });

      expect(entryBytes(saved, 'garden/beds.json')).toEqual(original);
      expect(reopened.ok && reopened.value.carriedModules['garden']?.version).toBe(3);
    });

    it('failsTheChecksumLikeAnyPartWhenDamaged', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 3, { 'beds.json': strToU8('[1]') });
      const unzipped = unzipEntries(file);
      const entries = [...(unzipped.ok ? unzipped.value : [])].map(([name, data]) => ({
        name,
        bytes: name === 'garden/beds.json' ? strToU8('[2]') : data,
      }));
      expect(await failureOf(zipEntries(entries))).toEqual({
        code: DECODE_FAILURE_CODE.checksumMismatch,
        part: 'garden/beds',
      });
    });

    it('failsNamingThePartWhenItIsNotJson', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 3, { 'beds.json': strToU8('not json') });
      expect(await failureOf(file)).toMatchObject({
        code: DECODE_FAILURE_CODE.schemaInvalid,
        part: 'garden/beds',
      });
    });
  });

  describe('anyCarriedModule', () => {
    it('comesBackUnchangedAfterDecodeThenEncode', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('garden', 'aviation', 'x1'),
          fc.integer({ min: 1, max: 40 }),
          fc.array(fc.tuple(fc.jsonValue(), fc.constantFrom('', ' ', '\n\n', '  \t')), {
            maxLength: 4,
          }),
          async (module, version, docs) => {
            const files = Object.fromEntries(
              docs.map(([value, pad], index) => [
                `part${String(index)}.json`,
                withBom(`${pad}${JSON.stringify(value)}${pad}`),
              ]),
            );
            const file = await withModule(valid, module, version, files);
            const first = await decodeFolio(file, { registry: SHIPPED_REGISTRY, digest });
            const carriedModules = first.ok ? first.value.carriedModules : {};
            const saved = await encodeFolio(household, {
              registry: SHIPPED_REGISTRY,
              digest,
              carriedModules,
            });
            const second = await decodeFolio(saved, { registry: SHIPPED_REGISTRY, digest });

            expect(first.ok).toBe(true);
            expect(second.ok && second.value.carriedModules).toEqual(carriedModules);
          },
        ),
        { numRuns: 40 },
      );
    });
  });

  describe('modulesWithAPartOfOneName', () => {
    it('keepTheirOwnContentWhetherReadOrCarried', async () => {
      const part = { name: 'preferences', kind: 'json', carried: false, empty: 0 } as const;
      const registry = createModuleRegistry([
        ...SHIPPED_REGISTRY.definitions,
        ...['garden', 'aviary'].map((name) => ({
          name,
          version: 1,
          migrations: [],
          parts: [{ ...part, schema: z.number() }],
          references: [],
          published: [],
          planners: {},
          changes: {},
          checks: [],
        })),
      ]);
      const model = {
        ...household,
        moduleParts: { 'garden/preferences': 1, 'aviary/preferences': 2 },
      };
      const written = await encodeFolio(model, { digest, registry });

      const read = await decodeFolio(written, { digest, registry });
      expect(read.ok && read.value.model).toEqual(model);

      const carried = await decodeFolio(written, { registry: SHIPPED_REGISTRY, digest });
      expect(carried.ok && carried.value.model).toEqual(household);
      const carriedModules = carried.ok ? carried.value.carriedModules : {};
      const saved = await encodeFolio(household, {
        registry: SHIPPED_REGISTRY,
        digest,
        carriedModules,
      });
      const back = await decodeFolio(saved, { digest, registry });
      expect(back.ok && back.value.model).toEqual(model);
    });

    it('areRefusedWhenOneModuleRepeatsAName', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 1, {
        'a.json': strToU8('1'),
        'b.json': strToU8('2'),
      });
      const manifest = JSON.parse(
        entryText(entryBytes(file, 'manifest.json') ?? new Uint8Array()),
      ) as Mutable;
      const repeated = {
        ...manifest,
        parts: manifest.parts.map((part) =>
          part['module'] === 'garden' ? { ...part, name: 'a' } : part,
        ),
      };
      expect(
        await failureOf(await forge(file, { 'manifest.json': JSON.stringify(repeated) })),
      ).toEqual({ code: DECODE_FAILURE_CODE.manifestInvalid });
    });
  });

  describe('aPartThatTakesOverARegisteredPart', () => {
    it('failsNamingTheMissingPartSoNothingIsReadFromTheWrongModule', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 1, { 'accounts.json': strToU8('[]') });
      const manifest = JSON.parse(
        entryText(entryBytes(file, 'manifest.json') ?? new Uint8Array()),
      ) as Mutable;
      const taken = {
        ...manifest,
        parts: manifest.parts
          .filter((part) => part['module'] !== 'garden' && part['name'] !== 'accounts')
          .concat(manifest.parts.filter((part) => part['module'] === 'garden')),
      };
      expect(
        await failureOf(await forge(file, { 'manifest.json': JSON.stringify(taken) })),
      ).toEqual({ code: DECODE_FAILURE_CODE.partMissing, part: 'shared/accounts' });
    });

    it('failsNamingThePartWhenItsModuleChanges', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const manifest = JSON.parse(
        entryText(entryBytes(valid, 'manifest.json') ?? new Uint8Array()),
      ) as Mutable;
      const moved = {
        ...manifest,
        modules: { ...manifest.modules, garden: { version: 1 } },
        parts: manifest.parts.map((part) =>
          part['name'] === 'accounts' ? { ...part, module: 'garden' } : part,
        ),
      };
      expect(
        await failureOf(await forge(valid, { 'manifest.json': JSON.stringify(moved) })),
      ).toEqual({ code: DECODE_FAILURE_CODE.partMissing, part: 'shared/accounts' });
    });
  });

  describe('aFileWithAsManyModulesAsTheLimitAllows', () => {
    it('opensAndSavesAndOpensAgain', async () => {
      const room = MAX_MODULES - Object.keys(SHIPPED_REGISTRY.support).length;
      let file = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      for (let n = 0; n < room; n += 1) {
        file = await withModule(file, `extra${String(n)}`, 1, {});
      }
      const first = await decodeFolio(file, { registry: SHIPPED_REGISTRY, digest });
      const saved = await encodeFolio(household, {
        registry: SHIPPED_REGISTRY,
        digest,
        carriedModules: first.ok ? first.value.carriedModules : {},
      });

      expect(first.ok).toBe(true);
      expect((await decodeFolio(saved, { registry: SHIPPED_REGISTRY, digest })).ok).toBe(true);
    });

    it('refusesOneMoreAtOpenAndAtSave', async () => {
      const over = MAX_MODULES - Object.keys(SHIPPED_REGISTRY.support).length + 1;
      const carriedModules = Object.fromEntries(
        Array.from({ length: over }, (_, n) => [`extra${String(n)}`, { version: 1, parts: [] }]),
      );
      await expect(
        encodeFolio(household, { registry: SHIPPED_REGISTRY, digest, carriedModules }),
      ).rejects.toThrow(RangeError);

      let file = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      for (const name of Object.keys(carriedModules)) {
        file = await withModule(file, name, 1, {});
      }
      expect(await failureOf(file)).toEqual({ code: DECODE_FAILURE_CODE.manifestInvalid });
    });
  });

  describe('aKnownModuleNewerThanThisApp', () => {
    it('isCarriedUnreadAndWrittenBackAtItsOwnVersion', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const unzipped = unzipEntries(valid);
      const manifest = JSON.parse(
        entryText(
          unzipped.ok
            ? (unzipped.value.get('manifest.json') ?? new Uint8Array())
            : new Uint8Array(),
        ),
      ) as {
        modules: Record<string, { version: number }>;
      };
      manifest.modules['household'] = { version: 9 };
      const newer = await forge(valid, { 'manifest.json': JSON.stringify(manifest) });

      const decoded = await decodeFolio(newer, { registry: SHIPPED_REGISTRY, digest });
      expect(decoded.ok && decoded.value.modules).toContainEqual({
        name: 'household',
        version: 9,
        carried: true,
      });
      expect(decoded.ok && decoded.value.model.accounts).toEqual(household.accounts);
      expect(decoded.ok && decoded.value.model.categories).toEqual([]);
      expect(decoded.ok && decoded.value.model.householdAccounts).toEqual([]);

      const saved = await encodeFolio(decoded.ok ? decoded.value.model : household, {
        registry: SHIPPED_REGISTRY,
        digest,
        carriedModules: decoded.ok ? decoded.value.carriedModules : {},
      });
      expect(entryBytes(saved, 'household/categories.json')).toEqual(
        entryBytes(valid, 'household/categories.json'),
      );
      const again = await decodeFolio(saved, { registry: SHIPPED_REGISTRY, digest });
      expect(again.ok && again.value.modules).toContainEqual({
        name: 'household',
        version: 9,
        carried: true,
      });
    });
  });

  describe('aContainerNewerThanThisApp', () => {
    it('isStillRefusedWhateverItsModules', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const file = await withModule(valid, 'garden', 1, {});
      const unzipped = unzipEntries(file);
      const manifest = JSON.parse(
        entryText(
          unzipped.ok
            ? (unzipped.value.get('manifest.json') ?? new Uint8Array())
            : new Uint8Array(),
        ),
      ) as { formatVersion: number };
      manifest.formatVersion = 2;
      const newer = await forge(file, { 'manifest.json': JSON.stringify(manifest) });
      expect(await failureOf(newer)).toEqual({
        code: DECODE_FAILURE_CODE.newerFormat,
        formatVersion: 2,
      });
    });
  });

  describe('aManifestThatBreaksTheModuleRules', () => {
    it('failsWithManifestInvalidForEachBreak', async () => {
      const changes: readonly ((manifest: Mutable) => unknown)[] = [
        (m) => ({ ...m, modules: { ...m.modules, shared: { version: 1 } } }),
        (m) => ({ ...m, modules: { ...m.modules, '../x': { version: 1 } } }),
        (m) => ({ ...m, parts: m.parts.map((p, i) => (i === 1 ? { ...p, module: 'ghost' } : p)) }),
        (m) => ({
          ...m,
          parts: m.parts.map((p, i) => (i === 2 ? { ...p, file: m.parts[1]?.['file'] } : p)),
        }),
        (m) => ({ ...m, modules: undefined }),
        (m) => ({
          ...m,
          parts: m.parts.map((p, i) => (i === 1 ? { ...p, module: 'constructor' } : p)),
        }),
        (m) => ({
          ...m,
          modules: {
            ...m.modules,
            ...Object.fromEntries(
              Array.from({ length: MAX_MODULES }, (_, n) => [`extra${String(n)}`, { version: 1 }]),
            ),
          },
        }),
      ];
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      for (const change of changes) {
        const manifest = JSON.parse(
          entryText(entryBytes(valid, 'manifest.json') ?? new Uint8Array()),
        ) as Mutable;
        const forged = await forge(valid, { 'manifest.json': JSON.stringify(change(manifest)) });
        expect(await failureOf(forged)).toEqual({ code: DECODE_FAILURE_CODE.manifestInvalid });
      }
    });

    it('failsWithManifestInvalidForACarriedFileOutsideItsFolder', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const good = await withModule(valid, 'garden', 1, { 'beds.json': strToU8('[]') });
      const unzipped = unzipEntries(good);
      const manifest = JSON.parse(
        entryText(
          unzipped.ok
            ? (unzipped.value.get('manifest.json') ?? new Uint8Array())
            : new Uint8Array(),
        ),
      ) as Mutable;
      for (const climbing of ['garden/../beds.json', 'garden/..', 'garden/.']) {
        const changed = {
          ...manifest,
          parts: manifest.parts.map((part) =>
            part['module'] === 'garden' ? { ...part, file: climbing } : part,
          ),
        };
        const forged = await forge(good, { 'manifest.json': JSON.stringify(changed) });
        expect(await failureOf(forged)).toEqual({ code: DECODE_FAILURE_CODE.manifestInvalid });
      }
    });
  });

  describe('migrations', () => {
    it('runForEachModuleOnItsOwnPartsOnly', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const seen: string[][] = [];
      const step: MigrationStep = {
        from: 1,
        migrate: (parts) => {
          seen.push(Object.keys(parts));
          return ok(parts);
        },
      };
      const decoded = await decodeFolio(valid, {
        digest,
        registry: registryWith({ household: { version: 2, migrations: [step] } }),
      });
      expect(decoded.ok).toBe(true);
      expect(seen).toEqual([
        ['account-settings', 'preferences', 'categories', 'transactions', 'transfers', 'rules'],
      ]);
    });

    it('failNamingTheModuleAndVersionThatStopped', async () => {
      const valid = await encodeFolio(household, { registry: SHIPPED_REGISTRY, digest });
      const failing: MigrationStep = { from: 1, migrate: () => err('failed') };
      const decoded = await decodeFolio(valid, {
        digest,
        registry: registryWith({ networth: { version: 2, migrations: [failing] } }),
      });
      expect(!decoded.ok && decoded.error).toEqual({
        code: DECODE_FAILURE_CODE.migrationFailed,
        module: 'networth',
        fromVersion: 1,
      });
    });
  });

  describe('aLargeFile', () => {
    it(
      'roundTripsWithinTheTimeout',
      async () => {
        const base = bigModel(ACCOUNTS);
        const transactions = Array.from({ length: TRANSACTIONS }, (_, index) =>
          inventedTransaction(index, base.accounts[index % ACCOUNTS]?.id ?? accountId(1)),
        );
        const bytes = await encodeFolio(
          { ...base, transactions },
          { registry: SHIPPED_REGISTRY, digest },
        );
        const decoded = await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest });

        expect(decoded.ok && decoded.value.model.accounts).toHaveLength(ACCOUNTS);
        expect(decoded.ok && decoded.value.model.transactions).toHaveLength(TRANSACTIONS);
        expect(decoded.ok && decoded.value.damagedLines).toEqual([]);
      },
      TIMEOUT_MS,
    );
  });
});
