// ------------------------------
// build-folio-file.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createHash } from 'node:crypto';

import {
  applyCommand,
  createBudget,
  encodeFolio,
  fixedClock,
  localDate,
  type BudgetModel,
  type Command,
  type CommandContext,
  type Digest,
  type IdSource,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';

/** The date a fixture file is created on, so the same inputs always give the same bytes. */
export const FIXTURE_CREATED_ON = localDate('2026-11-27');

/** The name a fixture budget has unless a spec gives one. */
export const FIXTURE_BUDGET_NAME = 'Household 2027';

const NO_LOCKED_MONTHS: CommandContext['lockedMonths'] = [];

const COMMAND_CONTEXT: CommandContext = {
  lockedMonths: NO_LOCKED_MONTHS,
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};

/** What a fixture's model is built from. */
export interface ModelSpec {
  readonly name?: string;
  /** The modules to switch on; both shipped ones unless given. */
  readonly enabledModules?: readonly string[];
  /** Applied in order through the real command path, so a fixture cannot hold an impossible model. */
  readonly commands?: readonly Command[];
  /** The setup steps to record as done, for a file left part-way through setup. */
  readonly completedSteps?: BudgetModel['settings']['setup']['completedSteps'];
}

/**
 * Make an id source that gives the same ids in the same order on every run.
 * @param seed - A single hexadecimal digit, so two sources in one file give different ids.
 * @returns The source; each call returns the next UUID-shaped id.
 */
export function sequentialIds(seed: string): IdSource {
  let next = 0;
  return () => {
    next += 1;
    return `${seed.repeat(8)}-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

/**
 * Build a model by running commands over a new budget.
 * @param spec - The name, modules, commands and setup progress.
 * @returns The model.
 * @throws {Error} When a command is refused, which means the fixture is wrong.
 */
export function buildModel(spec: ModelSpec = {}): BudgetModel {
  let model = createBudget(
    spec.name ?? FIXTURE_BUDGET_NAME,
    fixedClock(FIXTURE_CREATED_ON),
    SHIPPED_REGISTRY,
    spec.enabledModules,
  );
  for (const command of spec.commands ?? []) {
    const outcome = applyCommand(model, command, COMMAND_CONTEXT);
    if (!outcome.ok) {
      throw new Error(`A fixture command was refused: ${command.kind} (${outcome.error.code})`);
    }
    model = outcome.value.model;
  }
  if (spec.completedSteps === undefined) {
    return model;
  }
  return {
    ...model,
    settings: { ...model.settings, setup: { completedSteps: spec.completedSteps } },
  };
}

/** The digest the real host uses, from Node's own SHA-256. */
export const nodeDigest: Digest = (data) =>
  Promise.resolve(createHash('sha256').update(data).digest('hex'));

/**
 * Write a model as the bytes of a `.folio` file, over the real codec so a fixture cannot drift
 * from the format.
 * @param model - The model.
 * @returns The file's bytes; the same model always gives the same bytes.
 */
export function buildFolioFile(model: BudgetModel): Promise<Uint8Array> {
  return encodeFolio(model, { registry: SHIPPED_REGISTRY, digest: nodeDigest });
}
