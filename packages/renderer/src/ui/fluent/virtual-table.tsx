// ------------------------------
// virtual-table.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A table that draws only the rows in view, for lists of thousands of rows such as the import
 * preview (AD-15). Rows may differ in height.
 */

import { useRef, type ReactElement, type ReactNode } from 'react';

import {
  Badge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Info12Regular } from '@fluentui/react-icons';
import { useVirtualizer } from '@tanstack/react-virtual';

import { useTableStyles } from './table-styles.js';

// A one-line row, in CSS pixels: only a first guess, since each row drawn is measured.
const ESTIMATED_ROW_HEIGHT = 34;
const ROWS_DRAWN_OUTSIDE_VIEW = 8;

const useStyles = makeStyles({
  // About ten rows, so what is under the table stays within reach.
  frame: {
    maxHeight: '22rem',
    flexShrink: 0,
    overflowY: 'auto',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    ':focus-visible': {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
    },
  },
  header: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
  },
  // Inside a `WarningPanel`, whose border the table fills.
  warningFrame: {
    border: 'none',
    borderRadius: 0,
    // The panel shows the focus: it clips an outline here, and the header would cover an inset one.
    ':focus-visible': {
      outline: 'none',
    },
  },
  warningHeader: {
    backgroundColor: tokens.colorStatusWarningBackground2,
  },
  warningHeaderCell: {
    color: tokens.colorNeutralForeground1,
    borderBottomColor: tokens.colorStatusWarningBorder1,
  },
  cell: {
    paddingTop: tokens.spacingVerticalXS,
    paddingBottom: tokens.spacingVerticalXS,
    overflowWrap: 'anywhere',
  },
  // An amount broken over two lines reads as another amount.
  end: {
    textAlign: 'end',
    whiteSpace: 'nowrap',
  },
  // A header cell lays its text out in a flex button, which `textAlign` does not move.
  endHeader: {
    justifyContent: 'flex-end',
  },
  muted: {
    color: tokens.colorNeutralForeground3,
  },
  spacer: {
    padding: 0,
    border: 'none',
  },
  marks: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalXS}`,
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalXS,
  },
  badge: {
    whiteSpace: 'nowrap',
  },
  hint: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusMedium,
    ':focus-visible': {
      outline: `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
    },
  },
  detail: {
    display: 'block',
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
});

/** One column of a `VirtualTable`. */
export interface VirtualColumn {
  readonly key: string;
  readonly title: string;
  /** `end` lines up numbers such as amounts on the right. */
  readonly align?: 'start' | 'end';
  /** The share of the width the column takes, relative to the others; 1 when omitted. */
  readonly share?: number;
}

/** One row of a `VirtualTable`. */
export interface VirtualRow {
  readonly id: string;
  readonly testId?: string;
  /** What each cell shows, by column key. */
  readonly cells: Readonly<Record<string, ReactNode>>;
  /** Draw the row in grey, for one the action will leave out; its text must say so too. */
  readonly muted?: boolean;
}

/** Properties of `VirtualTable`. */
export interface VirtualTableProps {
  /** Names the table for screen readers. */
  readonly label: string;
  readonly columns: readonly VirtualColumn[];
  readonly rowCount: number;
  /** Builds a row when it comes into view, so thousands are never built at once. */
  readonly rowAt: (index: number) => VirtualRow;
  readonly testId: string;
  /** `warning` for the table of a `WarningPanel`; `plain` when omitted. */
  readonly tone?: Exclude<MarkTone, 'danger'>;
}

/**
 * A table that draws only the rows in view. It takes focus itself, so the arrow and page keys
 * scroll it, and tells screen readers how many rows there are.
 * @param props - The label, the columns and how to build a row.
 * @returns The scrolling table element.
 */
