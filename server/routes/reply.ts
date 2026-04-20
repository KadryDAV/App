import type { FastifyInstance } from "fastify";
import { requireToken } from "../auth.js";
import { getSession, insertEvent } from "../db.js";
import { bus } from "../bus.js";
import { tmuxSendReply } from "../tmux.js";

interface ReplyBody {
  sessionId?: string;
  text?: string;
}

export async function replyRoutes(app: FastifyInstance): Promise<void> {
  app.post("/reply", async (req, reply) => {
    if (!requireToken(req, reply)) return;
    const { sessionId, text } = (req.body ?? {}) as ReplyBody;
    if (!sessionId || typeof text !== "string" || !text.trim()) {
      reply.code(400).send({ error: "sessionId and non-empty text required" });
      return;
    }
    const session = getSession(sessionId);
    if (!session) {
      reply.code(404).send({ error: "session not found" });
      return;
    }
    if (!session.tmux_target) {
      reply.code(409).send({
        error: "no tmux target on file for this session — start Claude via scripts/start-claude.sh",
      });
      return;
    }
    try {
      await tmuxSendReply(session.tmux_target, text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      reply.code(502).send({ error: `tmux send failed: ${msg}` });
      return;
    }
    const event = insertEvent({
      sessionId,
      kind: "phone_reply",
      title: "Reply from iPhone",
      body: text,
    });
    bus.publish({ type: "event", event });
    reply.send({ ok: true, eventId: event.id });
  });
}
