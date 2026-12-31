// ------------------------------
// index.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Fluent layer's public surface: the components and themes the renderer uses (AD-15). */

export {
  ActionButton,
  FILLED_BUTTON,
  type ActionButtonProps,
  type ActionKind,
} from './action-button.js';
export { IconButton, type IconButtonProps } from './icon-button.js';
export { AppIcon, type AppIconName } from './icons.js';
export {
  AppNavigation,
  type AppNavigationItem,
  type AppNavigationProps,
} from './app-navigation.js';
export { AppRoot, type AppRootProps } from './app-root.js';
export { AppShell, type AppShellProps } from './app-shell.js';
export { ChoiceGroup, type Choice, type ChoiceGroupProps } from './choice-group.js';
export { DropOverlay, type DropOverlayProps } from './drop-overlay.js';
export { DataTable, type DataColumn, type DataRow, type DataTableProps } from './data-table.js';
export {
  ButtonRow,
  CollapsedSection,
  DetailList,
  ErrorBanner,
  DividedSection,
  WarningBanner,
  WarningPanel,
  type DividedSectionProps,
  type WarningPanelProps,
  type CollapsedSectionProps,
  type DetailItem,
} from './details.js';
export { ConfirmDialog, type ConfirmDialogProps } from './confirm-dialog.js';
export { NoticeBar, type NoticeBarProps } from './notice-bar.js';
export { useEffectiveTheme, type EffectiveTheme } from './effective-theme.js';
export { Card, Page, SecondaryText, type CardProps, type PageProps } from './page-layout.js';
export {
  TopBar,
  type MonthOption,
  type TopBarCommand,
  type TopBarMenuItem,
  type TopBarProps,
} from './top-bar.js';
export {
  FieldGrid,
  FieldGroup,
  type FieldGroupProps,
  RowCheckbox,
  SelectField,
  SwitchField,
  TextField,
  type RowCheckboxProps,
  type SelectFieldProps,
  type SelectOption,
  type SwitchFieldProps,
  type TextFieldProps,
} from './form-fields.js';
export {
  CellActions,
  CellHint,
  CellText,
  RowMarks,
  VirtualTable,
  type RowMark,
  type VirtualColumn,
  type VirtualRow,
  type VirtualTableProps,
} from './virtual-table.js';
export { StepDialog, type StepDialogProps } from './step-dialog.js';
export {
  ItemTable,
  type ItemAction,
  type ItemColumn,
  type ItemRow,
  type ItemTableProps,
} from './item-table.js';
export {
  EditableCheckList,
  type EditableCheckItem,
  type EditableCheckListProps,
} from './item-lists.js';
