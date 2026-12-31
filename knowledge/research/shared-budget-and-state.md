# Sharing a budget: state library, remote storage and live editing

- _Date:_ 2026-12-31
- _Requested by:_ Jeremy, from a brainstorming discussion
- _Status:_ exploration only. Nothing here is approved or planned, and no product or architecture doc changes because of it.
- _Code analysed:_ `main` at `cca87cf`
- _Questions:_ would Folio ever need Redux? How hard would it be to swap the local file for a service that holds the state and tells the app when it changes? What would it take for several people to share one budget?

Statements about what Folio has today, or what its docs say, were read from the source and docs. Recommendations, forecasts and everything about a future service are opinion. No outside sources were checked.

## Short answer

1. Folio does not need Redux. It already has the parts that would help.
2. Share a budget in two steps. Step 1 is remote file storage where one person edits and others view. Step 2 is live editing by several people.
3. Swapping where the file is stored is contained behind `FileStore`. Swapping to live state is a larger job: it needs a new kind of `BudgetDocument`, a way to handle late refusals, and the service itself. Screens that show the budget would change little, but opening a budget, read-only mode and connection states need new UI.
4. Step 1 may be enough. It is much smaller, and with file encryption, which is not built, the server could store a file it cannot read.
5. A read-only mode for local files is a useful piece to build first. A later web app would start read-only too.
6. The one design to watch now is undo, which is planned but not built. See [Undo](#undo).

## Would Folio need Redux?

Probably not. What exists today:

| Redux offers | Folio has |
| --- | --- |
| One observable store | `createStore` in [store.ts](../../packages/core/src/state/store.ts), with a similar API |
| Dispatched actions, pure reducers | Commands through `applyCommand` ([AD-4](../architecture/09_02_commands_and_undo.md)) |
| Middleware | One lock guard for closed months |
| Action history | A change set per command, meant for undo and the audit log |
| React bindings | [use-app-state.ts](../../packages/renderer/src/app/use-app-state.ts) and [use-open-budget.ts](../../packages/renderer/src/app/use-open-budget.ts), over `useSyncExternalStore` |

Undo is a poor match too. [AD-5](../architecture/09_02_commands_and_undo.md) plans to undo one change set at a time, leaving out the parts that belong to closed months, so generic snapshot undo would not replace it.

What would reopen the question:

- _Slow re-renders._ `useAppState` and `useOpenBudget` each return their whole state, so any change re-renders every component that uses them. No problem has been measured. Try a selector hook first.
- _Shared UI state outside the budget._ Many distant screens sharing it could justify a library.
- _Debugging._ Redux DevTools is the main thing missing. A development-only command log would cover much of it.

## Two meanings of "a service"

| | Remote file storage | Live state service |
| --- | --- | --- |
| How it works | Stores the `.folio` file whole | Runs commands and pushes the changes to each app |
| Where it plugs in | `FileStore` | `BudgetDocument` |
| Tells apps of changes | No, the interface has no way to | Yes |
| Server reads the budget | No | Yes |
| Editors at once | One | Several |

What already helps:

- Screens read the open budget through a subscription and change it only through `dispatch`.
- The core imports nothing from React, the DOM, Node or Electron, so a Node service could run the same rules.
- `FileStore` is separate from the dialogs and menus so that a server can implement it.

## Before step 1: read-only mode for local files

The file session refuses to open a file that someone else has locked. The screens for opening a file are not built yet ([app shell plan](../../plans/app-shell-and-settings.md), milestone 3). With a read-only open, a budget in a shared folder would give much of step 1 with no server.

- It needs an open that takes no lock, a document that refuses commands, and screens that hide or disable editing.
- It suits a network share best. A synced folder may pass the lock file along late, so two people could both think they hold it.

## Step 1: remote file storage, one editor

One person holds the lock and edits. Others open the budget read-only.

- _A lock that expires._ Today a lock from another computer is stale only after 24 hours. A remote lock should be renewed about every minute and expire soon after renewals stop.
- _Handing over._ Someone will leave Folio open on another machine. "Ask to edit" or "take over" covers it.
- _A lost lock._ If a laptop sleeps and someone else takes over, the old session must not overwrite the new work. The service refuses that save, and Folio offers to keep the unsaved edits as a copy.
- _A revision number._ `FileStamp` is a modification time and a size. A server should compare a revision number instead, so the type would need to allow one.
- _Viewers._ They see the last save, not live edits. A "newer version available" notice or an automatic reload is enough.
- _Choosing a budget._ Creating a file asks for a location with a native dialog. A remote budget needs its own picker.
- _Security._ It needs sign-in, permission to edit or only view, and encrypted connections.

## Step 2: several editors at once

The service owns the budget:

```mermaid
sequenceDiagram
  participant A as Ana's app
  participant S as Service
  participant B as Ben's app
  A->>A: Apply the command at once
  A->>S: Send the command
  S->>S: Run it in order, through the core rules
  alt accepted
    S-->>A: Change set, with a revision number
    S-->>B: The same change set
    Note over A,B: Each app takes back its waiting commands,<br/>applies the change set, then replays<br/>the commands still waiting
  else refused
    S-->>A: The reason
    A->>A: Take the command back and say why
  end
```

Conflict-free data types (CRDTs), which merge edits with no central authority, are a poor fit. "A closed month never changes" needs one authority to decide whether an edit or the close came first.

Change sets hold list positions and whole records, so they are safe only on the confirmed budget, where every app applies the same ones in the same order. That is why each app takes its waiting commands back first.

What is hard:

| Problem | Why |
| --- | --- |
| `dispatch` | It answers immediately, and screens use the answer. Applying locally first keeps that, but a later refusal needs a new way to reach the screen |
| Swap point | `createDocumentController` makes the file-backed document itself, so it would have to accept another kind |
| Save and lock states | Saving, unsaved and "changed on disk" become connected, syncing and offline |
| Same-record edits | `updateAccount` carries only the changed fields, so edits to different fields can merge. With a command that carries a whole value, such as `splitTransaction`, the last write wins |
| Duplicate imports | Duplicates are flagged in the preview, not when the command runs. Two people could import one statement, so the service needs its own check |
| Closing a month | Someone may close it while another person edits it. The service's order decides, and the app must explain the refusal |
| People and versions | It needs sign-in, permissions, a record of who changed what, and a rule for apps on different versions |

### Undo

Inverting a change set puts the whole old record back. With several editors, that could wipe out someone else's later edit. Undo would have to be per person and check whether the record has changed since. The undo history is not built, so its design can leave room for that check.

### Offline editing

Requiring a connection to edit a shared budget keeps step 2 manageable. Long offline sessions make conflicts far more common. Local files would stay as a separate mode.

## What carries over from step 1 to step 2

| Kept | Replaced |
| --- | --- |
| Sign-in, hosting, the remote budget picker, connection status, read-only mode for viewers | Whole-file saves and the single-editor lock |

## Privacy

In step 1 the service only stores bytes, so Folio could encrypt the file (listed as "Later" in the [product requirements](../product/month-end-review.md)) and the server would never see the household's finances. How people would share the key is open. In step 2 the service must read the budget to run commands and enforce month locks. That is a strong reason to stop at step 1.

Both steps send data off the computer, so they must be opt-in (H1.12), and the network restrictions in [AD-18](../architecture/09_10_privacy_and_hardening.md) must allow that one server.

## When to move to step 2

Move only if people are regularly blocked waiting for each other to finish. If they only want to see changes sooner, saving more often and refreshing automatically is much cheaper.

## If this goes ahead

- The [product requirements](../product/month-end-review.md) already list an opt-in, household-controlled server backend as "Later". They also say two simultaneous editors are not handled, which step 2 would change.
- Until then, three habits keep the door open: every change goes through `dispatch`, commands stay plain data, and file details stay out of screens.

## Open questions

1. Is read-only mode for local files worth building on its own?
2. Who hosts the service, and on what?
3. Must the server be unable to read the budget? If so, that rules out step 2 as described.
4. Is editing a shared budget without a connection ever needed?
