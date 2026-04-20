#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAYLOAD="$(cat)"
printf '%s' "$PAYLOAD" | "$DIR/post-event.sh" Stop "Turn complete" ""
