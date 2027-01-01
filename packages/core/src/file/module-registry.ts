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

import type { AccountParticipant } from '../commands/account-participant.js';
import type { ModuleChangeHandlers } from '../commands/change-handler.js';
import { PART_KIND, type ChangePart } from '../commands/change-set.js';
import { COMMAND_KIND, COMMAND_KIND_PATTERN } from '../commands/command-kind.js';
import type { BudgetModel } from '../budget/model.js';
import type { ModulePlanners } from '../budget/module-command.js';
import type { YearMonth } from '../domain/local-date.js';
import type { ModuleFields } from '../module-host/module-types.js';
import type {
  CloseItem,
  CloseParticipant,
  PublishedFunction,
  ReferenceableKind,
  ReferenceDeclaration,
} from '../shared/module-contract.js';
import { MAX_MODULES, MODULE_NAME_PATTERN, SHARED_MODULE } from './manifest.js';
import type { ModuleSupport } from './modules.js';
import { registryOf, SHARED_PARTS, type PartDeclaration, type PartSpec } from './parts.js';
import type { MigrationStep } from './migrations.js';

/** The changes that give a model what a module needs when it is switched on. */
export type EnableChanges = (model: BudgetModel) => readonly ChangePart[];

/** Reports that a part breaks a rule at a position; it never says the value. */
export type ReportIssue = (part: string, path: string, message: string) => void;

/** Checks an opened model for what a schema cannot, reporting each broken rule. */
export type ModelCheck = (model: BudgetModel, report: ReportIssue) => void;

/** What one module registered about itself, as the module host collected it (AD-2). */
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
  readonly planners: Partial<ModulePlanners>;
  /** How its own kinds of change part are applied and audited. */
  readonly changes: Partial<ModuleChangeHandlers>;
  /** Its part in the account commands. */
  readonly accounts?: AccountParticipant;
  /** What an opened file must satisfy that a schema cannot say. */
  readonly checks: readonly ModelCheck[];
  readonly onEnable?: EnableChanges;
}

/** The modules a build registers, composed. */
export interface ModuleRegistry {
  readonly definitions: readonly ModuleDefinition[];
  /** What the codec needs of each module. */
  readonly support: Readonly<Record<string, ModuleSupport>>;
  /** Every module's command planners. */
  readonly planners: Partial<ModulePlanners>;
  /** Every module's handlers of its own kinds of change part. */
  readonly changes: Partial<ModuleChangeHandlers>;
}

/**
 * Compose a registry, refusing a definition that could not have been written by a person.
 * @param definitions - The modules to register.
 * @returns The registry.
 * @throws {RangeError} When a name is taken or malformed, a part, field, command or change
 * repeats (the shared core's included), a reference names a part the module does not have, or the modules would not fit the manifest.
 */
export function createModuleRegistry(definitions: readonly ModuleDefinition[]): ModuleRegistry {
  const names = new Set<string>();
  const commandKinds = new Set<string>(Object.values(COMMAND_KIND));
  const changeKinds = new Set<string>(Object.values(PART_KIND));
  const partNames = new Set(SHARED_PARTS.map((part) => part.name));
  const fields = new Set<string>();
  if (definitions.length >= MAX_MODULES) {
    throw new RangeError('Too many modules');
  }
  for (const definition of definitions) {
    const own = definition.parts.map((part) => part.name);
    const kinds = Object.keys(definition.planners);
    const changes = Object.keys(definition.changes);
    const ownFields = definition.parts.flatMap((part) => part.field ?? []);
    const fine =
      MODULE_NAME_PATTERN.test(definition.name) &&
      definition.name !== SHARED_MODULE &&
      !names.has(definition.name) &&
      Number.isSafeInteger(definition.version) &&
      definition.version >= 1 &&
      own.every((name) => !partNames.has(name)) &&
      new Set(own).size === own.length &&
      ownFields.every((field) => !fields.has(field)) &&
      new Set(ownFields).size === ownFields.length &&
      kinds.every((kind) => COMMAND_KIND_PATTERN.test(kind) && !commandKinds.has(kind)) &&
      changes.every((kind) => !changeKinds.has(kind)) &&
      definition.references.every((ref) => own.includes(ref.part));
    if (!fine) {
      throw new RangeError(`Module ${definition.name} cannot be registered`);
    }
    names.add(definition.name);
    own.forEach((name) => partNames.add(name));
    ownFields.forEach((field) => fields.add(field));
    kinds.forEach((kind) => commandKinds.add(kind));
    changes.forEach((kind) => changeKinds.add(kind));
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
    changes: definitions.reduce<Partial<ModuleChangeHandlers>>(
      (all, definition) => ({ ...all, ...definition.changes }),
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

/**
 * Build the model's module fields, each from the part it is read from.
 * @param registry - The registered modules.
 * @param valueOf - Gives a part's content.
 * @returns The fields.
 * @throws {RangeError} When a field is missing, which is a bug.
 */
export function moduleFields(
  registry: ModuleRegistry,
  valueOf: (spec: PartSpec) => unknown,
): ModuleFields {
  const specs = partsOf(registry).filter((spec) => spec.field !== undefined);
  const fields = Object.fromEntries(
    specs.map((spec) => [String(spec.field), valueOf(spec)] as const),
  );
  if (!holdsFields(fields, specs)) {
    throw new RangeError('A module field has no content');
  }
  return fields;
}

/**
 * @param fields - The fields by name; each value passed its part's schema or is its empty content.
 * @param specs - The parts that have a field.
 * @returns True when none is missing. `PartDeclaration` ties each part's schema to its field's type.
 */
function holdsFields(
  fields: Readonly<Record<string, unknown>>,
  specs: readonly PartSpec[],
): fields is Readonly<Record<string, unknown>> & ModuleFields {
  return specs.every((spec) => fields[String(spec.field)] !== undefined);
}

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
 * @param definitions - The modules to ask.
 * @param model - The model.
 * @param kind - The kind of record about to be deleted.
 * @param id - Its id.
 * @returns The names of the modules that declare a reference to that kind and hold the id, in name order.
 */
export function modulesReferencing(
  definitions: readonly ModuleDefinition[],
  model: BudgetModel,
  kind: ReferenceableKind,
  id: string,
): string[] {
  return definitions
    .filter((definition) =>
      definition.references.some((ref) => {
        const content = contentOf(definition, model, ref.part);
        // Account is the only kind today; the check keeps the next kind from matching it.
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        return ref.kind === kind && content !== undefined && ref.idsIn(content).includes(id);
      }),
    )
    .map((definition) => definition.name)
    .sort();
}

/**
 * @param definition - A module.
 * @param model - The model.
 * @param name - One of the module's parts.
 * @returns The part's content, from its typed field when it has one; undefined when never set.
 */
function contentOf(definition: ModuleDefinition, model: BudgetModel, name: string): unknown {
  const field = definition.parts.find((part) => part.name === name)?.field;
  if (field !== undefined) {
    return model[field];
  }
  return Object.hasOwn(model.moduleParts, name) ? model.moduleParts[name] : undefined;
}
