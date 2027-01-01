// ------------------------------
// placeholder-page.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Fills a page slot that has no screen yet, showing its title, so navigation works before the
 * features exist.
 */

import type { ReactElement, Ref } from 'react';

import { testIds } from '../app/test-ids.js';
import type { PageDefinition } from '../app/pages.js';
import { Card, Page, SecondaryText } from '../ui/fluent/index.js';

/**
 * A page that has no feature yet. Each real page replaces its placeholder when its plan lands.
 * @param props - Which page this stands in for.
 * @param props.page - The page definition.
 * @param props.headingRef - Lets the caller move focus to the title.
 * @returns The page element.
 */
export function PlaceholderPage(props: {
  readonly page: PageDefinition;
  readonly headingRef?: Ref<HTMLHeadingElement>;
}): ReactElement {
  return (
    <Page
      title={props.page.title}
      testId={testIds.page(props.page.id)}
      {...(props.headingRef && { headingRef: props.headingRef })}
    >
      <Card title="Not built yet">
        <SecondaryText>This page arrives with its feature.</SecondaryText>
      </Card>
    </Page>
  );
}
