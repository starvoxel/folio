// ------------------------------
// write-fixtures.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { FIXTURES, FIXTURE_NAME } from './folio-fixtures.js';

/** Where the files are written; git ignores it, so a run always uses the current format. */
export const FIXTURES_OUTPUT_DIRECTORY = resolve(
  import.meta.dirname,
  '..',
  'fixtures',
  'generated',
);

/**
 * Write every fixture to the output folder.
 * @param directory - The folder to write to; made if it is missing.
 * @returns The paths written, in fixture order.
 */
export async function writeFixtures(directory: string): Promise<readonly string[]> {
  await mkdir(directory, { recursive: true });
  const written: string[] = [];
  for (const name of Object.values(FIXTURE_NAME)) {
    const target = join(directory, FIXTURES[name].file);
    await writeFile(target, await FIXTURES[name].build());
    written.push(target);
  }
  return written;
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === import.meta.filename) {
  const paths = await writeFixtures(FIXTURES_OUTPUT_DIRECTORY);
  process.stdout.write(`Wrote ${String(paths.length)} fixtures to ${FIXTURES_OUTPUT_DIRECTORY}\n`);
}
