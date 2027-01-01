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

import { CATEGORY_TEMPLATES, INCOME_CATEGORY_ID, TEMPLATE_IDS } from '@folio/core';

import { householdIds } from './test-ids.js';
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
  NO_CATEGORIES,
  type CategoryDraft,
} from './setup-categories.js';
import { SETUP_TEXT } from '../../setup/setup-messages.js';
import { CATEGORY_FAILURE_TEXT, HOUSEHOLD_TEXT, TEMPLATE_LABEL } from './messages.js';
import type { ModuleScreenProps } from '../../setup/steps/step-props.js';

/**
 * @param props - The draft, the id source and the handler.
 * @returns The template choice and the categories to review.
 */
export function CategoriesStep(props: ModuleScreenProps): ReactElement {
  const draft = props.draft.household ?? NO_CATEGORIES;
  const onChange = (household: CategoryDraft): void => {
    props.onChange({ ...props.draft, household });
  };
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
        label={HOUSEHOLD_TEXT.templateLabel}
        choices={TEMPLATE_IDS.map((template) => ({
          value: template,
          label: TEMPLATE_LABEL[template],
          description: CATEGORY_TEMPLATES[template].description,
          testId: householdIds.setup.templateOption(template),
        }))}
        value={draft.template}
        onChange={(template) => {
          onChange(chooseTemplate(template, props.ids));
        }}
        testId={householdIds.setup.template}
      />
      {draft.template === null ? (
        <SecondaryText>{HOUSEHOLD_TEXT.noTemplate}</SecondaryText>
      ) : (
        <>
          <EditableCheckList
            label={HOUSEHOLD_TEXT.categoriesList}
            testId={householdIds.setup.categories}
            items={draft.categories.map((category) => ({
              id: category.id,
              name: category.name,
              on: category.enabled,
              locked: category.id === INCOME_CATEGORY_ID,
              indented: category.parentId !== null,
              toggleLabel: HOUSEHOLD_TEXT.useCategory(category.name),
              nameLabel: HOUSEHOLD_TEXT.categoryNameOf(category.name),
              removeLabel: SETUP_TEXT.removeNamed(category.name),
              toggleTestId: householdIds.setup.categoryToggle(category.id),
              nameTestId: householdIds.setup.categoryName(category.id),
              removeTestId: householdIds.setup.categoryRemove(category.id),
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
          <FieldGroup label={HOUSEHOLD_TEXT.addCategoryTitle}>
            <FieldGrid>
              <TextField
                label={HOUSEHOLD_TEXT.categoryName}
                value={name}
                onChange={setNameText}
                onEnter={add}
                error={error}
                testId={householdIds.setup.newCategoryName}
              />
              <SelectField
                label={HOUSEHOLD_TEXT.categoryParent}
                options={[
                  { value: '', label: HOUSEHOLD_TEXT.noParent },
                  ...mains.map((category) => ({ value: category.id, label: category.name })),
                ]}
                value={parent}
                onChange={setParent}
                testId={householdIds.setup.newCategoryParent}
              />
            </FieldGrid>
            <div>
              <ActionButton
                label={SETUP_TEXT.add}
                kind="add"
                testId={householdIds.setup.newCategoryAdd}
                onClick={add}
              />
            </div>
          </FieldGroup>
        </>
      )}
    </>
  );
}
