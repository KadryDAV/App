#!/usr/bin/env bash
# Start Claude Code inside a named tmux session so the bridge can inject replies.
#
# Usage:  scripts/start-claude.sh <label> [cwd]
# Example: scripts/start-claude.sh backend ~/code/my-app
#
# Attaches automatically if run in a TTY; detaches if not.
set -euo pipefail

LABEL="${1:-}"
CWD="${2:-$PWD}"

if [[ -z "$LABEL" ]]; then
  echo "Usage: $0 <label> [cwd]" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Load .env if present so CC_BRIDGE_TOKEN / TMUX_SESSION_PREFIX are defined.
if [[ -f "$REPO_ROOT/.env" ]]; then
  set -a; . "$REPO_ROOT/.env"; set +a
fi

PREFIX="${TMUX_SESSION_PREFIX:-claude-}"
SESSION="${PREFIX}${LABEL}"
TOKEN="${SHARED_TOKEN:-${CC_BRIDGE_TOKEN:-}}"

if ! command -v tmux >/dev/null 2>&1; then
  echo "error: tmux is required. Install with:  brew install tmux" >&2
  exit 1
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "error: claude CLI not found on PATH." >&2
  echo "       Install Claude Code: https://claude.ai/code" >&2
  exit 1
fi

if tmux has-session -t "$SESSION" 2>/dev/null; then
  echo "✔ Session $SESSION already exists."
else
  tmux new-session -d -s "$SESSION" -c "$CWD" \
    -e CC_BRIDGE_SESSION="$LABEL" \
    -e CC_BRIDGE_TMUX="$SESSION" \
    -e CC_BRIDGE_TOKEN="$TOKEN" \
    -e CC_BRIDGE_URL="${CC_BRIDGE_URL:-http://127.0.0.1:${PORT:-4417}}" \
    "claude"
  echo "✔ Started Claude Code in tmux session: $SESSION"
fi

echo "  Attach with:  tmux attach -t $SESSION"
echo "  Detach with:  Ctrl-b d"
echo

# Auto-attach when run interactively.
if [[ -t 0 && -t 1 ]]; then
  exec tmux attach -t "$SESSION"
fi
