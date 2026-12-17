// ------------------------------
// damage-folio-file.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createHash } from 'node:crypto';

import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { FORMAT_VERSION } from '@folio/core';

const MANIFEST_FILE = 'manifest.json';

/** fflate writes the zip time from local-time getters, so this date gives 1980-01-01 everywhere. */
const FIXED_MTIME = new Date(1980, 0, 1, 0, 0, 0);

/** What replaces a line of a JSONL part to make it unreadable. */
export const UNREADABLE_LINE = 'not json';

/**
 * Open a valid file, change its entries and write it again.
 * @param bytes - A valid `.folio` file.
 * @param edit - Returns the entries to write, given the ones read.
 * @returns The new zip bytes; the same edit of the same file always gives the same bytes.
 */
function rewrite(
  bytes: Uint8Array,
  edit: (entries: Readonly<Record<string, Uint8Array>>) => Readonly<Record<string, Uint8Array>>,
): Uint8Array {
  const files: Zippable = {};
  for (const [name, content] of Object.entries(edit(unzipSync(bytes)))) {
    files[name] = [content, { mtime: FIXED_MTIME }];
  }
  return zipSync(files);
}

/**
 * Read one entry of the opened file.
 * @param entries - The entries.
 * @param name - The entry's name.
 * @returns Its bytes.
 * @throws {Error} When the file has no such entry, which means the fixture is wrong.
 */
function entryOf(entries: Readonly<Record<string, Uint8Array>>, name: string): Uint8Array {
  const entry = entries[name];
  if (entry === undefined) {
    throw new Error(`The file has no entry ${name}`);
  }
  return entry;
}

/**
 * Change a part's content and leave the manifest's checksum for it as it was.
 * @param bytes - A valid file.
 * @param file - The part's file name inside the zip, such as `shared/settings.json`.
 * @returns A file whose part no longer matches its checksum.
 */
export function corruptChecksum(bytes: Uint8Array, file: string): Uint8Array {
  return rewrite(bytes, (entries) => ({
    ...entries,
    [file]: strToU8(`${strFromU8(entryOf(entries, file))} `),
  }));
}

/**
 * Keep only the first half of the bytes, as a copy cut short would be.
 * @param bytes - A valid file.
 * @returns The cut file.
 */
export function truncate(bytes: Uint8Array): Uint8Array {
  return bytes.slice(0, Math.floor(bytes.length / 2));
}

/**
 * Make one line of a JSONL part unreadable, with the manifest's checksum made to match, so only
 * that line is lost when the file opens.
 * @param bytes - A valid file whose part has at least one line.
 * @param file - The part's file name inside the zip, such as `shared/observations.jsonl`.
 * @returns A file with one unreadable line.
 * @throws {Error} When the part has no lines, which means the fixture is wrong.
 */
export function corruptJsonlLine(bytes: Uint8Array, file: string): Uint8Array {
  return rewrite(bytes, (entries) => {
    const original = entryOf(entries, file);
    const lines = strFromU8(original).split('\n');
    if (lines[0] === undefined || lines[0] === '') {
      throw new Error(`The part ${file} has no line to damage`);
    }
    const changed = strToU8([UNREADABLE_LINE, ...lines.slice(1)].join('\n'));
    const manifest = strFromU8(entryOf(entries, MANIFEST_FILE)).replace(
      createHash('sha256').update(original).digest('hex'),
      createHash('sha256').update(changed).digest('hex'),
    );
    return { ...entries, [file]: changed, [MANIFEST_FILE]: strToU8(manifest) };
  });
}

/**
 * Say the file was written by a newer format than this build reads.
 * @param bytes - A valid file.
 * @returns The same file with the next format version in its manifest.
 */
export function markNewerFormat(bytes: Uint8Array): Uint8Array {
  return rewrite(bytes, (entries) => ({
    ...entries,
    [MANIFEST_FILE]: strToU8(
      strFromU8(entryOf(entries, MANIFEST_FILE)).replace(
        `"formatVersion": ${String(FORMAT_VERSION)}`,
        `"formatVersion": ${String(FORMAT_VERSION + 1)}`,
      ),
    ),
  }));
}

/**
 * Plain text where a file should be, as a note saved under the wrong extension would be.
 * @param text - The text.
 * @returns Its bytes.
 */
export function plainTextFile(text: string): Uint8Array {
  return strToU8(text);
}
