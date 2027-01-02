// ------------------------------
// folio-fixtures.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { decodeFolio } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { describe, expect, it } from 'vitest';

import { nodeDigest } from './build-folio-file.js';
import { FIXTURES, FIXTURE_NAME, type Expectation, type FixtureName } from './folio-fixtures.js';

const NAMES = Object.values(FIXTURE_NAME);

/**
 * Open a fixture and say what came of it.
 * @param name - The fixture.
 * @returns What opening it gave.
 */
async function open(name: FixtureName): Promise<Expectation> {
  const outcome = await decodeFolio(await FIXTURES[name].build(), {
    registry: SHIPPED_REGISTRY,
    digest: nodeDigest,
  });
  if (!outcome.ok) {
    return { kind: 'fails', code: outcome.error.code };
  }
  const { model, damagedLines } = outcome.value;
  return {
    kind: 'opens',
    accounts: model.accounts.length,
    archivedAccounts: model.accounts.filter((account) =>
      account.archivePeriods.some((period) => period.unarchivedOn === null),
    ).length,
    damagedLines: damagedLines.length,
    completedSteps: model.settings.setup.completedSteps.length,
  };
}

describe('FIXTURES', () => {
  describe('everyFixture', () => {
    it('opensOrFailsAsExpected', async () => {
      const actual = await Promise.all(
        NAMES.map(async (name) => ({ name, outcome: await open(name) })),
      );
      const expected = NAMES.map((name) => ({ name, outcome: FIXTURES[name].expected }));
      expect(actual).toEqual(expected);
    });

    it('givesTheSameBytesEveryTime', async () => {
      const unstable = await Promise.all(
        NAMES.map(async (name) => {
          const first = await FIXTURES[name].build();
          const second = await FIXTURES[name].build();
          return Buffer.from(first).equals(second) ? null : name;
        }),
      );
      expect(unstable.filter((name) => name !== null)).toEqual([]);
    });
  });

  describe('fileNames', () => {
    it('areDistinctAndEndInFolio', () => {
      const files = NAMES.map((name) => FIXTURES[name].file);
      expect(new Set(files).size).toBe(files.length);
      expect(files.filter((file) => !file.endsWith('.folio'))).toEqual([]);
    });
  });
});
