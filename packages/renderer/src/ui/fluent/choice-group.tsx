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

import { useId, type ReactElement } from 'react';

import {
  Field,
  Radio,
  RadioGroup,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';

// A described choice is a card: its name in large text and what it means in smaller text under it.
const useStyles = makeStyles({
  cards: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalS,
  },
  card: {
    boxSizing: 'border-box',
    width: '100%',
    alignItems: 'flex-start',
    padding: tokens.spacingVerticalS,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
  },
  // The filled radio says which is chosen; the border repeats it at a glance.
  chosen: {
    border: `${tokens.strokeWidthThin} solid ${tokens.colorBrandStroke1}`,
  },
  title: {
    display: 'block',
    fontSize: tokens.fontSizeBase400,
    lineHeight: tokens.lineHeightBase400,
    fontWeight: tokens.fontWeightSemibold,
  },
  description: {
    display: 'block',
    marginTop: tokens.spacingVerticalXXS,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
});

/** One option of a `ChoiceGroup`. */
export interface Choice<Value extends string> {
  readonly value: Value;
  readonly label: string;
  /** What the choice means, shown smaller under its label; the group then lists them as cards. */
  readonly description?: string;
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
 * A labelled group of mutually exclusive choices, such as light, dark or system. When the choices
 * carry descriptions they stack as cards, each named by its label and described by its text.
 * @param props - The label, the choices and the selection.
 * @returns The group element.
 */
export function ChoiceGroup<Value extends string>(props: ChoiceGroupProps<Value>): ReactElement {
  const styles = useStyles();
  const idPrefix = useId();
  const described = props.choices.some((choice) => choice.description !== undefined);
  const radio = (choice: Choice<Value>): ReactElement => {
    if (choice.description === undefined) {
      return (
        <Radio
          key={choice.value}
          value={choice.value}
          label={choice.label}
          data-testid={choice.testId}
        />
      );
    }
    const titleId = `${idPrefix}-${choice.value}-title`;
    const descriptionId = `${idPrefix}-${choice.value}-description`;
    return (
      <Radio
        key={choice.value}
        value={choice.value}
        className={mergeClasses(styles.card, choice.value === props.value && styles.chosen)}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        label={
          <>
            <span id={titleId} className={styles.title}>
              {choice.label}
            </span>
            <span id={descriptionId} className={styles.description}>
              {choice.description}
            </span>
          </>
        }
        data-testid={choice.testId}
      />
    );
  };
  return (
    <Field
      label={props.label}
      {...(props.error === undefined
        ? {}
        : { validationState: 'error' as const, validationMessage: props.error })}
    >
      <RadioGroup
        layout={described ? 'vertical' : 'horizontal'}
        className={described ? styles.cards : undefined}
        value={props.value ?? ''}
        onChange={(_event, data) => {
          const chosen = props.choices.find((choice) => choice.value === data.value);
          if (chosen !== undefined) {
            props.onChange(chosen.value);
          }
        }}
        data-testid={props.testId}
      >
        {props.choices.map(radio)}
      </RadioGroup>
    </Field>
  );
}
