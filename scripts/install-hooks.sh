#!/usr/bin/env bash
# Merges the bridge's hook entries into ~/.claude/settings.json.
# Safe to re-run: removes any previous bridge entries first, then re-adds them.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOKS_DIR="$REPO_ROOT/hooks"
SETTINGS="${CLAUDE_SETTINGS:-$HOME/.claude/settings.json}"

if ! command -v jq >/dev/null 2>&1; then
  echo "error: jq is required. Install with:  brew install jq" >&2
  exit 1
fi

mkdir -p "$(dirname "$SETTINGS")"
[[ -f "$SETTINGS" ]] || echo '{}' > "$SETTINGS"
cp "$SETTINGS" "$SETTINGS.bak.$(date +%s)"

# Make every hook script executable (first-run convenience).
chmod +x "$HOOKS_DIR"/*.sh "$REPO_ROOT/scripts/"*.sh 2>/dev/null || true

tmp="$(mktemp)"
jq \
  --arg hooksDir "$HOOKS_DIR/" \
  --arg sessionStart "$HOOKS_DIR/on-session-start.sh" \
  --arg userPrompt   "$HOOKS_DIR/on-user-prompt.sh" \
  --arg preTool      "$HOOKS_DIR/on-pre-tool.sh" \
  --arg postTool     "$HOOKS_DIR/on-post-tool.sh" \
  --arg notify       "$HOOKS_DIR/on-notification.sh" \
  --arg stop         "$HOOKS_DIR/on-stop.sh" \
  '
  # Remove any prior bridge entries (identified by HOOKS_DIR prefix in the command).
  def stripBridge(arr):
    (arr // []) | map(
      (.hooks = ((.hooks // []) | map(select((.command // "") | startswith($hooksDir) | not))))
    ) | map(select((.hooks | length) > 0));

  def addHook(name; cmd):
    .hooks[name] = (
      stripBridge(.hooks[name]) + [
        { "matcher": "*", "hooks": [ { "type": "command", "command": cmd, "timeout": 5 } ] }
      ]
    );

  .hooks = (.hooks // {})
  | addHook("SessionStart";     $sessionStart)
  | addHook("UserPromptSubmit"; $userPrompt)
  | addHook("PreToolUse";       $preTool)
  | addHook("PostToolUse";      $postTool)
  | addHook("Notification";     $notify)
  | addHook("Stop";             $stop)
  ' "$SETTINGS" > "$tmp"

mv "$tmp" "$SETTINGS"

echo "✔ Installed hooks into $SETTINGS"
echo "  Backup: $SETTINGS.bak.*"
echo
echo "Hooks registered:"
jq -r '.hooks | keys[]' "$SETTINGS" | sed 's/^/  - /'
