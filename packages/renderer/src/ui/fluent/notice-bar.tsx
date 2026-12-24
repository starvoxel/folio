// ------------------------------
// notice-bar.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A bar under the top bar for a problem that needs no dialog, such as a failed save: announced,
 * never takes focus, with one optional action.
 */

import type { ReactElement } from 'react';

import { Button, makeStyles, Text, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  bar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalM,
    rowGap: tokens.spacingVerticalXS,
    paddingTop: tokens.spacingVerticalS,
    paddingBottom: tokens.spacingVerticalS,
    paddingLeft: tokens.spacingHorizontalL,
    paddingRight: tokens.spacingHorizontalL,
    color: tokens.colorStatusDangerForeground1,
    backgroundColor: tokens.colorStatusDangerBackground1,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorStatusDangerBorder1}`,
  },
  text: {
    flexGrow: 1,
    display: 'flex',
    flexDirection: 'column',
  },
});

/** Properties of `NoticeBar`. */
export interface NoticeBarProps {
  readonly title: string;
  readonly message: string;
  /** The `data-testid` of the bar; its action adds `-action`. */
  readonly testId: string;
  /** One button; while `disabled` it keeps focus but does nothing, as during a retry. */
  readonly action?: {
    readonly label: string;
    readonly onClick: () => void;
    readonly disabled?: boolean;
  };
}

/**
 * Show a problem the person should know about without stopping them: a screen reader announces
 * it, and focus stays where it was.
 * @param props - The texts, the test id and the action.
 * @returns The bar element.
 */
export function NoticeBar(props: NoticeBarProps): ReactElement {
  const styles = useStyles();
  return (
    <div className={styles.bar} role="alert" data-testid={props.testId}>
      <div className={styles.text}>
        <Text weight="semibold">{props.title}</Text>
        <Text>{props.message}</Text>
      </div>
      {props.action === undefined ? null : (
        <Button
          appearance="secondary"
          disabledFocusable={props.action.disabled ?? false}
          onClick={props.action.onClick}
          data-testid={`${props.testId}-action`}
        >
          {props.action.label}
        </Button>
      )}
    </div>
  );
}
