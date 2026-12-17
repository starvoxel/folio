// ------------------------------
// import-limits.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The size limits on an imported CSV (decision 4 of the CSV import plan). */

/** The largest CSV accepted, in bytes: 20 MB. */
export const MAX_CSV_BYTES = 20 * 1024 * 1024;

/** The most records a CSV may hold, header and preamble included. */
export const MAX_CSV_RECORDS = 50_000;
