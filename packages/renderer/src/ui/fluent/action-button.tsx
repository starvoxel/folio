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

import { AppIcon, type AppIconName } from './icons.js';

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

const APPEARANCE = {
  primary: 'primary',
  secondary: 'secondary',
  danger: 'secondary',
  subtle: 'subtle',
} as const;

/** Properties of `ActionButton`. */
export interface ActionButtonProps {
  readonly label: string;
  readonly onClick: () => void;
  readonly testId: string;
  /**
   * The primary action of a page or dialog uses `primary`; an action that hides or removes data,
   * such as archive or delete, uses `danger`; a way back uses `subtle`; everything else is
   * `secondary`.
   */
  readonly emphasis?: 'primary' | 'secondary' | 'danger' | 'subtle';
  /** An icon before the label, such as the arrow of a back button. */
  readonly icon?: AppIconName;
  readonly disabled?: boolean;
  /** Put focus on the button when it appears, as on a view that replaced the one with focus. */
  readonly autoFocus?: boolean;
  /** The id of the text that says more about what the button does. */
  readonly describedBy?: string;
}

/**
 * A button with text, and an optional icon before it. Icon-only buttons need an accessible name
 * and live in the components that use them.
 * @param props - The label, the handler, the test id and the emphasis.
 * @returns The button element.
 */
export function ActionButton(props: ActionButtonProps): ReactElement {
  const styles = useStyles();
  return (
    <Button
      appearance={APPEARANCE[props.emphasis ?? 'secondary']}
      {...(props.icon === undefined ? {} : { icon: <AppIcon name={props.icon} /> })}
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
