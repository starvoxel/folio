// ------------------------------
// accounts-content.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  activeModules,
  applyCommand,
  COMMAND_KIND,
  createBudget,
  fixedClock,
  id,
  localDate,
  money,
  type BudgetModel,
  type Command,
  type CommandContext,
  type CommandFailure,
  type IdSource,
  HOUSEHOLD_MODULE,
  NETWORTH_MODULE,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost } from '@folio/host-api';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef, useState, type ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { ACCOUNT_ACTION, BALANCE_INPUT_FAILURE } from '../accounts/account-view.js';
import { ACCOUNTS_TEXT, BALANCE_FAILURE_TEXT } from '../accounts/accounts-messages.js';
import { AppServicesProvider } from '../app/app-services.js';
import { createAppStore, showOpenFile, type AppStore } from '../app/app-state.js';
import { testIds } from '../app/test-ids.js';
import { IMPORT_ENTRY_TEXT } from '../modules/household/import/import-messages.js';
import { HOUSEHOLD_TEXT, TREATMENT_LABEL } from '../modules/household/messages.js';
import { accountFieldIds, householdIds } from '../modules/household/test-ids.js';
import { createDocumentController } from '../session/document-controller.js';
import { createHostSession } from '../session/host-session.js';
import { FILLED_BUTTON } from '../ui/fluent/index.js';
import { AccountsContent } from './accounts-content.js';
import { carriedMentioning } from '#tests/support/carried-modules.js';
import { ModulesProvider } from '../module-host/active-modules.js';
import { UI_REGISTRY } from '../ui-startup.js';

const today = localDate('2026-12-18');
const everyday = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const card = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const ids = testIds.accounts;
const fieldIds = accountFieldIds(ids.addForm.moduleField);
const added = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000003');
const nextIds: IdSource = () => added;

/**
 * @param months - The months a command must not change.
 * @returns What commands are checked against.
 */
function contextWith(months: CommandContext['lockedMonths'] = []): CommandContext {
  return {
    lockedMonths: months,
    carriedModules: {},
    registry: SHIPPED_REGISTRY,
  };
}

/**
 * @param commands - The commands to apply to a new budget.
 * @param modules - The modules switched on.
 * @returns The model after them.
 * @throws When a command is refused, which is a mistake in the test.
 */
function modelAfter(
  commands: readonly Command[],
  modules: readonly string[] = [HOUSEHOLD_MODULE, NETWORTH_MODULE],
): BudgetModel {
  return commands.reduce(
    (model, command) => {
      const applied = applyCommand(model, command, contextWith());
      if (!applied.ok) {
        throw new Error(`Refused: ${applied.error.code}`);
      }
      return applied.value.model;
    },
    createBudget('Plan', fixedClock(today), SHIPPED_REGISTRY, modules),
  );
}

const addEveryday: Command = {
  kind: COMMAND_KIND.addAccount,
  id: everyday,
  name: 'Everyday',
  type: 'chequing',
  household: { provider: 'Maple Bank' },
};
const addCard: Command = {
  kind: COMMAND_KIND.addAccount,
  id: card,
  name: 'Visa',
  type: 'creditCard',
};
const archiveCard: Command = { kind: COMMAND_KIND.archiveAccount, id: card, on: today };

/**
 * Holds the model as the open budget does, applying each command.
 * @param props - The starting model and the context commands are checked against.
 * @param props.initial - The model to start from.
 * @param props.context - The locked months and checks.
 * @param props.ids - Supplies the ids of added accounts.
 * @returns The content with live state.
 */
function Harness(props: {
  readonly initial: BudgetModel;
  readonly context: CommandContext;
  readonly ids: IdSource;
}): ReactElement {
  const [model, setModel] = useState(props.initial);
  // Read by each command, as the open budget's store is, so commands in one handler build on each other.
  const latest = useRef(props.initial);
  const onCommand = (command: Command): CommandFailure | null => {
    const applied = applyCommand(latest.current, command, props.context);
    if (!applied.ok) {
      return applied.error;
    }
    latest.current = applied.value.model;
    setModel(applied.value.model);
    return null;
  };
  return (
    <ModulesProvider
      registry={UI_REGISTRY}
      active={activeModules(model, props.context).map(({ name }) => name)}
    >
      <AccountsContent model={model} today={today} ids={props.ids} onCommand={onCommand} />
    </ModulesProvider>
  );
}

