// ------------------------------
// table-styles.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The header styles every app table shares, so the Accounts list and the setup lists match. */

import { makeStyles, tokens } from '@fluentui/react-components';

/** Styles of a table's header row and its cells. */
export const useTableStyles = makeStyles({
  header: {
    backgroundColor: tokens.colorNeutralBackground3,
  },
  headerCell: {
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground2,
    borderBottom: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
  },
});
