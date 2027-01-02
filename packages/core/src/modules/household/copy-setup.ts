// ------------------------------
// copy-setup.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads the categories and rules of another budget file, for setup's Copy from an existing file
 * (S1.6), and gives the commands that put them in a new one.
 */

import type { Command } from '../../commands/command.js';
import { newId, type Id, type IdSource } from '../../domain/id.js';
import { decodeFolio } from '../../file/codec.js';
import type { ModuleRegistry } from '../../file/module-registry.js';
import type { Digest } from '../../file/digest.js';
import type { DecodeFailure } from '../../file/failures.js';
import { err, ok, type Result } from '../../support/result.js';
import { CATEGORY_COMMAND } from './category-commands.js';
import { INCOME_CATEGORY_ID, type Category } from './category.js';
import { profilesOf } from './import/bundled-profiles.js';
import type { ProviderProfile } from './import/provider-profile.js';
import { PREFERENCE_COMMAND, isProfileNameTaken } from './preference-commands.js';
import { compilePattern } from './rules/pattern.js';
import { RULE_COMMAND } from './rules/rule-commands.js';
import { orderRules } from './rules/rule-order.js';
import { CONDITION_KIND, TEXT_MATCH, type Rule } from './rules/rule.js';

/** What `setupFromFile` needs. */
export interface CopyOptions {
  readonly digest: Digest;
  /** The modules this build registers. */
  readonly registry: ModuleRegistry;
  /** Supplies new ids for the categories and rules, so they never clash with the old file's. */
  readonly ids: IdSource;
}

/** What is copied from another budget file. Its accounts, transactions and months never are. */
export interface CopiedSetup {
  readonly categories: readonly Category[];
  /** In the order they win ties. */
  readonly rules: readonly Rule[];
  /** The household's own bank formats, which its provider rules travel with (C1.6). */
  readonly providerProfiles: readonly ProviderProfile[];
}

/**
 * Read the categories, rules and bank formats of another budget file, and nothing else of it. The
 * file goes through the same codec as any file, so a damaged or newer one fails the same way.
 * Archived categories stay behind, and so do a rule that names an account of the other file and
 * any rule or bank format that a new budget would refuse.
 * @param bytes - The other file's bytes, read without opening or locking it.
 * @param options - The digest, the registered modules and the source of new ids.
 * @returns What to copy, with fresh ids (Income keeps its fixed one), or why the file cannot be read.
 */
export async function setupFromFile(
  bytes: Uint8Array,
  options: CopyOptions,
): Promise<Result<CopiedSetup, DecodeFailure>> {
  const decoded = await decodeFolio(bytes, {
    digest: options.digest,
    registry: options.registry,
  });
  if (!decoded.ok) {
    return err(decoded.error);
  }
  const { model } = decoded.value;
  const current = model.categories.filter((category) => !category.isArchived);
  const fresh = new Map<string, Id<'Category'>>(
    current.map(({ id }) => [
      id,
      id === INCOME_CATEGORY_ID ? INCOME_CATEGORY_ID : newId<'Category'>(options.ids),
    ]),
  );
  const preferences = model.householdPreferences;
  // A later app version can bundle a bank under the name of the household's own profile.
  const providerProfiles = preferences.providerProfiles.filter(
    (profile) => !isProfileNameTaken(preferences, profile),
  );
  const profiles = profilesOf({ providerProfiles });
  return ok({
    categories: current.flatMap((category) => {
      const id = fresh.get(category.id);
      const parentId = category.parentId === null ? null : fresh.get(category.parentId);
      return id === undefined || parentId === undefined ? [] : [{ ...category, id, parentId }];
    }),
    rules: orderRules(model.rules).flatMap((rule) => {
      const categoryId = fresh.get(rule.categoryId);
      return categoryId === undefined || !isCopyable(rule, profiles)
        ? []
        : [{ ...rule, id: newId<'Rule'>(options.ids), categoryId }];
    }),
    providerProfiles,
  });
}

/**
 * @param rule - A rule of another file.
 * @param profiles - The provider profiles the new budget will have.
 * @returns True when the new budget can hold it.
 */
function isCopyable(rule: Rule, profiles: readonly ProviderProfile[]): boolean {
  return (
    (rule.profileId === null || profiles.some(({ id }) => id === rule.profileId)) &&
    rule.conditions.every(
      (condition) =>
        condition.kind !== CONDITION_KIND.account &&
        (condition.kind !== CONDITION_KIND.description ||
          condition.match !== TEXT_MATCH.pattern ||
          compilePattern(condition.text).ok),
    )
  );
}

/**
 * Give the commands that put a copied setup into a new budget.
 * @param copied - What was copied; its categories may have been edited or taken out since.
 * @returns The commands, in the order to run them. A rule whose category was taken out is left out.
 */
export function copyCommands(copied: CopiedSetup): readonly Command[] {
  const held = new Set(copied.categories.map((category) => category.id));
  return [
    { kind: CATEGORY_COMMAND.applyTemplate, categories: copied.categories },
    ...copied.providerProfiles.map((profile): Command => ({
      kind: PREFERENCE_COMMAND.saveProviderProfile,
      profile,
    })),
    ...copied.rules
      .filter((rule) => held.has(rule.categoryId))
      .flatMap(({ id, profileId, conditions, categoryId, isDisabled }): readonly Command[] => [
        { kind: RULE_COMMAND.addRule, id, profileId, conditions, categoryId },
        ...(isDisabled ? [{ kind: RULE_COMMAND.setRuleDisabled, id, isDisabled }] : []),
      ]),
  ];
}
