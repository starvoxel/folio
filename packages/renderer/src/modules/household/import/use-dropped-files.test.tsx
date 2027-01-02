// ------------------------------
// use-dropped-files.test.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { fixedClock, localDate } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost, type FileRef } from '@folio/host-api';
import { cleanup, render } from '@testing-library/react';
import { useLayoutEffect, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppServicesProvider } from '../../../app/app-services.js';
import { createAppStore } from '../../../app/app-state.js';
import { createDocumentController } from '../../../session/document-controller.js';
import { createHostSession } from '../../../session/host-session.js';
import { useDroppedFiles } from './use-dropped-files.js';

const FILES: readonly FileRef[] = [{ path: '/data/bank.csv', name: 'bank.csv' }];

afterEach(cleanup);

describe('useDroppedFiles', () => {
  describe('aDropAsSoonAsTheComponentIsOnThePage', () => {
    it('isNotLost', () => {
      const host = createMockHost();
      const clock = fixedClock(localDate('2027-01-01'));
      const onDropped = vi.fn();
      const Listener = (): null => {
        useDroppedFiles(onDropped);
        return null;
      };
      // A parent's layout effect runs once the page shows the child, before the browser paints.
      const Dropping = (): ReactElement => {
        useLayoutEffect(() => {
          host.controls.emitFilesDropped(FILES);
        }, []);
        return <Listener />;
      };
      render(
        <AppServicesProvider
          services={{
            host,
            store: createAppStore(clock),
            cspNonce: undefined,
            formFactor: 'desktop',
            input: { pointer: 'fine', hover: true },
            clock,
            ids: () => 'aaaaaaaa-0000-4000-8000-000000000001',
            documents: createDocumentController(
              createHostSession(host, SHIPPED_REGISTRY),
              SHIPPED_REGISTRY,
              [],
            ),
          }}
        >
          <Dropping />
        </AppServicesProvider>,
      );
      expect(onDropped).toHaveBeenCalledWith(FILES);
    });
  });
});
