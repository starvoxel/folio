---
section: '09.11'
title: 'The audit log and diagnostic logging'
lifecycle: published
tags: [decisions, logging]
key_files:
  - packages/core/src/commands/audit.ts
  - apps/desktop/src/main/logger.ts
---

> Decisions AD-10. The list of all decisions is in [section 9, Architecture Decisions](09_architecture_decisions.md).

## AD-10. An audit log, not event sourcing

_Context._ Event sourcing stores every change as a permanent event and rebuilds state by replaying them. It costs permanent compatibility with old event formats, a file that only grows, replay code whose fixes can change rebuilt history (which threatens locked months), and much harder reasoning.

_Decision._ Store current state, and keep a permanent, append-only audit log in the file. It is never replayed. Month history (M1.13) is a filtered view of it. It never feeds diagnostic logging, which stays free of financial data. Undo change sets stay in memory only.

How it works is in [08.02 Commands, undo and audit](08_02_commands_undo_audit.md).

_Open._ Which computer made the change is part of the decision, but the app has no machine id, and adding one is not decided yet. Retention or compaction is settled when the log is built (R15).
