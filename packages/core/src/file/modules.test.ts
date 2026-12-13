// ------------------------------
// modules.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------
import { describe, expect, it } from 'vitest';

import { FORMAT_VERSION, MODULE_NAME_PATTERN, SHARED_MODULE } from './manifest.js';
import { KNOWN_MODULES, MODULE } from './modules.js';
import { PART_REGISTRY } from './module-registry.js';

describe('KNOWN_MODULES', () => {
  describe('everyModuleTheRegistryUses', () => {
    it('isKnownWithAVersionAndAChain', () => {
      const used = new Set(
        PART_REGISTRY.map((spec) => spec.module).filter((name) => name !== SHARED_MODULE),
      );
      expect([...used].sort()).toEqual(Object.keys(KNOWN_MODULES).sort());
      for (const support of Object.values(KNOWN_MODULES)) {
        expect(support.version).toBeGreaterThanOrEqual(1);
      }
    });
  });

  describe('theModuleNames', () => {
    it('matchTheNamePatternSoTheyCanBePathsInsideTheZip', () => {
      for (const name of Object.values(MODULE)) {
        expect(MODULE_NAME_PATTERN.test(name)).toBe(true);
      }
    });
  });

  describe('theChainsWhileTheFormatIsADraft', () => {
    it('areEmptyAtVersion1', () => {
      expect(FORMAT_VERSION).toBe(1);
      for (const support of Object.values(KNOWN_MODULES)) {
        expect(support.migrations).toEqual([]);
      }
    });
  });
});
