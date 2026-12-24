// ------------------------------
// module-host.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Starts the modules (AD-2): each registers itself with a host, which collects what it adds into its
 * definition. The host knows no module, and there is no global state to share or reset.
 */

import type { ModulePlanners } from '../budget/module-command.js';
import type { ModuleChangeHandlers } from '../commands/change-handler.js';
import type { AccountParticipant } from '../commands/account-participant.js';
import {
  createModuleRegistry,
  type EnableChanges,
  type ModelCheck,
  type ModuleDefinition,
  type ModuleRegistry,
} from '../file/module-registry.js';
import type { MigrationStep } from '../file/migrations.js';
import type { PartDeclaration } from '../file/parts.js';
import type {
  CloseParticipant,
  PublishedFunction,
  ReferenceDeclaration,
} from '../shared/module-contract.js';

/** The places a module can add itself to. */
export interface ModuleHost {
  /** The module's parts of the file, in the order they are written. */
  readonly addParts: (parts: readonly PartDeclaration[]) => void;
  /** The upgrades from older versions of the module's own parts. */
  readonly addMigrations: (steps: readonly MigrationStep[]) => void;
  /** The functions that plan the module's own commands (AD-4). */
  readonly addPlanners: (planners: Partial<ModulePlanners>) => void;
  /** How the module's own kinds of change part are applied and audited. */
  readonly addChanges: (changes: Partial<ModuleChangeHandlers>) => void;
  /** What the module does when an account is added, edited or deleted. */
  readonly joinAccounts: (participant: AccountParticipant) => void;
  /** Where the module holds ids of shared records. */
  readonly addReferences: (references: readonly ReferenceDeclaration[]) => void;
  /** What an opened file must satisfy that a schema cannot say. */
  readonly checkModel: (check: ModelCheck) => void;
  /** The module's steps and figures when a month closes. */
  readonly joinClose: (participant: CloseParticipant) => void;
  /** A read-only function other modules may use. */
  readonly publish: (published: PublishedFunction) => void;
  /** The changes that give a model what the module needs when it is switched on. */
  readonly whenEnabled: (changes: EnableChanges) => void;
}

/** A module: its name, the newest version of its parts this app reads, and how it registers. */
export interface CoreModule {
  readonly name: string;
  readonly version: number;
  readonly register: (host: ModuleHost) => void;
}

/**
 * Start modules, in order.
 * @param modules - The modules.
 * @returns The registry the codec and the commands read.
 * @throws {RangeError} When a module cannot be registered, which is a bug in it.
 */
export function startModules(modules: readonly CoreModule[]): ModuleRegistry {
  return createModuleRegistry(modules.map(definitionFrom));
}

/**
 * Let one module register itself.
 * @param module - The module.
 * @returns Everything it added.
 * @throws {RangeError} When it registers a command or a change twice, or takes a single place twice.
 */
export function definitionFrom(module: CoreModule): ModuleDefinition {
  let definition: ModuleDefinition = {
    name: module.name,
    version: module.version,
    migrations: [],
    parts: [],
    references: [],
    published: [],
    planners: {},
    changes: {},
    checks: [],
  };
  const set = (added: Partial<ModuleDefinition>): void => {
    if (Object.keys(added).some((key) => Object.hasOwn(definition, key))) {
      throw new RangeError(`Module ${module.name} registers twice`);
    }
    definition = { ...definition, ...added };
  };
  module.register({
    addParts: (parts) => {
      definition = { ...definition, parts: [...definition.parts, ...parts] };
    },
    addMigrations: (steps) => {
      definition = { ...definition, migrations: [...definition.migrations, ...steps] };
    },
    addPlanners: (planners) => {
      definition = { ...definition, planners: merged(module, definition.planners, planners) };
    },
    addChanges: (changes) => {
      definition = { ...definition, changes: merged(module, definition.changes, changes) };
    },
    joinAccounts: (accounts) => {
      set({ accounts });
    },
    addReferences: (references) => {
      definition = { ...definition, references: [...definition.references, ...references] };
    },
    checkModel: (check) => {
      definition = { ...definition, checks: [...definition.checks, check] };
    },
    joinClose: (close) => {
      set({ close });
    },
    publish: (published) => {
      definition = { ...definition, published: [...definition.published, published] };
    },
    whenEnabled: (onEnable) => {
      set({ onEnable });
    },
  });
  return definition;
}

/**
 * @param module - The module registering.
 * @param held - What it registered so far, by key.
 * @param added - What it adds.
 * @returns Both.
 * @throws {RangeError} When a key is in both.
 */
function merged<T extends object>(module: CoreModule, held: T, added: T): T {
  if (Object.keys(added).some((key) => Object.hasOwn(held, key))) {
    throw new RangeError(`Module ${module.name} registers twice`);
  }
  return { ...held, ...added };
}
