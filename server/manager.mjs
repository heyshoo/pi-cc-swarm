import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PiRpcClient } from "./rpc-client.mjs";
import { STATE_ROOT, inboxFile, runDir } from "./paths.mjs";

const MAX_DIGEST = 400;
const EXTENSION_PATH = fileURLToPath(new URL("../pi/index.ts", import.meta.url));

function short(value, max = 200) {
  const s = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

function messageText(message) {
  if (!message) return "";
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .filter((b) => b && b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("");
  }
  return "";
}

function argsPreview(args) {
  try {
    return short(JSON.stringify(args ?? {}), 160);
  } catch {
    return "";
  }
}

function addUsage(totals, usage) {
  if (!usage) return;
  totals.input += usage.input ?? 0;
  totals.output += usage.output ?? 0;
  totals.cacheRead += usage.cacheRead ?? 0;
  totals.cacheWrite += usage.cacheWrite ?? 0;
  totals.cost += usage.cost?.total ?? usage.cost ?? 0;
}

export class Manager {
  constructor({
    cwd = process.cwd(),
    stateRoot = STATE_ROOT,
    inboxPath,
    sessionId = process.env.CLAUDE_CODE_SESSION_ID || null,
    extensionPath = EXTENSION_PATH,
    bin,
  } = {}) {
    this.cwd = cwd;
    this.stateRoot = stateRoot;
    this.sessionId = sessionId;
    this.inboxPath = inboxPath || inboxFile(cwd, sessionId);
    this.extensionPath = extensionPath;
    this.bin = bin;
    this.workers = new Map();
    this.byName = new Map();
    this.counter = 0;
    this.waiters = new Map();
    this.runDir = runDir();
    this.startedAt = Date.now();

    fs.mkdirSync(path.dirname(this.inboxPath), { recursive: true });
    fs.mkdirSync(this.runDir, { recursive: true });
  }

  /* ───────────────────────────── workers ───────────────────────────── */

  async spawn(opts = {}) {
    const {
      prompt,
      name,
      cwd,
      model,
      thinking,
      tools,
      session,
      extraArgs = [],
    } = opts;

    if (!prompt && !session) {
      throw new Error("prompt is required");
    }

    const id = `w${++this.counter}`;
    const workerName = (name && String(name).trim()) || `worker-${this.counter}`;
    if (this.byName.has(workerName)) {
      throw new Error(`worker name already in use: ${workerName}`);
    }

    const workerCwd = cwd ? path.resolve(this.cwd, cwd) : this.cwd;
    const args = ["--name", workerName];
    if (model) args.push("--model", String(model));
    if (thinking) args.push("--thinking", String(thinking));
    if (tools) args.push("--tools", String(tools));
    if (session) args.push("--session", String(session));

    const extEnabled =
      process.env.PI_CC_SWARM_WORKER_EXTENSION !== "0" &&
      process.env.PI_CC_SWARM_WORKER_EXTENSION !== "off";
    if (extEnabled && this.extensionPath && fs.existsSync(this.extensionPath)) {
      args.push("--extension", this.extensionPath);
    }
    args.push(...extraArgs);

    const env = {
      PI_CC_SWARM_WORKER_ID: id,
      PI_CC_SWARM_WORKER_NAME: workerName,
      PI_CC_SWARM_INBOX: this.inboxPath,
      PI_CC_SWARM_STATE_ROOT: this.stateRoot,
    };

    const worker = {
      id,
      name: workerName,
      cwd: workerCwd,
      pid: null,
      sessionFile: null,
      sessionId: null,
      sessionName: null,
      model: model || null,
      modelInfo: null,
      thinking: thinking || null,
      status: "starting",
      runActive: false,
      createdAt: Date.now(),
      lastEventAt: Date.now(),
      lastPromptAt: null,
      settledAt: null,
      lastSettledSeq: 0,
      turnCount: 0,
      currentTool: null,
      lastTool: null,
      streamingText: "",
      lastText: "",
      queue: { steering: [], followUp: [] },
      usage: null,
      totals: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 },
      digest: [],
      seq: 0,
      stderrTail: "",
      error: null,
      rpc: null,
      exited: false,
      exitInfo: null,
      ledgerFile: path.join(this.runDir, `${id}.jsonl`),
    };

    const rpc = new PiRpcClient({
      bin: this.bin,
      args,
      cwd: workerCwd,
      env,
      onStderr: (chunk) => {
        worker.stderrTail = (worker.stderrTail + chunk).slice(-4000);
      },
    });
    worker.rpc = rpc;

    rpc.on("record", (rec) => this.handleRecord(worker, rec));
    rpc.on("error", (err) => {
      worker.error = err.message;
    });
    rpc.on("exit", (info) => this.handleExit(worker, info));

    this.workers.set(id, worker);
    this.byName.set(workerName, id);

    try {
      await rpc.start();
    } catch (err) {
      this.workers.delete(id);
      this.byName.delete(workerName);
      throw new Error(`failed to start pi: ${err.message}`);
    }

    worker.pid = rpc.child?.pid ?? null;

    try {
      const state = await rpc.getState();
      worker.sessionFile = state.sessionFile ?? null;
      worker.sessionId = state.sessionId ?? null;
      worker.sessionName = state.sessionName ?? null;
      worker.modelInfo = state.model ?? null;
    } catch {
      // Worker still works without state metadata.
    }

    this.digest(worker, "spawned", `${worker.name} (${worker.id}) started in ${workerCwd}`);

    if (prompt) {
      worker.lastPromptAt = Date.now();
      const result = await rpc.prompt(String(prompt));
      this.digest(worker, "prompt", short(prompt, 220));
      if (result?.disposition === "handled") {
        worker.status = "idle";
      }
    } else {
      worker.status = "idle";
    }

    return worker;
  }

  resolve(ref) {
    if (!ref) throw new Error("worker id is required");
    const key = String(ref);
    let worker = this.workers.get(key);
    if (!worker) {
      const id = this.byName.get(key);
      if (id) worker = this.workers.get(id);
    }
    if (!worker) throw new Error(`unknown worker: ${key}`);
    return worker;
  }

  isBusy(worker) {
    return (
      worker.runActive ||
      ["starting", "streaming", "tool", "compacting", "retrying"].includes(
        worker.status,
      )
    );
  }

  async send(ref, message, mode = "auto") {
    const worker = this.resolve(ref);
    if (worker.exited || worker.status === "stopped") {
      throw new Error(
        `worker ${worker.id} is not running. Use pi_resume with its session file.`,
      );
    }
    if (!message || !String(message).trim()) {
      throw new Error("message is required");
    }

    const busy = this.isBusy(worker);
    const requested = mode || "auto";
    let actual = requested;

    if (requested === "auto") {
      actual = busy ? "steer" : "prompt";
    } else if (!busy && (requested === "steer" || requested === "follow_up")) {
      // Nothing to steer; start a fresh run instead.
      actual = "prompt";
    }

    let result;
    if (actual === "steer") {
      result = await worker.rpc.steer(String(message));
    } else if (actual === "follow_up") {
      result = await worker.rpc.followUp(String(message));
    } else if (actual === "prompt") {
      if (busy) {
        throw new Error(
          "worker is busy; use mode=steer or mode=follow_up while a run is active",
        );
      }
      worker.lastPromptAt = Date.now();
      result = await worker.rpc.prompt(String(message));
    } else {
      throw new Error(`unknown mode: ${requested}`);
    }

    this.digest(worker, "message", `[${actual}] ${short(message, 200)}`);
    return {
      id: worker.id,
      name: worker.name,
      requestedMode: requested,
      mode: actual,
      disposition: result?.disposition ?? null,
      status: worker.status,
    };
  }

  async abort(ref) {
    const worker = this.resolve(ref);
    if (worker.exited) return { id: worker.id, aborted: false, reason: "already exited" };
    this.digest(worker, "abort", "abort requested");
    await worker.rpc.abort();
    return { id: worker.id, name: worker.name, aborted: true, status: worker.status };
  }

  async kill(ref) {
    const worker = this.resolve(ref);
    if (worker.exited) return { id: worker.id, name: worker.name, status: worker.status };
    await worker.rpc.stop();
    return { id: worker.id, name: worker.name, status: worker.status };
  }

  async shutdown() {
    const workers = [...this.workers.values()];
    await Promise.allSettled(workers.map((w) => w.rpc?.stop()));
  }

  /* ───────────────────────────── state ───────────────────────────── */

  digest(worker, type, text) {
    worker.seq += 1;
    const entry = { seq: worker.seq, ts: Date.now(), type, text };
    worker.digest.push(entry);
    if (worker.digest.length > MAX_DIGEST) worker.digest.shift();
    try {
      fs.appendFileSync(worker.ledgerFile, JSON.stringify(entry) + "\n");
    } catch {
      // Ledger is best-effort.
    }
  }

  notify(worker, kind, text) {
    const entry = {
      ts: Date.now(),
      workerId: worker.id,
      workerName: worker.name,
      kind,
      text,
    };
    try {
      fs.appendFileSync(this.inboxPath, JSON.stringify(entry) + "\n");
    } catch {
      // Inbox is best-effort; the worker state still holds the result.
    }
  }

  handleExit(worker, info) {
    if (worker.exited && worker.status === "stopped") return;
    worker.exited = true;
    worker.exitInfo = info;
    worker.currentTool = null;
    worker.runActive = false;
    worker.status = "stopped";
    this.digest(
      worker,
      "exit",
      `pi process exited (code=${info?.code ?? "?"}, signal=${info?.signal ?? "none"})`,
    );
    this.notify(
      worker,
      "exit",
      `Worker ${worker.name} (${worker.id}) exited (code=${info?.code ?? "?"}, signal=${info?.signal ?? "none"}).`,
    );
    this.notifyWaiters(worker);
  }

  handleRecord(worker, rec) {
    const type = rec?.type;
    if (!type) return;
    worker.lastEventAt = Date.now();

    switch (type) {
      case "agent_start": {
        worker.status = "streaming";
        worker.runActive = true;
        worker.streamingText = "";
        worker.error = null;
        this.digest(worker, "agent_start", "run started");
        break;
      }
      case "turn_start": {
        worker.turnCount += 1;
        break;
      }
      case "message_update": {
        const ev = rec.assistantMessageEvent;
        if (ev?.type === "text_delta" && typeof ev.delta === "string") {
          worker.streamingText = (worker.streamingText + ev.delta).slice(-8000);
        }
        break;
      }
      case "message_end": {
        const message = rec.message;
        if (message?.role === "assistant") {
          const text = messageText(message).trim();
          if (text) worker.lastText = text;
          if (message.usage) {
            worker.usage = message.usage;
            addUsage(worker.totals, message.usage);
          }
          worker.streamingText = "";
          if (text) this.digest(worker, "assistant", short(text, 260));
        }
        break;
      }
      case "tool_execution_start": {
        worker.status = "tool";
        worker.currentTool = {
          toolCallId: rec.toolCallId,
          name: rec.toolName,
          argsPreview: argsPreview(rec.args),
          startedAt: Date.now(),
        };
        this.digest(worker, "tool_start", `${rec.toolName} ${argsPreview(rec.args)}`);
        break;
      }
      case "tool_execution_end": {
        const durationMs =
          rec.durationMs ??
          (worker.currentTool ? Date.now() - worker.currentTool.startedAt : null);
        worker.lastTool = {
          name: rec.toolName,
          isError: !!rec.isError,
          durationMs,
          endedAt: Date.now(),
        };
        worker.currentTool = null;
        if (worker.status === "tool") worker.status = "streaming";
        this.digest(
          worker,
          rec.isError ? "tool_error" : "tool_end",
          `${rec.toolName} ${rec.isError ? "failed" : "done"}${
            durationMs != null ? ` in ${Math.round(durationMs)}ms` : ""
          }`,
        );
        break;
      }
      case "turn_end": {
        this.digest(worker, "turn_end", `turn ${worker.turnCount} ended`);
        break;
      }
      case "agent_end": {
        this.digest(
          worker,
          "agent_end",
          `run ended${rec.willRetry ? " (retry pending)" : ""}`,
        );
        break;
      }
      case "agent_settled": {
        const aborted = !!rec.aborted;
        const wasActive = worker.runActive;
        worker.runActive = false;
        worker.status = "idle";
        worker.settledAt = Date.now();
        worker.currentTool = null;
        this.digest(worker, "settled", aborted ? "run aborted" : "run settled");
        worker.lastSettledSeq = worker.seq;
        if (wasActive) {
          if (aborted) {
            this.notify(
              worker,
              "aborted",
              `Worker ${worker.name} (${worker.id}) run was aborted.`,
            );
          } else {
            const excerpt = short(worker.lastText || "(no text output)", 400);
            this.notify(
              worker,
              "done",
              `Worker ${worker.name} (${worker.id}) finished.\n${excerpt}`,
            );
          }
        }
        break;
      }
      case "queue_update": {
        worker.queue = {
          steering: Array.isArray(rec.steering) ? rec.steering : [],
          followUp: Array.isArray(rec.followUp) ? rec.followUp : [],
        };
        this.digest(
          worker,
          "queue",
          `queue steering=${worker.queue.steering.length} followUp=${worker.queue.followUp.length}`,
        );
        break;
      }
      case "compaction_start": {
        worker.status = "compacting";
        this.digest(worker, "compaction_start", `compaction started (${rec.reason ?? "?"})`);
        break;
      }
      case "compaction_end": {
        if (worker.status === "compacting") {
          worker.status = worker.runActive ? "streaming" : "idle";
        }
        const detail = rec.aborted
          ? "compaction aborted"
          : rec.errorMessage
            ? `compaction failed: ${short(rec.errorMessage, 160)}`
            : "compaction finished";
        this.digest(worker, "compaction_end", detail);
        if (rec.errorMessage) {
          this.notify(
            worker,
            "error",
            `Worker ${worker.name} (${worker.id}) compaction failed: ${short(rec.errorMessage, 300)}`,
          );
        }
        break;
      }
      case "auto_retry_start": {
        worker.status = "retrying";
        this.digest(
          worker,
          "retry_start",
          `retry ${rec.attempt}/${rec.maxAttempts}: ${short(rec.errorMessage, 140)}`,
        );
        break;
      }
      case "auto_retry_end": {
        if (worker.status === "retrying") {
          worker.status = worker.runActive ? "streaming" : "idle";
        }
        this.digest(
          worker,
          "retry_end",
          rec.success
            ? `retry ${rec.attempt} succeeded`
            : `retries failed: ${short(rec.finalError, 180)}`,
        );
        if (!rec.success) {
          this.notify(
            worker,
            "error",
            `Worker ${worker.name} (${worker.id}) retries failed: ${short(rec.finalError, 300)}`,
          );
        }
        break;
      }
      case "extension_error": {
        this.digest(
          worker,
          "extension_error",
          `${rec.extensionPath ?? "extension"}: ${short(rec.error, 160)}`,
        );
        break;
      }
      case "session_info_changed": {
        worker.sessionName = rec.name ?? null;
        break;
      }
      default:
        break;
    }

    this.notifyWaiters(worker);
  }

  notifyWaiters(worker) {
    const set = this.waiters.get(worker.id);
    if (!set) return;
    for (const fn of [...set]) fn();
  }

  waitForEvent(worker, timeoutMs) {
    return new Promise((resolve) => {
      let done = false;
      let timer;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        set.delete(finish);
        resolve();
      };
      let set = this.waiters.get(worker.id);
      if (!set) {
        set = new Set();
        this.waiters.set(worker.id, set);
      }
      set.add(finish);
      timer = setTimeout(finish, Math.max(0, timeoutMs));
    });
  }

  async wait(ref, { timeoutMs = 30000, cursor, until = "any" } = {}) {
    const worker = this.resolve(ref);
    const hasCursor = Number.isFinite(cursor);
    const startSeq = hasCursor ? cursor : worker.seq;
    const limit = Math.max(0, Math.min(Number(timeoutMs) || 30000, 300000));
    const deadline = Date.now() + limit;
    let timedOut = false;

    while (true) {
      const events = worker.digest.filter((e) => e.seq > startSeq);
      const idle = worker.status === "idle";
      const dead = worker.exited || worker.status === "stopped";

      if (until === "settled") {
        if (worker.lastSettledSeq > startSeq) break;
        if (idle && !worker.runActive) break;
        if (dead) break;
      } else {
        if (events.length > 0) break;
        if (dead) break;
        if (!hasCursor && idle) break;
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        timedOut = true;
        break;
      }
      await this.waitForEvent(worker, Math.min(remaining, 5000));
    }

    return {
      id: worker.id,
      name: worker.name,
      status: worker.status,
      settled: worker.status === "idle" && !worker.runActive,
      exited: worker.exited,
      cursor: worker.seq,
      events: worker.digest.filter((e) => e.seq > startSeq),
      currentTool: worker.currentTool,
      lastTool: worker.lastTool,
      lastText: worker.lastText,
      streamingText: worker.streamingText,
      queue: worker.queue,
      usage: worker.usage,
      totals: worker.totals,
      turnCount: worker.turnCount,
      elapsedMs: Date.now() - worker.createdAt,
      timedOut,
    };
  }

  list() {
    return [...this.workers.values()].map((w) => ({
      id: w.id,
      name: w.name,
      status: w.status,
      runActive: w.runActive,
      currentTool: w.currentTool,
      lastTool: w.lastTool,
      lastText: w.lastText,
      turnCount: w.turnCount,
      elapsedMs: Date.now() - w.createdAt,
      totals: w.totals,
      sessionFile: w.sessionFile,
      pid: w.pid,
      exited: w.exited,
    }));
  }

  status(ref, tail = 20) {
    const w = this.resolve(ref);
    const n = Math.max(0, Math.min(Number(tail) || 20, MAX_DIGEST));
    return {
      id: w.id,
      name: w.name,
      pid: w.pid,
      cwd: w.cwd,
      status: w.status,
      runActive: w.runActive,
      exited: w.exited,
      exitInfo: w.exitInfo,
      sessionFile: w.sessionFile,
      sessionId: w.sessionId,
      sessionName: w.sessionName,
      model: w.modelInfo?.id ?? w.model ?? null,
      provider: w.modelInfo?.provider ?? null,
      thinking: w.thinking,
      createdAt: w.createdAt,
      lastEventAt: w.lastEventAt,
      settledAt: w.settledAt,
      elapsedMs: Date.now() - w.createdAt,
      turnCount: w.turnCount,
      currentTool: w.currentTool,
      lastTool: w.lastTool,
      lastText: w.lastText,
      streamingText: w.streamingText,
      queue: w.queue,
      usage: w.usage,
      totals: w.totals,
      cursor: w.seq,
      stderrTail: w.stderrTail ? w.stderrTail.slice(-800) : "",
      digest: w.digest.slice(-n),
    };
  }

  async result(ref) {
    const w = this.resolve(ref);
    let text = w.lastText;
    let usage = w.usage;

    if (!w.exited && w.rpc) {
      try {
        const data = await w.rpc.getMessages();
        const messages = Array.isArray(data?.messages) ? data.messages : [];
        for (let i = messages.length - 1; i >= 0; i--) {
          const m = messages[i];
          if (m?.role === "assistant") {
            const t = messageText(m).trim();
            if (t) {
              text = t;
              if (m.usage) usage = m.usage;
              break;
            }
          }
        }
      } catch {
        // Fall back to the event-derived text.
      }
    }

    return {
      id: w.id,
      name: w.name,
      status: w.status,
      settled: w.status === "idle" && !w.runActive,
      text: text || "",
      usage,
      totals: w.totals,
      turnCount: w.turnCount,
      sessionFile: w.sessionFile,
      sessionId: w.sessionId,
      elapsedMs: Date.now() - w.createdAt,
      currentTool: w.currentTool,
      error: w.error,
    };
  }

  /* ───────────────────────────── inbox ───────────────────────────── */

  drainInbox() {
    const file = this.inboxPath;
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
}
