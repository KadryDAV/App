#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
TITLE="Tool done"
BODY=""
if command -v jq >/dev/null 2>&1; then
  NAME="$(printf '%s' "$PAYLOAD" | jq -r '.tool_name // empty' 2>/dev/null || true)"
  RESP="$(printf '%s' "$PAYLOAD" | jq -r '
    (.tool_response // .tool_result // empty)
    | if type == "string" then .
      elif type == "object" then (.output // .content // tostring)
      else tostring end
  ' 2>/dev/null || true)"
  TITLE="Tool done: ${NAME:-unknown}"
  BODY="$RESP"
  if [[ ${#BODY} -gt 2000 ]]; then
    BODY="${BODY:0:2000}… (truncated)"
  fi
fi
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" PostToolUse "$TITLE" "$BODY"
