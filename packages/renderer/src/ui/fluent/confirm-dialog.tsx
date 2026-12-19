// ------------------------------
// confirm-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The shared modal confirmation: a title, a message, confirm and cancel buttons and an optional
 * third choice between them. Escape cancels.
 */

import type { ReactElement } from 'react';

import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from '@fluentui/react-components';

/** Properties of `ConfirmDialog`. */
export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly onConfirm: () => void;
  /** Called by the cancel button, by Escape and by a click outside the dialog. */
  readonly onCancel: () => void;
  /** The `data-testid` of the dialog; its buttons add `-confirm`, `-cancel` and `-alternative`. */
  readonly testId: string;
  /** A third choice, such as Discard beside Save and Cancel. */
  readonly alternative?: { readonly label: string; readonly onSelect: () => void };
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
            <Button
              appearance="secondary"
              onClick={props.onCancel}
              data-testid={`${props.testId}-cancel`}
            >
              {props.cancelLabel}
            </Button>
            {props.alternative === undefined ? null : (
              <Button
                appearance="secondary"
                onClick={props.alternative.onSelect}
                data-testid={`${props.testId}-alternative`}
              >
                {props.alternative.label}
              </Button>
            )}
            <Button
              appearance="primary"
              onClick={props.onConfirm}
              data-testid={`${props.testId}-confirm`}
            >
              {props.confirmLabel}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