/**
 * @param model - The budget to show.
 * @param context - What commands are checked against.
 * @param idSource - Supplies the ids of added accounts.
 * @returns The app state, which an import is asked for through.
 */
function show(
  model: BudgetModel,
  context: CommandContext = contextWith(),
  idSource: IdSource = nextIds,
): AppStore {
  const clock = fixedClock(today);
  const host = createMockHost();
  const store = createAppStore(clock);
  store.setState((state) => showOpenFile(state, 'Plan.folio'));
  render(
    <AppServicesProvider
      services={{
        host,
        store,
        cspNonce: undefined,
        formFactor: 'desktop',
        input: { pointer: 'fine', hover: true },
        clock,
        ids: idSource,
        documents: createDocumentController(
          createHostSession(host, SHIPPED_REGISTRY, clock),
          SHIPPED_REGISTRY,
          [],
        ),
      }}
    >
      <Harness initial={model} context={context} ids={idSource} />
    </AppServicesProvider>,
  );
  return store;
}

/**
 * @param testId - The id of a text box.
 * @param value - What to type.
 */
function type(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

/**
 * @param testId - The id of a button.
 */
function press(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

/**
 * Open a collapsed section.
 * @param testId - The section's id.
 */
function openSection(testId: string): void {
  fireEvent.click(within(screen.getByTestId(`${testId}-toggle`)).getByRole('button'));
}

/** Open the collapsed section that holds Archive and Delete. */
function openManage(): void {
  openSection(ids.detail.manage);
}

afterEach(cleanup);

describe('AccountsContent', () => {
  describe('noAccounts', () => {
    it('saysThereAreNone', () => {
      show(modelAfter([]));
      expect(screen.queryByTestId(ids.list)).toBeNull();
      expect(screen.getByText(ACCOUNTS_TEXT.empty)).toBeDefined();
    });

    it('fillsAtMostOneButton', () => {
      show(modelAfter([]));
      expect(document.querySelectorAll(FILLED_BUTTON).length).toBeLessThanOrEqual(1);
    });

    it('offersToAddOne', () => {
      show(modelAfter([]));
      expect(screen.getByRole('button', { name: ACCOUNTS_TEXT.addAccount })).toBeDefined();
    });
  });

  describe('addingAnAccount', () => {
    it('opensTheFormWithFocusOnTheName', () => {
      show(modelAfter([addEveryday]));
      press(ids.add);
      expect(document.activeElement).toBe(screen.getByTestId(ids.addForm.name));
      expect(screen.queryByTestId(ids.add)).toBeNull();
    });

    it('fillsAtMostOneButton', () => {
      show(modelAfter([addEveryday]));
      press(ids.add);
      expect(document.querySelectorAll(FILLED_BUTTON).length).toBeLessThanOrEqual(1);
    });

    it('addsItsRowWithFocusOnItAndClosesTheForm', () => {
      show(modelAfter([addEveryday]));
      press(ids.add);
      type(ids.addForm.name, 'Rainy day');
      press(ids.addForm.add);
      expect(document.activeElement).toBe(screen.getByTestId(ids.row(added)));
      expect(screen.queryByTestId(ids.addForm.name)).toBeNull();
    });

    it('keepsTheStartingBalanceTyped', () => {
      show(modelAfter([]));
      press(ids.add);
      type(ids.addForm.name, 'Rainy day');
      type(ids.addForm.balance, '1250.50');
      press(ids.addForm.add);
      press(ids.row(added));
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$1,250\.50/u);
    });
  });

  describe('addingAnAccountWithNoName', () => {
    it('showsTheErrorAndAddsNothing', () => {
      show(modelAfter([]));
      press(ids.add);
      press(ids.addForm.add);
      expect(screen.getByText('Give the account a name.')).toBeDefined();
      expect(screen.queryByTestId(ids.list)).toBeNull();
    });
  });

  describe('cancellingAnAdd', () => {
    it('closesTheFormWithFocusOnTheListTitle', () => {
      show(modelAfter([]));
      press(ids.add);
      press(ids.addForm.cancel);
      expect(screen.queryByTestId(ids.addForm.name)).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your accounts' }));
    });
  });

  describe('aRefusedAdd', () => {
    it('showsWhyAndKeepsWhatWasTyped', () => {
      show(modelAfter([addEveryday]), contextWith(), () => everyday);
      press(ids.add);
      type(ids.addForm.name, 'Rainy day');
      press(ids.addForm.add);
      expect(screen.getByTestId(ids.addError)).toBeDefined();
      expect(screen.getByTestId(ids.addForm.name)).toHaveProperty('value', 'Rainy day');
    });
  });

  describe('activeAccounts', () => {
    it('showsEachAsARowWhoseButtonIsNamedForIt', () => {
      show(modelAfter([addEveryday, addCard]));
      const table = screen.getByRole('table', { name: 'Accounts' });
      expect(within(table).getByRole('button', { name: 'Open Everyday' })).toBeDefined();
      expect(within(table).getByRole('button', { name: 'Open Visa' })).toBeDefined();
    });

    it('showsNoArchivedSection', () => {
      show(modelAfter([addEveryday]));
      expect(screen.queryByTestId(ids.archived)).toBeNull();
    });
  });

  describe('anArchivedAccount', () => {
    it('keepsItOutOfTheMainListAndInTheCollapsedArchivedList', () => {
      show(modelAfter([addEveryday, addCard, archiveCard]));
      const main = screen.getByTestId(ids.list);
      expect(within(main).queryByTestId(ids.row(card))).toBeNull();
      expect(screen.queryByTestId(ids.archivedList)).toBeNull();
      fireEvent.click(within(screen.getByTestId(`${ids.archived}-toggle`)).getByRole('button'));
      expect(within(screen.getByTestId(ids.archivedList)).getByTestId(ids.row(card))).toBeDefined();
    });
  });

  describe('openingAnAccount', () => {
    it('showsItsDetailWithFocusOnBack', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.getByRole('heading', { name: 'Everyday' })).toBeDefined();
      expect(screen.getByTestId(householdIds.account.provider).textContent).toBe('Maple Bank');
      expect(document.activeElement).toBe(screen.getByTestId(ids.detail.back));
    });

    it('opensFromAClickAnywhereOnTheRow', () => {
      show(modelAfter([addEveryday]));
      fireEvent.click(screen.getByText('Chequing'));
      expect(screen.getByRole('heading', { name: 'Everyday' })).toBeDefined();
    });

    it('returnsFocusToItsRowOnBack', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      press(ids.detail.back);
      expect(document.activeElement).toBe(screen.getByTestId(ids.row(everyday)));
    });

    it('saysWhyThereAreNoTransactions', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.getByText(IMPORT_ENTRY_TEXT.empty)).toBeDefined();
    });
  });

  describe('anActiveAccountsDetail', () => {
    it('keepsArchiveAndDeleteInACollapsedSection', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.queryByTestId(ids.detail.action(ACCOUNT_ACTION.archive))).toBeNull();
      openManage();
      expect(screen.getByTestId(ids.detail.action(ACCOUNT_ACTION.archive))).toBeDefined();
      expect(screen.getByTestId(ids.detail.action(ACCOUNT_ACTION.delete))).toBeDefined();
    });

    it('keepsTheAnalysisSettingsCollapsed', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.queryByTestId(householdIds.account.analysis)).toBeNull();
      fireEvent.click(
        within(screen.getByTestId(`${householdIds.account.analysisSettings}-toggle`)).getByRole(
          'button',
        ),
      );
      expect(screen.getByTestId(householdIds.account.analysis).textContent).toBe('Included');
    });

    it('showsTheStatusBesideTheTitle', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.getByTestId(ids.detail.status).textContent).toBe('Status: Active');
    });
  });

  describe('importingFromTheDetail', () => {
    it('asksForAnImportIntoThatAccount', () => {
      const store = show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      press(householdIds.account.importCsv);
      expect(store.getState().moduleDialog).toEqual({
        csvImport: { files: [], accountId: everyday },
      });
    });

    it('isLeftOutWhileHouseholdIsOff', () => {
      show(modelAfter([{ ...addEveryday, household: null }], [NETWORTH_MODULE]));
      press(ids.row(everyday));
      expect(screen.queryByTestId(householdIds.account.importCsv)).toBeNull();
    });
  });

  describe('anArchivedAccountsDetail', () => {
    it('offersOnlyUnarchive', () => {
      show(modelAfter([addCard, archiveCard]));
      fireEvent.click(within(screen.getByTestId(`${ids.archived}-toggle`)).getByRole('button'));
      press(ids.row(card));
      const buttons = screen
        .getAllByRole('button')
        .map((button) => button.getAttribute('data-testid'));
      expect(buttons).toContain(ids.detail.action(ACCOUNT_ACTION.unarchive));
      expect(buttons).not.toContain(householdIds.account.importCsv);
      expect(buttons).not.toContain(ids.detail.action(ACCOUNT_ACTION.archive));
      expect(buttons).not.toContain(ids.detail.action(ACCOUNT_ACTION.delete));
      expect(screen.queryByTestId(ids.detail.balanceInput)).toBeNull();
    });
  });

  describe('archivingFromTheDetail', () => {
    it('movesTheAccountToTheArchivedList', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.archive));
      expect(screen.getByTestId(ids.detail.action(ACCOUNT_ACTION.unarchive))).toBeDefined();
      press(ids.detail.back);
      expect(screen.queryByTestId(ids.list)).toBeNull();
      expect(screen.getByTestId(ids.archived)).toBeDefined();
    });

    it('movesFocusToTheAccountTitle', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.archive));
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Everyday' }));
    });

    it('returnsFocusToItsRowInTheOpenedArchivedListOnBack', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.archive));
      press(ids.detail.back);
      expect(document.activeElement).toBe(screen.getByTestId(ids.row(everyday)));
    });
  });

  describe('unarchivingFromTheDetail', () => {
    it('putsTheAccountBackInTheMainList', () => {
      show(modelAfter([addCard, archiveCard]));
      fireEvent.click(within(screen.getByTestId(`${ids.archived}-toggle`)).getByRole('button'));
      press(ids.row(card));
      press(ids.detail.action(ACCOUNT_ACTION.unarchive));
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Visa' }));
      press(ids.detail.back);
      expect(within(screen.getByTestId(ids.list)).getByTestId(ids.row(card))).toBeDefined();
      expect(screen.queryByTestId(ids.archived)).toBeNull();
    });
  });

  describe('deletingAfterConfirming', () => {
    it('removesTheAccountAndReturnsToTheList', () => {
      show(modelAfter([addEveryday, addCard]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.delete));
      press(`${testIds.dialog.deleteAccount}-confirm`);
      expect(screen.queryByTestId(ids.row(everyday))).toBeNull();
      expect(screen.getByTestId(ids.row(card))).toBeDefined();
    });

    it('movesFocusToTheListTitle', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.delete));
      press(`${testIds.dialog.deleteAccount}-confirm`);
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your accounts' }));
    });
  });

  describe('cancellingADelete', () => {
    it('keepsTheAccount', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.delete));
      press(`${testIds.dialog.deleteAccount}-cancel`);
      expect(screen.getByRole('heading', { name: 'Everyday' })).toBeDefined();
    });
  });

  describe('aRefusedCommand', () => {
    it('showsWhyAndChangesNothing', () => {
      show(modelAfter([addEveryday]), {
        ...contextWith(),
        carriedModules: carriedMentioning('garden', everyday),
      });
      press(ids.row(everyday));
      openManage();
      press(ids.detail.action(ACCOUNT_ACTION.delete));
      press(`${testIds.dialog.deleteAccount}-confirm`);
      expect(screen.getByTestId(ids.detail.error).textContent).toMatch(/only be archived/u);
      expect(screen.getByRole('heading', { name: 'Everyday' })).toBeDefined();
    });
  });

  describe('enteringABalanceWhenNoneIsKnown', () => {
    it('showsTheBalanceAndStopsOffering', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      expect(screen.getByTestId(ids.detail.balance).textContent).toBe('No balance known yet');
      fireEvent.change(screen.getByTestId(ids.detail.balanceInput), {
        target: { value: '1250.50' },
      });
      press(ids.detail.balanceSave);
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$1,250\.50/u);
      expect(screen.queryByTestId(ids.detail.balanceInput)).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Everyday' }));
    });
  });

  describe('correctingASavedStartingBalance', () => {
    /** Open Everyday with a starting balance of 1250.50 and start correcting it. */
    function startCorrecting(): void {
      show(
        modelAfter([
          addEveryday,
          { kind: COMMAND_KIND.setStartingBalance, id: everyday, entered: money(125_050) },
        ]),
      );
      press(ids.row(everyday));
      press(ids.detail.balanceChange);
    }

    it('startsFromTheSavedAmountWithFocusInTheField', () => {
      startCorrecting();
      const field = screen.getByTestId(ids.detail.balanceInput);
      expect(field).toHaveProperty('value', '1250.50');
      expect(document.activeElement).toBe(field);
    });

    it('savesTheNewAmountAndClosesTheField', () => {
      startCorrecting();
      type(ids.detail.balanceInput, '980');
      press(ids.detail.balanceSave);
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$980\.00/u);
      expect(screen.queryByTestId(ids.detail.balanceInput)).toBeNull();
      expect(screen.getByTestId(ids.detail.balanceChange)).toBeDefined();
    });

    it('refusesAnEmptyAmountWithTheSameMessageAsEntering', () => {
      startCorrecting();
      type(ids.detail.balanceInput, ' ');
      press(ids.detail.balanceSave);
      expect(screen.getByText(BALANCE_FAILURE_TEXT[BALANCE_INPUT_FAILURE.empty])).toBeDefined();
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$1,250\.50/u);
    });

    it('keepsTheAmountOnCancel', () => {
      startCorrecting();
      type(ids.detail.balanceInput, '980');
      press(ids.detail.balanceCancel);
      expect(screen.queryByTestId(ids.detail.balanceInput)).toBeNull();
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$1,250\.50/u);
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Everyday' }));
    });
  });

  describe('anArchivedAccountWithAStartingBalance', () => {
    it('offersNoCorrection', () => {
      show(
        modelAfter([
          addCard,
          { kind: COMMAND_KIND.setStartingBalance, id: card, entered: money(300) },
          archiveCard,
        ]),
      );
      fireEvent.click(within(screen.getByTestId(`${ids.archived}-toggle`)).getByRole('button'));
      press(ids.row(card));
      expect(screen.queryByTestId(ids.detail.balanceChange)).toBeNull();
    });
  });

  describe('aCreditCardBalance', () => {
    it('isLabelledAmountOwedAndShownPositive', () => {
      show(modelAfter([addCard]));
      press(ids.row(card));
      fireEvent.change(screen.getByTestId(ids.detail.balanceInput), {
        target: { value: '300' },
      });
      press(ids.detail.balanceSave);
      expect(screen.getByText('Amount owed')).toBeDefined();
      expect(screen.getByTestId(ids.detail.balance).textContent).toMatch(/^\$300\.00/u);
    });
  });

  describe('aBalanceThatIsNotANumber', () => {
    it('saysHowToWriteIt', () => {
      show(modelAfter([addEveryday]));
      press(ids.row(everyday));
      fireEvent.change(screen.getByTestId(ids.detail.balanceInput), {
        target: { value: 'lots' },
      });
      press(ids.detail.balanceSave);
      expect(screen.getByText('Enter the balance as a number, such as 1250.50.')).toBeDefined();
      expect(screen.queryByText(/What the account holds now/u)).toBeNull();
    });
  });

  describe('householdSwitchedOff', () => {
    const inHouseholdOff = modelAfter([
      addEveryday,
      { kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE },
    ]);

    it('showsNoneOfItsFacts', () => {
      show(inHouseholdOff);
      expect(screen.getByTestId(ids.list).textContent).not.toContain(HOUSEHOLD_TEXT.columnProvider);
      press(ids.row(everyday));
      expect(screen.queryByText(HOUSEHOLD_TEXT.analysisTitle)).toBeNull();
    });

    it('asksNoneOfItsQuestionsAndStillAddsAnAccount', () => {
      show(inHouseholdOff);
      press(ids.add);
      expect(screen.queryByTestId(fieldIds.provider)).toBeNull();
      type(ids.addForm.name, 'Rainy day');
      press(ids.addForm.add);
      expect(screen.getByTestId(ids.row(added))).toBeDefined();
    });
  });

  describe('anAccountWithoutHouseholdSettings', () => {
    const late = modelAfter([
      { kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE },
      { kind: COMMAND_KIND.addAccount, id: everyday, name: 'Everyday', type: 'other' },
      { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE },
    ]);

    it('needsAChoiceAndCannotBeImportedIntoUntilItIsMade', () => {
      show(late);
      const row = screen.getByTestId(ids.row(everyday)).closest('tr');
      expect(row?.textContent).toContain(HOUSEHOLD_TEXT.needsChoice);
      press(ids.row(everyday));
      expect(screen.queryByTestId(householdIds.account.importCsv)).toBeNull();
      press(householdIds.account.choice.analysisOption('savings'));
      press(householdIds.account.choice.save);
      expect(screen.queryByTestId(householdIds.account.choice.save)).toBeNull();
      expect(screen.getByTestId(householdIds.account.importCsv)).toBeDefined();
      expect(document.activeElement?.textContent).toBe('Everyday');
      openSection(householdIds.account.analysisSettings);
      expect(screen.getByTestId(householdIds.account.analysis).textContent).toBe(
        HOUSEHOLD_TEXT.excluded,
      );
    });

    it('asksForTheChoiceWhenItIsMissing', () => {
      show(late);
      press(ids.row(everyday));
      press(householdIds.account.choice.save);
      expect(screen.getByText(HOUSEHOLD_TEXT.analysisMissing)).toBeDefined();
    });

    it('offersNothingToAnArchivedAccount', () => {
      const archive = { kind: COMMAND_KIND.archiveAccount, id: everyday, on: today } as const;
      const archived = applyCommand(late, archive, contextWith());
      show(archived.ok ? archived.value.model : late);
      openSection(ids.archived);
      press(ids.row(everyday));
      expect(screen.getByTestId(ids.detail.status).textContent).toContain('Archived');
      expect(screen.queryByTestId(householdIds.account.choice.save)).toBeNull();
    });
  });

  describe('anOtherAccountLeftOutOfAnalysis', () => {
    it('isAddedWithHowItsMoneyCounts', () => {
      show(modelAfter([]));
      press(ids.add);
      type(ids.addForm.name, 'Education fund');
      press(ids.addForm.type);
      fireEvent.click(screen.getByRole('option', { name: 'Other' }));
      press(fieldIds.analysisOption('spending'));
      press(ids.addForm.add);
      press(ids.row(added));
      openSection(householdIds.account.analysisSettings);
      expect(screen.getByTestId(householdIds.account.treatment).textContent).toBe(
        TREATMENT_LABEL.spending,
      );
    });
  });

  describe('householdCarried', () => {
    it('stillAddsAnAccountWithoutItsQuestions', () => {
      show(modelAfter([]), {
        ...contextWith(),
        carriedModules: carriedMentioning(HOUSEHOLD_MODULE),
      });
      press(ids.add);
      expect(screen.queryByTestId(fieldIds.provider)).toBeNull();
      type(ids.addForm.name, 'Rainy day');
      press(ids.addForm.add);
      expect(screen.getByTestId(ids.row(added))).toBeDefined();
    });
  });
});
