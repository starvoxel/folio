// ------------------------------
// icon-button.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A small button that shows only a well-known icon, for actions repeated on every row of a list. */

import type { ReactElement } from 'react';

import { Button, Tooltip } from '@fluentui/react-components';
import { Delete20Regular, Edit20Regular } from '@fluentui/react-icons';

/** The icons a row button can show; each is one people recognise without a word beside it. */
export type IconButtonIcon = 'edit' | 'delete';

// Rows are dense, so these are the 20 px icons rather than the 24 px ones `AppIcon` draws.
const ICON: Readonly<Record<IconButtonIcon, ReactElement>> = {
  edit: <Edit20Regular aria-hidden />,
  delete: <Delete20Regular aria-hidden />,
};

/** Properties of `IconButton`. */
export interface IconButtonProps {
  readonly icon: IconButtonIcon;
  /** The accessible name and the tooltip, naming the item, such as "Remove Everyday chequing". */
  readonly label: string;
  readonly onClick: () => void;
  readonly testId: string;
  /** Marks a toggle-like button as on, such as the edit button of the row being edited. */
  readonly pressed?: boolean;
}

/**
 * An icon-only button whose tooltip is its accessible name.
 * @param props - The icon, the label, the handler and the test id.
 * @returns The button element.
 */
export function IconButton(props: IconButtonProps): ReactElement {
  return (
    <Tooltip content={props.label} relationship="label">
      <Button
        appearance="subtle"
        icon={ICON[props.icon]}
        onClick={props.onClick}
        aria-pressed={props.pressed}
        data-testid={props.testId}
      />
    </Tooltip>
  );
}
