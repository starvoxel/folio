---
section: '06.02'
title: 'Open, save and close'
lifecycle: published
tags: [runtime, file, host]
key_files:
  - packages/renderer/src/session/file-session.ts
  - packages/renderer/src/session/save-coordinator.ts
  - packages/renderer/src/session/save-timing.ts
  - packages/renderer/src/session/save-encoder.ts
  - packages/renderer/src/app/save-and-close.tsx
  - apps/desktop/src/main/close-guard.ts
  - apps/desktop/src/main/atomic-write.ts
  - apps/desktop/src/main/lock-file.ts
  - apps/desktop/src/main/lock-manager.ts
  - apps/desktop/src/main/backups.ts
  - apps/desktop/src/main/backup-store.ts
  - apps/desktop/src/main/serial-queue.ts
  - apps/desktop/src/main/file-host.ts
  - apps/desktop/src/main/node-fs-ops.ts
  - apps/desktop/src/main/retry.ts
  - packages/renderer/src/session/session-messages.ts
---

> A budget file from creation to quit. Why it is backed up, locked and checked is [AD-12: Backups, lock file and on-disk change check](09_06_backups_and_locking.md#ad-12-backups-lock-file-and-on-disk-change-check).

## Creating and opening

The renderer creates, opens and saves through one `FileSession`, which wraps the file store, the codec and the lock, so screens never see bytes or stamps. Creating asks for a location, takes the lock, writes an empty budget and backs it up, so the file exists, is locked and is safe before the first edit.

_Opening._ The session does this today; the screens that call it are planned ([app shell plan](../../plans/app-shell-and-settings.md)):

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-196px, 21px); } .sectionTitle { transform: translate(-171px, -15px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-356px, 21px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-331px, -15px); }"}}%%
sequenceDiagram
    participant P as Page (planned)
    participant S as File session
    participant F as FileStore
    participant C as Core codec
    P->>S: open(file)
    S->>F: lock
    break held by someone else
        S-->>P: locked: the holder, and whether it is stale
    end
    S->>F: read the bytes and stamp
    S->>C: decode
    alt opened
        S->>F: back up the bytes just read
        S->>F: release the previous file
        S-->>P: the model, and any damaged lines
    else damaged
        S->>F: ask for the newest backup, readable only
        S->>F: release the lock
        S-->>P: the failure, and the backup if there is one
        opt the person opens the backup
            P->>S: openBackup(damaged file, backup)
            S-->>P: the backup's model, bound to the damaged file
        end
    end
```

- The previous file is released only when the new one has opened, unless it is the same file, which is closed first.
- A file that fails to decode is never backed up, so a damaged file cannot push good backups out of the rotation.
- A save after `openBackup` replaces the damaged file without asking. A prompt when the backup is opened, to save in its place or to a new file, is planned ([app shell plan](../../plans/app-shell-and-settings.md), milestone 5). A file from a newer version gets no backup offer.
- `changedOnDisk` on a save becomes the warning of AD-12, never an overwrite.
- Every failure is a typed value with a fixed sentence that takes at most a computer name (`session-messages.ts`), so it repeats nothing from the file and can be translated.

## Writing the file

A crash leaves the old file or the new one, never a mix:

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-340px, 21px); } .sectionTitle { transform: translate(-315px, -15px); } .messageText:nth-of-type(2) { transform: translate(117px, 0); }"}}%%
sequenceDiagram
    participant S as File session
    participant M as Main process
    participant D as Disk
    S->>M: save the bytes, with the stamp last seen
    M->>M: check the path was granted
    M->>D: read the file's stamp
    alt the file is gone
        M-->>S: notFound, not recreated
    else the stamp differs
        M-->>S: changedOnDisk, nothing written
    else same stamp
        M->>D: write a temporary file beside it, and flush
        M->>D: rename it over the target
        M->>D: flush the folder, where the system allows
        M-->>S: saved, with the new stamp
    end
```

- The stamp is the modification time in whole milliseconds and the size. A new file has none, so nothing is compared.
- On Windows the folder cannot be flushed, and the rename is retried a few times when antivirus or a sync client briefly holds the target.
- A crash can leave a `.name.id.tmp` file, or a `.lock.id.stale` file from a takeover. Later saves ignore both.
- On macOS the new file keeps the old one's permission bits, set before anything is written to it, so a budget only its owner can read stays that way.
- _Limit._ The file's owner and group are not kept: the new file belongs to whoever saved it and takes the folder's group, so group permissions may then apply to other people. Access lists (ACLs) are lost too, on Windows included, because Node cannot read them; there the new file takes the folder's permissions. Restrict the folder instead.

