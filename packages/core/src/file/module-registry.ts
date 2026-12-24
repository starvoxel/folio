// ------------------------------
// module-registry.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The registry of modules this app knows and the parts, references and close items each one declares
 * (AD-2).
 */

import type { ChangePart } from '../commands/change-set.js';
import { COMMAND_KIND } from '../commands/command-kind.js';
import type { BudgetModel } from '../budget/model.js';
import type { ModulePlanners } from '../budget/module-command.js';
import type { YearMonth } from '../domain/local-date.js';
import { HOUSEHOLD_PLANNERS } from '../modules/household/commands.js';
import { enableHousehold } from '../modules/household/enable-household.js';
import { HOUSEHOLD_DECLARATIONS } from '../modules/household/parts.js';
import { NETWORTH_DECLARATIONS } from '../modules/networth/parts.js';
import type {
  CloseItem,
  CloseParticipant,
  PublishedFunction,
  ReferenceableKind,
  ReferenceDeclaration,
} from '../shared/module-contract.js';
import { MAX_MODULES, MODULE_NAME_PATTERN, SHARED_MODULE } from './manifest.js';
import type { ModuleSupport } from './modules.js';
import { MODULE } from './modules.js';
import { registryOf, SHARED_PARTS, type PartDeclaration, type PartSpec } from './parts.js';
import type { MigrationStep } from './migrations.js';

/** What one module says about itself; a new module is one of these and nothing else (AD-2). */
export interface ModuleDefinition {
  readonly name: string;
  /** The newest version of the module this app reads and writes. */
  readonly version: number;
  readonly migrations: readonly MigrationStep[];
  readonly parts: readonly PartDeclaration[];
  readonly references: readonly ReferenceDeclaration[];
  readonly close?: CloseParticipant;
  readonly published: readonly PublishedFunction[];
  /** The functions that plan the module's own commands (AD-4). */
  readonly planners?: Partial<ModulePlanners>;
  /** The changes that give a model what the module needs when it is switched on. */
  readonly onEnable?: (model: BudgetModel) => readonly ChangePart[];
}

/** The modules a build registers, composed. */
export interface ModuleRegistry {
  readonly definitions: readonly ModuleDefinition[];
  /** What the codec needs of each module. */
  readonly support: Readonly<Record<string, ModuleSupport>>;
  /** Every module's command planners. */
  readonly planners: Partial<ModulePlanners>;
}

/**
 * Compose a registry, refusing a definition that could not have been written by a person.
 * @param definitions - The modules to register.
 * @returns The registry.
 * @throws {RangeError} When a name is taken or malformed, a part name or a command repeats (the shared
 * core's included), a reference names a part the module does not have, or the modules would not fit the manifest.
 */
export function createModuleRegistry(definitions: readonly ModuleDefinition[]): ModuleRegistry {
  const names = new Set<string>();
  const commandKinds = new Set<string>(Object.values(COMMAND_KIND));
  const partNames = new Set(SHARED_PARTS.map((part) => part.name));
  if (definitions.length >= MAX_MODULES) {
    throw new RangeError('Too many modules');
  }
  for (const definition of definitions) {
    const own = definition.parts.map((part) => part.name);
    const kinds = Object.keys(definition.planners ?? {});
    const fine =
      MODULE_NAME_PATTERN.test(definition.name) &&
      definition.name !== SHARED_MODULE &&
      !names.has(definition.name) &&
      Number.isSafeInteger(definition.version) &&
      definition.version >= 1 &&
      own.every((name) => !partNames.has(name)) &&
      new Set(own).size === own.length &&
      kinds.every((kind) => !commandKinds.has(kind)) &&
      definition.references.every((ref) => own.includes(ref.part));
    if (!fine) {
      throw new RangeError(`Module ${definition.name} cannot be registered`);
    }
    names.add(definition.name);
    own.forEach((name) => partNames.add(name));
    kinds.forEach((kind) => commandKinds.add(kind));
  }
  return {
    definitions,
    support: Object.fromEntries(
      definitions.map((d) => [d.name, { version: d.version, migrations: d.migrations }]),
    ),
    planners: definitions.reduce<Partial<ModulePlanners>>(
      (all, definition) => ({ ...all, ...definition.planners }),
      {},
    ),
  };
}

