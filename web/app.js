// Mobile PWA for the Claude Code phone bridge.
// Uses a shared token stored in localStorage and a WebSocket for live events.

const state = {
  token: localStorage.getItem("cc-bridge-token") || "",
  sessions: new Map(), // id -> session
  events: new Map(), // sessionId -> [events]
  lastEventId: new Map(), // sessionId -> max id we have
  activeSessionId: null,
  ws: null,
  wsBackoff: 1000,
  unread: new Map(), // sessionId -> count
};

const el = {
  status: document.getElementById("status"),
  sessions: document.getElementById("sessions"),
  sessionsEmpty: document.getElementById("sessionsEmpty"),
  sessionList: document.getElementById("sessionList"),
  sessionView: document.getElementById("sessionView"),
  feed: document.getElementById("feed"),
  title: document.getElementById("title"),
  backBtn: document.getElementById("backBtn"),
  composer: document.getElementById("composer"),
  replyText: document.getElementById("replyText"),
  sendBtn: document.getElementById("sendBtn"),
  tokenDialog: document.getElementById("tokenDialog"),
  tokenInput: document.getElementById("tokenInput"),
};

async function api(path, opts = {}) {
  const headers = new Headers(opts.headers || {});
  headers.set("Authorization", `Bearer ${state.token}`);
  if (opts.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, { ...opts, headers });
  if (res.status === 401) {
    askForToken();
    throw new Error("unauthorized");
  }
  if (!res.ok) throw new Error(`${path} → ${res.status}`);
  return res.json();
}

function askForToken() {
  el.tokenInput.value = state.token;
  el.tokenDialog.showModal();
}

el.tokenDialog.addEventListener("close", () => {
  const v = el.tokenInput.value.trim();
  if (v) {
    state.token = v;
    localStorage.setItem("cc-bridge-token", v);
    bootstrap();
  }
});

function setStatus(online) {
  el.status.textContent = online ? "live" : "offline";
  el.status.className = `status ${online ? "status-online" : "status-offline"}`;
}

function fmtTime(ts) {
  const d = new Date(ts);
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

function fmtRel(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const ICONS = {
  session_start: "▶",
  prompt: "›",
  tool_start: "⚙",
  tool_end: "✓",
  notify: "!",
  stop: "■",
  phone_reply: "📱",
};

const LABELS = {
  session_start: "Session started",
  prompt: "You (on Mac)",
  tool_start: "Tool",
  tool_end: "Tool done",
  notify: "Claude needs you",
  stop: "Turn complete",
  phone_reply: "You (from phone)",
};

function renderSessionList() {
  const sessions = [...state.sessions.values()].sort(
    (a, b) => b.last_seen_at - a.last_seen_at,
  );
  el.sessions.innerHTML = "";
  el.sessionsEmpty.hidden = sessions.length > 0;
  for (const s of sessions) {
    const li = document.createElement("li");
    li.className = "session";
    li.addEventListener("click", () => openSession(s.id));
    const title = document.createElement("div");
    title.className = "session-title";
    title.textContent = s.label;
    const meta = document.createElement("div");
    meta.className = "session-meta";
    meta.textContent = `${s.cwd || ""} · ${fmtRel(s.last_seen_at)}`;
    li.append(title, meta);
    const unread = state.unread.get(s.id) || 0;
    if (unread > 0) {
      const badge = document.createElement("div");
      badge.className = "session-unread";
      badge.textContent = `${unread} new`;
      li.append(badge);
    }
    el.sessions.append(li);
  }
}

function renderEvent(ev) {
  const div = document.createElement("div");
  div.className = `event ${ev.kind}`;
  div.dataset.id = ev.id;
  const head = document.createElement("div");
  head.className = "event-head";
  const icon = document.createElement("span");
  icon.className = "event-icon";
  icon.textContent = ICONS[ev.kind] || "·";
  const title = document.createElement("span");
  title.className = "event-title";
  title.textContent = ev.title || LABELS[ev.kind] || ev.kind;
  const time = document.createElement("span");
  time.className = "event-time";
  time.textContent = fmtTime(ev.created_at);
  head.append(icon, title, time);
  div.append(head);
  if (ev.body) {
    const body = document.createElement("div");
    body.className =
      ev.kind === "tool_start" ||
      ev.kind === "tool_end" ||
      ev.kind === "session_start"
        ? "event-body mono"
        : "event-body";
    body.textContent = ev.body;
    div.append(body);
  }
  return div;
}

function renderFeed(sessionId) {
  const events = state.events.get(sessionId) || [];
  el.feed.innerHTML = "";
  for (const ev of events) el.feed.append(renderEvent(ev));
  el.feed.parentElement.scrollTop = el.feed.parentElement.scrollHeight;
}

function appendEvent(ev) {
  const arr = state.events.get(ev.session_id) || [];
  if (arr.length && arr[arr.length - 1].id >= ev.id) return;
  arr.push(ev);
  state.events.set(ev.session_id, arr);
  state.lastEventId.set(
    ev.session_id,
    Math.max(state.lastEventId.get(ev.session_id) || 0, ev.id),
  );
  if (state.activeSessionId === ev.session_id) {
    const atBottom =
      el.main().scrollTop + el.main().clientHeight >=
      el.main().scrollHeight - 50;
    el.feed.append(renderEvent(ev));
    if (atBottom) el.main().scrollTop = el.main().scrollHeight;
  } else {
    state.unread.set(
      ev.session_id,
      (state.unread.get(ev.session_id) || 0) + 1,
    );
    renderSessionList();
  }
}

el.main = () => document.getElementById("main");

async function openSession(id) {
  state.activeSessionId = id;
  state.unread.set(id, 0);
  el.sessionList.hidden = true;
  el.sessionView.hidden = false;
  el.composer.hidden = false;
  el.backBtn.hidden = false;
  const s = state.sessions.get(id);
  el.title.textContent = s ? s.label : id.slice(0, 8);
  if (!state.events.has(id)) {
    try {
      const data = await api(`/sessions/${encodeURIComponent(id)}/events`);
      state.events.set(id, data.events);
      state.lastEventId.set(
        id,
        data.events.length ? data.events[data.events.length - 1].id : 0,
      );
    } catch {
      /* leave empty */
    }
  }
  renderFeed(id);
}

function closeSession() {
  state.activeSessionId = null;
  el.sessionList.hidden = false;
  el.sessionView.hidden = true;
  el.composer.hidden = true;
  el.backBtn.hidden = true;
  el.title.textContent = "Claude Bridge";
  renderSessionList();
}

el.backBtn.addEventListener("click", closeSession);

el.composer.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = el.replyText.value;
  const id = state.activeSessionId;
  if (!id || !text.trim()) return;
  el.sendBtn.disabled = true;
  try {
    await api("/reply", {
      method: "POST",
      body: JSON.stringify({ sessionId: id, text }),
    });
    el.replyText.value = "";
    autoSize();
  } catch (err) {
    alert(`Send failed: ${err.message}`);
  } finally {
    el.sendBtn.disabled = false;
  }
});

