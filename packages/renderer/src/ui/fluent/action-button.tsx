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

type Emphasis = keyof typeof APPEARANCE;

/** The jobs whose buttons look the same everywhere, so one Add or Delete reads like every other. */
export type ActionKind = 'add' | 'save' | 'cancel' | 'delete';

const KIND_LOOK: Readonly<
  Record<ActionKind, { readonly emphasis: Emphasis; readonly icon?: AppIconName }>
> = {
  add: { emphasis: 'primary', icon: 'add' },
  save: { emphasis: 'primary', icon: 'save' },
  cancel: { emphasis: 'secondary' },
  delete: { emphasis: 'danger', icon: 'delete' },
};

/** Properties of `ActionButton` other than its look. */
interface ActionButtonBase {
  readonly label: string;
  readonly onClick: () => void;
  readonly testId: string;
  readonly disabled?: boolean;
  /** Put focus on the button when it appears, as on a view that replaced the one with focus. */
  readonly autoFocus?: boolean;
  /** The id of the text that says more about what the button does. */
  readonly describedBy?: string;
}

/** Properties of `ActionButton`: a `kind` sets the look, or an emphasis and icon are chosen. */
export type ActionButtonProps = ActionButtonBase &
  (
    | {
        /** A button with a shared job takes that job's look from `kind`. */
        readonly kind: ActionKind;
        readonly emphasis?: never;
        readonly icon?: never;
      }
    | {
        readonly kind?: never;
        /**
         * The primary action of a page or dialog uses `primary`; an action that hides or removes
         * data, such as archive, uses `danger`; a way back uses `subtle`; else `secondary`.
         */
        readonly emphasis?: Emphasis;
        /** An icon before the label, such as the arrow of a back button. */
        readonly icon?: AppIconName;
      }
  );

/**
 * A button with text, and an optional icon before it. Icon-only buttons are `IconButton`.
 * @param props - The label, the handler, the test id and the kind or emphasis.
 * @returns The button element.
 */
export function ActionButton(props: ActionButtonProps): ReactElement {
  const styles = useStyles();
  const look =
    props.kind === undefined
      ? { emphasis: props.emphasis ?? 'secondary', icon: props.icon }
      : KIND_LOOK[props.kind];
  return (
    <Button
      appearance={APPEARANCE[look.emphasis]}
      {...(look.icon === undefined ? {} : { icon: <AppIcon name={look.icon} /> })}
      className={mergeClasses(
        look.emphasis === 'danger' && styles.danger,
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
