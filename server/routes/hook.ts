import type { FastifyInstance } from "fastify";
import { requireToken } from "../auth.js";
import { bus } from "../bus.js";
import { insertEvent, upsertSession } from "../db.js";
import { ntfyPublish } from "../ntfy.js";
import { config } from "../config.js";

interface HookBody {
  hook: string;
  sessionId?: string;
  label?: string;
  cwd?: string;
  tmuxTarget?: string;
  title?: string;
  body?: string;
  payload?: unknown;
}

const KIND_BY_HOOK: Record<string, string> = {
  SessionStart: "session_start",
  UserPromptSubmit: "prompt",
  PreToolUse: "tool_start",
  PostToolUse: "tool_end",
  Notification: "notify",
  Stop: "stop",
};

export async function hookRoutes(app: FastifyInstance): Promise<void> {
  app.post("/hook", async (req, reply) => {
    if (!requireToken(req, reply)) return;
    const b = req.body as HookBody | undefined;
    if (!b || !b.hook || !b.sessionId) {
      reply.code(400).send({ error: "hook and sessionId required" });
      return;
    }

    upsertSession({
      id: b.sessionId,
      label: b.label ?? b.sessionId.slice(0, 8),
      cwd: b.cwd,
      tmuxTarget: b.tmuxTarget,
    });

    const kind = KIND_BY_HOOK[b.hook] ?? b.hook.toLowerCase();
    const event = insertEvent({
      sessionId: b.sessionId,
      kind,
      title: b.title ?? null,
      body: b.body ?? null,
      payload: b.payload,
    });
    bus.publish({ type: "event", event });

    if (b.hook === "Notification") {
      await ntfyPublish({
        title: b.title || "Claude needs you",
        message: (b.body || "Open the bridge to respond.").slice(0, 400),
        priority: "high",
        tags: ["bell"],
        clickUrl: clickUrlFor(b.sessionId),
      });
    } else if (b.hook === "Stop") {
      await ntfyPublish({
        title: b.title || "Claude finished a turn",
        message: (b.body || "Tap to review.").slice(0, 400),
        priority: "default",
        tags: ["white_check_mark"],
        clickUrl: clickUrlFor(b.sessionId),
      });
    }

    reply.send({ ok: true, eventId: event.id });
  });
}

function clickUrlFor(sessionId: string): string | undefined {
  if (!config.publicBaseUrl) return undefined;
  return `${config.publicBaseUrl.replace(/\/$/, "")}/#session=${encodeURIComponent(
    sessionId,
  )}`;
}
