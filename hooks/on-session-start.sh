#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
SOURCE=""
if command -v jq >/dev/null 2>&1; then
  SOURCE="$(printf '%s' "$PAYLOAD" | jq -r '.source // empty' 2>/dev/null || true)"
fi
TITLE="Session started"
BODY="source=${SOURCE:-startup}"
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" SessionStart "$TITLE" "$BODY"
