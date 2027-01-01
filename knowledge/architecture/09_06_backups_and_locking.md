---
section: '09.06'
title: 'Saving, locks and backups'
lifecycle: published
tags: [decisions, file, host]
key_files:
  - apps/desktop/src/main/atomic-write.ts
  - apps/desktop/src/main/lock-file.ts
  - apps/desktop/src/main/backups.ts
---

> Decisions AD-12. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). The session that calls these is in [09_07_host_interface.md](09_07_host_interface.md).

## AD-12. Backups, lock file and on-disk change check

_Decision._

- Back up the file to the local app-data folder rather than beside it, so a synced folder does not fill with copies (H1.10).
- A sidecar `.lock` file warns when another computer has the file open.
- Before saving, check whether the file changed on disk since it was read, and warn instead of overwriting.

The main process does this behind `HostApi` and `FileStore`, and the mock host follows the same rules. How each works is in [06.02 Open, save and close](06_02_open_save_close.md). Which paths the page may name is in [05.04 Desktop host](05_04_desktop_host.md#which-paths-the-page-may-name).