/**
 * @param registry - The registered modules.
 * @returns The shared parts, then each module's, in the order they are written.
 */
export function partsOf(registry: ModuleRegistry): readonly PartSpec[] {
  return [
    ...SHARED_PARTS,
    ...registry.definitions.flatMap((definition) => registryOf(definition.name, definition.parts)),
  ];
}

/** Every shipped module's planners. Its type makes leaving a module or a command out a compile error. */
const SHIPPED_PLANNERS: ModulePlanners = { ...HOUSEHOLD_PLANNERS };

const SHIPPED_MODULES = createModuleRegistry([
  {
    name: MODULE.household,
    version: 1,
    migrations: [],
    parts: HOUSEHOLD_DECLARATIONS,
    references: [],
    published: [],
    planners: HOUSEHOLD_PLANNERS,
    onEnable: enableHousehold,
  },
  {
    name: MODULE.networth,
    version: 1,
    migrations: [],
    parts: NETWORTH_DECLARATIONS,
    references: [],
    published: [],
  },
]);

/** The modules this app ships. */
export const SHIPPED_REGISTRY: ModuleRegistry = { ...SHIPPED_MODULES, planners: SHIPPED_PLANNERS };

/**
 * The only list of parts (AD-2): the shipped modules' parts in one list, which tests and the fixtures
 * walk, so a part, a module, or a real schema for a carried part lands in that module's own folder.
 */
export const PART_REGISTRY: readonly PartSpec[] = partsOf(SHIPPED_REGISTRY);

/**
 * @param registry - The registered modules.
 * @param name - A module's name.
 * @returns Its definition, or undefined when this build does not register it.
 */
export function definitionOf(registry: ModuleRegistry, name: string): ModuleDefinition | undefined {
  return registry.definitions.find((definition) => definition.name === name);
}

/**
 * @param registry - The registered modules.
 * @param enabled - The names of the modules switched on.
 * @param month - The month being closed.
 * @param model - The model.
 * @returns The checklist items of every enabled module, in registration order; a module that is
 * off adds none (design 8).
 */
export function closeItemsFor(
  registry: ModuleRegistry,
  enabled: readonly string[],
  month: YearMonth,
  model: BudgetModel,
): CloseItem[] {
  return registry.definitions
    .filter((definition) => enabled.includes(definition.name))
    .flatMap((definition) => definition.close?.items(model, month) ?? []);
}

/**
 * @param registry - The registered modules.
 * @param enabled - The names of the modules switched on.
 * @param module - The module that publishes the function.
 * @param name - The function's name.
 * @returns The function, or undefined when its module is off or does not publish it, so a
 * consumer can fall back to manual entry (design 7).
 */
export function publishedFunction(
  registry: ModuleRegistry,
  enabled: readonly string[],
  module: string,
  name: string,
): unknown {
  if (!enabled.includes(module)) {
    return undefined;
  }
  return definitionOf(registry, module)?.published.find((fn) => fn.name === name)?.read;
}

/**
 * @param registry - The registered modules.
 * @param moduleParts - The content of each registered module's parts by name.
 * @param kind - The kind of record about to be deleted.
 * @param id - Its id.
 * @returns The names of the modules that declare a reference to that kind and hold the id, in name order.
 */
export function modulesReferencing(
  registry: ModuleRegistry,
  moduleParts: Readonly<Record<string, unknown>>,
  kind: ReferenceableKind,
  id: string,
): string[] {
  return registry.definitions
    .filter((definition) =>
      definition.references.some(
        // Account is the only kind today; the check keeps the next kind from matching it.
        (ref) =>
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          ref.kind === kind &&
          Object.hasOwn(moduleParts, ref.part) &&
          ref.idsIn(moduleParts[ref.part]).includes(id),
      ),
    )
    .map((definition) => definition.name)
    .sort();
}
