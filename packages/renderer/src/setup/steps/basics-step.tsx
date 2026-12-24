// ------------------------------
// basics-step.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The first setup screen: the budget's name and the modules to switch on.
 */

import type { ReactElement } from 'react';

import { HOUSEHOLD_MODULE, NETWORTH_MODULE } from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import { FieldGroup, SwitchField, TextField } from '../../ui/fluent/index.js';
import { setModule, setName } from '../setup-draft.js';
import { MODULE_LABEL, SETUP_TEXT } from '../setup-messages.js';
import type { StepProps } from './step-props.js';

/** The modules the dialog offers, in order. */
const OFFERED_MODULES: readonly string[] = [HOUSEHOLD_MODULE, NETWORTH_MODULE];

/**
 * @param props - The draft and the handler.
 * @returns The name and the modules.
 */
export function BasicsStep(props: StepProps): ReactElement {
  const { draft, onChange } = props;
  return (
    <>
      <TextField
        label={SETUP_TEXT.name}
        value={draft.name}
        onChange={(name) => {
          onChange(setName(draft, name));
        }}
        testId={testIds.setup.name}
      />
      <FieldGroup label={SETUP_TEXT.modules}>
        {OFFERED_MODULES.map((module) => (
          <SwitchField
            key={module}
            label={MODULE_LABEL[module] ?? module}
            checked={draft.modules.includes(module)}
            onChange={(on) => {
              onChange(setModule(draft, module, on));
            }}
            testId={testIds.setup.module(module)}
          />
        ))}
      </FieldGroup>
    </>
  );
}
