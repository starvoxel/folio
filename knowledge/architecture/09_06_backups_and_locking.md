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

_Decision._ Back up the file on open and on a rotating schedule, to the local app-data folder rather than beside the file, so a synced folder does not fill with copies (H1.10). A sidecar `.lock` file warns when another computer has the file open. Before saving, check whether the file changed on disk since it was loaded and warn instead of overwriting. Frequency and retention are set in the backup plan.

_Implementation._ The main process implements these behind `HostApi` and `FileStore`, and the mock follows the same rules.

- _Save._ `writeAtomically` writes a temporary file beside the target, flushes it, renames it over the target, and flushes the folder where the operating system allows (not on Windows). When the caller passes the stamp it last saw (modification time in whole milliseconds and size) and the file differs, nothing is written and the result is `changedOnDisk`; a file deleted since it was read rejects with `notFound` instead of being recreated. A crash leaves the old file or the new one; a crash can leave a leftover `.name.id.tmp` file, which later saves ignore (so does a `.lock.id.stale` file left by a crash during a takeover). On Windows the rename is retried a few times when antivirus or a sync client briefly holds the target. The new file gets the default permissions, not the old file's.
- _Lock._ `<file>.lock` is created with "fail if it exists", so two apps never both take it. It holds the computer's name, the process id, a per-run id and the time. A lock is stale when its process has died on this computer, or after 24 hours when it came from another computer, which cannot be asked. A stale lock is reported, and replaced only when the renderer asks with `takeOverStale` after telling the person. A normal quit releases the app's locks. Replacing a stale lock moves it aside and checks it first, and puts back a live lock that another app created in the meantime; two apps replacing the same stale lock in the same instant can still both fail, which is accepted. A process id reused after a crash keeps a lock looking live until the next restart.
- _Backups._ Each file gets a folder under `<app data>/backups`, named by a hash of its path (resolved, and case-folded where the file system ignores case), holding copies named `name_<UTC time to the second>.ext` (such as `Household 2026_20261126-024500.folio`; a second backup in the same second becomes `…_2.ext`, then `_3`, numbered above the highest in use, and backups of one file are written one at a time); the newest 10 stay (`BACKUPS_KEPT`; the backup just written is never the one deleted, even if the clock moved backwards; until the backup settings arrive with the app shell plan). Nothing is written beside the budget file.
- _Paths._ The renderer may name only files the person chose: the native dialogs return a path and the main process remembers it (`PathGrants`); every operation refuses any other path with `permissionDenied`. The newest backup offered after damage (`latestBackup`) is granted for reading only, so a page cannot replace the copy it is about to be offered. Logs carry sizes, counts and outcomes, never names, paths or contents. The context bridge copies only an error's message, so the failure code travels as a `[code]` prefix that `hostErrorCode` reads.
