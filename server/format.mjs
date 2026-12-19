export function fmtDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return "?";
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return `${m}m ${r}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function fmtTokens(n) {
  if (!n) return "0";
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

export function fmtUsage(usage) {
  if (!usage) return "";
  const cost = usage.cost?.total ?? usage.cost ?? 0;
  return `↑${fmtTokens(usage.input ?? 0)} ↓${fmtTokens(usage.output ?? 0)} $${Number(cost || 0).toFixed(4)}`;
}

function fmtTotals(totals) {
  if (!totals) return "";
  return `↑${fmtTokens(totals.input)} ↓${fmtTokens(totals.output)} $${Number(totals.cost || 0).toFixed(4)}`;
}

function fmtTool(tool) {
  if (!tool) return "";
  const running = tool.startedAt ? ` (running ${fmtDuration(Date.now() - tool.startedAt)})` : "";
  return `${tool.name}${running} ${tool.argsPreview ?? ""}`.trim();
}

function fmtEvent(e) {
  const t = new Date(e.ts);
  const hh = String(t.getHours()).padStart(2, "0");
  const mm = String(t.getMinutes()).padStart(2, "0");
  const ss = String(t.getSeconds()).padStart(2, "0");
  return `  #${e.seq} ${hh}:${mm}:${ss} ${e.type}: ${e.text}`;
}

export function formatSpawn(w) {
  const lines = [
    `Spawned ${w.id} "${w.name}" (pid ${w.pid ?? "?"})`,
    `cwd: ${w.cwd}`,
    `session: ${w.sessionFile ?? "(pending)"}`,
    `status: ${w.status}`,
  ];
  return lines.join("\n");
}

export function formatSend(res) {
  const note =
    res.requestedMode !== res.mode
      ? ` (requested ${res.requestedMode})`
      : "";
  return `${res.id} "${res.name}": queued as ${res.mode}${note}, disposition=${res.disposition ?? "?"}, status=${res.status}`;
}

export function formatList(rows) {
  if (!rows.length) return "No pi-cc-swarm workers in this session.";
  return rows
    .map((w) => {
      const tool = w.currentTool
        ? ` tool=${w.currentTool.name}(${fmtDuration(Date.now() - w.currentTool.startedAt)})`
        : "";
      const last = w.lastText ? ` last="${w.lastText.replace(/\s+/g, " ").slice(0, 80)}"` : "";
      const cost = w.totals?.cost ? ` $${w.totals.cost.toFixed(4)}` : "";
      return `- ${w.id} "${w.name}" status=${w.status}${tool} turns=${w.turnCount} elapsed=${fmtDuration(w.elapsedMs)}${cost}${last}`;
    })
    .join("\n");
}

export function formatStatus(s) {
  const lines = [
    `${s.id} "${s.name}" status=${s.status}${s.runActive ? " (run active)" : ""} pid=${s.pid ?? "?"} cwd=${s.cwd}`,
    `elapsed=${fmtDuration(s.elapsedMs)} turns=${s.turnCount} model=${s.provider ? `${s.provider}/` : ""}${s.model ?? "?"}${s.thinking ? ` thinking=${s.thinking}` : ""}`,
    `session=${s.sessionFile ?? "(none)"}${s.sessionId ? ` id=${s.sessionId}` : ""}`,
    `usage=${fmtUsage(s.usage) || "?"} totals=${fmtTotals(s.totals)}`,
    `queue: steering=${s.queue.steering.length} followUp=${s.queue.followUp.length}`,
  ];
  if (s.currentTool) lines.push(`current tool: ${fmtTool(s.currentTool)}`);
  if (s.lastTool) {
    lines.push(
      `last tool: ${s.lastTool.name} ${s.lastTool.isError ? "FAILED" : "done"}${
        s.lastTool.durationMs != null ? ` in ${Math.round(s.lastTool.durationMs)}ms` : ""
      }`,
    );
  }
  if (s.lastText) lines.push(`last text: ${s.lastText.replace(/\s+/g, " ").slice(0, 400)}`);
  if (s.exited) lines.push(`exited: code=${s.exitInfo?.code ?? "?"} signal=${s.exitInfo?.signal ?? "none"}`);
  if (s.digest?.length) {
    lines.push("recent events:");
    lines.push(...s.digest.map(fmtEvent));
  }
  if (s.stderrTail) lines.push(`stderr: ${s.stderrTail.slice(-400)}`);
  return lines.join("\n");
}

export function formatWait(res) {
  const lines = [
    `${res.id} "${res.name}" status=${res.status} settled=${res.settled} cursor=${res.cursor} elapsed=${fmtDuration(res.elapsedMs)}${res.timedOut ? " (timed out waiting)" : ""}`,
  ];
  if (res.events?.length) {
    lines.push("events:");
    lines.push(...res.events.map(fmtEvent));
  } else {
    lines.push("events: none");
  }
  if (res.currentTool) lines.push(`current tool: ${fmtTool(res.currentTool)}`);
  if (res.streamingText) {
    lines.push(`streaming: ${res.streamingText.replace(/\s+/g, " ").slice(-300)}`);
  }
  if (res.lastText) lines.push(`last text: ${res.lastText.replace(/\s+/g, " ").slice(0, 400)}`);
  if (res.queue && (res.queue.steering.length || res.queue.followUp.length)) {
    lines.push(
      `queue: steering=${res.queue.steering.length} followUp=${res.queue.followUp.length}`,
    );
  }
  if (res.exited) lines.push("worker exited");
  return lines.join("\n");
}

export function formatResult(res) {
  const lines = [
    `${res.id} "${res.name}" status=${res.status} settled=${res.settled} elapsed=${fmtDuration(res.elapsedMs)}`,
    `session=${res.sessionFile ?? "(none)"}`,
    `usage=${fmtUsage(res.usage) || "?"} totals=${fmtTotals(res.totals)}`,
  ];
  if (res.error) lines.push(`error: ${res.error}`);
  lines.push("text:");
  lines.push(res.text || "(no assistant text yet)");
  return lines.join("\n");
}

export function formatInbox(items) {
  if (!items.length) return "No pending worker messages.";
  return items
    .map((it) => {
      const label = it.source === "notify_parent" ? "message" : it.kind || "notice";
      const head = `[pi-cc-swarm] ${it.workerName ?? "worker"} (${it.workerId ?? "?"}) ${label}:`;
      return `${head}\n${it.text ?? ""}`;
    })
    .join("\n\n");
}
