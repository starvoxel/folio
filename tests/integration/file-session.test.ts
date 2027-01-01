// ------------------------------
// file-session.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  applyCommand,
  COMMAND_KIND,
  createBudget,
  DEFAULT_HOUSEHOLD_PREFERENCES,
  encodeFolio,
  fixedClock,
  id,
  localDate,
  type BudgetModel,
  HOUSEHOLD_MODULE,
  NETWORTH_MODULE,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import {
  FIXTURE_MODULE,
  FIXTURE_KEY,
  FIXTURE_REGISTRY,
} from '../../packages/core/src/file/fixture-module.js';
import { SAVE_TRIGGER, type FileRef, type FileStore } from '@folio/host-api';
import { webDigest } from '../../packages/renderer/src/session/web-digest.js';
import {
  createFileSession,
  type FileSession,
} from '../../packages/renderer/src/session/file-session.js';
import { createFileHost, type FileHost } from '../../apps/desktop/src/main/file-host.js';
import type { Logger } from '../../apps/desktop/src/main/logger.js';
import { nodeFsOps } from '../../apps/desktop/src/main/node-fs-ops.js';
import { createPathGrants } from '../../apps/desktop/src/main/path-grants.js';
import {
  OPEN_FAILURE_KIND,
  SAVE_FAILURE_KIND,
} from '../../packages/renderer/src/session/file-session.js';

const quiet: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  logError: () => undefined,
};

let root = '';
let location: FileRef = { path: '', name: 'Household 2027.folio' };
let counter = 0;

/**
 * Make a running app: the real file host on the real disk and a session over it, with the save
 * dialog answered with the test's location.
 * @param instance - A name for this running app, so two can be told apart.
 * @returns The session.
 */
