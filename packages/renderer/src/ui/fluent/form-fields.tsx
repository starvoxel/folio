// ------------------------------
// form-fields.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * App-owned form controls (text field, switch, select, field group, two-column grid) over the
 * design system.
 */

import type { ReactElement, ReactNode } from 'react';

import {
  Dropdown,
  Field,
  Input,
  Option,
  Switch,
  makeStyles,
  tokens,
} from '@fluentui/react-components';

const useStyles = makeStyles({
  group: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalS,
    margin: 0,
    padding: 0,
    border: 'none',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalM,
    alignItems: 'start',
  },
  // About twenty characters: room for any amount without a box running across a whole card.
  short: {
    maxWidth: '16rem',
  },
  legend: {
    padding: 0,
    marginBottom: tokens.spacingVerticalS,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground1,
  },
});

/** Properties of `TextField`. */
export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly testId: string;
  /** Shown under the field when it holds something the app cannot use. */
  readonly error?: string | undefined;
  /** Hidden while an error shows, so the two never compete for the same line. */
  readonly hint?: string | undefined;
  /** Submit on Enter, for fields that add an item to a list. */
  readonly onEnter?: () => void;
  /** `decimal` brings up a numeric keyboard on touch devices. */
  readonly inputMode?: 'text' | 'decimal';
  /** `short` for a short value such as an amount; the full width of its container otherwise. */
  readonly width?: 'full' | 'short';
  /** Put focus in the box when it appears, as when a button opened the form it belongs to. */
  readonly autoFocus?: boolean;
}

/**
 * A labelled text box with an optional hint and error message.
 * @param props - The label, the value, the handlers and the messages.
 * @returns The field element.
 */
export function TextField(props: TextFieldProps): ReactElement {
  const styles = useStyles();
  return (
    <Field
      className={props.width === 'short' ? styles.short : undefined}
      label={props.label}
      {...(props.hint === undefined || props.error !== undefined ? {} : { hint: props.hint })}
      {...(props.error === undefined
        ? {}
        : { validationState: 'error' as const, validationMessage: props.error })}
    >
      <Input
        value={props.value}
        inputMode={props.inputMode ?? 'text'}
        autoFocus={props.autoFocus ?? false}
        onChange={(_event, data) => {
          props.onChange(data.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && props.onEnter !== undefined) {
            event.preventDefault();
            props.onEnter();
          }
        }}
        data-testid={props.testId}
      />
    </Field>
  );
}

/** Properties of `SwitchField`. */
export interface SwitchFieldProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly testId: string;
  readonly disabled?: boolean;
}

/**
 * An on or off switch with its label beside it.
 * @param props - The label, the state and the handler.
 * @returns The switch element.
 */
export function SwitchField(props: SwitchFieldProps): ReactElement {
  return (
    <Switch
      label={props.label}
      checked={props.checked}
      disabled={props.disabled ?? false}
      onChange={(_event, data) => {
        props.onChange(data.checked);
      }}
      data-testid={props.testId}
    />
  );
}

/** One option of a `SelectField`. */
export interface SelectOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
}

/** Properties of `SelectField`. */
export interface SelectFieldProps<Value extends string> {
  readonly label: string;
  readonly options: readonly SelectOption<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
  readonly testId: string;
}

/**
 * A labelled drop-down with one choice.
 * @param props - The label, the options and the selection.
 * @returns The field element.
 */
export function SelectField<Value extends string>(props: SelectFieldProps<Value>): ReactElement {
  const selected = props.options.find((option) => option.value === props.value);
  return (
    <Field label={props.label}>
      <Dropdown
        value={selected?.label ?? ''}
        selectedOptions={[props.value]}
        onOptionSelect={(_event, data) => {
          const chosen = props.options.find((option) => option.value === data.optionValue);
          if (chosen !== undefined) {
            props.onChange(chosen.value);
          }
        }}
        data-testid={props.testId}
      >
        {props.options.map((option) => (
          <Option key={option.value} value={option.value}>
            {option.label}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

/** Properties of `FieldGroup`. */
export interface FieldGroupProps {
  /** Names the group for screen readers and shows above it. */
  readonly label: string;
  readonly children: ReactNode;
}

/**
 * A set of related controls under one name.
 * @param props - The label and the controls.
 * @returns The group element.
 */
export function FieldGroup(props: FieldGroupProps): ReactElement {
  const styles = useStyles();
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{props.label}</legend>
      {props.children}
    </fieldset>
  );
}

/**
 * Lay out fields in two columns of equal width, row by row.
 * @param props - The fields.
 * @param props.children - The fields, in reading order.
 * @returns The grid element.
 */
export function FieldGrid(props: { readonly children: ReactNode }): ReactElement {
  const styles = useStyles();
  return <div className={styles.grid}>{props.children}</div>;
}
