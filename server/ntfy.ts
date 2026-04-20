import { config } from "./config.js";

type Priority = "min" | "low" | "default" | "high" | "max";

export interface NtfyPush {
  title: string;
  message: string;
  priority?: Priority;
  tags?: string[];
  clickUrl?: string;
}

export async function ntfyPublish(push: NtfyPush): Promise<void> {
  if (!config.ntfyTopic) return;
  const url = `${config.ntfyServer.replace(/\/$/, "")}/${encodeURIComponent(
    config.ntfyTopic,
  )}`;
  const headers: Record<string, string> = {
    "Content-Type": "text/plain; charset=utf-8",
    Title: encodeHeader(push.title),
  };
  if (push.priority) headers["Priority"] = push.priority;
  if (push.tags?.length) headers["Tags"] = push.tags.join(",");
  if (push.clickUrl) headers["Click"] = push.clickUrl;
  try {
    await fetch(url, { method: "POST", headers, body: push.message });
  } catch (err) {
    console.warn("[ntfy] publish failed:", err);
  }
}

// ntfy headers are ASCII; escape non-ASCII via RFC 2047-ish inline.
function encodeHeader(s: string): string {
  // eslint-disable-next-line no-control-regex
  return /[^\x00-\x7F]/.test(s)
    ? `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`
    : s;
}
