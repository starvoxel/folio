// ------------------------------
// item-table.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A small table of items entered in a form, such as the setup dialog's accounts, each removable. */

import type { ReactElement } from 'react';

import {
  Button,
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
import { Delete20Regular } from '@fluentui/react-icons';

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
  // Wide enough for the icon button and the cell's padding on each side.
  removeCell: {
    width: `calc(${tokens.spacingHorizontalXXXL} + 2 * ${tokens.spacingHorizontalS})`,
  },
});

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
  /** The remove button's accessible name, which names the item. */
  readonly removeLabel: string;
  readonly removeTestId: string;
  readonly onRemove: () => void;
}

/** Properties of `ItemTable`. */
export interface ItemTableProps {
  /** Names the table for screen readers. */
  readonly label: string;
  readonly columns: readonly ItemColumn[];
  readonly rows: readonly ItemRow[];
  /** The name of the column that holds the remove buttons. */
  readonly removeColumnTitle: string;
  readonly testId: string;
}

/**
 * A table of items with a remove button, an icon with a tooltip, at the end of each row.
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
            className={mergeClasses(table.headerCell, styles.removeCell)}
            aria-label={props.removeColumnTitle}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {props.rows.map((row) => (
          <TableRow key={row.id}>
            {props.columns.map((column) => (
              <TableCell key={column.key} className={alignOf(column)}>
                {row.cells[column.key]}
                {row.notes?.[column.key] !== undefined && (
                  <span className={styles.note}>{row.notes[column.key]}</span>
                )}
              </TableCell>
            ))}
            <TableCell className={styles.removeCell}>
              <Tooltip content={row.removeLabel} relationship="label">
                <Button
                  appearance="subtle"
                  icon={<Delete20Regular aria-hidden />}
                  onClick={row.onRemove}
                  data-testid={row.removeTestId}
                />
              </Tooltip>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
