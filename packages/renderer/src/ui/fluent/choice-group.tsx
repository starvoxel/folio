// ------------------------------
// choice-group.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Radio-style choice control for settings such as the theme. It takes plain choices so callers need
 * no Fluent types.
 */

import type { ReactElement } from 'react';

import { Field, Radio, RadioGroup } from '@fluentui/react-components';

/** One option of a `ChoiceGroup`. */
export interface Choice<Value extends string> {
  readonly value: Value;
  readonly label: string;
  readonly testId: string;
}

/** Properties of `ChoiceGroup`. */
export interface ChoiceGroupProps<Value extends string> {
  /** The question the group answers, such as "Theme". */
  readonly label: string;
  readonly choices: readonly Choice<Value>[];
  /** Null while nothing is chosen. */
  readonly value: Value | null;
  readonly onChange: (value: Value) => void;
  readonly testId: string;
  /** Shown under the group when the choice is missing or cannot be used. */
  readonly error?: string | undefined;
}

/**
 * A labelled group of mutually exclusive choices, such as light, dark or system.
 * @param props - The label, the choices and the selection.
 * @returns The group element.
 */
export function ChoiceGroup<Value extends string>(props: ChoiceGroupProps<Value>): ReactElement {
  return (
    <Field
      label={props.label}
      {...(props.error === undefined
        ? {}
        : { validationState: 'error' as const, validationMessage: props.error })}
    >
      <RadioGroup
        layout="horizontal"
        value={props.value ?? ''}
        onChange={(_event, data) => {
          const chosen = props.choices.find((choice) => choice.value === data.value);
          if (chosen !== undefined) {
            props.onChange(chosen.value);
          }
        }}
        data-testid={props.testId}
      >
        {props.choices.map((choice) => (
          <Radio
            key={choice.value}
            value={choice.value}
            label={choice.label}
            data-testid={choice.testId}
          />
        ))}
      </RadioGroup>
    </Field>
  );
}
