// ------------------------------
// item-lists.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * App-owned lists for the setup dialog: lines with a remove button, and lines that can also be
 * switched on or off and renamed.
 */

import type { ReactElement } from 'react';

import { Button, Input, Switch, makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  list: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalS,
    margin: 0,
    padding: 0,
    listStyleType: 'none',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
  },
  grow: {
    flexGrow: 1,
  },
  indent: {
    paddingLeft: tokens.spacingHorizontalXXL,
  },
});

/** One line of a `RemovableList`. */
export interface RemovableItem {
  readonly id: string;
  readonly text: string;
  readonly removeLabel: string;
  readonly removeTestId: string;
  readonly onRemove: () => void;
}

/** Properties of `RemovableList`. */
export interface RemovableListProps {
  /** Names the list for screen readers. */
  readonly label: string;
  readonly items: readonly RemovableItem[];
  readonly testId: string;
}

/**
 * A list of lines of text, each with a remove button.
 * @param props - The label and the items.
 * @returns The list element.
 */
export function RemovableList(props: RemovableListProps): ReactElement {
  const styles = useStyles();
  return (
    <ul className={styles.list} aria-label={props.label} data-testid={props.testId}>
      {props.items.map((item) => (
        <li key={item.id} className={styles.row}>
          <span className={styles.grow}>{item.text}</span>
          <Button appearance="subtle" onClick={item.onRemove} data-testid={item.removeTestId}>
            {item.removeLabel}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** One line of an `EditableToggleList`: a switch, a name that can be changed, and a remove button. */
export interface EditableToggleItem {
  readonly id: string;
  readonly name: string;
  readonly on: boolean;
  /** A locked line cannot be switched off or removed. */
  readonly locked: boolean;
  /** Subcategories are shown indented under their main category. */
  readonly indented: boolean;
  readonly toggleLabel: string;
  readonly nameLabel: string;
  readonly removeLabel: string;
  readonly toggleTestId: string;
  readonly nameTestId: string;
  readonly removeTestId: string;
  readonly onToggle: (on: boolean) => void;
  readonly onRename: (name: string) => void;
  readonly onRemove: () => void;
}

/**
 * Commit the name typed into a box: trimmed, or the old name when it is blank. Names are committed
 * on leaving the box or pressing Enter, so a box can be cleared while typing.
 * @param typed - What the box holds.
 * @param item - The line it belongs to.
 * @returns The text the box should show.
 */
function committedName(typed: string, item: EditableToggleItem): string {
  const name = typed.trim();
  if (name === '') {
    return item.name;
  }
  item.onRename(name);
  return name;
}

/** Properties of `EditableToggleList`. */
export interface EditableToggleListProps {
  readonly label: string;
  readonly items: readonly EditableToggleItem[];
  readonly testId: string;
}

/**
 * A list where each line can be switched on or off, renamed or removed.
 * @param props - The label and the items.
 * @returns The list element.
 */
export function EditableToggleList(props: EditableToggleListProps): ReactElement {
  const styles = useStyles();
  return (
    <ul className={styles.list} aria-label={props.label} data-testid={props.testId}>
      {props.items.map((item) => (
        <li key={item.id} className={`${styles.row} ${item.indented ? styles.indent : ''}`}>
          <Switch
            aria-label={item.toggleLabel}
            checked={item.on}
            disabled={item.locked}
            onChange={(_event, data) => {
              item.onToggle(data.checked);
            }}
            data-testid={item.toggleTestId}
          />
          <Input
            className={styles.grow}
            aria-label={item.nameLabel}
            key={item.name}
            defaultValue={item.name}
            onBlur={(event) => {
              const box = event.currentTarget;
              box.value = committedName(box.value, item);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                const box = event.currentTarget;
                box.value = committedName(box.value, item);
              }
            }}
            data-testid={item.nameTestId}
          />
          {!item.locked && (
            <Button appearance="subtle" onClick={item.onRemove} data-testid={item.removeTestId}>
              {item.removeLabel}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
