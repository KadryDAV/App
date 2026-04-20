import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "./config.js";

export function requireToken(req: FastifyRequest, reply: FastifyReply): boolean {
  const header = req.headers["authorization"];
  const queryToken =
    typeof (req.query as Record<string, unknown>)?.token === "string"
      ? ((req.query as Record<string, string>).token as string)
      : undefined;
  const provided = header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : queryToken;
  if (!provided || provided !== config.sharedToken) {
    reply.code(401).send({ error: "unauthorized" });
    return false;
  }
  return true;
}
