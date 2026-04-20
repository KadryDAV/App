import type { FastifyInstance } from "fastify";
import { config } from "../config.js";
import { bus } from "../bus.js";

export async function streamRoutes(app: FastifyInstance): Promise<void> {
  app.get("/stream", { websocket: true }, (socket, req) => {
    const url = new URL(req.url ?? "/", "http://x");
    const token = url.searchParams.get("token");
    if (token !== config.sharedToken) {
      try {
        socket.send(JSON.stringify({ type: "error", error: "unauthorized" }));
      } catch {
        /* ignore */
      }
      socket.close(4001, "unauthorized");
      return;
    }

    socket.send(JSON.stringify({ type: "hello", at: Date.now() }));

    const unsub = bus.subscribe((msg) => {
      try {
        socket.send(JSON.stringify(msg));
      } catch {
        /* ignore transient send errors */
      }
    });

    const ping = setInterval(() => {
      try {
        socket.send(JSON.stringify({ type: "ping", at: Date.now() }));
      } catch {
        /* ignore */
      }
    }, 25_000);

    socket.on("close", () => {
      clearInterval(ping);
      unsub();
    });
  });
}
