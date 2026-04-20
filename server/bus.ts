import { EventEmitter } from "node:events";
import type { EventRow, SessionRow } from "./db.js";

type Message =
  | { type: "event"; event: EventRow }
  | { type: "session"; session: SessionRow };

class Bus extends EventEmitter {
  publish(msg: Message): void {
    this.emit("msg", msg);
  }
  subscribe(handler: (msg: Message) => void): () => void {
    this.on("msg", handler);
    return () => this.off("msg", handler);
  }
}

export const bus = new Bus();
bus.setMaxListeners(1000);
export type { Message };
