// ------------------------------
// item-lists.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * An app-owned checklist for the setup dialog: lines that can be ticked on or off, renamed and
 * removed, with sublines indented under their main line.
 */

import type { ReactElement } from 'react';

import {
  Button,
  Checkbox,
  Input,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Delete20Regular, LockClosed20Regular } from '@fluentui/react-icons';

// Every line has the same three columns (tick, name, remove), so the name boxes line up; a subline
// starts one step in, behind a guide line that ties it to its main line.
const useStyles = makeStyles({
  // The list scrolls inside a frame, so what follows it (the add form) stays in view.
  frame: {
    maxHeight: '40vh',
    overflowY: 'auto',
    padding: tokens.spacingVerticalS,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalXS,
    margin: 0,
    padding: 0,
    listStyleType: 'none',
  },
  row: {
    display: 'grid',
    gridTemplateColumns: `auto minmax(0, 1fr) ${tokens.spacingHorizontalXXXL}`,
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
  },
  main: {
    marginTop: tokens.spacingVerticalS,
    ':first-child': {
      marginTop: 0,
    },
  },
  sub: {
    marginLeft: tokens.spacingHorizontalL,
    paddingLeft: tokens.spacingHorizontalL,
    borderLeft: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke2}`,
  },
  lock: {
    justifySelf: 'center',
    color: tokens.colorNeutralForeground3,
  },
  mainName: {
    fontWeight: tokens.fontWeightSemibold,
  },
});

/** One line of an `EditableCheckList`: a tick box, a name that can be changed, and a remove button. */
export interface EditableCheckItem {
  readonly id: string;
  readonly name: string;
  readonly on: boolean;
  /** A locked line stays ticked and cannot be removed. */
  readonly locked: boolean;
  /** Sublines, such as subcategories, are shown indented under their main line. */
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
function committedName(typed: string, item: EditableCheckItem): string {
  const name = typed.trim();
  if (name === '') {
    return item.name;
  }
  item.onRename(name);
  return name;
}

/** Properties of `EditableCheckList`. */
export interface EditableCheckListProps {
  readonly label: string;
  readonly items: readonly EditableCheckItem[];
  readonly testId: string;
}

/**
 * A checklist where each line can be ticked on or off, renamed or removed, scrolling inside a frame.
 * A locked line's box is disabled and a lock stands where its remove button would be.
 * @param props - The label and the items.
 * @returns The list element.
 */
export function EditableCheckList(props: EditableCheckListProps): ReactElement {
  const styles = useStyles();
  return (
    <div className={styles.frame}>
      <ul className={styles.list} aria-label={props.label} data-testid={props.testId}>
        {props.items.map((item) => (
          <li
            key={item.id}
            className={mergeClasses(styles.row, item.indented ? styles.sub : styles.main)}
          >
            <Checkbox
              aria-label={item.toggleLabel}
              checked={item.on}
              disabled={item.locked}
              onChange={(_event, data) => {
                item.onToggle(data.checked === true);
              }}
              data-testid={item.toggleTestId}
            />
            <Input
              aria-label={item.nameLabel}
              key={item.name}
              defaultValue={item.name}
              input={{ className: item.indented ? undefined : styles.mainName }}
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
            {item.locked ? (
              <LockClosed20Regular aria-hidden className={styles.lock} />
            ) : (
              <Tooltip content={item.removeLabel} relationship="label">
                <Button
                  appearance="subtle"
                  icon={<Delete20Regular aria-hidden />}
                  onClick={item.onRemove}
                  data-testid={item.removeTestId}
                />
              </Tooltip>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