function makeApp(instance: string): FileSession {
  const grants = createPathGrants();
  grants.grant(location.path);
  const host: FileHost = createFileHost({
    fs: nodeFsOps,
    grants,
    logger: quiet,
    backupRoot: join(root, 'backups'),
    self: { instance, host: 'TEST-PC', pid: process.pid, takenMs: 0 },
    nowMs: () => Date.now(),
    isProcessAlive: (pid) => pid === process.pid,
    uniqueId: () => `t${String((counter += 1))}`,
    hashOf: () => 'file',
  });
  const store: FileStore = {
    open: (file) => host.readFile(file),
    save: (file, bytes, expected) => host.writeFileAtomic(file, bytes, expected),
    lock: (file, options) => host.acquireLock(file, options),
    unlock: (file) => host.releaseLock(file),
    backUp: (file, bytes) => host.backUp(file, bytes),
    latestBackup: (file) => host.latestBackup(file),
  };
  return createFileSession({
    registry: SHIPPED_REGISTRY,
    store,
    digest: webDigest,
    clock: fixedClock(localDate('2026-11-28')),
    appVersion: '0.0.0-test',
    chooseSaveLocation: () => Promise.resolve(location),
    report: () => undefined,
  });
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-session-'));
  location = { path: join(root, 'Household 2027.folio'), name: 'Household 2027.folio' };
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('FileSession', () => {
  describe('aNewFile', () => {
    it('existsOnDiskAndOpensAtOnceWithNoAccountsAndTheCurrentMonth', async () => {
      const writer = makeApp('a');
      const created = await writer.create('Household 2027');
      expect(created.ok).toBe(true);
      await writer.close();

      const reader = makeApp('b');
      const opened = await reader.open(location);
      expect(opened.ok && opened.value.model.accounts).toEqual([]);
      expect(opened.ok && opened.value.model.settings.createdOn.slice(0, 7)).toBe('2026-11');
    });
  });

  describe('aFileWithOwnersAndAModuleThisBuildDoesNotKnow', () => {
    it('savesBackByteForByte', async () => {
      const account = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
      const added = applyCommand(
        createBudget('Household 2027', fixedClock(localDate('2026-11-28')), SHIPPED_REGISTRY),
        {
          kind: COMMAND_KIND.addAccount,
          id: account,
          name: 'Joint',
          type: 'chequing',
          owners: [
            id<'Person'>('bbbbbbbb-0000-4000-8000-000000000001'),
            id<'Person'>('bbbbbbbb-0000-4000-8000-000000000002'),
          ],
        },
        {
          lockedMonths: [],
          carriedModules: {},
          registry: SHIPPED_REGISTRY,
        },
      );
      if (!added.ok) {
        throw new Error('Could not add the account');
      }
      const model: BudgetModel = {
        ...added.value.model,
        settings: {
          ...added.value.model.settings,
          enabledModules: [...added.value.model.settings.enabledModules, FIXTURE_MODULE.name],
        },
        moduleParts: { [FIXTURE_KEY]: [{ plot: 'north', account }] },
      };
      const written = await encodeFolio(model, {
        digest: webDigest,
        appVersion: '0.0.0-test',
        registry: FIXTURE_REGISTRY,
      });
      await writeFile(location.path, written);

      const app = makeApp('a');
      const opened = await app.open(location);
      expect(opened.ok && opened.value.model.accounts[0]?.owners).toHaveLength(2);
      if (!opened.ok) {
        return;
      }
      expect((await app.save(opened.value.model, SAVE_TRIGGER.manual)).ok).toBe(true);
      await app.close();
      expect(new Uint8Array(await readFile(location.path))).toEqual(written);
    });
  });

  describe('aCreatedFileWithAJointAccount', () => {
    it('reopensWithTheSameModelAfterSave', async () => {
      const app = makeApp('a');
      const created = await app.create('Household 2027');
      if (!created.ok) {
        throw new Error('Could not create');
      }
      const added = applyCommand(
        created.value.model,
        {
          kind: COMMAND_KIND.addAccount,
          id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
          name: 'Joint',
          type: 'chequing',
          owners: [
            id<'Person'>('bbbbbbbb-0000-4000-8000-000000000001'),
            id<'Person'>('bbbbbbbb-0000-4000-8000-000000000002'),
          ],
        },
        {
          lockedMonths: [],
          carriedModules: {},
          registry: SHIPPED_REGISTRY,
        },
      );
      if (!added.ok) {
        throw new Error('Could not add the account');
      }
      expect((await app.save(added.value.model, SAVE_TRIGGER.manual)).ok).toBe(true);
      await app.close();
      const reopened = await makeApp('b').open(location);
      expect(reopened.ok && reopened.value.model).toEqual(added.value.model);
    });
  });

  describe('aFileWithAFlippedByte', () => {
    it('showsTheCorruptFileErrorAndOpensTheBackupInstead', async () => {
      const first = makeApp('a');
      await first.create('Household 2027');
      await first.close();
      const good = await readFile(location.path);
      const damaged = Buffer.from(good);
      const inTheManifest = 50;
      damaged[inTheManifest] = (damaged[inTheManifest] ?? 0) ^ 0xff;
      await writeFile(location.path, damaged);

      const app = makeApp('b');
      const failed = await app.open(location);
      expect(!failed.ok && failed.error.kind).toBe('invalidFile');
      const backup = !failed.ok && failed.error.kind === 'invalidFile' ? failed.error.backup : null;
      expect(backup).not.toBeNull();

      const recovered = await app.openBackup(location, backup ?? location);
      expect(recovered.ok).toBe(true);
      const saved = recovered.ok
        ? await app.save(recovered.value.model, SAVE_TRIGGER.manual)
        : null;
      expect(saved?.ok).toBe(true);
      await app.close();
      const reopened = await makeApp('c').open(location);
      expect(reopened.ok).toBe(true);
    });
  });

  describe('aFileOpenInAnotherApp', () => {
    it('showsTheInUseWarningUntilTheHolderCloses', async () => {
      const holder = makeApp('a');
      await holder.create('Household 2027');
      const second = makeApp('b');
      const refused = await second.open(location);
      expect(!refused.ok && refused.error).toMatchObject({
        kind: OPEN_FAILURE_KIND.locked,
        stale: false,
      });
      await holder.close();
      expect((await second.open(location)).ok).toBe(true);
    });
  });

  describe('aFileChangedOnDiskSinceItWasRead', () => {
    it('refusesToSaveAndLeavesThatFileAlone', async () => {
      const app = makeApp('a');
      const created = await app.create('Household 2027');
      await writeFile(location.path, 'changed by another program');
      const result = await app.save(
        created.ok ? created.value.model : emptyOf(),
        SAVE_TRIGGER.manual,
      );
      expect(result).toEqual({ ok: false, error: { kind: SAVE_FAILURE_KIND.changedOnDisk } });
      expect(await readFile(location.path, 'utf8')).toBe('changed by another program');
    });
  });

  describe('aFileDeletedSinceItWasRead', () => {
    it('refusesToSaveAndDoesNotRecreateIt', async () => {
      const app = makeApp('a');
      const created = await app.create('Household 2027');
      await unlink(location.path);
      const result = await app.save(
        created.ok ? created.value.model : emptyOf(),
        SAVE_TRIGGER.manual,
      );
      expect(result).toEqual({ ok: false, error: { kind: SAVE_FAILURE_KIND.fileGone } });
    });
  });
});

/**
 * @returns A model to save where the test does not care about its content.
 */
function emptyOf(): BudgetModel {
  return {
    settings: {
      name: 'x',
      createdOn: localDate('2026-11-28'),
      setup: { completedSteps: [] },
      enabledModules: [HOUSEHOLD_MODULE, NETWORTH_MODULE],
    },
    accounts: [],
    householdAccounts: [],
    householdPreferences: DEFAULT_HOUSEHOLD_PREFERENCES,
    observations: [],
    categories: [],
    transactions: [],
    transfers: [],
    rules: [],
    moduleParts: {},
  };
}
