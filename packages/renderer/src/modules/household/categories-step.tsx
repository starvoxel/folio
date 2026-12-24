// ------------------------------
// categories-step.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The categories setup screen: the template choice and the review of its categories.
 */

import { useState, type ReactElement } from 'react';

import { CATEGORY_TEMPLATES, INCOME_CATEGORY_ID, TEMPLATE_IDS, type IdSource } from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import {
  ActionButton,
  ChoiceGroup,
  EditableCheckList,
  FieldGrid,
  FieldGroup,
  SecondaryText,
  SelectField,
  TextField,
} from '../../ui/fluent/index.js';
import {
  addDraftCategory,
  chooseTemplate,
  removeDraftCategory,
  renameDraftCategory,
  setCategoryEnabled,
} from '../../setup/setup-draft.js';
import { CATEGORY_FAILURE_TEXT, SETUP_TEXT, TEMPLATE_LABEL } from '../../setup/setup-messages.js';
import type { StepProps } from '../../setup/steps/step-props.js';

/**
 * @param props - The draft, the id source and the handler.
 * @returns The template choice and the categories to review.
 */
export function CategoriesStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
  const [name, setNameText] = useState('');
  const [parent, setParent] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const mains = draft.categories.filter((category) => category.parentId === null);

  const add = (): void => {
    const parentId = mains.find((category) => category.id === parent)?.id ?? null;
    const added = addDraftCategory(draft, name, parentId, props.ids);
    if (!added.ok) {
      setError(CATEGORY_FAILURE_TEXT[added.error]);
      return;
    }
    onChange(added.value);
    setError(undefined);
    setNameText('');
  };

  return (
    <>
      <ChoiceGroup
        label={SETUP_TEXT.templateLabel}
        choices={TEMPLATE_IDS.map((template) => ({
          value: template,
          label: TEMPLATE_LABEL[template],
          description: CATEGORY_TEMPLATES[template].description,
          testId: testIds.setup.templateOption(template),
        }))}
        value={draft.template}
        onChange={(template) => {
          onChange(chooseTemplate(draft, template, props.ids));
        }}
        testId={testIds.setup.template}
      />
      {draft.template === null ? (
        <SecondaryText>{SETUP_TEXT.noTemplate}</SecondaryText>
      ) : (
        <>
          <EditableCheckList
            label={SETUP_TEXT.categoriesList}
            testId={testIds.setup.categories}
            items={draft.categories.map((category) => ({
              id: category.id,
              name: category.name,
              on: category.enabled,
              locked: category.id === INCOME_CATEGORY_ID,
              indented: category.parentId !== null,
              toggleLabel: SETUP_TEXT.useCategory(category.name),
              nameLabel: SETUP_TEXT.categoryNameOf(category.name),
              removeLabel: SETUP_TEXT.removeNamed(category.name),
              toggleTestId: testIds.setup.categoryToggle(category.id),
              nameTestId: testIds.setup.categoryName(category.id),
              removeTestId: testIds.setup.categoryRemove(category.id),
              onToggle: (on) => {
                onChange(setCategoryEnabled(draft, category.id, on));
              },
              onRename: (renamed) => {
                onChange(renameDraftCategory(draft, category.id, renamed));
              },
              onRemove: () => {
                onChange(removeDraftCategory(draft, category.id));
              },
            }))}
          />
          <FieldGroup label={SETUP_TEXT.addCategoryTitle}>
            <FieldGrid>
              <TextField
                label={SETUP_TEXT.categoryName}
                value={name}
                onChange={setNameText}
                onEnter={add}
                error={error}
                testId={testIds.setup.newCategoryName}
              />
              <SelectField
                label={SETUP_TEXT.categoryParent}
                options={[
                  { value: '', label: SETUP_TEXT.noParent },
                  ...mains.map((category) => ({ value: category.id, label: category.name })),
                ]}
                value={parent}
                onChange={setParent}
                testId={testIds.setup.newCategoryParent}
              />
            </FieldGrid>
            <div>
              <ActionButton
                label={SETUP_TEXT.add}
                kind="add"
                testId={testIds.setup.newCategoryAdd}
                onClick={add}
              />
            </div>
          </FieldGroup>
        </>
      )}
    </>
  );
}
