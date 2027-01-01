// ------------------------------
// mapping-content.tsx
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The import dialog's step that asks what the columns of an unknown file are (I1.4). */

import { useEffect, useRef, type ReactElement } from 'react';

import { describeImportFailure, hasUnlistedColumn } from '@folio/core';

import { householdIds } from '../test-ids.js';
import {
  DetailList,
  ErrorBanner,
  FieldGrid,
  SecondaryText,
  SwitchField,
  VirtualTable,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import {
  AmountFields,
  DateFields,
  DescriptionFields,
  NameField,
  OtherFields,
  type FieldsProps,
} from '../settings/profile-fields.js';
import type { ProfileForm } from '../settings/profile-form.js';
import { PROFILE_TEXT } from '../settings/settings-messages.js';
import type { MappingStep } from './import-flow.js';
import { IMPORT_TEXT, MAPPING_TEXT } from './import-messages.js';
import { shownColumns } from './mapping-step.js';

const NAME_KEY = 'name';

const SAMPLE_COLUMNS: readonly VirtualColumn[] = [
  { key: NAME_KEY, title: MAPPING_TEXT.column },
  ...MAPPING_TEXT.sampleRows.map((title, index) => ({ key: String(index), title })),
];

/** Properties of `MappingContent`. */
export interface MappingContentProps {
  readonly step: MappingStep;
  readonly onChange: (changes: Partial<ProfileForm>) => void;
}

/**
 * The file's columns with samples of what they hold, and a field for each thing a format says.
 * @param props - The step and the handler.
 * @returns The step's content.
 */
export function MappingContent(props: MappingContentProps): ReactElement {
  const { step, onChange } = props;
  const { form, problems, unreadable } = step;
  const { table, name } = step.file;
  const ids = householdIds.importCsv.mapping;
  const columns = shownColumns(table, form.hasHeaderRow);
  const isStopped = unreadable !== null || Object.keys(problems).length > 0;
  const stopped = useRef<HTMLDivElement>(null);
  // Next stays in reach however far the step is scrolled, so what stopped it is brought into view.
  useEffect(() => {
    if (isStopped) {
      stopped.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [isStopped, problems, unreadable]);
  const fields: FieldsProps = { form, problems, ids, onChange };
  return (
    <>
      <SecondaryText>{MAPPING_TEXT.intro}</SecondaryText>
      <DetailList
        items={[{ label: IMPORT_TEXT.file, value: name, testId: householdIds.importCsv.file }]}
      />
      <FieldGrid>
        <NameField {...fields} hint={MAPPING_TEXT.nameHint} />
      </FieldGrid>
      {table.preamble.length === 0 && (
        <SwitchField
          label={PROFILE_TEXT.hasHeaderRow}
          checked={form.hasHeaderRow}
          onChange={(hasHeaderRow) => {
            onChange({ hasHeaderRow });
          }}
          testId={ids.field('hasHeaderRow')}
        />
      )}
      <VirtualTable
        label={MAPPING_TEXT.samples}
        columns={SAMPLE_COLUMNS}
        rowCount={columns.length}
        rowAt={(index) => {
          const { name: columnName = '', samples = [] } = columns[index] ?? {};
          return {
            id: String(index),
            cells: { [NAME_KEY]: columnName, ...Object.fromEntries(samples.entries()) },
          };
        }}
        testId={ids.samples}
      />
      {form.hasHeaderRow && hasUnlistedColumn(table) && (
        <SecondaryText>{MAPPING_TEXT.unlisted}</SecondaryText>
      )}
      <DateFields {...fields} />
      <DescriptionFields {...fields} />
      <AmountFields {...fields} />
      <OtherFields {...fields} />
      <div ref={stopped}>
        {unreadable !== null && (
          <ErrorBanner
            message={MAPPING_TEXT.unreadable(describeImportFailure(unreadable))}
            testId={ids.unreadable}
          />
        )}
        <div role="status" data-testid={ids.notReady}>
          {Object.keys(problems).length > 0 && (
            <SecondaryText>{MAPPING_TEXT.notReady}</SecondaryText>
          )}
        </div>
      </div>
    </>
  );
}
