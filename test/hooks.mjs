#!/usr/bin/env node
/**
 * Hook tests (no model calls):
 *   - inbox-context drains a file and prints formatted items on stdout
 *   - inbox-wake waits, wakes on a new item with exit 2 + stderr, and
 *     releases its lock
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-cc-swarm-hooks-"));
const inbox = path.join(tmp, "inbox.jsonl");
const project = path.join(tmp, "project");
fs.mkdirSync(project, { recursive: true });

function runHook(script, input, env = {}) {
  return new Promise((resolve) => {
    const child = spawn("node", [path.join(repo, "hooks", script)], {
      cwd: project,
      env: { ...process.env, PI_CC_SWARM_INBOX_FILE: inbox, ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.stdin.end(JSON.stringify(input));
    child.on("exit", (code) => resolve({ code, out, err }));
  });
}

function writeItem(text) {
  fs.appendFileSync(
    inbox,
    JSON.stringify({
      ts: Date.now(),
      workerId: "w1",
      workerName: "worker-1",
      kind: "done",
      text,
    }) + "\n",
  );
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
}

const input = { cwd: project, hook_event_name: "UserPromptSubmit" };

// 1. inbox-context drains existing items.
writeItem("first message");
const ctx = await runHook("inbox-context.mjs", input);
console.log("inbox-context exit", ctx.code, "stdout:", ctx.out.trim());
assert(ctx.code === 0, "inbox-context exit 0");
assert(/first message/.test(ctx.out), "inbox-context printed item");
assert(!fs.existsSync(inbox), "inbox drained");

// 2. inbox-context with empty inbox prints nothing.
const ctx2 = await runHook("inbox-context.mjs", input);
assert(ctx2.code === 0 && ctx2.out.trim() === "", "inbox-context empty");

// 3. inbox-wake wakes on a new item: exit 2 and stderr has the item.
const wakePromise = runHook(
  "inbox-wake.mjs",
  { cwd: project, hook_event_name: "Stop" },
  { PI_CC_SWARM_WAKE_TIMEOUT_MS: "8000" },
);
setTimeout(() => writeItem("wake up please"), 700);
const wake = await wakePromise;
console.log("inbox-wake exit", wake.code, "stderr:", wake.err.trim());
assert(wake.code === 2, "inbox-wake exits 2");
assert(/wake up please/.test(wake.err), "inbox-wake printed item to stderr");
assert(!fs.existsSync(`${inbox}.wake.pid`), "wake lock released");

// 4. inbox-wake exits 0 on timeout.
const idle = await runHook(
  "inbox-wake.mjs",
  { cwd: project, hook_event_name: "Stop" },
  { PI_CC_SWARM_WAKE_TIMEOUT_MS: "600" },
);
assert(idle.code === 0, "inbox-wake timeout exits 0");
assert(!fs.existsSync(`${inbox}.wake.pid`), "wake lock released after timeout");

// 5. Session-bound inbox: hooks key the inbox by Claude session_id, so two
// Claude sessions in the same project never drain each other's messages.
const home2 = path.join(tmp, "home2");
const sessInbox = path.join(home2, "inbox", "session-sess-abc.jsonl");
const otherInbox = path.join(home2, "inbox", "session-sess-other.jsonl");
fs.mkdirSync(path.dirname(sessInbox), { recursive: true });
fs.writeFileSync(
  sessInbox,
  JSON.stringify({ ts: Date.now(), workerId: "w1", workerName: "w1", kind: "done", text: "for session abc" }) + "\n",
);
fs.writeFileSync(
  otherInbox,
  JSON.stringify({ ts: Date.now(), workerId: "w2", workerName: "w2", kind: "done", text: "for session other" }) + "\n",
);
const sessCtx = await runHook(
  "inbox-context.mjs",
  { cwd: project, session_id: "sess-abc" },
  { PI_CC_SWARM_HOME: home2, PI_CC_SWARM_INBOX_FILE: "" },
);
assert(sessCtx.code === 0 && /for session abc/.test(sessCtx.out), "session inbox drained");
assert(!fs.existsSync(sessInbox), "session inbox file removed");
assert(fs.existsSync(otherInbox), "other session inbox untouched");

// 6. The Stop watcher also binds to the session inbox.
const sessWakePromise = runHook(
  "inbox-wake.mjs",
  { cwd: project, session_id: "sess-abc", hook_event_name: "Stop" },
  { PI_CC_SWARM_HOME: home2, PI_CC_SWARM_INBOX_FILE: "", PI_CC_SWARM_WAKE_TIMEOUT_MS: "8000" },
);
setTimeout(() => {
  fs.writeFileSync(
    sessInbox,
    JSON.stringify({ ts: Date.now(), workerId: "w1", workerName: "w1", kind: "done", text: "wake session abc" }) + "\n",
  );
}, 600);
const sessWake = await sessWakePromise;
assert(sessWake.code === 2 && /wake session abc/.test(sessWake.err), "session wake works");
assert(!fs.existsSync(sessInbox), "session inbox drained by wake");
assert(fs.existsSync(otherInbox), "other session inbox still untouched");

console.log("\nHOOK TESTS PASSED");
