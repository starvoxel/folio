// ------------------------------
// folio-fixtures.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  CATEGORY_COMMAND,
  COMMAND_KIND,
  DECODE_FAILURE_CODE,
  OBSERVATION_SOURCE,
  instantiateTemplate,
  localDate,
  money,
  newId,
  type Command,
  type DecodeFailure,
} from '@folio/core';

import { buildFolioFile, buildModel, sequentialIds, type ModelSpec } from './build-folio-file.js';
import {
  corruptChecksum,
  corruptJsonlLine,
  markNewerFormat,
  plainTextFile,
  truncate,
} from './damage-folio-file.js';

/** What opening a fixture must give. */
export type Expectation =
  | {
      readonly kind: 'opens';
      readonly accounts: number;
      readonly archivedAccounts: number;
      readonly damagedLines: number;
      readonly completedSteps: number;
    }
  | { readonly kind: 'fails'; readonly code: DecodeFailure['code'] };

/** One file the fixture script writes. */
export interface FixtureDefinition {
  /** The name it is written under. */
  readonly file: string;
  readonly build: () => Promise<Uint8Array>;
  readonly expected: Expectation;
}

/** The fixture names, so a map over them needs an entry for each. */
export const FIXTURE_NAME = {
  newEmpty: 'newEmpty',
  householdSmall: 'householdSmall',
  householdArchived: 'householdArchived',
  setupUnfinished: 'setupUnfinished',
  corruptChecksum: 'corruptChecksum',
  corruptTruncated: 'corruptTruncated',
  corruptJsonlLine: 'corruptJsonlLine',
  newerFormat: 'newerFormat',
  plainText: 'plainText',
} as const;

/** One of the fixture names. */
export type FixtureName = (typeof FIXTURE_NAME)[keyof typeof FIXTURE_NAME];

const SHARED_SETTINGS_FILE = 'shared/settings.json';
const SHARED_OBSERVATIONS_FILE = 'shared/observations.jsonl';

/** What the plain-text fixture says; it has no zip in it. */
const PLAIN_TEXT_BODY = 'This is a note, not a budget file.\n';

/**
 * The commands for three accounts and the Simple template, with the ids those commands use.
 * @returns The commands and the account ids, in the order the accounts are added.
 */
function threeAccounts(): {
  readonly commands: readonly Command[];
  readonly accounts: readonly ReturnType<typeof newId<'Account'>>[];
  readonly categories: ReturnType<typeof instantiateTemplate>;
} {
  const ids = sequentialIds('a');
  const accounts = [newId<'Account'>(ids), newId<'Account'>(ids), newId<'Account'>(ids)];
  const categories = instantiateTemplate('simple', sequentialIds('c'));
  const [chequing, savings, creditCard] = accounts;
  if (chequing === undefined || savings === undefined || creditCard === undefined) {
    throw new Error('Three accounts were made');
  }
  return {
    accounts,
    categories,
    commands: [
      { kind: COMMAND_KIND.addAccount, id: chequing, name: 'Everyday', type: 'chequing' },
      { kind: COMMAND_KIND.addAccount, id: savings, name: 'Rainy day', type: 'savings' },
      { kind: COMMAND_KIND.addAccount, id: creditCard, name: 'Visa', type: 'creditCard' },
      { kind: CATEGORY_COMMAND.applyTemplate, categories },
    ],
  };
}

/**
 * Build a file from a model spec.
 * @param spec - The spec.
 * @returns The file's bytes.
 */
function fileOf(spec: ModelSpec): Promise<Uint8Array> {
  return buildFolioFile(buildModel(spec));
}

/** A file whose model holds one observation, so a part has a line to damage. */
async function withOneObservation(): Promise<Uint8Array> {
  const { commands, accounts } = threeAccounts();
  const [first] = accounts;
  if (first === undefined) {
    throw new Error('Three accounts were made');
  }
  return fileOf({
    commands: [
      ...commands,
      {
        kind: COMMAND_KIND.addObservation,
        id: newId<'Observation'>(sequentialIds('b')),
        subject: first,
        date: localDate('2026-11-27'),
        value: money(125_000),
        source: OBSERVATION_SOURCE.entered,
      },
    ],
  });
}

/** A file with two accounts left archived and unarchived, for the archive rules. */
function archivedAccounts(): Promise<Uint8Array> {
  const { commands, accounts } = threeAccounts();
  const [archived, restored] = accounts;
  if (archived === undefined || restored === undefined) {
    throw new Error('Three accounts were made');
  }
  return fileOf({
    commands: [
      ...commands,
      { kind: COMMAND_KIND.archiveAccount, id: archived, on: localDate('2026-11-15') },
      { kind: COMMAND_KIND.archiveAccount, id: restored, on: localDate('2026-11-10') },
      {
        kind: COMMAND_KIND.unarchiveAccount,
        id: restored,
        on: localDate('2026-11-20'),
      },
    ],
  });
}

const OPENS_EMPTY: Expectation = {
  kind: 'opens',
  accounts: 0,
  archivedAccounts: 0,
  damagedLines: 0,
  completedSteps: 0,
};

const OPENS_WITH_THREE: Expectation = { ...OPENS_EMPTY, accounts: 3 };

/** Every fixture the script writes, by name. */
export const FIXTURES: Readonly<Record<FixtureName, FixtureDefinition>> = {
  newEmpty: { file: 'new-empty.folio', build: () => fileOf({}), expected: OPENS_EMPTY },
  householdSmall: {
    file: 'household-small.folio',
    build: () => fileOf({ commands: threeAccounts().commands }),
    expected: OPENS_WITH_THREE,
  },
  householdArchived: {
    file: 'household-archived.folio',
    build: archivedAccounts,
    expected: { ...OPENS_WITH_THREE, archivedAccounts: 1 },
  },
  setupUnfinished: {
    file: 'setup-unfinished.folio',
    build: () => fileOf({ commands: threeAccounts().commands, completedSteps: ['accounts'] }),
    expected: { ...OPENS_WITH_THREE, completedSteps: 1 },
  },
  corruptChecksum: {
    file: 'corrupt-checksum.folio',
    build: async () =>
      corruptChecksum(await fileOf({ commands: threeAccounts().commands }), SHARED_SETTINGS_FILE),
    expected: { kind: 'fails', code: DECODE_FAILURE_CODE.checksumMismatch },
  },
  corruptTruncated: {
    file: 'corrupt-truncated.folio',
    build: async () => truncate(await fileOf({ commands: threeAccounts().commands })),
    expected: { kind: 'fails', code: DECODE_FAILURE_CODE.notAZip },
  },
  corruptJsonlLine: {
    file: 'corrupt-jsonl-line.folio',
    build: async () => corruptJsonlLine(await withOneObservation(), SHARED_OBSERVATIONS_FILE),
    expected: { ...OPENS_WITH_THREE, damagedLines: 1 },
  },
  newerFormat: {
    file: 'newer-format.folio',
    build: async () => markNewerFormat(await fileOf({})),
    expected: { kind: 'fails', code: DECODE_FAILURE_CODE.newerFormat },
  },
  plainText: {
    file: 'plain-text.folio',
    build: () => Promise.resolve(plainTextFile(PLAIN_TEXT_BODY)),
    expected: { kind: 'fails', code: DECODE_FAILURE_CODE.notAZip },
  },
};
