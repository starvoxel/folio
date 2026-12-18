// ------------------------------
// merchant-key.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** How two descriptions are judged the same merchant, for duplicates and the suspicious checks. */

import { foldHeader } from './header-matching.js';

/**
 * Normalise a description: case-folded and whitespace collapsed (plan Approach 6). Provider noise
 * removal joins this once a real sample shows what the noise is.
 * @param description - The row's description.
 * @returns The key two rows of the same merchant share.
 */
export function merchantKey(description: string): string {
  return foldHeader(description);
}
