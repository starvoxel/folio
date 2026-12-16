// ------------------------------
// build-folio-file.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { COMMAND_KIND, id, localDate } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { buildFolioFile, buildModel, sequentialIds } from '../support/build-folio-file.js';

describe('sequentialIds', () => {
  describe('defaultState', () => {
    it('givesTheSameIdsInTheSameOrderEachTime', () => {
      const first = sequentialIds('a');
      const second = sequentialIds('a');
      expect([first(), first()]).toEqual([second(), second()]);
    });

    it('givesADifferentIdEachCall', () => {
      const ids = sequentialIds('a');
      expect(ids()).not.toBe(ids());
    });
  });

  describe('differentSeeds', () => {
    it('giveDifferentIds', () => {
      expect(sequentialIds('a')()).not.toBe(sequentialIds('b')());
    });
  });
});

describe('buildModel', () => {
  describe('noSpec', () => {
    it('returnsABudgetWithNoAccounts', () => {
      expect(buildModel().accounts).toEqual([]);
    });
  });

  describe('commands', () => {
    it('appliesThemThroughTheRealCommandPath', () => {
      const model = buildModel({
        commands: [
          {
            kind: COMMAND_KIND.addAccount,
            id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
            name: 'Everyday',
            type: 'chequing',
          },
        ],
      });
      expect(model.accounts.map((account) => account.name)).toEqual(['Everyday']);
    });

    it('throwsWhenACommandIsRefused', () => {
      const missing = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000009');
      expect(() =>
        buildModel({
          commands: [
            { kind: COMMAND_KIND.archiveAccount, id: missing, on: localDate('2026-11-15') },
          ],
        }),
      ).toThrow(/refused/u);
    });
  });

  describe('completedSteps', () => {
    it('recordsThemInTheSetupState', () => {
      expect(buildModel({ completedSteps: ['accounts'] }).settings.setup.completedSteps).toEqual([
        'accounts',
      ]);
    });
  });
});

describe('buildFolioFile', () => {
  describe('theSameModel', () => {
    it('givesTheSameBytes', async () => {
      expect(await buildFolioFile(buildModel())).toEqual(await buildFolioFile(buildModel()));
    });
  });
});
