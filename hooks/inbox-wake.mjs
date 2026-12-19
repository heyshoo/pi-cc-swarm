#!/usr/bin/env node
/**
 * Stop hook (asyncRewake): wait for a pi-cc-swarm worker message, then print it
 * to stderr and exit 2. Claude Code shows the stderr to Claude as a system
 * reminder and wakes an idle session.
 *
 * Only one watcher runs per project. The lock file holds the watcher PID.
 */

import {
  acquireLock,
  drainInboxFile,
  formatItems,
  pidAlive,
  readStdinJson,
  releaseLock,
  resolveInbox,
  resolveLock,
} from "./lib.mjs";

const input = await readStdinJson();
const file = resolveInbox(input);
const lockFile = resolveLock(input);

// In headless / SDK sessions there is no idle user to wake. A blocking
// asyncRewake hook would keep `claude -p` alive after the turn ends.
const entrypoint = process.env.CLAUDE_CODE_ENTRYPOINT || "";
const headless =
  entrypoint.startsWith("sdk") ||
  process.env.CLAUDE_CODE_SESSION_ATTENDED === "0";
if (headless) {
  process.exit(0);
}

let exiting = false;
function finish(code, text) {
  if (exiting) return;
  exiting = true;
  releaseLock(lockFile);
  if (text) process.stderr.write(text + "\n");
  process.exit(code);
}

// If another watcher is already running for this project, it will handle
// any pending items. Exit quietly.
if (!acquireLock(lockFile)) {
  process.exit(0);
}

// If Claude Code killed an earlier watcher, clear the stale lock.
// (acquireLock already handles stale locks; this is just a safeguard.)

const timeoutMs = Number(process.env.PI_CC_SWARM_WAKE_TIMEOUT_MS || 55 * 60 * 1000);
const startedAt = Date.now();

function check() {
  const items = drainInboxFile(file);
  if (items.length) {
    finish(2, formatItems(items));
    return true;
  }
  return false;
}

if (!check()) {
  const timer = setInterval(() => {
    if (check()) return;
    if (Date.now() - startedAt > timeoutMs) finish(0);
  }, 500);
  // Keep the watcher alive until timeout, wake, or process kill.
  timer.ref?.();
}

// If the parent Claude process disappears, exit so the lock is released.
const parentPid = process.ppid;
const parentCheck = setInterval(() => {
  if (!pidAlive(parentPid)) finish(0);
}, 5000);
parentCheck.ref?.();
