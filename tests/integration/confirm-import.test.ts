// ------------------------------
// confirm-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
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
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';
import { testDigest } from '../../packages/core/src/file/test-digest.js';
import { unwrapResult, type Result } from '../../packages/core/src/support/result.js';
import { BUNDLED_PROFILES } from '../../packages/core/src/modules/household/import/bundled-profiles.js';
import { confirmImportCommand } from '../../packages/core/src/modules/household/import/confirm-import.js';
import { readCsv } from '../../packages/core/src/modules/household/import/csv-reader.js';
import {
  DETECTION_KIND,
  detectProvider,
} from '../../packages/core/src/modules/household/import/detect-provider.js';
import {
  NULL_SEAMS,
  type RulesSeam,
} from '../../packages/core/src/modules/household/import/import-seams.js';
import { readStatement } from '../../packages/core/src/modules/household/import/read-statement.js';
import {
  stageImport,
  type ImportDraft,
} from '../../packages/core/src/modules/household/import/stage-import.js';
import { decodeCsvBytes } from '../../packages/core/src/modules/household/import/text-decoding.js';
import { LINE_COMMAND } from '../../packages/core/src/modules/household/line-commands.js';
import { runRules } from '../../packages/core/src/modules/household/rules/rule-impact.js';
import { PREFERENCE_COMMAND } from '../../packages/core/src/modules/household/preference-commands.js';
import { countingIds } from '#tests/support/import-budget.js';
import { RULES_ACCOUNT_ID, rulesBudget } from '#tests/support/rules-budget.js';

const FIXTURE = new URL('../fixtures/csv/providers/eq-bank.csv', import.meta.url);
const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-0000000000aa');
const clock = fixedClock(localDate('2026-12-24'), 1_798_000_000_000);
const context: CommandContext = {
  lockedMonths: [],
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};
const withAccount = unwrapResult(
  applyCommand(
    createBudget('Household 2027', clock, SHIPPED_REGISTRY),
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
 * @param accountId - The account it goes into.
 * @param rules - The rules that run on it; none by default.
 * @returns The draft and the file's hash.
 */
async function stageFixture(
  model: BudgetModel,
  accountId = ACCOUNT_ID,
  rules: RulesSeam = NULL_SEAMS.rules,
): Promise<{ readonly draft: ImportDraft; readonly hash: string }> {
  const bytes = new Uint8Array(await readFile(FIXTURE));
  const table = unwrapResult(readCsv(unwrapResult(decodeCsvBytes(bytes))));
  const detection = detectProvider(table, BUNDLED_PROFILES);
  if (detection.kind !== DETECTION_KIND.matched) {
    throw new Error('The fixture did not detect');
  }
  const draft = unwrapResult(
    stageImport({
      account: { id: accountId, provider: detection.profile.id, coveredThrough: null },
      profile: detection.profile,
      rows: unwrapResult(readStatement(table, detection.profile)),
      existing: model.transactions,
      held: [],
      pendingMatchDays: model.householdPreferences.pendingMatchDays,
      pendingClearDays: model.householdPreferences.pendingClearDays,
      importedOn: localDate('2026-12-31'),
      lockedMonths: [],
      thresholds: model.householdPreferences.suspiciousThresholds,
      seams: { ...NULL_SEAMS, rules },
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
  return {
    outcome,
    audit: auditEntryFor(command.kind, outcome.changeSet, clock, SHIPPED_REGISTRY),
  };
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
  await writeFile(
    path,
    await encodeFolio(model, {
      registry: SHIPPED_REGISTRY,
      digest: testDigest,
      carried: { 'shared/audit': audit },
    }),
  );
  const written = new Uint8Array(await readFile(path));
  return {
    written,
    opened: await decodeFolio(written, { registry: SHIPPED_REGISTRY, digest: testDigest }),
  };
}

describe('confirmImport', () => {
  describe('aFixtureImportedAndSaved', () => {
    it('reopensWithItsTransactionsBalancesAndAuditEntry', async () => {
      const { outcome, audit } = await importFixture();
      const { opened } = await saveAndOpen(outcome.model, [audit]);
      expect(opened.ok && opened.value.model).toEqual(outcome.model);
      expect(opened.ok && opened.value.carried['shared/audit']).toEqual([audit]);
    });

    it('savesTheReopenedFileByteForByte', async () => {
      const { outcome, audit } = await importFixture();
      const { written, opened } = await saveAndOpen(outcome.model, [audit]);
      const reopened = unwrapResult(opened);
      const again = await encodeFolio(reopened.model, {
        registry: SHIPPED_REGISTRY,
        digest: testDigest,
        carried: reopened.carried,
      });
      expect(again).toEqual(written);
    });
  });

  describe('anImportUndoneBeforeSaving', () => {
    it('reopensWithNoTransactions', async () => {
      const { outcome } = await importFixture();
      const undone = applyChangeSet(
        outcome.model,
        invertChangeSet(outcome.changeSet),
        SHIPPED_REGISTRY,
      );
      const { opened } = await saveAndOpen(undone, []);
      expect(opened.ok && opened.value.model.transactions).toEqual([]);
    });
  });

  describe('aSavedBudgetWithRules', () => {
    it('categorizesTheImportAndKeepsAChangeByHandThroughTheNextOne', async () => {
      const reopen = async (saved: BudgetModel): Promise<BudgetModel> =>
        unwrapResult((await saveAndOpen(saved, [])).opened).model;
      const importInto = async (into: BudgetModel): Promise<BudgetModel> => {
        const rules: RulesSeam = { suggestCategories: (rows) => runRules(into, rows).matches };
        const { draft, hash } = await stageFixture(into, RULES_ACCOUNT_ID, rules);
        const command = confirmImportCommand(draft, hash, countingIds());
        return unwrapResult(applyCommand(into, command, context)).model;
      };
      const imported = await reopen(await importInto(await reopen(rulesBudget())));
      const names = new Map(imported.categories.map((category) => [category.id, category.name]));
      const counts = new Map<string, number>();
      for (const { categoryId } of imported.transactions.flatMap((row) => row.lines)) {
        const name = categoryId === null ? 'none' : (names.get(categoryId) ?? 'unknown');
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      expect(Object.fromEntries(counts)).toEqual({
        Pay: 2,
        'Other income': 2,
        Housing: 1,
        none: 9,
      });

      const paid = imported.transactions.find((row) => row.description.startsWith('Direct'));
      const housing = imported.categories.find((category) => category.name === 'Housing');
      if (paid === undefined || housing === undefined) {
        throw new Error('The fixture has a deposit and the budget a housing category');
      }
      const line = { transactionId: paid.id, line: 0 };
      const byHand = unwrapResult(
        applyCommand(
          imported,
          { kind: LINE_COMMAND.setLineCategory, line, categoryId: housing.id },
          context,
        ),
      ).model;
      expect((await importInto(byHand)).transactions).toEqual(byHand.transactions);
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
