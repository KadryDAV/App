#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
TITLE="Tool"
BODY=""
if command -v jq >/dev/null 2>&1; then
  NAME="$(printf '%s' "$PAYLOAD" | jq -r '.tool_name // empty' 2>/dev/null || true)"
  INPUT="$(printf '%s' "$PAYLOAD" | jq -c '.tool_input // {}' 2>/dev/null || true)"
  TITLE="Tool: ${NAME:-unknown}"
  BODY="$INPUT"
  # Truncate very large inputs.
  if [[ ${#BODY} -gt 2000 ]]; then
    BODY="${BODY:0:2000}… (truncated)"
  fi
fi
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" PreToolUse "$TITLE" "$BODY"
