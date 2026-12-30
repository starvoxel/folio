---
section: '09.06'
title: 'Saving, locks and backups'
lifecycle: published
tags: [decisions, file, host]
key_files:
  - apps/desktop/src/main/atomic-write.ts
  - apps/desktop/src/main/lock-file.ts
  - apps/desktop/src/main/backups.ts
  - apps/desktop/src/main/backup-store.ts
  - apps/desktop/src/main/serial-queue.ts
---

> Decisions AD-12. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). The session that calls these is in [09_07_host_interface.md](09_07_host_interface.md).

## AD-12. Backups, lock file and on-disk change check

_Decision._

- Back up the file to the local app-data folder rather than beside it, so a synced folder does not fill with copies (H1.10).
- A sidecar `.lock` file warns when another computer has the file open.
- Before saving, check whether the file changed on disk since it was read, and warn instead of overwriting.

The main process does this behind `HostApi` and `FileStore`, and the mock host follows the same rules.

### Saving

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

### Locking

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

### Backups

A backup is made when a file is created and each time it is opened. Backups at an autosave, and settings for how often, how many and where, are planned ([app shell plan](../../plans/app-shell-and-settings.md), milestone 5).

- Each file has a folder under `<app data>/backups`, named by a hash of its path (resolved, and case-folded where the file system ignores case).
- Copies are named by UTC time to the second, such as `Household 2026_20261126-024500.folio`. A second one in the same second gets `_2`, numbered above the highest in use, and backups of one file are written one at a time.
- The newest 10 stay. The one just written is never deleted, even if the clock moved backwards.

### Which paths the page may name

The page may name only files the person chose. This is a security boundary, enforced in the main process (`PathGrants`):

- A path is granted when a native dialog returns it, or when the person drops a CSV file ([09_07_host_interface.md](09_07_host_interface.md)). Every operation refuses any other path with `permissionDenied`.
- The newest backup offered after damage (`latestBackup`) is granted for reading only, so a page cannot replace the copy it is about to be offered.
- Logs carry sizes, counts and outcomes, never names, paths or contents.
- The context bridge copies only an error's message, so the failure code travels as a `[code]` prefix that `hostErrorCode` reads.
