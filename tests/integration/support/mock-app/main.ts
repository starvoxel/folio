// ------------------------------
// main.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// The entry the integration build uses instead of the shipped one (packages/renderer/src/main.tsx).
// It calls the same mountApp, with an in-memory host and a fixed clock, so the real renderer code
// runs in a real browser engine with nothing else around it.
import { fixedClock, localDate } from '@folio/core';
import { createMockHost, FORM_FACTORS, type InputStyle } from '@folio/host-api';
import { mountApp } from '@folio/renderer';

import '../../../support/window-types.js';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('The test page has no #root element');
}
// The layout tests choose the profile and the input style through the page address: `?profile=phone`
// and `?input=touch`. Only this test entry reads them; the shipped entry gets both from its host.
const query = new URLSearchParams(window.location.search);
const formFactor =
  FORM_FACTORS.find((candidate) => candidate === query.get('profile')) ?? 'desktop';
const input: InputStyle =
  query.get('input') === 'touch'
    ? { pointer: 'coarse', hover: false }
    : { pointer: 'fine', hover: true };
const host = createMockHost({ info: { automation: true, platform: 'linux', formFactor, input } });
// Only this test page exposes the mock's controls, so a test can answer its save dialog.
window.folioMockControls = host.controls;
await mountApp(host, container, { clock: fixedClock(localDate('2026-11-13')) });
