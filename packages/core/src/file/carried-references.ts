// ------------------------------
// carried-references.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import type { CarriedModules } from './codec.js';
import { entryText } from './zip-bytes.js';

/**
 * Find the carried modules whose data mentions an id. This app cannot read a carried module, so it
 * cannot tell a reference from a coincidence: any occurrence of the id counts, which errs toward
 * keeping a record another module may need (AD-2).
 * @param carriedModules - The modules this app carries unread.
 * @param id - The id of the record about to be deleted.
 * @returns The names of the modules that mention it, in name order.
 */
export function modulesMentioning(carriedModules: CarriedModules, id: string): string[] {
  return Object.keys(carriedModules)
    .sort()
    .filter((name) =>
      (carriedModules[name]?.parts ?? []).some((part) => entryText(part.bytes).includes(id)),
    );
}
