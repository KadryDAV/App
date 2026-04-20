# Claude Code phone bridge

Monitor and reply to Claude Code sessions running on your MacBook — from your iPhone — even when you're away from the Mac.

- **Live event feed** (prompts, tool calls, Claude's responses, notifications) in a mobile-first PWA
- **Reply from the phone** — your text is typed into the live `tmux` session on the Mac
- **Push notifications** via [ntfy](https://ntfy.sh) when Claude needs you
- **Private access** over [Tailscale](https://tailscale.com) — no open ports

## How it works

```
MacBook                                        iPhone
───────                                        ──────
Claude Code (inside a tmux session)
   │ hooks fire on prompt / tool / stop / notify
   ▼
hook scripts ── curl ──►  Node bridge service (127.0.0.1:4417)
                              │
                              ├─ SQLite (event history)
                              ├─ WebSocket /stream ───────────► PWA event feed
                              ├─ POST /reply  ◄── tap "Send" ── compose box
                              └─ ntfy push  ─────────────────► ntfy iOS app

Tailscale Serve fronts 127.0.0.1:4417 at  https://<mac>.ts.net
iPhone (with the Tailscale app) reaches that URL from anywhere.
```

## Prerequisites on the Mac

- Node 20+ (`brew install node`)
- tmux (`brew install tmux`)
- jq (`brew install jq`)
- Claude Code CLI (`claude` on PATH)
- Tailscale (`brew install --cask tailscale`) — signed in
- Optional: pick an [ntfy](https://ntfy.sh) topic name and install the ntfy iOS app on your phone

## One-time setup

```bash
cd App
npm install
cp .env.example .env
# Edit .env: set SHARED_TOKEN (openssl rand -hex 32) and NTFY_TOPIC.
```

Wire Claude Code's hooks into the bridge:

```bash
./scripts/install-hooks.sh
```

This merges entries for `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Notification`, and `Stop` into `~/.claude/settings.json`. Your original file is backed up.

## Daily use

Start the bridge service (leave it running in one terminal):

```bash
npm run dev
```

Expose it to your tailnet:

```bash
./scripts/tailscale-serve.sh
```

Copy the printed `https://<mac>.ts.net` URL into `PUBLIC_BASE_URL` in `.env` (used for push "View" links), then restart `npm run dev`.

Start a Claude session inside a named tmux window so the bridge can reach it:

```bash
./scripts/start-claude.sh backend ~/code/your-project
```

On your iPhone (Tailscale app connected):

1. Open `https://<mac>.ts.net/` in Safari.
2. **Share → Add to Home Screen.** Now you have a "Claude Bridge" app icon.
3. On first launch, paste the `SHARED_TOKEN` from `.env`.
4. Subscribe to your `NTFY_TOPIC` in the ntfy iOS app for push notifications.

You'll see your Mac's session in the list. Tap it to watch Claude work; type in the compose bar and tap **Send** to reply — your text lands in the tmux pane on the Mac exactly as if you'd typed it there.

## Configuration (`.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4417` | Local port the service listens on |
| `SHARED_TOKEN` | _required_ | Bearer token checked on every request |
| `NTFY_TOPIC` | _empty_ | ntfy topic for push; empty disables push |
| `NTFY_SERVER` | `https://ntfy.sh` | ntfy server (self-host if you like) |
| `TMUX_SESSION_PREFIX` | `claude-` | Session name becomes `<prefix><label>` |
| `PUBLIC_BASE_URL` | _empty_ | Click-URL on ntfy pushes (your tailnet URL) |
| `DB_PATH` | `data/bridge.db` | SQLite file for event history |

## Run as a login service (optional)

Create `~/Library/LaunchAgents/dev.local.cc-bridge.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>dev.local.cc-bridge</string>
  <key>WorkingDirectory</key><string>/absolute/path/to/App</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/npm</string>
    <string>run</string><string>dev</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>/tmp/cc-bridge.out.log</string>
  <key>StandardErrorPath</key><string>/tmp/cc-bridge.err.log</string>
</dict>
</plist>
```

Load it with `launchctl load ~/Library/LaunchAgents/dev.local.cc-bridge.plist`.

## Security model

- Service binds to `127.0.0.1` only. Tailscale Serve terminates HTTPS and proxies from your tailnet.
- Every request (HTTP and WS) carries `Authorization: Bearer <SHARED_TOKEN>`.
- Tmux targets in `/reply` are validated against the sessions table — no arbitrary targets can be injected. Reply text is sent with `tmux send-keys -l` (literal), so no key-name interpretation.
- `.env` is gitignored.
- If you prefer a public URL instead of Tailscale: use Cloudflare Tunnel + Cloudflare Access — don't expose `SHARED_TOKEN`-only auth to the public internet.

## Troubleshooting

- **"session not found" when replying** — you started Claude Code outside the tmux wrapper. Quit it and relaunch via `./scripts/start-claude.sh <label>`.
- **Events don't appear** — check `~/.claude/settings.json` has the six hook entries, and that each `on-*.sh` is executable (`chmod +x hooks/*.sh`). Re-run `./scripts/install-hooks.sh`.
- **Push doesn't arrive** — verify `NTFY_TOPIC` matches what you subscribed to in the ntfy app, and that the iOS notification permission is granted.
- **PWA says offline** — the shared token probably doesn't match. Tap the status chip → dialog will reopen; paste the right token.

## Project layout

```
server/        Fastify + WebSocket service (TypeScript)
web/           Mobile PWA (vanilla HTML/CSS/JS)
hooks/         Bash scripts run by Claude Code hooks
scripts/       install-hooks.sh, start-claude.sh, tailscale-serve.sh
```
