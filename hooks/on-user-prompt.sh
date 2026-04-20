#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
BODY=""
if command -v jq >/dev/null 2>&1; then
  BODY="$(printf '%s' "$PAYLOAD" | jq -r '.prompt // .user_prompt // empty' 2>/dev/null || true)"
fi
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" UserPromptSubmit "Prompt" "$BODY"
