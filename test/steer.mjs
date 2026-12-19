#!/usr/bin/env node
/**
 * Mid-run steering test: a worker starts a slow bash tool call, then Claude
 * sends mode=steer. The steer must be delivered after the tool call and
 * change the worker's answer.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pi-cc-swarm-steer-"));
const project = path.join(tmp, "project");
fs.mkdirSync(project, { recursive: true });

const server = spawn("node", [path.join(repo, "server", "index.mjs")], {
  cwd: project,
  env: { ...process.env, PI_CC_SWARM_HOME: path.join(tmp, "home") },
  stdio: ["pipe", "pipe", "pipe"],
});
server.stderr.setEncoding("utf8");
server.stderr.on("data", (d) => process.stderr.write(d));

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

function assert(cond, message) {
  if (!cond) throw new Error(`ASSERT: ${message}`);
}

async function main() {
  await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "pi-cc-swarm-steer", version: "0.1.0" },
  });
  notify("notifications/initialized", {});

  const spawnText = await callTool("pi_spawn", {
    name: "slow",
    prompt:
      "Run exactly this bash command: sleep 15. After it finishes, reply with exactly the word unsteered. Do not call any other tools.",
  });
  const id = spawnText.match(/Spawned (w\d+)/)[1];
  console.log("spawned", id);

  // Let the worker enter the bash tool call, then steer it.
  await new Promise((r) => setTimeout(r, 4000));

  const status = await callTool("pi_status", { id, tail: 5 });
  console.log("\n--- status before steer ---\n" + status);

  const sent = await callTool("pi_send", {
    id,
    mode: "steer",
    message:
      "Stop waiting. Do not run any more tools. Reply with exactly the word steered.",
  });
  console.log("\n--- pi_send ---\n" + sent);

  const waited = await callTool("pi_wait", { id, timeoutMs: 120000, until: "settled" });
  console.log("\n--- pi_wait ---\n" + waited);

  const result = await callTool("pi_result", { id });
  console.log("\n--- pi_result ---\n" + result);
  assert(/steered/i.test(result), "steer changed the worker's answer");

  await callTool("pi_kill", { id });
  console.log("\nSTEER TEST PASSED");
}

main()
  .catch((err) => {
    console.error("\nSTEER TEST FAILED:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      server.stdin.end();
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
    try {
      server.kill("SIGTERM");
    } catch {}
  });
