// ------------------------------
// read-chosen-file.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads the file the person chose for import: the host reads the bytes, core reads the rows. The
 * file is only read, never locked or changed.
 */

import {
  err,
  ok,
  readImportFile,
  type Digest,
  type ProviderProfile,
  type Result,
} from '@folio/core';
import { HOST_ERROR_CODE, hostErrorCode, type FileRef, type HostApi } from '@folio/host-api';

import { FILE_PROBLEM_KIND, type ChosenFile, type FileProblem } from './import-flow.js';

/**
 * Read a chosen CSV.
 * @param host - Reads the bytes.
 * @param digest - Hashes them, for each row's source fingerprint (AD-8).
 * @param file - The chosen file.
 * @param profiles - The provider profiles it is matched with.
 * @returns The file with its rows, or why it cannot be imported.
 */
export async function readChosenFile(
  host: Pick<HostApi, 'readFile'>,
  digest: Digest,
  file: FileRef,
  profiles: readonly ProviderProfile[],
): Promise<Result<ChosenFile, FileProblem>> {
  let bytes: Uint8Array;
  try {
    bytes = (await host.readFile(file)).bytes;
  } catch (error) {
    return err({
      kind:
        hostErrorCode(error) === HOST_ERROR_CODE.notFound
          ? FILE_PROBLEM_KIND.notFound
          : FILE_PROBLEM_KIND.unreadable,
    });
  }
  const contents = readImportFile(bytes, profiles);
  return contents.ok
    ? ok({ name: file.name, hash: await digest(bytes), contents: contents.value })
    : err({ kind: FILE_PROBLEM_KIND.invalid, failure: contents.error });
}
