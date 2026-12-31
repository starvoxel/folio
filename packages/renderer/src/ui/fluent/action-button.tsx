// ------------------------------
// action-button.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A text button built on Fluent. Fluent components live only under `ui/fluent` (AD-15). */

import type { ReactElement } from 'react';

import { Button, makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';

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
  // Every state sets its own border and text, or Fluent's grey ones come back on hover and press.
  attention: {
    color: tokens.colorBrandForeground1,
    ...shorthands.borderColor(tokens.colorBrandStroke1),
    ':hover': {
      color: tokens.colorBrandForeground2Hover,
      backgroundColor: tokens.colorBrandBackground2,
      ...shorthands.borderColor(tokens.colorBrandStroke1),
    },
    ':hover:active,:active:focus-visible': {
      color: tokens.colorBrandForeground2Pressed,
      backgroundColor: tokens.colorBrandBackground2Pressed,
      ...shorthands.borderColor(tokens.colorBrandStroke1),
    },
  },
});

const APPEARANCE = {
  primary: 'primary',
  secondary: 'secondary',
  danger: 'secondary',
  attention: 'secondary',
  subtle: 'subtle',
} as const;

type Emphasis = keyof typeof APPEARANCE;

/** The jobs whose buttons look the same everywhere, so one Add or Delete reads like every other. */
export const ACTION_KINDS = [
  'add',
  'save',
  'cancel',
  'close',
  'back',
  'next',
  'finish',
  'delete',
] as const;

/** Selects the filled buttons; a view has at most one. */
export const FILLED_BUTTON = '[data-emphasis="primary"]';

/** A job from `ACTION_KINDS`. */
export type ActionKind = (typeof ACTION_KINDS)[number];

interface Look {
  readonly emphasis: Emphasis;
  readonly icon: AppIconName;
  /** True when the icon follows the label, as the arrow of Next points onward. */
  readonly iconAfter?: boolean;
}

// Only Next and Finish are filled: a view has at most one filled button, and in a dialog it
// moves the flow on (AD-15). Add and Save are outlined, in grey unless a call asks for attention.
const KIND_LOOK: Readonly<Record<ActionKind, Look>> = {
  add: { emphasis: 'secondary', icon: 'add' },
  save: { emphasis: 'secondary', icon: 'save' },
  cancel: { emphasis: 'secondary', icon: 'dismiss' },
  close: { emphasis: 'secondary', icon: 'dismiss' },
  back: { emphasis: 'secondary', icon: 'back' },
  next: { emphasis: 'primary', icon: 'next', iconAfter: true },
  finish: { emphasis: 'primary', icon: 'finish' },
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
  /**
   * The accessible name, when several buttons share a label: the label, then the item it is for.
   */
  readonly accessibleName?: string;
  /** The id of the text that says more about what the button does. */
  readonly describedBy?: string;
}

/** Properties of `ActionButton`: a `kind` sets the look, or an emphasis and an icon are chosen. */
export type ActionButtonProps = ActionButtonBase &
  (
    | {
        /** A button with a shared job takes that job's look from `kind`. */
        readonly kind: ActionKind;
        /**
         * Outlines the button in blue, for one inside a subsection that needs minor attention
         * (AD-15). Never on Next or Finish, which are filled, or Delete, which is red.
         */
        readonly emphasis?: 'attention' | undefined;
        readonly icon?: never;
      }
    | {
        readonly kind?: never;
        /**
         * The primary action of a page or dialog uses `primary`; an action that hides or removes
         * data, such as archive, uses `danger`; one in a subsection that needs minor attention uses
         * `attention`; a way back uses `subtle`; else `secondary`.
         */
        readonly emphasis?: Emphasis;
        /** The icon before the label. Every button carries one, so it reads like the others. */
        readonly icon: AppIconName;
      }
  );

/**
 * A button with text and an icon beside it. Icon-only buttons are `IconButton`.
 * @param props - The label, the handler, the test id and the kind or emphasis.
 * @returns The button element.
 */
export function ActionButton(props: ActionButtonProps): ReactElement {
  const styles = useStyles();
  const look: Look =
    props.kind === undefined
      ? { emphasis: props.emphasis ?? 'secondary', icon: props.icon }
      : { ...KIND_LOOK[props.kind], ...(props.emphasis && { emphasis: props.emphasis }) };
  return (
    <Button
      appearance={APPEARANCE[look.emphasis]}
      icon={<AppIcon name={look.icon} />}
      iconPosition={look.iconAfter === true ? 'after' : 'before'}
      className={mergeClasses(
        look.emphasis === 'danger' && styles.danger,
        look.emphasis === 'attention' && props.disabled !== true && styles.attention,
        props.disabled === true && styles.disabled,
      )}
      onClick={props.onClick}
      disabled={props.disabled ?? false}
      autoFocus={props.autoFocus ?? false}
      aria-label={props.accessibleName}
      aria-describedby={props.describedBy}
      data-testid={props.testId}
      data-emphasis={look.emphasis}
    >
      {props.label}
    </Button>
  );
}
