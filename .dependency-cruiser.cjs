// ------------------------------
// .dependency-cruiser.cjs
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The package boundary rules of AD-14, as dependency-cruiser fitness functions.
 *
 * Paths are matched without a leading anchor so the architecture tests can run the same rules
 * over small fixture trees (tests/architecture/fixtures) that mirror the real layout.
 */

const CORE = '(^|/)packages/core/src/';
const HOST_API = '(^|/)packages/host-api/src/';
const RENDERER = '(^|/)packages/renderer/src/';
const DESKTOP = '(^|/)apps/desktop/src/';
const SCREENS = '(^|/)packages/renderer/src/screens/';
const LAYOUT = '(^|/)packages/renderer/src/layout/';
// The React glue that reads the layout: the one hook that measures the width and shares it.
const LAYOUT_CONTEXT = '(^|/)packages/renderer/src/app/layout-context';
const SHARED = '(^|/)packages/core/src/shared/';
const MODULES = '(^|/)packages/core/src/modules/';
// The modules' halves in the user interface, each registering itself with the UI module host.
const UI_MODULES = '(^|/)packages/renderer/src/modules/';
// A module's one published file, the only part of it another module may import (AD-3).
const PUBLISHED = '(^|/)packages/core/src/modules/[^/]+/published\\.ts$';
// A unit test is any test file outside the folders reserved for the other kinds, so it can sit next
// to any module, including the helpers under tests/support (tests/architecture/support/test-kinds.ts
// holds the same definition for the test runner and the placement check).
const UNIT_TEST_FILES = '\\.test\\.tsx?$';
// The architecture fixtures pose as production code, so they are not one of the other kinds.
const OTHER_KINDS = '(^|/)tests/(architecture/(?!fixtures/)|integration/|e2e/)';
// Build output and dependencies are not source.
const NOT_SOURCE = '(^|/)(node_modules|dist|out|release|coverage|test-results|playwright-report)/';
/** @param {string[]} [alsoNot] - More paths that are not wanted. @returns {object} A `from` clause. */
const unitTests = (alsoNot = []) => ({
  path: UNIT_TEST_FILES,
  pathNot: [OTHER_KINDS, NOT_SOURCE, ...alsoNot],
});
// Node modules that reach the real file system, the network or other processes; a unit test that
// needs one is an integration test.
const REAL_IO =
  '^(node:)?(fs|fs/promises|child_process|net|tls|dgram|dns|dns/promises|http|https|http2|worker_threads|cluster|sqlite|inspector|inspector/promises)$';

// Test files and the tests/ tree, except the architecture fixtures, which pose as production code.
const TEST_FILES = ['\\.test\\.tsx?$', '\\.e2e\\.ts$', '(^|/)tests/(?!architecture/fixtures/)'];

