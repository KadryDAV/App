import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import fastifyWebsocket from "@fastify/websocket";
import fs from "node:fs";
import { config } from "./config.js";
import { hookRoutes } from "./routes/hook.js";
import { replyRoutes } from "./routes/reply.js";
import { sessionRoutes } from "./routes/sessions.js";
import { streamRoutes } from "./routes/stream.js";

async function main(): Promise<void> {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? "info" },
    bodyLimit: 2 * 1024 * 1024,
  });

  await app.register(fastifyWebsocket);

  if (fs.existsSync(config.webRoot)) {
    await app.register(fastifyStatic, {
      root: config.webRoot,
      prefix: "/",
      index: ["index.html"],
    });
  }

  app.get("/healthz", async () => ({ ok: true }));

  await app.register(hookRoutes);
  await app.register(replyRoutes);
  await app.register(sessionRoutes);
  await app.register(streamRoutes);

  const host = "127.0.0.1";
  await app.listen({ port: config.port, host });
  app.log.info(
    { port: config.port, publicBaseUrl: config.publicBaseUrl || "(unset)" },
    "bridge ready",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
