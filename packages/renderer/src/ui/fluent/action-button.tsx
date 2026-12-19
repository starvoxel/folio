// ------------------------------
// action-button.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A text button built on Fluent. Fluent components live only under `ui/fluent` (AD-15). */

import type { ReactElement } from 'react';

import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  // Fluent fills a disabled button; in the dark theme that fill is a near-black block on a
  // dialog, so it is outlined instead, the same in both themes.
  disabled: {
    backgroundColor: tokens.colorTransparentBackground,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStrokeDisabled}`,
    ':hover': {
      backgroundColor: tokens.colorTransparentBackground,
    },
  },
  danger: {
    color: tokens.colorStatusDangerForeground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorStatusDangerBorder1}`,
    ':hover': {
      color: tokens.colorStatusDangerForeground1,
      backgroundColor: tokens.colorStatusDangerBackground1,
    },
  },
});

/** Properties of `ActionButton`. */
export interface ActionButtonProps {
  readonly label: string;
  readonly onClick: () => void;
  readonly testId: string;
  /**
   * The primary action of a page or dialog uses `primary`; an action that hides or removes data,
   * such as archive or delete, uses `danger`; everything else is `secondary`.
   */
  readonly emphasis?: 'primary' | 'secondary' | 'danger';
  readonly disabled?: boolean;
  /** Put focus on the button when it appears, as on a view that replaced the one with focus. */
  readonly autoFocus?: boolean;
  /** The id of the text that says more about what the button does. */
  readonly describedBy?: string;
}

/**
 * A button with text. Icon-only buttons need an accessible name and live in the shell components.
 * @param props - The label, the handler, the test id and the emphasis.
 * @returns The button element.
 */
export function ActionButton(props: ActionButtonProps): ReactElement {
  const styles = useStyles();
  return (
    <Button
      appearance={props.emphasis === 'primary' ? 'primary' : 'secondary'}
      className={mergeClasses(
        props.emphasis === 'danger' && styles.danger,
        props.disabled === true && styles.disabled,
      )}
      onClick={props.onClick}
      disabled={props.disabled ?? false}
      autoFocus={props.autoFocus ?? false}
      aria-describedby={props.describedBy}
      data-testid={props.testId}
    >
      {props.label}
    </Button>
  );
}
