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

import { testIds } from '../../app/test-ids.js';
import { FieldGroup, SwitchField, TextField } from '../../ui/fluent/index.js';
import { setModule, setName } from '../setup-draft.js';
import { useAllModules } from '../../module-host/active-modules.js';
import { SETUP_TEXT } from '../setup-messages.js';
import type { StepProps } from './step-props.js';

/**
 * @param props - The draft and the handler.
 * @returns The name and the modules.
 */
export function BasicsStep(props: StepProps): ReactElement {
  const { draft, onChange } = props;
  const { offered } = useAllModules();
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
        {offered.map(({ name, label }) => (
          <SwitchField
            key={name}
            label={label}
            checked={draft.modules.includes(name)}
            onChange={(on) => {
              onChange(setModule(draft, name, on));
            }}
            testId={testIds.setup.module(name)}
          />
        ))}
      </FieldGroup>
    </>
  );
}
