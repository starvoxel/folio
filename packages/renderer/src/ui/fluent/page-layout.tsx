// ------------------------------
// page-layout.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The `Page` and `Card` components that give every page its titled region and its sections. */

import type { ReactElement, ReactNode, Ref } from 'react';

import { makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  page: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalXL,
  },
  title: {
    margin: 0,
    fontSize: tokens.fontSizeBase600,
    lineHeight: tokens.lineHeightBase600,
    fontWeight: tokens.fontWeightSemibold,
  },
  card: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalM,
    padding: tokens.spacingVerticalXL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    boxShadow: tokens.shadow2,
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalL,
  },
  aside: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
  },
  cardTitle: {
    margin: 0,
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
  },
  secondary: {
    margin: 0,
    color: tokens.colorNeutralForeground2,
  },
});

/** Properties of `Page`. */
export interface PageProps {
  readonly title: string;
  /** The `data-testid` of the page region. */
  readonly testId: string;
  readonly children: ReactNode;
  /** Lets the caller move focus to the title, as when the page replaces one that went. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * A page of the app: a titled region. The title is the page's only level-one heading.
 * @param props - The title, the test id and the content.
 * @returns The page element.
 */
export function Page(props: PageProps): ReactElement {
  const styles = useStyles();
  return (
    <section
      className={styles.page}
      data-testid={props.testId}
      aria-labelledby={`${props.testId}-title`}
    >
      <h1
        className={styles.title}
        id={`${props.testId}-title`}
        ref={props.headingRef}
        {...(props.headingRef === undefined ? {} : { tabIndex: -1 })}
      >
        {props.title}
      </h1>
      {props.children}
    </section>
  );
}

/** Properties of `Card`. */
export interface CardProps {
  /** Left out when the content brings its own heading, such as a collapsible section. */
  readonly title?: string;
  readonly children: ReactNode;
  /** Lets the caller move focus to the title, as after an action removed the focused control. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** A short fact shown at the right of the title, such as a status. */
  readonly aside?: { readonly text: string; readonly testId: string };
}

/**
 * A card: a titled group of content on a raised surface (the prototype's cards and tiles).
 * @param props - The card's title and content.
 * @returns The card element.
 */
export function Card(props: CardProps): ReactElement {
  const styles = useStyles();
  return (
    <section className={styles.card} aria-label={props.title}>
      {props.title !== undefined && (
        <div className={styles.cardHeader}>
          <h2
            className={styles.cardTitle}
            ref={props.headingRef}
            {...(props.headingRef === undefined ? {} : { tabIndex: -1 })}
          >
            {props.title}
          </h2>
          {props.aside !== undefined && (
            <p className={styles.aside} data-testid={props.aside.testId}>
              {props.aside.text}
            </p>
          )}
        </div>
      )}
      {props.children}
    </section>
  );
}

/**
 * A paragraph of secondary text, for notes and hints.
 * @param props - The text.
 * @param props.children - The words to show.
 * @returns The paragraph element.
 */
export function SecondaryText(props: { readonly children: ReactNode }): ReactElement {
  const styles = useStyles();
  return <p className={styles.secondary}>{props.children}</p>;
}
