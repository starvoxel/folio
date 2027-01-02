// ------------------------------
// use-current-page.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Works out which page shows, so a page whose module goes off gives way to Overview. */

import { useEffect, useRef, type RefObject } from 'react';

import { navigateTo } from './app-state.js';
import { useAppServices } from './app-services.js';
import { APP_PAGES, type PageDefinition } from './pages.js';
import { useAppState } from './use-app-state.js';

/** The page that shows. */
export interface CurrentPage {
  readonly page: PageDefinition;
  /** Put on Overview's heading, which takes focus when Overview replaces a page that went. */
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * Read the page to show. When the chosen one is not shown any more, Overview takes its place.
 * @param shown - The pages that show now.
 * @returns The page, and the ref for its heading.
 */
export function useCurrentPage(shown: readonly PageDefinition[]): CurrentPage {
  const { store } = useAppServices();
  const { page } = useAppState(store);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const chosen = shown.find(({ id }) => id === page);
  const isGone = chosen === undefined;
  useEffect(() => {
    if (isGone) {
      store.setState((state) => navigateTo(state, APP_PAGES.overview.id));
      headingRef.current?.focus();
    }
  }, [isGone, store]);
  return { page: chosen ?? APP_PAGES.overview, headingRef };
}
