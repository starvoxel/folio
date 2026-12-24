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
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from '@fluentui/react-components';

import { ActionButton } from './action-button.js';
import type { AppIconName } from './icons.js';

/** Properties of `ConfirmDialog`. */
export type ConfirmDialogProps = ConfirmDialogBase &
  (
    | {
        /** `delete` when confirming removes something, matching the button that opened the dialog. */
        readonly confirmKind: 'delete';
        readonly confirmIcon?: never;
      }
    | {
        readonly confirmKind?: never;
        /** The icon of the confirm button, matching the button that opened the dialog. */
        readonly confirmIcon: AppIconName;
      }
  );

/** Properties of `ConfirmDialog` other than the confirm button's look. */
interface ConfirmDialogBase {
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
  /** A third choice that loses something, such as Discard changes beside Save and Cancel. */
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
            <ActionButton
              label={props.cancelLabel}
              kind="cancel"
              onClick={props.onCancel}
              testId={`${props.testId}-cancel`}
            />
            {props.alternative === undefined ? null : (
              <ActionButton
                label={props.alternative.label}
                emphasis="danger"
                icon="delete"
                onClick={props.alternative.onSelect}
                testId={`${props.testId}-alternative`}
              />
            )}
            {props.confirmKind === undefined ? (
              <ActionButton
                label={props.confirmLabel}
                emphasis="primary"
                icon={props.confirmIcon}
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
