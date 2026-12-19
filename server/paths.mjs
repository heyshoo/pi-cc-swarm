import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const STATE_ROOT =
  process.env.PI_CC_SWARM_HOME || path.join(os.homedir(), ".pi-cc-swarm");

export function realpathSafe(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/** Stable per-project key used when no Claude session id is known. */
export function projectKey(cwd = process.cwd()) {
  const real = realpathSafe(cwd);
  const hash = createHash("sha256").update(real).digest("hex").slice(0, 16);
  const slug =
    (path.basename(real) || "project")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project";
  return `${slug}-${hash}`;
}

function safeId(id) {
  return String(id).replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 120);
}

/**
 * Inbox file for worker -> orchestrator messages.
 *
 * When Claude Code runs the server it passes CLAUDE_CODE_SESSION_ID. We key
 * the inbox by that session id so two Claude sessions in the same project do
 * not drain each other's worker messages. Without a session id (other MCP
 * clients, tests) we fall back to the per-project key.
 */
export function inboxFile(cwd = process.cwd(), sessionId = null) {
  if (process.env.PI_CC_SWARM_INBOX_FILE) return process.env.PI_CC_SWARM_INBOX_FILE;
  if (sessionId) {
    return path.join(STATE_ROOT, "inbox", `session-${safeId(sessionId)}.jsonl`);
  }
  return path.join(STATE_ROOT, "inbox", `${projectKey(cwd)}.jsonl`);
}

export function wakeLockFile(cwd = process.cwd(), sessionId = null) {
  if (process.env.PI_CC_SWARM_INBOX_FILE) {
    return `${process.env.PI_CC_SWARM_INBOX_FILE}.wake.pid`;
  }
  if (sessionId) {
    return path.join(STATE_ROOT, "inbox", `session-${safeId(sessionId)}.wake.pid`);
  }
  return path.join(STATE_ROOT, "inbox", `${projectKey(cwd)}.wake.pid`);
}

export function runDir(pid = process.pid, startedAt = Date.now()) {
  return path.join(STATE_ROOT, "runs", `${pid}-${startedAt}`);
}