## Locking

`<file>.lock` is created with "fail if it exists", so two apps never both take it. It holds the computer's name, the process id, an id of the running app and the time.

```mermaid
flowchart TD
    A[Create the lock file] -- created --> B[Ours]
    A -- it exists --> C{Whose is it?}
    C -- this running app's --> B
    C -- someone else's --> D{Is its process gone or,<br/>on another computer,<br/>is it over 24 hours old?}
    C -- cannot tell --> S[Stale]
    D -- yes --> S
    D -- no --> H[Held: report the holder]
    S --> T{Asked to take over?}
    T -- no --> R[Report the holder,<br/>and that it is stale]
    T -- yes --> M[Move it aside, check it is<br/>the stale one, try again]
    M --> A
```

- The page asks to take over (`takeOverStale`) only after telling the person. The open flow that will do this is planned.
- Another computer cannot be asked whether its process is alive, hence the 24 hours.
- A live lock that another app created during a takeover is put back. Two apps replacing the same stale lock in the same instant can still both fail, which is accepted.
- A process id reused after a crash keeps a lock looking live until the next restart.
- A normal quit releases the app's locks.

## Backups

A backup is made when a file is created and each time it is opened. Backups at an autosave, and settings for how often, how many and where, are planned ([app shell plan](../../plans/app-shell-and-settings.md), milestone 5).

- Each file has a folder under `<app data>/backups`, named by a hash of its path (resolved, and case-folded where the file system ignores case).
- Copies are named by UTC time to the second, such as `Household 2026_20261126-024500.folio`. A second one in the same second gets `_2`, numbered above the highest in use, and backups of one file are written one at a time.
- The newest 10 stay. The one just written is never deleted, even if the clock moved backwards.

## When a save runs

One save runs at a time. Requests made during one join a single follow-up, so edits made meanwhile are in the next save.

| What starts it                       | When it runs                                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Manual, close, month change or setup | At once                                                                                                  |
| Autosave                             | The interval after the first unsaved change, and not before the minimum gap since the last save (H1.6.4) |
| After an import                      | At once, but not before the minimum gap                                                                  |

- Nothing asks for the month-change save yet; closing a month is planned.
- After a failed save the timer waits at least a whole interval, even with no gap, so a full disk is not hammered.
- When the file changed on disk or is gone, timed saves stop until a save the person asks for succeeds.
- Timed saves are held while the close prompt asks.

_Encoding in a worker._ The page sends the transactions in batches and handles what is waiting between two, because copying 30,000 at once held the page for over 100 ms. It yields by a message, not a timer, because a hidden window's timers are held back. A worker that fails, sends an unreadable reply or does not answer within a minute is given up: the waiting save fails and later ones encode on the page's thread, so a save never hangs.

## Closing with unsaved work

While there are unsaved changes or a save is running, the page turns on the close guard, and the main process holds the window's close and the app's quit:

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-176px, 21px); } .sectionTitle { transform: translate(-151px, -15px); } g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-294px, 21px); } g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-269px, -15px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-111px, 21px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-86px, -15px); } .messageText:nth-of-type(2) { transform: translate(1px, 0); } .messageText:nth-of-type(3) { transform: translate(-102px, 0); } .messageText:nth-of-type(4) { transform: translate(68px, 0); } .messageText:nth-of-type(6) { transform: translate(-74px, 0); } .messageText:nth-of-type(8) { transform: translate(109px, 0); }"}}%%
sequenceDiagram
    actor U as Person
    participant M as Main process
    participant P as Page
    U->>M: close or quit
    M->>P: close requested, the close is held
    P->>P: wait for a running save
    opt still unsaved
        P->>U: Save, Discard or Cancel?
        alt Save
            P->>M: write the file
        else Discard
            P->>P: drop the model
        else Cancel
            Note over M,P: nothing closes
        end
    end
    opt saved or discarded
        P->>M: quit
        M->>M: release the locks and exit
    end
```

- A save that fails keeps the file open and shows the notice.
- A page that crashes or loads again lets go of the guard, so a broken page can never keep the window open.
- Close file in the menu asks the same way and closes only the file.
- Discard lets a save that is already writing finish before the lock is released.
