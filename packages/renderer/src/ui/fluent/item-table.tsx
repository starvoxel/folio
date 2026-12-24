// ------------------------------
// item-table.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A small table of items entered in a form, such as the setup dialog's accounts, with row buttons. */

import type { ReactElement } from 'react';

import {
  Badge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';

import { IconButton, type IconButtonIcon } from './icon-button.js';
import { useTableStyles } from './table-styles.js';

const useStyles = makeStyles({
  end: {
    textAlign: 'end',
  },
  // A header cell lays its text out in a flex button, which `textAlign` does not move.
  endHeader: {
    justifyContent: 'flex-end',
  },
  note: {
    display: 'block',
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
  // Wide enough for two icon buttons and the cell's padding on each side.
  actionsCell: {
    width: `calc(2 * ${tokens.spacingHorizontalXXXL} + 2 * ${tokens.spacingHorizontalS})`,
    whiteSpace: 'nowrap',
  },
  // The row being worked on: a selected background, and a badge so colour is not the only cue.
  current: {
    backgroundColor: tokens.colorNeutralBackground1Selected,
    ':hover': {
      backgroundColor: tokens.colorNeutralBackground1Selected,
    },
  },
  marker: {
    display: 'flex',
    width: 'fit-content',
    marginTop: tokens.spacingVerticalXXS,
  },
});

/** One icon button at the end of an `ItemTable` row. */
export interface ItemAction {
  readonly icon: IconButtonIcon;
  /** The button's accessible name and tooltip, which names the item. */
  readonly label: string;
  readonly testId: string;
  readonly onClick: () => void;
  readonly pressed?: boolean;
}

/** One column of an `ItemTable`. */
export interface ItemColumn {
  readonly key: string;
  readonly title: string;
  /** `end` lines up numbers such as amounts on the right. */
  readonly align?: 'start' | 'end';
}

/** One row of an `ItemTable`. */
export interface ItemRow {
  readonly id: string;
  /** The text of each column, by column key. */
  readonly cells: Readonly<Record<string, string>>;
  /** A smaller second line under a cell's text, by column key, such as the bank under a name. */
  readonly notes?: Readonly<Record<string, string>>;
  /** The buttons at the end of the row, such as edit and remove. */
  readonly actions: readonly ItemAction[];
  /** A short badge after the first cell that marks the row being worked on, such as "Editing". */
  readonly marker?: string;
}

/** Properties of `ItemTable`. */
export interface ItemTableProps {
  /** Names the table for screen readers. */
  readonly label: string;
  readonly columns: readonly ItemColumn[];
  readonly rows: readonly ItemRow[];
  /** The name of the column that holds the row buttons. */
  readonly actionsColumnTitle: string;
  readonly testId: string;
}

/**
 * A table of items with icon buttons, each with a tooltip, at the end of each row.
 * @param props - The label, the columns and the rows.
 * @returns The table element.
 */
export function ItemTable(props: ItemTableProps): ReactElement {
  const styles = useStyles();
  const table = useTableStyles();
  const alignOf = (column: ItemColumn): string | undefined =>
    column.align === 'end' ? styles.end : undefined;
  return (
    <Table size="small" aria-label={props.label} data-testid={props.testId}>
      <TableHeader className={table.header}>
        <TableRow>
          {props.columns.map((column) => (
            <TableHeaderCell
              key={column.key}
              className={table.headerCell}
              button={{ className: column.align === 'end' ? styles.endHeader : undefined }}
            >
              {column.title}
            </TableHeaderCell>
          ))}
          <TableHeaderCell
            className={mergeClasses(table.headerCell, styles.actionsCell)}
            aria-label={props.actionsColumnTitle}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {props.rows.map((row) => (
          <TableRow
            key={row.id}
            className={row.marker === undefined ? undefined : styles.current}
            aria-current={row.marker === undefined ? undefined : true}
          >
            {props.columns.map((column, index) => (
              <TableCell key={column.key} className={alignOf(column)}>
                {row.cells[column.key]}
                {row.notes?.[column.key] !== undefined && (
                  <span className={styles.note}>{row.notes[column.key]}</span>
                )}
                {index === 0 && row.marker !== undefined && (
                  <Badge appearance="tint" size="small" className={styles.marker}>
                    {row.marker}
                  </Badge>
                )}
              </TableCell>
            ))}
            <TableCell className={styles.actionsCell}>
              {row.actions.map((action) => (
                <IconButton
                  key={action.testId}
                  icon={action.icon}
                  label={action.label}
                  onClick={action.onClick}
                  testId={action.testId}
                  {...(action.pressed === undefined ? {} : { pressed: action.pressed })}
                />
              ))}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
