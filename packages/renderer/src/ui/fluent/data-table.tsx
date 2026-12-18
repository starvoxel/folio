// ------------------------------
// data-table.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A small table whose rows each open something: the first cell is a real button (S1.16). It has
 * no virtualization, so it is for lists of tens of rows, such as accounts.
 */

import type { ReactElement } from 'react';

import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  makeStyles,
} from '@fluentui/react-components';

const useStyles = makeStyles({
  open: {
    justifyContent: 'flex-start',
    minWidth: 0,
    paddingLeft: 0,
    paddingRight: 0,
  },
});

/** One column of a `DataTable`; the first column holds each row's button. */
export interface DataColumn {
  readonly key: string;
  readonly title: string;
}

/** One row of a `DataTable`. */
export interface DataRow {
  readonly id: string;
  /** The text of each column, by column key; the first column's text is the button's. */
  readonly cells: Readonly<Record<string, string>>;
  /** The button's accessible name, which says what it opens. */
  readonly openLabel: string;
  readonly openTestId: string;
  readonly onOpen: () => void;
  /** Put focus on the row's button when it appears, as when coming back from what it opened. */
  readonly focused?: boolean;
}

/** Properties of `DataTable`. */
export interface DataTableProps {
  /** Names the table for screen readers. */
  readonly label: string;
  readonly columns: readonly DataColumn[];
  readonly rows: readonly DataRow[];
  readonly testId: string;
}

/**
 * A table of rows, each opened by the button in its first cell.
 * @param props - The label, the columns and the rows.
 * @returns The table element.
 */
export function DataTable(props: DataTableProps): ReactElement {
  const styles = useStyles();
  const [first, ...rest] = props.columns;
  return (
    <Table aria-label={props.label} data-testid={props.testId}>
      <TableHeader>
        <TableRow>
          {props.columns.map((column) => (
            <TableHeaderCell key={column.key}>{column.title}</TableHeaderCell>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {props.rows.map((row) => (
          <TableRow key={row.id}>
            {first !== undefined && (
              <TableCell>
                <Button
                  appearance="transparent"
                  className={styles.open}
                  aria-label={row.openLabel}
                  autoFocus={row.focused ?? false}
                  onClick={row.onOpen}
                  data-testid={row.openTestId}
                >
                  {row.cells[first.key]}
                </Button>
              </TableCell>
            )}
            {rest.map((column) => (
              <TableCell key={column.key}>{row.cells[column.key]}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