const NODE_BUILT_INS = { dependencyTypes: ['core'] };
const REACT = '(^|node_modules/)(react|react-dom|@types/react|@types/react-dom)(/|$)';
const ELECTRON = '(^|node_modules/)electron(/|$)';
const FLUENT = '(^|node_modules/)@fluentui/';
const PLAYWRIGHT = '(^|node_modules/)(playwright|playwright-core|@playwright/test)(/|$)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'core-imports-nothing-from-node',
      comment: 'AD-14: the core never imports Node. It also has no Node types (see its tsconfig).',
      severity: 'error',
      from: { path: CORE },
      to: NODE_BUILT_INS,
    },
    {
      name: 'core-imports-no-ui-or-host',
      comment: 'AD-14: the core never imports React, Electron or the DOM-bound packages.',
      severity: 'error',
      from: { path: CORE },
      to: { path: [REACT, ELECTRON, FLUENT, HOST_API, RENDERER, DESKTOP] },
    },
    {
      name: 'shared-core-imports-no-module',
      comment: 'AD-2: the shared core never imports a module, so it cannot come to depend on one.',
      severity: 'error',
      from: { path: SHARED },
      to: { path: MODULES },
    },
    {
      name: 'only-startup-imports-modules',
      comment:
        'AD-2: modules register themselves, so only a startup list and the public index name one.',
      severity: 'error',
      from: {
        path: [CORE, RENDERER],
        pathNot: [
          MODULES,
          UI_MODULES,
          UNIT_TEST_FILES,
          '(^|/)packages/core/src/(startup|index)\\.ts$',
          '(^|/)packages/renderer/src/ui-startup\\.ts$',
        ],
      },
      to: { path: [MODULES, UI_MODULES] },
    },
    {
      name: 'only-the-app-entry-imports-a-startup-list',
      comment:
        'AD-2: the lists of modules are read where the app and its save worker start, and passed on.',
      severity: 'error',
      from: {
        path: [CORE, HOST_API, RENDERER, DESKTOP],
        pathNot: [
          UNIT_TEST_FILES,
          // Only tests use it.
          '(^|/)packages/core/src/file/fixture-module\\.ts$',
          '(^|/)packages/renderer/src/app/mount-app\\.tsx$',
          '(^|/)packages/renderer/src/session/save-worker\\.ts$',
        ],
      },
      to: {
        path: '(^|/)packages/(core/src/startup|renderer/src/ui-startup)\\.ts$',
        // The index reads it for the types the modules add; a type-only import starts nothing.
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'module-imports-only-published-files-of-others',
      comment:
        'AD-3: a module reads another only through its published file, so its internals can change freely.',
      severity: 'error',
      from: { path: '(^|/)packages/core/src/modules/([^/]+)/' },
      to: {
        path: MODULES,
        pathNot: ['(^|/)packages/core/src/modules/$2/', PUBLISHED],
      },
    },
    {
      name: 'host-api-imports-no-ui-or-apps',
      comment: 'AD-19: the host interface depends on the core only.',
      severity: 'error',
      from: { path: HOST_API },
      to: { path: [REACT, ELECTRON, FLUENT, RENDERER, DESKTOP] },
    },
    {
      name: 'host-api-imports-nothing-from-node',
      comment: 'AD-19: the interface and its mock run in a browser too.',
      severity: 'error',
      from: { path: HOST_API },
      to: NODE_BUILT_INS,
    },
    {
      name: 'renderer-imports-no-electron-or-node',
      comment: 'AD-14: the renderer reaches the system only through HostApi.',
      severity: 'error',
      from: { path: RENDERER },
      to: { path: [ELECTRON, DESKTOP] },
    },
    {
      name: 'renderer-imports-nothing-from-node',
      comment: 'AD-14: the renderer never imports Node built-ins.',
      severity: 'error',
      from: { path: RENDERER },
      to: NODE_BUILT_INS,
    },
    {
      name: 'preload-reaches-no-core-code',
      comment:
        'AD-18: a sandboxed preload loads only Electron, and a library the core uses may need Node.',
      severity: 'error',
      from: { path: '(^|/)apps/desktop/src/preload/', pathNot: UNIT_TEST_FILES },
      to: { path: CORE, reachable: true },
    },
    {
      name: 'main-process-imports-no-react',
      comment: 'AD-14: the Electron main process never imports React or the renderer.',
      severity: 'error',
      from: { path: DESKTOP },
      to: { path: [REACT, FLUENT, RENDERER] },
    },
    {
      name: 'fluent-only-under-ui-fluent',
      comment: 'AD-15: Fluent UI is imported only under renderer/src/ui/fluent/.',
      severity: 'error',
      from: { pathNot: '(^|/)packages/renderer/src/ui/fluent/' },
      to: { path: FLUENT },
    },
    {
      name: 'screens-do-not-know-the-layout',
      comment:
        'AD-21: screens describe content and never positions or widths, so they import neither the layout modules nor the hook that reads the width.',
      severity: 'error',
      from: { path: SCREENS },
      to: { path: [LAYOUT, LAYOUT_CONTEXT] },
    },
    {
      name: 'layout-logic-is-framework-neutral',
      comment:
        'AD-21: the profile, width-class and resolver logic is pure; it imports no React, Fluent, Electron or app code.',
      severity: 'error',
      from: { path: LAYOUT },
      to: {
        path: [REACT, FLUENT, ELECTRON, DESKTOP, '(^|/)packages/renderer/src/(app|screens|ui)/'],
      },
    },
    {
      name: 'unit-tests-import-no-electron-or-driver',
      comment: 'AD-14: unit tests import neither Electron nor Playwright.',
      severity: 'error',
      from: unitTests(),
      to: { path: [ELECTRON, PLAYWRIGHT] },
    },
    {
      name: 'unit-tests-import-no-real-io',
      comment:
        'AD-14: a unit test touches no real file system, network or process; one that needs to is an integration test.',
      severity: 'error',
      from: unitTests(),
      to: { dependencyTypes: ['core'], path: REAL_IO },
    },
    {
      name: 'unit-tests-import-no-host-adapters',
      comment:
        'AD-14: only the desktop app tests its own pure modules; no other unit test reaches into it.',
      severity: 'error',
      from: unitTests([DESKTOP]),
      to: { path: DESKTOP },
    },
    {
      name: 'no-production-import-of-tests',
      comment: 'AD-14: test files stay out of builds, so no production file imports one.',
      severity: 'error',
      from: { pathNot: TEST_FILES },
      to: { path: TEST_FILES },
    },
    {
      name: 'packages-do-not-import-apps',
      comment: 'AD-14: apps depend on packages, never the other way around.',
      severity: 'error',
      from: { path: '(^|/)packages/' },
      to: { path: '(^|/)apps/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)tests/architecture/fixtures/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
    skipAnalysisNotInRules: true,
  },
};
