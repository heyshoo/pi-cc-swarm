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

/** Stable per-project key used to share an inbox between the MCP server and hooks. */
export function projectKey(cwd = process.cwd()) {
  const real = realpathSafe(cwd);
  const hash = createHash("sha256").update(real).digest("hex").slice(0, 16);
  const slug =
    (path.basename(real) || "project")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "project";
  return `${slug}-${hash}`;
}

export function inboxFile(cwd = process.cwd()) {
  if (process.env.PI_CC_SWARM_INBOX_FILE) return process.env.PI_CC_SWARM_INBOX_FILE;
  return path.join(STATE_ROOT, "inbox", `${projectKey(cwd)}.jsonl`);
}

export function wakeLockFile(cwd = process.cwd()) {
  if (process.env.PI_CC_SWARM_INBOX_FILE) {
    return `${process.env.PI_CC_SWARM_INBOX_FILE}.wake.pid`;
  }
  return path.join(STATE_ROOT, "inbox", `${projectKey(cwd)}.wake.pid`);
}

export function runDir(pid = process.pid, startedAt = Date.now()) {
  return path.join(STATE_ROOT, "runs", `${pid}-${startedAt}`);
}
