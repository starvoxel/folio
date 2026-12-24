// ------------------------------
// step-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A modal dialog for one step of several, with Back, Next and Close, over the design system.
 */

import { useEffect, useId, useRef, type ReactElement, type ReactNode } from 'react';

import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';

import { ActionButton } from './action-button.js';

// A margin above and below, so a long step never covers the whole window and the top bar. The
// body's limit also takes off the surface's padding, which Fluent sets to spacingVerticalXXL.
const WINDOW_MARGIN = tokens.spacingVerticalXXXL;

const useStyles = makeStyles({
  surface: {
    maxHeight: `calc(100vh - 2 * ${WINDOW_MARGIN})`,
  },
  // Room for a table, but never wider than the window.
  wide: {
    maxWidth: `min(64rem, calc(100vw - 2 * ${tokens.spacingHorizontalXXXL}))`,
  },
  body: {
    maxHeight: `calc(100vh - 2 * ${WINDOW_MARGIN} - 2 * ${tokens.spacingVerticalXXL})`,
  },
  content: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalM,
  },
  progress: {
    color: tokens.colorNeutralForeground2,
  },
  closeNote: {
    alignSelf: 'center',
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
  },
});

/** Properties of `StepDialog`. */
export interface StepDialogProps {
  readonly title: string;
  /** Where the person is, such as "Step 2 of 4". */
  readonly progress: string;
  readonly children: ReactNode;
  readonly backLabel: string;
  readonly nextLabel: string;
  /** `wide` for a step that shows a table; `normal` when omitted. */
  readonly width?: 'normal' | 'wide';
  /** True on the last step, whose Next finishes the dialog and so shows a checkmark. */
  readonly lastStep: boolean;
  /** Null hides the close button, on a last step whose own button closes the dialog. */
  readonly closeLabel: string | null;
  /** Beside the buttons: what closing does, which the close button's short label cannot say. */
  readonly closeNote: string | null;
  /** Null on the first step, which has nothing to go back to. */
  readonly onBack: (() => void) | null;
  readonly nextDisabled: boolean;
  /** True while the work the dialog started is running; every button is off and Escape does nothing. */
  readonly busy: boolean;
  readonly onNext: () => void;
  /** Called by the close button and by Escape. */
  readonly onClose: () => void;
  /** The `data-testid` of the dialog; its buttons add `-back`, `-next` and `-close`. */
  readonly testId: string;
}

/**
 * A modal dialog for one step of several, with Back, Next and Close. Focus moves into the dialog
 * while it is open, Escape closes it, and everything is reachable from the keyboard.
 * @param props - The texts, the step's content and the handlers.
 * @returns The dialog element.
 */
export function StepDialog(props: StepDialogProps): ReactElement {
  const styles = useStyles();
  const closeNoteId = useId();
  const progress = useRef<HTMLSpanElement>(null);
  // A new step, or work that turned the buttons off, can take focus away; the progress line then takes it, so the
  // keyboard and a screen reader stay in the dialog.
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) {
      progress.current?.focus();
    }
  }, [props.progress, props.busy]);
  return (
    <Dialog
      open
      modalType="modal"
      onOpenChange={(_event, data) => {
        if (!data.open && !props.busy) {
          props.onClose();
        }
      }}
    >
      <DialogSurface
        className={mergeClasses(styles.surface, props.width === 'wide' && styles.wide)}
        data-testid={props.testId}
      >
        <DialogBody className={styles.body}>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogContent className={styles.content} aria-busy={props.busy}>
            <span ref={progress} tabIndex={-1} className={styles.progress}>
              {props.progress}
            </span>
            {props.children}
          </DialogContent>
          {props.closeNote !== null && (
            <DialogActions position="start">
              <span id={closeNoteId} className={styles.closeNote}>
                {props.closeNote}
              </span>
            </DialogActions>
          )}
          <DialogActions>
            {props.closeLabel !== null && (
              <ActionButton
                label={props.closeLabel}
                kind="close"
                testId={`${props.testId}-close`}
                onClick={props.onClose}
                disabled={props.busy}
                {...(props.closeNote === null ? {} : { describedBy: closeNoteId })}
              />
            )}
            {props.onBack !== null && (
              <ActionButton
                label={props.backLabel}
                kind="back"
                testId={`${props.testId}-back`}
                onClick={props.onBack}
                disabled={props.busy}
              />
            )}
            <ActionButton
              label={props.nextLabel}
              testId={`${props.testId}-next`}
              onClick={props.onNext}
              kind={props.lastStep ? 'finish' : 'next'}
              disabled={props.nextDisabled || props.busy}
            />
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
