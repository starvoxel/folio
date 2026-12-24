// ------------------------------
// parts.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { MODULE_NAME_PATTERN, PART_NAME_PATTERN, SHARED_MODULE } from './manifest.js';
import { PART_REGISTRY } from '../startup.js';
import { SHIPPED_REGISTRY } from '../startup.js';

describe('PART_REGISTRY', () => {
  describe('everyPart', () => {
    it('belongsToExactlyOneModuleTheAppKnowsOrTheSharedCore', () => {
      const modules = new Set([SHARED_MODULE, ...Object.keys(SHIPPED_REGISTRY.support)]);
      for (const spec of PART_REGISTRY) {
        expect(modules.has(spec.module)).toBe(true);
      }
      expect(new Set(PART_REGISTRY.map((spec) => spec.name)).size).toBe(PART_REGISTRY.length);
    });

    it('livesInItsModulesFolderWithAKindExtension', () => {
      for (const spec of PART_REGISTRY) {
        expect(MODULE_NAME_PATTERN.test(spec.module)).toBe(true);
        expect(PART_NAME_PATTERN.test(spec.name)).toBe(true);
        expect(spec.fileName).toBe(`${spec.module}/${spec.name}.${spec.kind}`);
      }
      expect(new Set(PART_REGISTRY.map((spec) => spec.fileName)).size).toBe(PART_REGISTRY.length);
    });
  });

  describe('theRegistryOrder', () => {
    it('keepsEachModulesPartsTogether', () => {
      const modules = PART_REGISTRY.map((spec) => spec.module);
      const runs = modules.filter((module, index) => index === 0 || module !== modules[index - 1]);
      expect(new Set(runs).size).toBe(runs.length);
    });
  });
});
