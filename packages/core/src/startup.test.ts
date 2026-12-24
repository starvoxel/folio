// ------------------------------
// startup.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { FORMAT_VERSION, MODULE_NAME_PATTERN } from './file/manifest.js';
import { HOUSEHOLD_CHANGE } from './modules/household/changes.js';
import { HOUSEHOLD_PLANNERS } from './modules/household/commands.js';
import { HOUSEHOLD_MODULE } from './modules/household/module-name.js';
import { NETWORTH_MODULE } from './modules/networth/module-name.js';
import { SHIPPED_REGISTRY } from './startup.js';

describe('SHIPPED_REGISTRY', () => {
  describe('theModules', () => {
    it('areTheShippedOnesInOrder', () => {
      expect(SHIPPED_REGISTRY.definitions.map((definition) => definition.name)).toEqual([
        HOUSEHOLD_MODULE,
        NETWORTH_MODULE,
      ]);
    });

    it('haveNamesThatCanBePathsInsideTheZip', () => {
      for (const name of Object.keys(SHIPPED_REGISTRY.support)) {
        expect(MODULE_NAME_PATTERN.test(name)).toBe(true);
      }
    });
  });

  describe('theHouseholdModule', () => {
    it('registersEveryCommandAndChangeItDeclares', () => {
      const household = SHIPPED_REGISTRY.definitions.find(({ name }) => name === HOUSEHOLD_MODULE);
      expect(Object.keys(household?.planners ?? {})).toEqual(Object.keys(HOUSEHOLD_PLANNERS));
      expect(Object.keys(household?.changes ?? {}).toSorted()).toEqual(
        Object.values(HOUSEHOLD_CHANGE).toSorted(),
      );
    });
  });

  describe('theChainsWhileTheFormatIsADraft', () => {
    it('areEmptyAtVersion1', () => {
      expect(FORMAT_VERSION).toBe(1);
      for (const support of Object.values(SHIPPED_REGISTRY.support)) {
        expect(support).toEqual({ version: 1, migrations: [] });
      }
    });
  });
});
