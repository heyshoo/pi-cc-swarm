import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";

const DIALOG_METHODS = new Set(["select", "confirm", "input", "editor"]);

/**
 * Client for `pi --mode rpc`.
 *
 * Speaks the JSONL protocol on the child's stdin/stdout. Responses are
 * correlated by request id. Session events are emitted as "record".
 */
export class PiRpcClient extends EventEmitter {
  constructor({ bin, args = [], cwd, env, onStderr } = {}) {
    super();
    this.bin = bin || process.env.PI_BIN || "pi";
    this.args = args;
    this.cwd = cwd;
    this.env = env ? { ...process.env, ...env } : process.env;
    this.onStderr = onStderr;
    this.child = null;
    this.seq = 0;
    this.pending = new Map();
    this.buffer = "";
    this.stderr = "";
    this.exited = false;
    this.exitInfo = null;
  }

  start() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const child = spawn(this.bin, ["--mode", "rpc", ...this.args], {
        cwd: this.cwd,
        env: this.env,
        stdio: ["pipe", "pipe", "pipe"],
      });
      this.child = child;

      child.on("spawn", () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });

      child.on("error", (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
        this.emit("error", err);
      });

      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => this._onData(chunk));

      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (chunk) => {
        this.stderr = (this.stderr + chunk).slice(-16000);
        if (this.onStderr) this.onStderr(chunk);
      });

      child.on("exit", (code, signal) => {
        this.exited = true;
        this.exitInfo = { code, signal };
        const err = new Error(
          `pi rpc process exited (code=${code}, signal=${signal})`,
        );
        for (const [, p] of this.pending) {
          clearTimeout(p.timer);
          p.reject(err);
        }
        this.pending.clear();
        this.emit("exit", this.exitInfo);
      });
    });
  }

  _onData(chunk) {
    this.buffer += chunk;
    let idx;
    // Split on LF only. readline also splits on U+2028/U+2029, which are
    // valid inside JSON strings.
    while ((idx = this.buffer.indexOf("\n")) !== -1) {
      let line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      if (!line.trim()) continue;

      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        this.emit("unparsed", line);
        continue;
      }
      if (!rec || typeof rec !== "object") continue;

      if (rec.type === "response") {
        const p = this.pending.get(rec.id);
        if (p) {
          clearTimeout(p.timer);
          this.pending.delete(rec.id);
          if (rec.success) p.resolve(rec.data ?? {});
          else p.reject(new Error(rec.error || `pi rpc ${rec.command} failed`));
        }
        continue;
      }

      if (rec.type === "extension_ui_request") {
        // Auto-cancel blocking dialogs so a headless worker never hangs.
        if (DIALOG_METHODS.has(rec.method) && rec.id) {
          this._write({ type: "extension_ui_response", id: rec.id, cancelled: true });
        }
        this.emit("ui", rec);
        continue;
      }

      this.emit("record", rec);
    }
  }

  _write(rec) {
    if (!this.child || this.exited || !this.child.stdin.writable) return false;
    try {
      this.child.stdin.write(JSON.stringify(rec) + "\n");
      return true;
    } catch {
      return false;
    }
  }

  request(type, payload = {}, timeoutMs = 30000) {
    if (!this.child || this.exited) {
      return Promise.reject(new Error("pi rpc process is not running"));
    }
    const id = `req-${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`pi rpc ${type} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const ok = this._write({ id, type, ...payload });
      if (!ok) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error("failed to write to pi rpc stdin"));
      }
    });
  }

  prompt(message, streamingBehavior) {
    const payload = { message };
    if (streamingBehavior) payload.streamingBehavior = streamingBehavior;
    return this.request("prompt", payload, 60000);
  }

  steer(message) {
    return this.request("steer", { message }, 30000);
  }

  followUp(message) {
    return this.request("follow_up", { message }, 30000);
  }

  abort() {
    return this.request("abort", {}, 90000);
  }

  clearQueue() {
    return this.request("clear_queue", {}, 15000);
  }

  getState() {
    return this.request("get_state", {}, 15000);
  }

  getMessages() {
    return this.request("get_messages", {}, 30000);
  }

  getSessionStats() {
    return this.request("get_session_stats", {}, 15000);
  }

  async stop({ timeoutMs = 4000 } = {}) {
    const child = this.child;
    if (!child || this.exited) return;
    await new Promise((resolve) => {
      let finished = false;
      let termTimer;
      let killTimer;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(termTimer);
        clearTimeout(killTimer);
        resolve();
      };
      child.once("exit", done);
      try {
        child.stdin.end();
      } catch {}
      termTimer = setTimeout(() => {
        try {
          child.kill("SIGTERM");
        } catch {}
        killTimer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {}
          done();
        }, 1500);
      }, timeoutMs);
    });
  }
}
