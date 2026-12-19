// ------------------------------
// confirm-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The shared modal confirmation: a title, a message, and confirm and cancel buttons. Escape cancels. */

import type { ReactElement } from 'react';

import {
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from '@fluentui/react-components';

import { ActionButton } from './action-button.js';

/** Properties of `ConfirmDialog`. */
export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** `delete` when confirming removes something, matching the button that opened the dialog. */
  readonly confirmKind?: 'delete';
  readonly onConfirm: () => void;
  /** Called by the cancel button, by Escape and by a click outside the dialog. */
  readonly onCancel: () => void;
  /** The `data-testid` of the dialog; its buttons add `-confirm` and `-cancel`. */
  readonly testId: string;
}

/**
 * A modal confirmation: a title, a message, and a confirm and a cancel button. Focus moves into
 * the dialog while it is open, and Escape cancels.
 * @param props - The texts, the state and the handlers.
 * @returns The dialog element.
 */
export function ConfirmDialog(props: ConfirmDialogProps): ReactElement {
  return (
    <Dialog
      open={props.open}
      modalType="modal"
      onOpenChange={(_event, data) => {
        if (!data.open) {
          props.onCancel();
        }
      }}
    >
      <DialogSurface data-testid={props.testId}>
        <DialogBody>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogContent>{props.message}</DialogContent>
          <DialogActions>
            <ActionButton
              label={props.cancelLabel}
              kind="cancel"
              onClick={props.onCancel}
              testId={`${props.testId}-cancel`}
            />
            {props.confirmKind === undefined ? (
              <ActionButton
                label={props.confirmLabel}
                emphasis="primary"
                onClick={props.onConfirm}
                testId={`${props.testId}-confirm`}
              />
            ) : (
              <ActionButton
                label={props.confirmLabel}
                kind={props.confirmKind}
                onClick={props.onConfirm}
                testId={`${props.testId}-confirm`}
              />
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
