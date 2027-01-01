// ------------------------------
// setup-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The setup dialog: its own screens for the name and modules and the accounts, and those
 * the modules add, editing a draft that the launcher turns into a file.
 */

import { useState, type ReactElement } from 'react';

import type { IdSource, YearMonth } from '@folio/core';

import type { StateMove } from '../app/app-state.js';
import { testIds } from '../app/test-ids.js';
import { ErrorBanner, StepDialog } from '../ui/fluent/index.js';
import {
  finishCurrent,
  goBack,
  goNext,
  initialDraft,
  isStepReady,
  ownStepOf,
  SETUP_STEP_ID,
  stepsOf,
  type SetupDraft,
} from './setup-draft.js';
import { SETUP_EXIT, type SetupExit } from './setup-flow.js';
import { SETUP_TEXT, STEP_TITLE } from './setup-messages.js';
import { AccountsStep } from './steps/accounts-step.js';
import { BasicsStep } from './steps/basics-step.js';
import { useAllModules } from '../module-host/active-modules.js';

/** Properties of `SetupDialog`. */
export interface SetupDialogProps {
  /** The month the top bar shows; its year names the budget. */
  readonly month: YearMonth;
  /** Supplies the ids of what is entered. */
  readonly ids: IdSource;
  /**
   * Called with everything entered when the person finishes or closes the dialog (S1.11), and what
   * to do to the app state once the budget is open.
   */
  readonly onDone: (draft: SetupDraft, exit: SetupExit, next?: StateMove) => void;
  /** True while the file is being made; the dialog's buttons are off. */
  readonly busy: boolean;
  /** Why the last attempt to make the file failed, shown in the dialog; null when it did not. */
  readonly error: string | null;
}

/**
 * The dialog that sets up a new budget: name and modules, accounts and the modules'
 * own screens. Closing it at any point keeps what was entered so far.
 * @param props - The month, the id source, the handler and the last error.
 * @returns The dialog element.
 */
export function SetupDialog(props: SetupDialogProps): ReactElement {
  const modules = useAllModules();
  const [draft, setDraft] = useState(() => initialDraft(props.month, modules));
  const steps = stepsOf(draft, modules);
  const own = ownStepOf(draft);
  const added = modules.steps.find((step) => step.id === draft.step);
  const AddedScreen = added?.component;
  const position = steps.indexOf(draft.step);
  const last = position === steps.length - 1;
  const first = position === 0;

  return (
    <StepDialog
      title={own === undefined ? (added?.title ?? '') : STEP_TITLE[own]}
      progress={SETUP_TEXT.stepOf(position + 1, steps.length)}
      backLabel={SETUP_TEXT.back}
      nextLabel={last ? SETUP_TEXT.finish : SETUP_TEXT.next}
      lastStep={last}
      closeLabel={SETUP_TEXT.close}
      closeNote={SETUP_TEXT.closeNote}
      onBack={
        first
          ? null
          : () => {
              setDraft((before) => goBack(before, modules));
            }
      }
      nextDisabled={!isStepReady(draft, modules)}
      onNext={() => {
        if (last) {
          props.onDone(finishCurrent(draft), SETUP_EXIT.finish);
        } else {
          setDraft((before) => goNext(before, modules));
        }
      }}
      onClose={() => {
        props.onDone(draft, SETUP_EXIT.close);
      }}
      busy={props.busy}
      testId={testIds.setup.dialog}
    >
      {draft.step === SETUP_STEP_ID.basics && <BasicsStep draft={draft} onChange={setDraft} />}
      {draft.step === SETUP_STEP_ID.accounts && (
        <AccountsStep draft={draft} ids={props.ids} onChange={setDraft} />
      )}
      {AddedScreen !== undefined && (
        <AddedScreen
          draft={draft}
          ids={props.ids}
          busy={props.busy}
          onChange={setDraft}
          onFinishThen={(next) => {
            props.onDone(finishCurrent(draft), SETUP_EXIT.finish, next);
          }}
        />
      )}
      {props.error !== null && <ErrorBanner message={props.error} testId={testIds.setup.error} />}
    </StepDialog>
  );
}
