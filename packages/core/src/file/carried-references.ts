// ------------------------------
// carried-references.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds the carried modules that mention an id, so deleting a record this app owns cannot orphan
 * data it cannot read.
 */

import type { CarriedModules } from './modules.js';
import { entryText } from './zip-bytes.js';

/**
 * Find the carried modules whose data mentions any of some ids. This app cannot read a carried module, so it
 * cannot tell a reference from a coincidence: any occurrence of an id counts, which errs toward
 * keeping a record another module may need (AD-2).
 * @param carriedModules - The modules this app carries unread.
 * @param ids - The ids of the records about to change or go.
 * @returns The names of the modules that mention one, in name order.
 */
export function modulesMentioning(
  carriedModules: CarriedModules,
  ids: readonly string[],
): string[] {
  const needles = ids.map((id) => id.toLowerCase());
  return Object.keys(carriedModules)
    .sort()
    .filter((name) =>
      (carriedModules[name]?.parts ?? []).some((part) => {
        const text = readableText(part.bytes);
        return needles.some((needle) => text.includes(needle));
      }),
    );
}

/**
 * @param bytes - A carried part.
 * @returns Its text in lower case with `\u00xx` escapes written out, so an id matches however the
 * other module wrote it.
 */
function readableText(bytes: Uint8Array): string {
  return entryText(bytes)
    .replace(/\\u00([0-9a-fA-F]{2})/gu, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .toLowerCase();
}
