#!/usr/bin/env node
import process from "node:process";
import { Manager } from "./manager.mjs";
import {
  formatInbox,
  formatList,
  formatResult,
  formatSend,
  formatSpawn,
  formatStatus,
  formatWait,
} from "./format.mjs";

const VERSION = "0.1.0";
const SERVER_NAME = "pi-cc-swarm";

const manager = new Manager({
  cwd: process.cwd(),
  sessionId: process.env.CLAUDE_CODE_SESSION_ID || null,
});

const TOOLS = [
  {
    name: "pi_spawn",
    description:
      "Start a new persistent pi worker (a headless `pi --mode rpc` session) in the background and send it the first prompt. Returns the worker id, pid, and session file. Use pi_wait or pi_status to watch it, and pi_send to message it mid-run.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "First task or message for the worker." },
        name: {
          type: "string",
          description: "Display name for the worker and its pi session. Default: worker-<n>.",
        },
        cwd: {
          type: "string",
          description: "Working directory for the worker. Default: current project directory.",
        },
        model: {
          type: "string",
          description: "Optional pi model pattern, e.g. provider/model or model:thinking.",
        },
        thinking: {
          type: "string",
          description: "Optional thinking level: off, minimal, low, medium, high, xhigh, max.",
        },
        tools: {
          type: "string",
          description: "Optional comma-separated tool allowlist passed to pi --tools.",
        },
        session: {
          type: "string",
          description: "Optional existing pi session file or id to resume in this worker.",
        },
      },
      required: ["prompt"],
    },
  },
  {
    name: "pi_send",
    description:
      "Send a message to a running pi worker. mode=steer delivers after the current turn's tool calls, before the next model call. mode=follow_up delivers when the worker finishes its current run. mode=prompt starts a new run on an idle worker. mode=auto (default) picks steer when busy and prompt when idle.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Worker id or name." },
        message: { type: "string", description: "Message text to send." },
        mode: {
          type: "string",
          enum: ["auto", "steer", "follow_up", "prompt"],
          description: "Delivery mode. Default: auto.",
        },
      },
      required: ["id", "message"],
    },
  },
  {
    name: "pi_list",
    description: "List all pi-cc-swarm workers in this session with status, current tool, elapsed time, and last text.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pi_status",
    description: "Get detailed state for one pi worker: status, current tool, queue, usage, session file, and recent events.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Worker id or name." },
        tail: {
          type: "number",
          description: "How many recent digest events to include. Default: 20.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "pi_wait",
    description:
      "Wait for a pi worker to make progress. Blocks until a new event arrives, the worker settles, it exits, or the timeout expires. Returns a compact digest with a cursor for the next wait. Pass cursor from the previous result to avoid repeats.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Worker id or name." },
        timeoutMs: {
          type: "number",
          description: "Maximum wait in milliseconds. Default: 30000, max: 300000.",
        },
        cursor: {
          type: "number",
          description: "Only return events after this cursor (from a previous wait).",
        },
        until: {
          type: "string",
          enum: ["any", "settled"],
          description: "any: return on the next event. settled: wait until the current run settles.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "pi_result",
    description: "Get the final assistant text, usage, and session file for a pi worker.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Worker id or name." } },
      required: ["id"],
    },
  },
  {
    name: "pi_abort",
    description: "Abort the current operation of a pi worker and wait until it is idle. The worker stays alive for further messages.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Worker id or name." } },
      required: ["id"],
    },
  },
  {
    name: "pi_kill",
    description: "Shut down a pi worker process. Its session stays on disk and can be resumed with pi_resume.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "Worker id or name." } },
      required: ["id"],
    },
  },
  {
    name: "pi_resume",
    description:
      "Start a new worker from an existing pi session file or id, optionally sending a prompt. Use this after a worker exited or after a Claude session restart.",
    inputSchema: {
      type: "object",
      properties: {
        session: { type: "string", description: "Existing pi session file path or id." },
        prompt: { type: "string", description: "Optional prompt to send after resuming." },
        name: { type: "string", description: "Optional worker name." },
        cwd: { type: "string", description: "Optional working directory." },
        model: { type: "string", description: "Optional model pattern." },
        thinking: { type: "string", description: "Optional thinking level." },
        tools: { type: "string", description: "Optional tool allowlist." },
      },
      required: ["session"],
    },
  },
  {
    name: "pi_inbox",
    description:
      "Read and clear pending worker messages (completion notices, errors, and notify_parent messages). Worker messages also arrive automatically through Claude Code hooks.",
    inputSchema: { type: "object", properties: {} },
  },
];

