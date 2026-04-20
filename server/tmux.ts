import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function tmuxHasSession(target: string): Promise<boolean> {
  try {
    await run("tmux", ["has-session", "-t", target]);
    return true;
  } catch {
    return false;
  }
}

// Send text into a tmux pane as if typed, then press Enter.
// Uses `-l` (literal) so tmux key-name tokens inside the user's text are not interpreted.
export async function tmuxSendReply(
  target: string,
  text: string,
): Promise<void> {
  if (!/^[A-Za-z0-9_.\-:%@]+$/.test(target)) {
    throw new Error(`Refusing unsafe tmux target: ${target}`);
  }
  const exists = await tmuxHasSession(target);
  if (!exists) throw new Error(`tmux session not found: ${target}`);

  const normalized = text.replace(/\r\n/g, "\n");
  await run("tmux", ["send-keys", "-t", target, "-l", normalized]);
  await run("tmux", ["send-keys", "-t", target, "Enter"]);
}
