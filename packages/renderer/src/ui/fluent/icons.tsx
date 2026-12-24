// ------------------------------
// icons.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The icons the app uses, by what they mean. They are decorative; the control around one carries
 * the name.
 */

import type { ReactElement } from 'react';

import {
  Add24Regular,
  Archive24Regular,
  ArchiveArrowBack24Regular,
  ArrowLeft24Regular,
  ArrowRight24Regular,
  ArrowImport24Regular,
  ArrowRedo24Regular,
  ArrowReset24Regular,
  ArrowTrendingLines24Regular,
  ArrowUndo24Regular,
  BuildingBank24Regular,
  Checkmark24Regular,
  Copy24Regular,
  Delete24Regular,
  Dismiss24Regular,
  Edit24Regular,
  Home24Regular,
  Link24Regular,
  LinkDismiss24Regular,
  MoreHorizontal24Regular,
  Navigation24Regular,
  Receipt24Regular,
  Save24Regular,
  Settings24Regular,
  TextBulletListSquare24Regular,
  DataPie24Regular,
} from '@fluentui/react-icons';

/** The icons the app shell uses, by what they mean. */
export type AppIconName =
  | 'overview'
  | 'transactions'
  | 'reporting'
  | 'netWorth'
  | 'accounts'
  | 'rules'
  | 'settings'
  | 'menu'
  | 'more'
  | 'undo'
  | 'redo'
  | 'import'
  | 'back'
  | 'next'
  | 'finish'
  | 'dismiss'
  | 'add'
  | 'copy'
  | 'edit'
  | 'save'
  | 'delete'
  | 'archive'
  | 'unarchive'
  | 'reset'
  | 'pair'
  | 'unpair';

/**
 * Draw one of the app's icons. Icons are decorative here: the control that holds one carries the
 * accessible name.
 * @param props - Which icon to draw.
 * @param props.name - The icon's meaning.
 * @returns The icon element.
 */
export function AppIcon(props: { readonly name: AppIconName }): ReactElement {
  switch (props.name) {
    case 'overview':
      return <Home24Regular aria-hidden />;
    case 'transactions':
      return <Receipt24Regular aria-hidden />;
    case 'reporting':
      return <DataPie24Regular aria-hidden />;
    case 'netWorth':
      return <ArrowTrendingLines24Regular aria-hidden />;
    case 'accounts':
      return <BuildingBank24Regular aria-hidden />;
    case 'rules':
      return <TextBulletListSquare24Regular aria-hidden />;
    case 'settings':
      return <Settings24Regular aria-hidden />;
    case 'menu':
      return <Navigation24Regular aria-hidden />;
    case 'more':
      return <MoreHorizontal24Regular aria-hidden />;
    case 'undo':
      return <ArrowUndo24Regular aria-hidden />;
    case 'redo':
      return <ArrowRedo24Regular aria-hidden />;
    case 'import':
      return <ArrowImport24Regular aria-hidden />;
    case 'back':
      return <ArrowLeft24Regular aria-hidden />;
    case 'next':
      return <ArrowRight24Regular aria-hidden />;
    case 'finish':
      return <Checkmark24Regular aria-hidden />;
    case 'dismiss':
      return <Dismiss24Regular aria-hidden />;
    case 'add':
      return <Add24Regular aria-hidden />;
    case 'copy':
      return <Copy24Regular aria-hidden />;
    case 'edit':
      return <Edit24Regular aria-hidden />;
    case 'save':
      return <Save24Regular aria-hidden />;
    case 'delete':
      return <Delete24Regular aria-hidden />;
    case 'archive':
      return <Archive24Regular aria-hidden />;
    case 'unarchive':
      return <ArchiveArrowBack24Regular aria-hidden />;
    case 'reset':
      return <ArrowReset24Regular aria-hidden />;
    case 'pair':
      return <Link24Regular aria-hidden />;
    case 'unpair':
      return <LinkDismiss24Regular aria-hidden />;
  }
}
