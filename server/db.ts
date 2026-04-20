import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { config } from "./config.js";

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id           TEXT PRIMARY KEY,
    label        TEXT NOT NULL,
    cwd          TEXT,
    tmux_target  TEXT,
    started_at   INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    title      TEXT,
    body       TEXT,
    payload    TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id, id);
`);

export interface SessionRow {
  id: string;
  label: string;
  cwd: string | null;
  tmux_target: string | null;
  started_at: number;
  last_seen_at: number;
}

export interface EventRow {
  id: number;
  session_id: string;
  kind: string;
  title: string | null;
  body: string | null;
  payload: string | null;
  created_at: number;
}

const upsertSessionStmt = db.prepare(`
  INSERT INTO sessions (id, label, cwd, tmux_target, started_at, last_seen_at)
  VALUES (@id, @label, @cwd, @tmux_target, @now, @now)
  ON CONFLICT(id) DO UPDATE SET
    label        = excluded.label,
    cwd          = COALESCE(excluded.cwd, sessions.cwd),
    tmux_target  = COALESCE(excluded.tmux_target, sessions.tmux_target),
    last_seen_at = excluded.last_seen_at
`);

const touchSessionStmt = db.prepare(`
  UPDATE sessions SET last_seen_at = ? WHERE id = ?
`);

const insertEventStmt = db.prepare(`
  INSERT INTO events (session_id, kind, title, body, payload, created_at)
  VALUES (?, ?, ?, ?, ?, ?)
`);

const getSessionStmt = db.prepare(`SELECT * FROM sessions WHERE id = ?`);
const listSessionsStmt = db.prepare(`
  SELECT * FROM sessions ORDER BY last_seen_at DESC LIMIT 100
`);
const listEventsStmt = db.prepare(`
  SELECT * FROM events WHERE session_id = ? AND id > ? ORDER BY id ASC LIMIT ?
`);
const getEventStmt = db.prepare(`SELECT * FROM events WHERE id = ?`);

export function upsertSession(args: {
  id: string;
  label: string;
  cwd?: string | null;
  tmuxTarget?: string | null;
}): void {
  upsertSessionStmt.run({
    id: args.id,
    label: args.label,
    cwd: args.cwd ?? null,
    tmux_target: args.tmuxTarget ?? null,
    now: Date.now(),
  });
}

export function insertEvent(args: {
  sessionId: string;
  kind: string;
  title?: string | null;
  body?: string | null;
  payload?: unknown;
}): EventRow {
  const now = Date.now();
  const payloadText =
    args.payload === undefined ? null : JSON.stringify(args.payload);
  const info = insertEventStmt.run(
    args.sessionId,
    args.kind,
    args.title ?? null,
    args.body ?? null,
    payloadText,
    now,
  );
  touchSessionStmt.run(now, args.sessionId);
  const row = getEventStmt.get(info.lastInsertRowid) as EventRow;
  return row;
}

export function getSession(id: string): SessionRow | undefined {
  return getSessionStmt.get(id) as SessionRow | undefined;
}

export function listSessions(): SessionRow[] {
  return listSessionsStmt.all() as SessionRow[];
}

export function listEventsSince(
  sessionId: string,
  afterId: number,
  limit = 500,
): EventRow[] {
  return listEventsStmt.all(sessionId, afterId, limit) as EventRow[];
}
