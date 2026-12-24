// ------------------------------
// confirm-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createBudget, type BudgetModel } from '../../packages/core/src/budget/model.js';
import {
  applyCommand,
  type CommandOutcome,
} from '../../packages/core/src/commands/apply-command.js';
import { auditEntryFor, type AuditEntry } from '../../packages/core/src/commands/audit.js';
import { applyChangeSet, invertChangeSet } from '../../packages/core/src/commands/change-set.js';
import { COMMAND_KIND } from '../../packages/core/src/commands/command-kind.js';
import type { CommandContext } from '../../packages/core/src/commands/command.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id } from '../../packages/core/src/domain/id.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import {
  decodeFolio,
  encodeFolio,
  type DecodeOutcome,
} from '../../packages/core/src/file/codec.js';
import type { DecodeFailure } from '../../packages/core/src/file/failures.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/file/module-registry.js';
import { testDigest } from '../../packages/core/src/file/test-digest.js';
import { unwrapResult, type Result } from '../../packages/core/src/support/result.js';
import { confirmImportCommand } from '../../packages/core/src/modules/household/import/confirm-import.js';
import { readCsv } from '../../packages/core/src/modules/household/import/csv-reader.js';
import {
  DETECTION_KIND,
  detectProvider,
} from '../../packages/core/src/modules/household/import/detect-provider.js';
import { NULL_SEAMS } from '../../packages/core/src/modules/household/import/import-seams.js';
import {
  providerProfileSchema,
  type ProviderProfile,
} from '../../packages/core/src/modules/household/import/provider-profile.js';
import { readStatement } from '../../packages/core/src/modules/household/import/read-statement.js';
import {
  stageImport,
  type ImportDraft,
} from '../../packages/core/src/modules/household/import/stage-import.js';
import { decodeCsvBytes } from '../../packages/core/src/modules/household/import/text-decoding.js';
import { PREFERENCE_COMMAND } from '../../packages/core/src/modules/household/preference-commands.js';

const FIXTURE = new URL('../fixtures/csv/providers/eq-bank.csv', import.meta.url);
// Read from disk, since the bundled list is gathered by Vite's glob, which plain tsc does not type.
const PROFILES_DIR = new URL(
  '../../packages/core/src/modules/household/import/profiles/',
  import.meta.url,
);
const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-0000000000aa');
const clock = fixedClock(localDate('2026-12-24'), 1_798_000_000_000);
const context: CommandContext = {
  lockedMonths: [],
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
};
const withAccount = unwrapResult(
  applyCommand(
    createBudget('Household 2027', clock),
    {
      kind: COMMAND_KIND.addAccount,
      id: ACCOUNT_ID,
      name: 'Savings',
      type: 'savings',
      household: { provider: 'eq-bank' },
    },
    context,
  ),
).model;

let root = '';
let counter = 0;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-import-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/**
 * Read the fixture from disk and stage it with the budget's own limits, as the dialog will.
 * @param model - The budget.
 * @returns The draft and the file's hash.
 */
async function stageFixture(
  model: BudgetModel,
): Promise<{ readonly draft: ImportDraft; readonly hash: string }> {
  const bytes = new Uint8Array(await readFile(FIXTURE));
  const table = unwrapResult(readCsv(unwrapResult(decodeCsvBytes(bytes))));
  const detection = detectProvider(table, await bundledProfiles());
  if (detection.kind !== DETECTION_KIND.matched) {
    throw new Error('The fixture did not detect');
  }
  const draft = unwrapResult(
    stageImport({
      account: { id: ACCOUNT_ID, provider: detection.profile.id, coveredThrough: null },
      profile: detection.profile,
      rows: unwrapResult(readStatement(table, detection.profile)),
      existing: model.transactions,
      lockedMonths: [],
      thresholds: model.householdPreferences.suspiciousThresholds,
      seams: NULL_SEAMS,
    }),
  );
  return { draft, hash: await testDigest(bytes) };
}

