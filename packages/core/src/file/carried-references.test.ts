// ------------------------------
// carried-references.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';

import type { CarriedModules } from './modules.js';
import { modulesMentioning } from './carried-references.js';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001';

/**
 * @param text - A part's content.
 * @returns A carried module holding that one part.
 */
function holding(text: string): CarriedModules[string] {
  return {
    version: 2,
    parts: [{ name: 'p', file: 'x/p.json', kind: 'json', bytes: strToU8(text) }],
  };
}

describe('modulesMentioning', () => {
  describe('anIdInOneModulesData', () => {
    it('namesThatModuleOnly', () => {
      const modules: CarriedModules = {
        garden: holding(`[{"account":"${ID}"}]`),
        bees: holding('[]'),
      };
      expect(modulesMentioning(modules, [ID])).toEqual(['garden']);
    });
  });

  describe('anIdInSeveralModules', () => {
    it('namesThemInNameOrder', () => {
      const modules: CarriedModules = { zebra: holding(ID), apple: holding(`"${ID}"`) };
      expect(modulesMentioning(modules, [ID])).toEqual(['apple', 'zebra']);
    });
  });

  describe('severalIds', () => {
    it('nameAModuleThatMentionsAnyOfThem', () => {
      const other = ID.replace('1', '2');
      expect(modulesMentioning({ garden: holding(`"${ID}"`) }, [other, ID])).toEqual(['garden']);
      expect(modulesMentioning({ garden: holding(`"${ID}"`) }, [other])).toEqual([]);
    });
  });

  describe('anIdWrittenInUpperCaseOrWithEscapes', () => {
    it('stillCounts', () => {
      expect(modulesMentioning({ a: holding(ID.toUpperCase()) }, [ID])).toEqual(['a']);
      expect(
        modulesMentioning({ a: holding(ID.replace('aaaaaaaa', '\\u0061aaaaaaa')) }, [ID]),
      ).toEqual(['a']);
    });
  });

  describe('noMention', () => {
    it('givesNothing', () => {
      expect(modulesMentioning({ garden: holding('[1]') }, [ID])).toEqual([]);
      expect(modulesMentioning({}, [ID])).toEqual([]);
    });
  });
});
