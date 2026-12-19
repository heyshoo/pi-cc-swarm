import fs from "node:fs";
import path from "node:path";
import { inboxFile, wakeLockFile } from "../server/paths.mjs";

export function readStdinJson(timeoutMs = 2000) {
  return new Promise((resolve) => {
    let raw = "";
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        resolve(raw.trim() ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    };
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      raw += chunk;
    });
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
    const timer = setTimeout(finish, timeoutMs);
    timer.unref?.();
  });
}

export function resolveInbox(input) {
  const sessionId =
    input?.session_id || process.env.CLAUDE_CODE_SESSION_ID || null;
  return inboxFile(input?.cwd || process.cwd(), sessionId);
}

export function resolveLock(input) {
  const sessionId =
    input?.session_id || process.env.CLAUDE_CODE_SESSION_ID || null;
  return wakeLockFile(input?.cwd || process.cwd(), sessionId);
}

/**
 * Atomically take the inbox file and return its entries. rename() is the
 * lock: two drains can never read the same file.
 */
export function drainInboxFile(file) {
  const tmp = `${file}.draining.${process.pid}.${Date.now()}`;
  try {
    fs.renameSync(file, tmp);
  } catch (err) {
    if (err?.code === "ENOENT") return [];
    throw err;
  }
  try {
    const raw = fs.readFileSync(tmp, "utf8");
    fs.unlinkSync(tmp);
    return raw
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    try {
      fs.unlinkSync(tmp);
    } catch {}
    return [];
  }
}

export function formatItems(items) {
  return items
    .map((it) => {
      const label =
        it.source === "notify_parent" ? "message" : it.kind || "notice";
      const who = `${it.workerName ?? "worker"} (${it.workerId ?? "?"})`;
      return `[pi-cc-swarm] ${who} ${label}:\n${it.text ?? ""}`;
    })
    .join("\n\n");
}

export function pidAlive(pid) {
  if (!Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function acquireLock(lockFile) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  for (let i = 0; i < 3; i++) {
    try {
      fs.writeFileSync(lockFile, String(process.pid), { flag: "wx" });
      return true;
    } catch (err) {
      if (err?.code !== "EEXIST") return false;
      let other = NaN;
      try {
        other = parseInt(fs.readFileSync(lockFile, "utf8").trim(), 10);
      } catch {}
      if (Number.isFinite(other) && other !== process.pid && pidAlive(other)) {
        return false;
      }
      try {
        fs.unlinkSync(lockFile);
      } catch {}
    }
  }
  return false;
}

export function releaseLock(lockFile) {
  try {
    const cur = parseInt(fs.readFileSync(lockFile, "utf8").trim(), 10);
    if (cur === process.pid) fs.unlinkSync(lockFile);
  } catch {}
}
