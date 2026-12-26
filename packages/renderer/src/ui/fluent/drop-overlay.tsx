// ------------------------------
// drop-overlay.tsx
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A layer over the whole window that says what dropping the dragged files will do. */

import type { ReactElement } from 'react';

import { makeStyles, mergeClasses, Portal, Text, tokens } from '@fluentui/react-components';
import { DocumentAdd48Regular, DocumentDismiss48Regular } from '@fluentui/react-icons';

// Fluent draws dialogs at 1000000, and files can be dropped while one is open.
const ABOVE_DIALOGS = 1000001;
const ICON_SIZE = '96px';

const useStyles = makeStyles({
  // The drag goes on to what is underneath, so showing the layer never ends the drag.
  layer: {
    position: 'fixed',
    inset: 0,
    zIndex: ABOVE_DIALOGS,
    pointerEvents: 'none',
    boxSizing: 'border-box',
    padding: tokens.spacingHorizontalXXL,
    backgroundColor: `color-mix(in srgb, ${tokens.colorNeutralBackground1} 94%, transparent)`,
  },
  frame: {
    height: '100%',
    boxSizing: 'border-box',
    padding: tokens.spacingHorizontalXXL,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    rowGap: tokens.spacingVerticalM,
    textAlign: 'center',
    border: `${tokens.strokeWidthThickest} dashed ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusXLarge,
    color: tokens.colorNeutralForeground2,
  },
  accepted: {
    border: `${tokens.strokeWidthThickest} dashed ${tokens.colorBrandStroke1}`,
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  acceptedIcon: {
    color: tokens.colorBrandForeground1,
  },
  title: {
    color: tokens.colorNeutralForeground1,
  },
});

/** Properties of `DropOverlay`. */
export interface DropOverlayProps {
  /** Whether dropping does something: a plus sign when true, a cross when false. */
  readonly accepts: boolean;
  readonly title: string;
  readonly note: string;
  readonly testId: string;
}

/**
 * Cover the window while files are dragged over it, above any dialog. It takes no clicks or drops
 * itself.
 * @param props - The texts and whether the drop is taken.
 * @returns The layer element.
 */
export function DropOverlay(props: DropOverlayProps): ReactElement {
  const styles = useStyles();
  const Icon = props.accepts ? DocumentAdd48Regular : DocumentDismiss48Regular;
  return (
    <Portal>
      <div className={styles.layer} role="status" data-testid={props.testId}>
        <div className={mergeClasses(styles.frame, props.accepts && styles.accepted)}>
          <Icon
            aria-hidden
            className={mergeClasses(styles.icon, props.accepts && styles.acceptedIcon)}
          />
          <Text size={700} weight="semibold" className={styles.title}>
            {props.title}
          </Text>
          <Text size={400}>{props.note}</Text>
        </div>
      </div>
    </Portal>
  );
}
