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

/** The most data rows a CSV may hold, not counting the header and preamble. */
export const MAX_CSV_ROWS = 50_000;

/** The most records allowed before the first data row: the preamble plus the header. */
export const MAX_LEADING_RECORDS = 100;
