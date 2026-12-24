// ------------------------------
// save-and-close.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The failed-save notice and the close prompt: Save, Discard or Cancel when a close would lose
 * changes (H1.6.3, H1.6.5). Both read the open budget; neither moves focus on its own.
 */

import { useEffect, useState, type ReactElement } from 'react';

import { SAVE_TRIGGER } from '@folio/host-api';

import { describeSaveFailure } from '../session/session-messages.js';
import { ConfirmDialog, NoticeBar } from '../ui/fluent/index.js';
import { useAppServices, type AppServices } from './app-services.js';
import {
  CLOSE_TARGET,
  clearCloseRequest,
  requestClose,
  showNoFile,
  type CloseTarget,
} from './app-state.js';
import { SAVE_TEXT } from './save-text.js';
import { testIds } from './test-ids.js';
import { useAppState } from './use-app-state.js';
import { useOpenBudget } from './use-open-budget.js';

/**
 * Say that the last save wrote nothing, and why, until a save succeeds; offer to try again.
 * @returns The notice, or nothing while the last save succeeded or one is running.
 */
export function SaveNotice(): ReactElement | null {
  const { documents } = useAppServices();
  const open = useOpenBudget();
  // The bar stays while a retry runs, with its button disabled but focusable, so focus stays put.
  const failure = open?.state.saveFailure ?? null;
  if (open === null || failure === null) {
    return null;
  }
  const text = describeSaveFailure(failure);
  return (
    <NoticeBar
      title={text.title}
      message={text.message}
      testId={testIds.topBar.saveNotice}
      action={{
        label: SAVE_TEXT.retry,
        disabled: open.state.saving,
        onClick: () => {
          void documents.requestSave(SAVE_TRIGGER.manual);
        },
      }}
    />
  );
}

/**
 * Close the app or the open file now: the app quits through the host, which releases the locks;
 * the file drops its model, releases its lock and leaves no file name in the top bar.
 * @param services - The host, the app state and the open budget.
 * @param target - What to close.
 */
async function closeWithoutAsking(
  services: Pick<AppServices, 'host' | 'store' | 'documents'>,
  target: CloseTarget,
): Promise<void> {
  if (target === CLOSE_TARGET.app) {
    await services.host.quit();
    return;
  }
  await services.documents.close();
  services.store.setState(showNoFile);
}

/**
 * Carry out the close requests: hold the host's close while there is unsaved work, wait for a
 * running save, then close, or ask first when changes would be lost. A save that fails keeps the
 * file open and shows the notice.
 * @returns The prompt while it asks, nothing otherwise.
 */
export function ClosePrompt(): ReactElement | null {
  const { host, store, documents } = useAppServices();
  const { closeRequest } = useAppState(store);
  const open = useOpenBudget();
  const [asking, setAsking] = useState<CloseTarget | null>(null);
  const guarded = open !== null && (open.state.dirty || open.state.saving);

  useEffect(() => {
    host.setCloseGuard(guarded).catch(() => undefined);
  }, [host, guarded]);

  useEffect(
    () =>
      host.onCloseRequested(() => {
        store.setState((state) => requestClose(state, CLOSE_TARGET.app));
      }),
    [host, store],
  );

  const finish = (target: CloseTarget): Promise<void> =>
    closeWithoutAsking({ host, store, documents }, target);

  useEffect(() => {
    if (closeRequest === null) {
      return;
    }
    store.setState(clearCloseRequest);
    const settle = async (): Promise<void> => {
      await documents.settled();
      if (documents.current?.store.getState().dirty === true) {
        // No autosave writes while the person decides, so Discard cannot race a write.
        documents.holdTimedSaves(true);
        setAsking(closeRequest);
      } else {
        await closeWithoutAsking({ host, store, documents }, closeRequest);
      }
    };
    void settle();
  }, [closeRequest, host, store, documents]);

  if (asking === null) {
    return null;
  }
  const saveThenClose = async (): Promise<void> => {
    setAsking(null);
    const saved = await documents.requestSave(SAVE_TRIGGER.close);
    if (saved?.ok === false) {
      documents.holdTimedSaves(false);
      return;
    }
    await finish(asking);
  };
  const discard = async (): Promise<void> => {
    setAsking(null);
    // Drop the model and wait for any write before the host quits and releases the lock.
    await documents.close();
    store.setState(showNoFile);
    if (asking === CLOSE_TARGET.app) {
      await host.quit();
    }
  };
  return (
    <ConfirmDialog
      open
      title={SAVE_TEXT.closeTitle}
      message={SAVE_TEXT.closeMessage}
      confirmLabel={SAVE_TEXT.closeSave}
      confirmIcon="save"
      cancelLabel={SAVE_TEXT.closeCancel}
      alternative={{
        label: SAVE_TEXT.closeDiscard,
        onSelect: () => {
          void discard();
        },
      }}
      onConfirm={() => {
        void saveThenClose();
      }}
      onCancel={() => {
        setAsking(null);
        documents.holdTimedSaves(false);
      }}
      testId={testIds.dialog.closePrompt}
    />
  );
}
