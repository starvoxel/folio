// ------------------------------
// index.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The public entry point of the Fluent layer: the components and themes the rest of the renderer uses (AD-15). */

export { ActionButton, type ActionButtonProps } from './action-button.js';
export { AppIcon, type AppIconName } from './icons.js';
export {
  AppNavigation,
  type AppNavigationItem,
  type AppNavigationProps,
} from './app-navigation.js';
export { AppRoot, type AppRootProps } from './app-root.js';
export { AppShell, type AppShellProps } from './app-shell.js';
export { ChoiceGroup, type Choice, type ChoiceGroupProps } from './choice-group.js';
export { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog.js';
export { useEffectiveTheme, type EffectiveTheme } from './effective-theme.js';
export { Card, Page, SecondaryText, type CardProps, type PageProps } from './page-layout.js';
export {
  TopBar,
  type MonthOption,
  type TopBarCommand,
  type TopBarMenuItem,
  type TopBarProps,
} from './top-bar.js';
