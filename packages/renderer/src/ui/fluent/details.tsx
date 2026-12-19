// ------------------------------
// details.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * App-owned pieces for detail views: a list of labelled values, a section that starts collapsed,
 * and an error banner that is announced.
 */

import type { ReactElement, ReactNode } from 'react';

import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ErrorCircle20Regular } from '@fluentui/react-icons';

const useStyles = makeStyles({
  list: {
    display: 'grid',
    gridTemplateColumns: 'max-content 1fr',
    columnGap: tokens.spacingHorizontalXXL,
    rowGap: tokens.spacingVerticalS,
    margin: 0,
  },
  pair: {
    display: 'contents',
  },
  term: {
    color: tokens.colorNeutralForeground2,
  },
  value: {
    margin: 0,
  },
  error: {
    display: 'flex',
    alignItems: 'flex-start',
    columnGap: tokens.spacingHorizontalS,
    margin: 0,
    padding: tokens.spacingVerticalS,
    color: tokens.colorStatusDangerForeground1,
    backgroundColor: tokens.colorStatusDangerBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorStatusDangerBorder1}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  errorIcon: {
    flexShrink: 0,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalS,
    rowGap: tokens.spacingVerticalS,
  },
});

/** One line of a `DetailList`. */
export interface DetailItem {
  readonly label: string;
  readonly value: string;
  readonly testId: string;
}

/**
 * A list of labelled values, such as an account's type and balance.
 * @param props - The lines.
 * @param props.items - The label and value of each line.
 * @returns The description list element.
 */
export function DetailList(props: { readonly items: readonly DetailItem[] }): ReactElement {
  const styles = useStyles();
  return (
    <dl className={styles.list}>
      {props.items.map((item) => (
        <div key={item.testId} className={styles.pair}>
          <dt className={styles.term}>{item.label}</dt>
          <dd className={styles.value} data-testid={item.testId}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A row of buttons, wrapping when the space is narrow.
 * @param props - The buttons.
 * @param props.children - The buttons to lay out.
 * @returns The row element.
 */
export function ButtonRow(props: { readonly children: ReactNode }): ReactElement {
  const styles = useStyles();
  return <div className={styles.actions}>{props.children}</div>;
}

/** Properties of `CollapsedSection`. */
export interface CollapsedSectionProps {
  /** The heading, which is also the button that opens the section; its test id adds `-toggle`. */
  readonly title: string;
  readonly testId: string;
  readonly children: ReactNode;
  /** Start open, as when coming back to a row inside it. */
  readonly defaultOpen?: boolean;
  /** `h3` inside a card, whose own title is `h2`; `h2` when omitted. */
  readonly headingLevel?: 'h2' | 'h3';
}

/**
 * A section that starts collapsed and opens from its heading button, such as the archived list.
 * @param props - The title, the test id and the content.
 * @returns The section element.
 */
export function CollapsedSection(props: CollapsedSectionProps): ReactElement {
  return (
    <Accordion
      collapsible
      defaultOpenItems={props.defaultOpen === true ? [props.testId] : []}
      data-testid={props.testId}
    >
      <AccordionItem value={props.testId}>
        <AccordionHeader as={props.headingLevel ?? 'h2'} data-testid={`${props.testId}-toggle`}>
          {props.title}
        </AccordionHeader>
        <AccordionPanel>{props.children}</AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}

/**
 * An error banner, announced to screen readers when it appears. It is plain markup rather than
 * Fluent's `MessageBar`, which needs a `ResizeObserver` for a single line of text.
 * @param props - The message.
 * @param props.message - What went wrong.
 * @param props.testId - The banner's `data-testid`.
 * @returns The banner element.
 */
export function ErrorBanner(props: {
  readonly message: string;
  readonly testId: string;
}): ReactElement {
  const styles = useStyles();
  return (
    <p className={styles.error} role="alert" data-testid={props.testId}>
      <ErrorCircle20Regular aria-hidden className={styles.errorIcon} />
      <span>{props.message}</span>
    </p>
  );
}
