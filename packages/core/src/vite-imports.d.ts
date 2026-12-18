// ------------------------------
// raw-text-imports.d.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A CSV fixture imported as text by a unit test, through Vite's `?raw` suffix. */
declare module '*.csv?raw' {
  const text: string;
  // Vite's `?raw` suffix provides the text as the default export; the name is not ours to choose.
  // eslint-disable-next-line no-restricted-exports
  export default text;
}
