#!/usr/bin/env bash
# Shared helper: reads Claude Code hook JSON from stdin, merges in bridge
# context (hook name, label, tmux target, title/body), and POSTs to the
# local bridge service.
#
# Usage:  post-event.sh <HookName> [title] [body]
# Env:
#   CC_BRIDGE_URL      default http://127.0.0.1:4417
#   CC_BRIDGE_TOKEN    shared token (falls back to $SHARED_TOKEN)
#   CC_BRIDGE_SESSION  label for this tmux session (exported by start-claude.sh)
#   CC_BRIDGE_TMUX     tmux target, e.g. "claude-demo" (exported by start-claude.sh)
set -euo pipefail

HOOK_NAME="${1:?hook name required}"
TITLE="${2:-}"
BODY="${3:-}"

URL="${CC_BRIDGE_URL:-http://127.0.0.1:4417}"
TOKEN="${CC_BRIDGE_TOKEN:-${SHARED_TOKEN:-}}"
LABEL="${CC_BRIDGE_SESSION:-}"
TMUX_TARGET="${CC_BRIDGE_TMUX:-}"

# Ignore silently if the bridge isn't configured — hooks must never break Claude Code.
if [[ -z "${TOKEN}" ]]; then
  exit 0
fi

PAYLOAD="$(cat || true)"
if [[ -z "${PAYLOAD}" ]]; then PAYLOAD="{}"; fi

# Extract Claude Code's own session_id and cwd from the payload if present.
SESSION_ID=""
CWD=""
if command -v jq >/dev/null 2>&1; then
  SESSION_ID="$(printf '%s' "$PAYLOAD" | jq -r '.session_id // empty' 2>/dev/null || true)"
  CWD="$(printf '%s' "$PAYLOAD" | jq -r '.cwd // empty' 2>/dev/null || true)"
fi

# Fall back to the tmux label if Claude didn't give us an id.
if [[ -z "$SESSION_ID" ]]; then
  SESSION_ID="${LABEL:-unknown}"
fi
if [[ -z "$LABEL" ]]; then
  LABEL="$SESSION_ID"
fi

# Build the wrapper JSON. Use jq if available for safe encoding; else fall back.
if command -v jq >/dev/null 2>&1; then
  BODY_JSON="$(jq -n \
    --arg hook "$HOOK_NAME" \
    --arg sessionId "$SESSION_ID" \
    --arg label "$LABEL" \
    --arg cwd "$CWD" \
    --arg tmuxTarget "$TMUX_TARGET" \
    --arg title "$TITLE" \
    --arg body "$BODY" \
    --argjson payload "$PAYLOAD" \
    '{hook:$hook, sessionId:$sessionId, label:$label, cwd:$cwd, tmuxTarget:$tmuxTarget, title:$title, body:$body, payload:$payload}')"
else
  # No jq: skip payload, keep the essentials.
  esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
  BODY_JSON="{\"hook\":\"$(esc "$HOOK_NAME")\",\"sessionId\":\"$(esc "$SESSION_ID")\",\"label\":\"$(esc "$LABEL")\",\"cwd\":\"$(esc "$CWD")\",\"tmuxTarget\":\"$(esc "$TMUX_TARGET")\",\"title\":\"$(esc "$TITLE")\",\"body\":\"$(esc "$BODY")\"}"
fi

# Fire-and-forget; a 2s timeout keeps Claude Code snappy if the bridge is down.
curl -sS -m 2 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -X POST "$URL/hook" \
  --data "$BODY_JSON" >/dev/null 2>&1 || true
