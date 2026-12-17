// ------------------------------
// form-fields.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import type { ReactElement } from 'react';

import { Dropdown, Field, Input, Option, Switch } from '@fluentui/react-components';

/** Properties of `TextField`. */
export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly testId: string;
  /** Shown under the field when it holds something the app cannot use. */
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  /** Submit on Enter, for fields that add an item to a list. */
  readonly onEnter?: () => void;
  /** `decimal` brings up a numeric keyboard on touch devices. */
  readonly inputMode?: 'text' | 'decimal';
}

/**
 * A labelled text box with an optional hint and error message.
 * @param props - The label, the value, the handlers and the messages.
 * @returns The field element.
 */
export function TextField(props: TextFieldProps): ReactElement {
  return (
    <Field
      label={props.label}
      {...(props.hint === undefined ? {} : { hint: props.hint })}
      {...(props.error === undefined
        ? {}
        : { validationState: 'error' as const, validationMessage: props.error })}
    >
      <Input
        value={props.value}
        inputMode={props.inputMode ?? 'text'}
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