function textResult(text, isError = false) {
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}

async function callTool(name, args = {}) {
  switch (name) {
    case "pi_spawn": {
      const worker = await manager.spawn(args);
      const status = manager.status(worker.id, 0);
      const note =
        `\n\nUse pi_wait(id="${worker.id}") to watch progress, ` +
        `pi_send(id="${worker.id}", ...) to message it, ` +
        `and pi_result(id="${worker.id}") when it is done.`;
      return textResult(formatSpawn(status) + note);
    }
    case "pi_send": {
      const res = await manager.send(args.id, args.message, args.mode);
      return textResult(formatSend(res));
    }
    case "pi_list": {
      return textResult(formatList(manager.list()));
    }
    case "pi_status": {
      const s = manager.status(args.id, args.tail);
      return textResult(formatStatus(s));
    }
    case "pi_wait": {
      const res = await manager.wait(args.id, {
        timeoutMs: args.timeoutMs,
        cursor: args.cursor,
        until: args.until,
      });
      return textResult(formatWait(res));
    }
    case "pi_result": {
      const res = await manager.result(args.id);
      return textResult(formatResult(res));
    }
    case "pi_abort": {
      const res = await manager.abort(args.id);
      return textResult(
        res.aborted
          ? `${res.id} "${res.name}": abort requested, status=${res.status}`
          : `${res.id}: ${res.reason ?? "not running"}`,
      );
    }
    case "pi_kill": {
      const res = await manager.kill(args.id);
      return textResult(`${res.id} "${res.name}": stopped, status=${res.status}`);
    }
    case "pi_resume": {
      const worker = await manager.spawn({
        prompt: args.prompt,
        name: args.name,
        cwd: args.cwd,
        model: args.model,
        thinking: args.thinking,
        tools: args.tools,
        session: args.session,
      });
      const status = manager.status(worker.id, 0);
      return textResult(formatSpawn(status));
    }
    case "pi_inbox": {
      return textResult(formatInbox(manager.drainInbox()));
    }
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function send(record) {
  try {
    process.stdout.write(JSON.stringify(record) + "\n");
  } catch {
    // stdout closed.
  }
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== "object") return;
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (isNotification) {
    return; // notifications/initialized, notifications/cancelled, etc.
  }

  try {
    switch (method) {
      case "initialize": {
        send({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: params?.protocolVersion || "2025-06-18",
            capabilities: { tools: {} },
            serverInfo: { name: SERVER_NAME, version: VERSION },
          },
        });
        return;
      }
      case "ping": {
        send({ jsonrpc: "2.0", id, result: {} });
        return;
      }
      case "tools/list": {
        send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
        return;
      }
      case "tools/call": {
        const name = params?.name;
        const args = params?.arguments ?? {};
        try {
          const result = await callTool(name, args);
          send({ jsonrpc: "2.0", id, result });
        } catch (err) {
          send({
            jsonrpc: "2.0",
            id,
            result: textResult(`Error: ${err?.message ?? String(err)}`, true),
          });
        }
        return;
      }
      default: {
        send({
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
      }
    }
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: err?.message ?? String(err) },
    });
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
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
    void handleMessage(msg);
  }
});

let shuttingDown = false;
async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await manager.shutdown();
  } catch {}
  process.exit(exitCode);
}

process.stdin.on("end", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));
process.on("SIGINT", () => void shutdown(0));
process.stdout.on("error", () => void shutdown(0));
