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
  tokens,
} from '@fluentui/react-components';
import { ChevronRight20Regular } from '@fluentui/react-icons';

const useStyles = makeStyles({
  header: {
    backgroundColor: tokens.colorNeutralBackground3,
  },
  headerCell: {
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground2,
    borderBottom: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
  },
  row: {
    cursor: 'pointer',
    ':hover': {
      backgroundColor: tokens.colorSubtleBackgroundHover,
    },
  },
  open: {
    justifyContent: 'flex-start',
    minWidth: 0,
    paddingLeft: 0,
    paddingRight: 0,
    fontWeight: tokens.fontWeightRegular,
    color: tokens.colorNeutralForeground1,
  },
  chevronCell: {
    width: tokens.spacingHorizontalXXXL,
    color: tokens.colorNeutralForeground3,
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
 * A table of rows, each opened by the button in its first cell. A click anywhere on the row opens
 * it too, and a chevron says so; the keyboard reaches the row through its button.
 * @param props - The label, the columns and the rows.
 * @returns The table element.
 */
export function DataTable(props: DataTableProps): ReactElement {
  const styles = useStyles();
  const [first, ...rest] = props.columns;
  return (
    <Table aria-label={props.label} data-testid={props.testId}>
      <TableHeader className={styles.header}>
        <TableRow>
          {props.columns.map((column) => (
            <TableHeaderCell key={column.key} className={styles.headerCell}>
              {column.title}
            </TableHeaderCell>
          ))}
          <TableHeaderCell className={`${styles.headerCell} ${styles.chevronCell}`} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {props.rows.map((row) => (
          <TableRow key={row.id} className={styles.row} onClick={row.onOpen}>
            {first !== undefined && (
              <TableCell>
                <Button
                  appearance="transparent"
                  className={styles.open}
                  aria-label={row.openLabel}
                  autoFocus={row.focused ?? false}
                  onClick={(event) => {
                    // The row's own click opens it; stop here so it opens once.
                    event.stopPropagation();
                    row.onOpen();
                  }}
                  data-testid={row.openTestId}
                >
                  {row.cells[first.key]}
                </Button>
              </TableCell>
            )}
            {rest.map((column) => (
              <TableCell key={column.key}>{row.cells[column.key]}</TableCell>
            ))}
            <TableCell className={styles.chevronCell}>
              <ChevronRight20Regular aria-hidden />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
