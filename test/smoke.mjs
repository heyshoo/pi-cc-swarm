#!/usr/bin/env node
/**
 * End-to-end smoke test for the pi-cc-swarm MCP server.
 *
 * Starts server/index.mjs over stdio, then:
 *   1. lists tools
 *   2. spawns a real pi worker and waits for it to settle
 *   3. reads its result
 *   4. spawns a second worker that calls notify_parent
 *   5. drains the inbox with pi_inbox
 *   6. kills both workers
 *
 * This makes real model calls through the user's configured pi provider.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-cc-swarm-smoke-"));
const project = path.join(tmp, "project");
fs.mkdirSync(project, { recursive: true });
const home = path.join(tmp, "home");

const server = spawn("node", [path.join(repo, "server", "index.mjs")], {
  cwd: project,
  env: { ...process.env, PI_CC_SWARM_HOME: home },
  stdio: ["pipe", "pipe", "pipe"],
});

let stderr = "";
server.stderr.setEncoding("utf8");
server.stderr.on("data", (d) => {
  stderr += d;
});

let buffer = "";
const pending = new Map();
let nextId = 0;

server.stdout.setEncoding("utf8");
server.stdout.on("data", (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, idx).replace(/\r$/, "");
    buffer = buffer.slice(idx + 1);
    if (!line.trim()) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.id != null && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
  }
});

function rpc(method, params, timeoutMs = 120000) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`rpc ${method} timed out`));
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function notify(method, params) {
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

async function callTool(name, args = {}) {
  const res = await rpc("tools/call", { name, arguments: args });
  const text = res?.content?.[0]?.text ?? "";
  if (res?.isError) throw new Error(`${name} failed: ${text}`);
  return text;
}

function log(label, value) {
  console.log(`\n=== ${label} ===`);
  console.log(value);
}

function assert(cond, message) {
  if (!cond) throw new Error(`ASSERT: ${message}`);
}

async function main() {
  const init = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "pi-cc-swarm-smoke", version: "0.1.0" },
  });
  assert(init.serverInfo?.name === "pi-cc-swarm", "server name");
  notify("notifications/initialized", {});

  const listed = await rpc("tools/list", {});
  const names = listed.tools.map((t) => t.name);
  assert(names.includes("pi_spawn"), "pi_spawn listed");
  assert(names.includes("pi_send"), "pi_send listed");
  assert(names.includes("pi_wait"), "pi_wait listed");
  assert(names.includes("pi_inbox"), "pi_inbox listed");
  log("tools", names.join(", "));

  // 1. Simple worker: spawn, wait until settled, read result.
  const spawnText = await callTool("pi_spawn", {
    name: "smoke",
    prompt:
      "Reply with exactly the word pong. Do not call any tools. Then finish.",
  });
  log("pi_spawn", spawnText);
  const idMatch = spawnText.match(/Spawned (w\d+)/);
  assert(idMatch, "spawn returned worker id");
  const w1 = idMatch[1];

  const waitText = await callTool("pi_wait", {
    id: w1,
    timeoutMs: 120000,
    until: "settled",
  });
  log("pi_wait", waitText);

  const resultText = await callTool("pi_result", { id: w1 });
  log("pi_result", resultText);
  assert(/pong/i.test(resultText), "worker replied pong");

  // 2. Worker that calls notify_parent -> inbox -> pi_inbox.
  const spawn2 = await callTool("pi_spawn", {
    name: "notifier",
    prompt:
      "Call the notify_parent tool once with message 'hello from worker' and kind 'info'. Then reply with exactly: notified. Do not call other tools.",
  });
  log("pi_spawn (notifier)", spawn2);
  const w2 = spawn2.match(/Spawned (w\d+)/)[1];

  const wait2 = await callTool("pi_wait", {
    id: w2,
    timeoutMs: 120000,
    until: "settled",
  });
  log("pi_wait (notifier)", wait2);

  // Give the bridge a moment to flush the inbox file.
  await new Promise((r) => setTimeout(r, 300));
  const inboxText = await callTool("pi_inbox", {});
  log("pi_inbox", inboxText);
  assert(/hello from worker/.test(inboxText), "notify_parent message reached inbox");

  log("pi_list", await callTool("pi_list", {}));

  log("pi_kill", await callTool("pi_kill", { id: w1 }));
  log("pi_kill", await callTool("pi_kill", { id: w2 }));

  console.log("\nSMOKE TEST PASSED");
}

main()
  .catch((err) => {
    console.error("\nSMOKE TEST FAILED:", err.message);
    if (stderr) console.error("server stderr:\n" + stderr);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      server.stdin.end();
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
    try {
      server.kill("SIGTERM");
    } catch {}
  });
