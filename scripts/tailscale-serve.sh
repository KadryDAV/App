#!/usr/bin/env bash
# Expose the bridge to your tailnet over HTTPS.
#
# Runs:  tailscale serve --bg <PORT>
# After this, the bridge is reachable at  https://<mac-hostname>.<tailnet>.ts.net/
#
# Your iPhone must have the Tailscale app installed and be signed into the same tailnet.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$REPO_ROOT/.env" ]]; then
  set -a; . "$REPO_ROOT/.env"; set +a
fi
PORT="${PORT:-4417}"

if ! command -v tailscale >/dev/null 2>&1; then
  echo "error: tailscale CLI not found." >&2
  echo "       Install: https://tailscale.com/download/macos" >&2
  exit 1
fi

if ! tailscale status >/dev/null 2>&1; then
  echo "error: tailscale is not running. Start it from the menu bar app, then retry." >&2
  exit 1
fi

echo "Serving localhost:$PORT on your tailnet …"
tailscale serve --bg "$PORT"

echo
echo "Status:"
tailscale serve status || true
echo
HOST=""
if command -v jq >/dev/null 2>&1; then
  HOST="$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName' || true)"
fi
HOST="${HOST%.}"
if [[ -n "$HOST" && "$HOST" != "null" ]]; then
  echo "Open on your iPhone:"
  echo "  https://$HOST/"
  echo
  echo "Then set PUBLIC_BASE_URL in .env to:"
  echo "  https://$HOST"
fi
