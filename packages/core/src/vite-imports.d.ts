// ------------------------------
// vite-imports.d.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Vite import features core uses: `import.meta.glob`, and CSV fixtures read as text by tests. */
declare module '*.csv?raw' {
  const text: string;
  // Vite's `?raw` suffix provides the text as the default export; the name is not ours to choose.
  // eslint-disable-next-line no-restricted-exports
  export default text;
}

/** Vite's build-time file globbing, typed for the eager form core uses. */
interface ImportMeta {
  glob<T>(
    pattern: string,
    options: { readonly eager: true; readonly import: 'default'; readonly query?: string },
  ): Record<string, T>;
}