export function VirtualTable(props: VirtualTableProps): ReactElement {
  const styles = useStyles();
  const table = useTableStyles();
  const isWarning = props.tone === 'warning';
  const frame = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: props.rowCount,
    getScrollElement: () => frame.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: ROWS_DRAWN_OUTSIDE_VIEW,
  });
  const drawn = virtualizer.getVirtualItems();
  const above = drawn[0]?.start ?? 0;
  const below = virtualizer.getTotalSize() - (drawn.at(-1)?.end ?? 0);
  const shares = props.columns.reduce((sum, column) => sum + (column.share ?? 1), 0);
  const spacer = (height: number): ReactElement | null =>
    height <= 0 ? null : (
      <tr aria-hidden>
        <td className={styles.spacer} colSpan={props.columns.length} style={{ height }} />
      </tr>
    );
  return (
    <div
      ref={frame}
      className={mergeClasses(styles.frame, isWarning && styles.warningFrame)}
      tabIndex={0}
      role="group"
      aria-label={props.label}
      data-testid={props.testId}
    >
      <Table size="small" aria-label={props.label} aria-rowcount={props.rowCount + 1}>
        <TableHeader
          className={mergeClasses(table.header, styles.header, isWarning && styles.warningHeader)}
        >
          <TableRow aria-rowindex={1}>
            {props.columns.map((column) => (
              <TableHeaderCell
                key={column.key}
                className={mergeClasses(table.headerCell, isWarning && styles.warningHeaderCell)}
                style={{ width: `${String(((column.share ?? 1) / shares) * 100)}%` }}
                button={{ className: column.align === 'end' ? styles.endHeader : undefined }}
              >
                {column.title}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {spacer(above)}
          {drawn.map((item) => {
            const row = props.rowAt(item.index);
            return (
              <TableRow
                key={row.id}
                ref={virtualizer.measureElement}
                data-index={item.index}
                data-testid={row.testId}
                aria-rowindex={item.index + 2}
                className={row.muted === true ? styles.muted : undefined}
              >
                {props.columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={mergeClasses(styles.cell, column.align === 'end' && styles.end)}
                  >
                    {row.cells[column.key]}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
          {spacer(below)}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * A cell's text with smaller text under it, such as an account and what moved in it.
 * @param props - The texts.
 * @param props.text - The main text.
 * @param props.detail - The smaller text.
 * @returns The cell's content.
 */
export function CellText(props: { readonly text: string; readonly detail: string }): ReactElement {
  const styles = useStyles();
  return (
    <>
      {props.text}
      <span className={styles.detail}>{props.detail}</span>
    </>
  );
}

/**
 * A cell's text with more about it on hover and on keyboard focus, such as a category and the rule
 * that chose it. Like a mark with a tooltip, it has an info icon and takes focus.
 * @param props - The texts.
 * @param props.text - The main text.
 * @param props.tooltip - More about it.
 * @returns The cell's content.
 */
export function CellHint(props: { readonly text: string; readonly tooltip: string }): ReactElement {
  return (
    <Tooltip content={props.tooltip} relationship="description" withArrow>
      <span className={useStyles().hint} role="note" tabIndex={0}>
        {props.text}
        <Info12Regular aria-hidden />
      </span>
    </Tooltip>
  );
}

/**
 * The buttons of one row, side by side while they fit.
 * @param props - The buttons.
 * @param props.children - The buttons.
 * @returns The cell's content.
 */
export function CellActions(props: { readonly children: ReactNode }): ReactElement {
  return <div className={useStyles().actions}>{props.children}</div>;
}

/** How much attention a mark asks for; its label carries the meaning. */
export type MarkTone = 'plain' | 'warning' | 'danger';

const BADGE_COLOR = { plain: 'informative', warning: 'warning', danger: 'danger' } as const;

/** One mark of a row, such as "Duplicate". */
export interface RowMark {
  readonly label: string;
  readonly tone: MarkTone;
  /** A smaller line under the badge that says why. */
  readonly detail?: string;
  /** More about it, shown on hover and on keyboard focus so the row stays short. */
  readonly tooltip?: string;
}

/**
 * The badge of one mark. One with a tooltip has an info icon and takes focus, so the keyboard and a
 * screen reader reach the text too.
 * @param props - The mark.
 * @param props.mark - The mark.
 * @returns The badge element.
 */
function MarkBadge(props: { readonly mark: RowMark }): ReactElement {
  const { label, tone, tooltip } = props.mark;
  const styles = useStyles();
  const look = { className: styles.badge, appearance: 'tint', color: BADGE_COLOR[tone] } as const;
  return tooltip === undefined ? (
    <Badge {...look}>{label}</Badge>
  ) : (
    <Tooltip content={tooltip} relationship="description" withArrow>
      <Badge
        {...look}
        role="note"
        tabIndex={0}
        icon={<Info12Regular aria-hidden />}
        iconPosition="after"
      >
        {label}
      </Badge>
    </Tooltip>
  );
}

/**
 * The marks of one row, each a badge with its reason, so colour is never the only cue.
 * @param props - The marks.
 * @param props.marks - The marks, most important first.
 * @returns The marks element.
 */
export function RowMarks(props: { readonly marks: readonly RowMark[] }): ReactElement {
  const styles = useStyles();
  return (
    <div className={styles.marks}>
      {props.marks.map((mark) => (
        <div key={`${mark.label} ${mark.detail ?? ''}`}>
          <MarkBadge mark={mark} />
          {mark.detail !== undefined && <span className={styles.detail}>{mark.detail}</span>}
        </div>
      ))}
    </div>
  );
}
