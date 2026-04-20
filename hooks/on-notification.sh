#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
TITLE="Claude needs you"
BODY=""
if command -v jq >/dev/null 2>&1; then
  MSG="$(printf '%s' "$PAYLOAD" | jq -r '.message // empty' 2>/dev/null || true)"
  if [[ -n "$MSG" ]]; then
    BODY="$MSG"
    TITLE="Claude: ${MSG:0:60}"
  fi
fi
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" Notification "$TITLE" "$BODY"
