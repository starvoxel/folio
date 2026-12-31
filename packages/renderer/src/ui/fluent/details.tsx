// ------------------------------
// details.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * App-owned pieces for detail views: a list of labelled values, sections, some of which collapse,
 * the error and warning banners, and a warning with the content it is about.
 */

import { useId, type ReactElement, type ReactNode } from 'react';

import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ErrorCircle20Regular, Warning20Regular } from '@fluentui/react-icons';

// One label width for every detail list, wide enough for the longest label, so values start at
// the same place in every list and on every account.
const LABEL_WIDTH = '14rem';

const useStyles = makeStyles({
  list: {
    display: 'grid',
    gridTemplateColumns: `${LABEL_WIDTH} minmax(0, 1fr)`,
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
  warning: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorStatusWarningBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorStatusWarningBorder1}`,
  },
  errorIcon: {
    flexShrink: 0,
  },
  // The header's chevron and the panel start at the content's left edge, so what a section holds
  // lines up with the rest of its card.
  sectionButton: {
    paddingLeft: 0,
  },
  sectionPanel: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalM,
    margin: 0,
    paddingBottom: tokens.spacingVerticalS,
  },
  prominentTitle: {
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
  },
  // A line and a wide gap, so one part of a long view does not run into the next.
  divided: {
    display: 'flex',
    flexDirection: 'column',
    flexShrink: 0,
    rowGap: tokens.spacingVerticalS,
    marginTop: tokens.spacingVerticalM,
    paddingTop: tokens.spacingVerticalL,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  // Its header button is taller than a title and brings its own space.
  dividedCollapsible: {
    paddingTop: tokens.spacingVerticalS,
  },
  dividedTitle: {
    margin: 0,
  },
  // The warning's border goes round its content too, so the two read as one thing.
  panel: {
    flexShrink: 0,
    overflow: 'hidden',
    marginTop: tokens.spacingVerticalM,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorStatusWarningBorder1}`,
    borderRadius: tokens.borderRadiusMedium,
    // For a `VirtualTable` with the `warning` tone, which leaves its focus outline to the panel.
    ':has(> [role="group"]:focus-visible)': {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
    },
  },
  panelHeader: {
    display: 'flex',
    alignItems: 'flex-start',
    columnGap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalS}`,
    backgroundColor: tokens.colorStatusWarningBackground1,
  },
  panelText: {
    margin: 0,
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
  /** Style the title as a card title, for a section that is a card of its own. */
  readonly prominent?: boolean;
}

/**
 * A section that starts collapsed and opens from its heading button, such as the archived list.
 * @param props - The title, the test id and the content.
 * @returns The section element.
 */
export function CollapsedSection(props: CollapsedSectionProps): ReactElement {
  const styles = useStyles();
  return (
    <Accordion
      collapsible
      defaultOpenItems={props.defaultOpen === true ? [props.testId] : []}
      data-testid={props.testId}
    >
      <AccordionItem value={props.testId}>
        <AccordionHeader
          as={props.headingLevel ?? 'h2'}
          button={{
            className: mergeClasses(
              styles.sectionButton,
              props.prominent === true && styles.prominentTitle,
            ),
          }}
          data-testid={`${props.testId}-toggle`}
        >
          {props.title}
        </AccordionHeader>
        <AccordionPanel className={styles.sectionPanel}>{props.children}</AccordionPanel>
      </AccordionItem>
    </Accordion>
  );
}

/** Properties of `DividedSection`. */
export interface DividedSectionProps {
  readonly title: string;
  readonly testId: string;
  readonly children: ReactNode;
  /** Let the person close it; it starts open. Only for content nobody must act on. */
  readonly collapsible?: boolean;
}

/**
 * One titled part of a long view, set apart from what is above it by a line and space.
 * @param props - The title, the test id and the content.
 * @returns The section element.
 */
export function DividedSection(props: DividedSectionProps): ReactElement {
  const styles = useStyles();
  const { title, testId, children } = props;
  if (props.collapsible === true) {
    return (
      <div className={mergeClasses(styles.divided, styles.dividedCollapsible)}>
        <CollapsedSection title={title} testId={testId} headingLevel="h3" defaultOpen prominent>
          {children}
        </CollapsedSection>
      </div>
    );
  }
  return (
    <section className={styles.divided} aria-label={title} data-testid={testId}>
      <h3 className={mergeClasses(styles.dividedTitle, styles.prominentTitle)}>{title}</h3>
      {children}
    </section>
  );
}

/** Properties of `WarningPanel`. */
export interface WarningPanelProps {
  readonly title: string;
  readonly message: string;
  readonly testId: string;
  /** What the warning is about, such as a `VirtualTable` with the `warning` tone. */
  readonly children: ReactNode;
}

/**
 * A warning and what it is about in one frame. `WarningBanner` is for a warning that stands alone.
 * @param props - The title, the message and the content.
 * @returns The panel element.
 */
export function WarningPanel(props: WarningPanelProps): ReactElement {
  const styles = useStyles();
  const titleId = useId();
  return (
    <section className={styles.panel} aria-labelledby={titleId} data-testid={props.testId}>
      <div className={styles.panelHeader}>
        <Warning20Regular aria-hidden className={styles.errorIcon} />
        <div role="status">
          <h3 id={titleId} className={mergeClasses(styles.dividedTitle, styles.prominentTitle)}>
            {props.title}
          </h3>
          <p className={styles.panelText}>{props.message}</p>
        </div>
      </div>
      {props.children}
    </section>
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

/**
 * A banner for something the person should weigh before going on, which does not stop them. A
 * screen reader reads it after what it is already saying.
 * @param props - The message.
 * @param props.message - What to weigh.
 * @param props.testId - The banner's `data-testid`.
 * @returns The banner element.
 */
export function WarningBanner(props: {
  readonly message: string;
  readonly testId: string;
}): ReactElement {
  const styles = useStyles();
  return (
    <p
      className={mergeClasses(styles.error, styles.warning)}
      role="status"
      data-testid={props.testId}
    >
      <Warning20Regular aria-hidden className={styles.errorIcon} />
      <span>{props.message}</span>
    </p>
  );
}
