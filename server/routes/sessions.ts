import type { FastifyInstance } from "fastify";
import { requireToken } from "../auth.js";
import { getSession, listEventsSince, listSessions } from "../db.js";

interface EventsQuery {
  after?: string;
  limit?: string;
}

export async function sessionRoutes(app: FastifyInstance): Promise<void> {
  app.get("/sessions", async (req, reply) => {
    if (!requireToken(req, reply)) return;
    reply.send({ sessions: listSessions() });
  });

  app.get<{ Params: { id: string }; Querystring: EventsQuery }>(
    "/sessions/:id/events",
    async (req, reply) => {
      if (!requireToken(req, reply)) return;
      const session = getSession(req.params.id);
      if (!session) {
        reply.code(404).send({ error: "session not found" });
        return;
      }
      const after = Number(req.query.after ?? 0) || 0;
      const limit = Math.min(Number(req.query.limit ?? 500) || 500, 1000);
      reply.send({
        session,
        events: listEventsSince(session.id, after, limit),
      });
    },
  );
}
