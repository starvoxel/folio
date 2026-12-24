// ------------------------------
// icon-button.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { IconButton } from './icon-button.js';

afterEach(cleanup);

describe('IconButton', () => {
  describe('defaultState', () => {
    it('isNamedByItsLabelAndShowsNoText', () => {
      render(
        <IconButton icon="delete" label="Remove Everyday" onClick={() => undefined} testId="x" />,
      );
      expect(screen.getByRole('button', { name: 'Remove Everyday' }).textContent).toBe('');
    });
  });
});
