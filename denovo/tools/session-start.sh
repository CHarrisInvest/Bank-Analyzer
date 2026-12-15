#!/usr/bin/env bash
# Prepares a Claude Code cloud session (one started from claude.ai/code or the Claude mobile app)
# for work on De Novo: the right pnpm, the workspace's dependencies, a browser for the browser
# tests, and a few lines saying what this machine can and cannot check. It is run by the
# SessionStart hook in .claude/settings.json and does nothing on a person's own machine.
#
# It never fails the session: whatever it could not do, it says, and CLAUDE.md §9 says what to
# do about it. Nothing here fetches data (CLAUDE.md §2.1); it installs tools only.

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

root="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
cd "$root/denovo" || exit 0
log="${TMPDIR:-/tmp}/denovo-session-start.log"
: > "$log"
say() { echo "De Novo setup: $*"; }

# Node: the workspace needs 20 or later; .nvmrc names the version the checks on GitHub use.
node_version="$(node --version 2>/dev/null || echo none)"
node_major="$(echo "$node_version" | sed -E 's/^v([0-9]+).*/\1/')"
case "$node_major" in
  ''|*[!0-9]*) say "Node is not installed. Nothing below can run." ; exit 0 ;;
esac
pinned="$(cat "$root/.nvmrc")"
if [ "$node_major" != "$pinned" ]; then
  say "Warning: Node $node_version differs from pinned Node $pinned. Use the pinned major for verification."
fi
if [ "$node_major" -lt 20 ]; then
  say "Node $node_version is older than the 20 the workspace needs (.nvmrc names $(cat "$root/.nvmrc" 2>/dev/null))."
fi

# pnpm: the version package.json names, installed the way the checks on GitHub install it.
wanted="$(node -p "require('./package.json').packageManager.split('@')[1]" 2>/dev/null)"
have="$(pnpm --version 2>/dev/null || echo none)"
if [ -n "$wanted" ] && [ "$have" != "$wanted" ]; then
  npm install --global "pnpm@$wanted" >>"$log" 2>&1 ||
    { corepack enable >>"$log" 2>&1 && corepack prepare "pnpm@$wanted" --activate >>"$log" 2>&1; }
  have="$(pnpm --version 2>/dev/null || echo none)"
fi

if [ "$have" = "none" ]; then
  say "pnpm could not be installed (see $log). Dependencies are not installed."
else
  if pnpm install --frozen-lockfile >>"$log" 2>&1; then
    deps="dependencies installed"
  else
    deps="pnpm install FAILED (see $log)"
  fi
  say "Node $node_version, pnpm $have, $deps."
fi

# A browser for `pnpm e2e`: Chrome or Chromium already on the machine, else Playwright's own.
browser=""
for path in /opt/google/chrome/chrome /usr/bin/chromium /usr/bin/chromium-browser; do
  if [ -x "$path" ]; then browser="$path"; break; fi
done
if [ -z "$browser" ] && [ "$have" != "none" ]; then
  if timeout 240 pnpm --filter @denovo/web exec playwright install chromium >>"$log" 2>&1; then
    browser="Playwright's Chromium"
  fi
fi
if [ -n "$browser" ]; then
  say "Browser tests can run here ($browser)."
else
  say "No browser: \`pnpm e2e\` cannot run here. Chrome is not on the machine and Playwright's could not be downloaded (see $log); the environment's network settings may need to allow cdn.playwright.dev. Run \`pnpm check\` and rely on the checks on GitHub for the browser tests."
fi

# The built data is committed; the raw data never is.
if [ -f apps/web/public/data/current.json ] && [ -f ../data/processed/backtest/seeds.bin ]; then
  say "The built data is here: \`pnpm verify\` can run in full. The raw data is not: \`pnpm data:build\` and \`pnpm verify --data\` cannot run (CLAUDE.md §9)."
else
  say "The built data is MISSING from this checkout, though it is committed: only \`pnpm verify --quick\` can run. Say so to the owner."
fi

say "On branch $(git rev-parse --abbrev-ref HEAD 2>/dev/null). Where the work stands: docs/spec/STATUS.md."
exit 0
