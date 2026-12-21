#!/usr/bin/env bash
# Claude Code SessionStart hook: installs the pinned Node in cloud sessions, enables this repo's git hooks, and builds the arc42 index. Every step only warns on failure.
set -uo pipefail

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" || exit 0

# Cloud sessions: make sure the pinned Node and npm 12 are there (a no-op when they already are).
if [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && [ -x scripts/install-node.sh ]; then
  bash scripts/install-node.sh || echo "WARNING: install-node.sh failed" >&2
  # /opt/node22/bin comes before /usr/local/bin on the cloud image, so put the pinned Node first
  # for the rest of the session (Claude Code reads CLAUDE_ENV_FILE after this hook).
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo 'export PATH="/usr/local/lib/nodejs/bin:$PATH"' >> "$CLAUDE_ENV_FILE"
  fi
  # Project threads leave CLAUDE_ENV_FILE unset, so the line above never reaches their shell. Link the
  # pinned binaries into ~/.local/bin as well, which the cloud image puts before /opt/node22/bin.
  if [ -x /usr/local/lib/nodejs/bin/node ] && [ -n "${HOME:-}" ]; then
    mkdir -p "$HOME/.local/bin" || echo "WARNING: could not create ~/.local/bin" >&2
    for tool in node npm npx; do
      ln -sfn "/usr/local/lib/nodejs/bin/$tool" "$HOME/.local/bin/$tool" ||
        echo "WARNING: could not link $tool into ~/.local/bin" >&2
    done
  fi
fi

git config core.hooksPath .githooks || echo "WARNING: could not set core.hooksPath" >&2

if command -v aif >/dev/null 2>&1; then
  aif index architecture || echo "WARNING: aif index architecture failed" >&2
else
  echo "WARNING: aif is not on PATH; skipping the index build" >&2
fi
exit 0