function autoSize() {
  el.replyText.style.height = "auto";
  el.replyText.style.height =
    Math.min(el.replyText.scrollHeight, 160) + "px";
}
el.replyText.addEventListener("input", autoSize);
el.replyText.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    el.composer.dispatchEvent(new Event("submit", { cancelable: true }));
  }
});

function connectWS() {
  if (!state.token) return;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const url = `${proto}://${location.host}/stream?token=${encodeURIComponent(
    state.token,
  )}`;
  const ws = new WebSocket(url);
  state.ws = ws;
  ws.addEventListener("open", () => {
    setStatus(true);
    state.wsBackoff = 1000;
    backfillActive();
  });
  ws.addEventListener("close", () => {
    setStatus(false);
    setTimeout(connectWS, state.wsBackoff);
    state.wsBackoff = Math.min(state.wsBackoff * 2, 30_000);
  });
  ws.addEventListener("error", () => ws.close());
  ws.addEventListener("message", (msg) => {
    let data;
    try {
      data = JSON.parse(msg.data);
    } catch {
      return;
    }
    if (data.type === "event") {
      appendEvent(data.event);
    } else if (data.type === "session") {
      state.sessions.set(data.session.id, data.session);
      renderSessionList();
    }
  });
}

async function backfillActive() {
  const id = state.activeSessionId;
  if (!id) return;
  const after = state.lastEventId.get(id) || 0;
  try {
    const data = await api(
      `/sessions/${encodeURIComponent(id)}/events?after=${after}`,
    );
    for (const ev of data.events) appendEvent(ev);
  } catch {
    /* ignore */
  }
}

async function loadSessions() {
  try {
    const data = await api("/sessions");
    state.sessions = new Map(data.sessions.map((s) => [s.id, s]));
    renderSessionList();
    const hash = location.hash.match(/session=([^&]+)/);
    if (hash) openSession(decodeURIComponent(hash[1]));
  } catch (err) {
    if (err.message !== "unauthorized") console.warn(err);
  }
}

async function bootstrap() {
  if (!state.token) {
    askForToken();
    return;
  }
  await loadSessions();
  if (state.ws) state.ws.close();
  connectWS();
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

bootstrap();