/**
 * Import the fixture into the budget with one account.
 * @returns The model after the import, the change set and the import's audit entry.
 */
async function importFixture(): Promise<{
  readonly outcome: CommandOutcome;
  readonly audit: AuditEntry;
}> {
  const { draft, hash } = await stageFixture(withAccount);
  const command = confirmImportCommand(draft, hash, () => {
    counter += 1;
    return `eeeeeeee-0000-4000-8000-${String(counter).padStart(12, '0')}`;
  });
  const outcome = unwrapResult(applyCommand(withAccount, command, context));
  return { outcome, audit: auditEntryFor(command.kind, outcome.changeSet, clock) };
}

/**
 * @returns The bundled provider profiles, read from their folder.
 */
async function bundledProfiles(): Promise<readonly ProviderProfile[]> {
  const names = (await readdir(PROFILES_DIR)).filter((name) => name.endsWith('.json'));
  return Promise.all(
    names.map(async (name) =>
      providerProfileSchema.parse(JSON.parse(await readFile(new URL(name, PROFILES_DIR), 'utf8'))),
    ),
  );
}

/**
 * Save a model to a real file and open it again.
 * @param model - The model.
 * @param audit - The audit lines to write with it.
 * @returns The bytes written and what opening them gave.
 */
async function saveAndOpen(
  model: BudgetModel,
  audit: readonly unknown[],
): Promise<{
  readonly written: Uint8Array;
  readonly opened: Result<DecodeOutcome, DecodeFailure>;
}> {
  const path = join(root, 'Household 2027.folio');
  await writeFile(path, await encodeFolio(model, { digest: testDigest, carried: { audit } }));
  const written = new Uint8Array(await readFile(path));
  return { written, opened: await decodeFolio(written, { digest: testDigest }) };
}

describe('confirmImport', () => {
  describe('aFixtureImportedAndSaved', () => {
    it('reopensWithItsTransactionsBalancesAndAuditEntry', async () => {
      const { outcome, audit } = await importFixture();
      const { opened } = await saveAndOpen(outcome.model, [audit]);
      expect(opened.ok && opened.value.model).toEqual(outcome.model);
      expect(opened.ok && opened.value.carried['audit']).toEqual([audit]);
    });

    it('savesTheReopenedFileByteForByte', async () => {
      const { outcome, audit } = await importFixture();
      const { written, opened } = await saveAndOpen(outcome.model, [audit]);
      const reopened = unwrapResult(opened);
      const again = await encodeFolio(reopened.model, {
        digest: testDigest,
        carried: reopened.carried,
      });
      expect(again).toEqual(written);
    });
  });

  describe('anImportUndoneBeforeSaving', () => {
    it('reopensWithNoTransactions', async () => {
      const { outcome } = await importFixture();
      const undone = applyChangeSet(outcome.model, invertChangeSet(outcome.changeSet));
      const { opened } = await saveAndOpen(undone, []);
      expect(opened.ok && opened.value.model.transactions).toEqual([]);
    });
  });

  describe('aLimitChangedAfterAnImport', () => {
    it('flagsTheNextPreviewFromTheSavedFileAndNoRowAlreadyImported', async () => {
      const { outcome } = await importFixture();
      const strict = {
        ...outcome.model.householdPreferences.suspiciousThresholds,
        normMultiple: 1,
        normMinRows: 1,
      };
      const changed = unwrapResult(
        applyCommand(
          outcome.model,
          { kind: PREFERENCE_COMMAND.setSuspiciousThresholds, thresholds: strict },
          context,
        ),
      ).model;
      const { opened } = await saveAndOpen(changed, []);
      const reopened = unwrapResult(opened).model;
      const flagsOf = async (model: BudgetModel): Promise<number> =>
        (await stageFixture(model)).draft.rows.filter((row) => row.suspicious.length > 0).length;
      expect(await flagsOf(outcome.model)).toBe(0);
      expect(await flagsOf(reopened)).toBeGreaterThan(0);
      expect(reopened.transactions).toEqual(outcome.model.transactions);
    });
  });
});
