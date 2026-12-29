// ------------------------------
// glob-outside-vite.ts
//
// Author: Starvoxel AI Agent - 2026-12-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Gives code that loads core without Vite the one form of `import.meta.glob` core uses: every JSON
 * file of a folder. Load it before core, with `--import` or from a test runner's config.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GLOB_CALL = 'import.meta.glob';
const FOLDER_OF_JSON = /^(\.\/[\w/-]+)\/\*\.json$/u;

/**
 * Read a folder's JSON files, as Vite's eager glob does.
 * @param moduleUrl - The module that asks.
 * @param pattern - The folder, relative to the module, as `./folder/*.json`.
 * @returns Each file's content by its path relative to the module, in name order.
 * @throws {Error} When the pattern has another form.
 */
export function globJson(moduleUrl: string, pattern: string): Readonly<Record<string, unknown>> {
  const folder = FOLDER_OF_JSON.exec(pattern)?.[1];
  if (folder === undefined) {
    throw new Error(`Only './folder/*.json' is supported outside Vite, not '${pattern}'`);
  }
  const directory = join(dirname(fileURLToPath(moduleUrl)), folder);
  const names = readdirSync(directory).filter((name) => name.endsWith('.json'));
  return Object.fromEntries(
    names
      .sort()
      .map((name): [string, unknown] => [
        `${folder}/${name}`,
        JSON.parse(readFileSync(join(directory, name), 'utf8')),
      ]),
  );
}

// `import.meta` belongs to each module, so the function is set at the top of those that call it.
registerHooks({
  load: (url, context, nextLoad) => {
    const loaded = nextLoad(url, context);
    const raw = loaded.source ?? '';
    const source = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    if (url === import.meta.url || !source.includes(GLOB_CALL)) {
      return loaded;
    }
    const setUp =
      `import { globJson as folioGlob } from ${JSON.stringify(import.meta.url)};` +
      `${GLOB_CALL} = (pattern) => folioGlob(import.meta.url, pattern);`;
    return { ...loaded, source: setUp + source };
  },
});
