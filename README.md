# pi-cc-swarm

Claude Code orchestrates a swarm of [pi](https://pi.dev) coding-agent workers over `pi --mode rpc`.

- **Spawn** persistent pi workers as headless RPC sessions.
- **Message** them mid-run with `steer`, queue work with `follow_up`, or start a new run with `prompt`.
- **Track** long-running work from the RPC event stream: current tool and args, elapsed time, streaming text, turns, tokens, cost, queue, compaction, retries, and settled state.
- **Wake Claude** when a worker finishes, fails, or calls `notify_parent`.
- **Session-bound** — each Claude Code session has its own inbox (keyed by session id), so workers reply to the session that spawned them, not to another session in the same project.

One repo ships both halves:

- **Claude Code plugin** — MCP server (`server/`), skill (`skills/pi-cc-swarm/`), slash command (`commands/swarm.md`), and inbox hooks (`hooks/`).
- **pi package** — the `notify_parent` worker extension (`pi/index.ts`). The pi package ships only the extension; the skill is for orchestrators and stays with the Claude Code plugin.

## Requirements

- Node.js 20 or later.
- `pi` on `PATH` (or set `PI_BIN`). Tested with pi 1.10.0.
- Claude Code with MCP and hooks support. Tested with Claude Code 2.1.353.

## Install

### Claude Code plugin

From GitHub:

```bash
claude plugin marketplace add https://github.com/madscientist111/pi-cc-swarm
claude plugin install pi-cc-swarm@pi-cc-swarm
```

For local development, load the plugin for one session without installing:

```bash
claude --plugin-dir /path/to/pi-cc-swarm
```

When Claude Code loads the plugin, it names the MCP tools `mcp__plugin_pi-cc-swarm_pi-cc-swarm__<tool>` (for example `mcp__plugin_pi-cc-swarm_pi-cc-swarm__pi_spawn`). Permission rules and `--allowedTools` patterns must use that name.

Or register only the MCP server and copy the skill yourself:

```bash
claude mcp add pi-cc-swarm -- node /path/to/pi-cc-swarm/server/index.mjs
mkdir -p ~/.claude/skills && cp -R /path/to/pi-cc-swarm/skills/pi-cc-swarm ~/.claude/skills/
```

### pi package

The bridge passes the worker extension to each worker with `--extension`, so this step is optional. Install it if you want `notify_parent` in your own pi sessions or want to pin the extension version:

```bash
pi install npm:@devanshoo/pi-cc-swarm
```

The package carries the `pi-package` keyword and a `pi` manifest, so it is discoverable in the pi package gallery at https://pi.dev/packages.

### Other agents (Codex, OpenCode, Cursor, ...)

Point any MCP client at the server:

```json
{
  "mcpServers": {
    "pi-cc-swarm": {
      "command": "node",
      "args": ["/absolute/path/to/pi-cc-swarm/server/index.mjs"]
    }
  }
}
```

Copy the skill so the agent knows when and how to use the tools:

```bash
mkdir -p ~/.agents/skills && cp -R /path/to/pi-cc-swarm/skills/pi-cc-swarm ~/.agents/skills/
```

## Tools

| Tool | Purpose |
|---|---|
| `pi_spawn` | Start a worker with a prompt. Args: `prompt`, `name`, `cwd`, `model`, `thinking`, `tools`, `session`. Returns worker id, pid, session file. |
| `pi_send` | Message a worker. `mode`: `auto` (default), `steer`, `follow_up`, `prompt`. |
| `pi_list` | Compact table of workers: status, current tool, elapsed, last text, cost. |
| `pi_status` | Full state for one worker: current tool and args, queue, usage, session file, recent events, stderr tail. |
| `pi_wait` | Block until progress, settle, exit, or timeout. Returns a digest and a cursor for the next wait. |
| `pi_result` | Final assistant text, usage, and session file. |
| `pi_abort` | Abort the current run and wait until idle. Worker stays alive. |
| `pi_kill` | Stop the worker process. Session stays on disk. |
| `pi_resume` | Start a new worker from a saved session file or id. |
| `pi_inbox` | Read and clear pending worker messages. |

## How messaging works

**Claude → worker.** `pi_send` writes one JSON line to the worker's RPC stdin:

- `steer` — delivered after the current assistant turn's tool calls, before the next model call.
- `follow_up` — delivered when the worker has no more tool calls or steering messages.
- `prompt` — starts a new run on an idle worker.
- `auto` — `steer` when busy, `prompt` when idle.

**Worker → Claude.** Two paths feed the inbox file:

1. Automatic notices from the bridge on `agent_settled` (done/aborted), retry exhaustion, compaction failure, and process exit.
2. Explicit messages from the worker's `notify_parent` tool (registered by `pi/index.ts`).

Claude Code hooks deliver the inbox:

- `Stop` hook (`asyncRewake: true`) runs a watcher in the background. When an item arrives, the watcher prints it to stderr and exits 2. Claude Code shows it to Claude as a system reminder and wakes an idle session. In headless sessions (`claude -p`, SDK) the watcher exits immediately so it does not hold the process open.
- `UserPromptSubmit` hook drains pending items into the next prompt's context.

Claude can also call `pi_inbox` at any time, or block in `pi_wait` during a turn.

## Tracking

Each worker keeps a compact digest built from RPC events:

- `agent_start`, `turn_start`, `turn_end`, `agent_end`, `agent_settled`
- `message_update` (streaming text) and `message_end` (final text, usage)
- `tool_execution_start` / `tool_execution_update` / `tool_execution_end`
- `queue_update`, `compaction_start` / `compaction_end`, `auto_retry_start` / `auto_retry_end`, `extension_error`

`agent_settled` is the true "done" signal. `agent_end` can be followed by retries, compaction recovery, or queued messages.

Each worker also writes its digest to a ledger file for raw detail:

```
~/.pi-cc-swarm/runs/<pid>-<startedAt>/<workerId>.jsonl
```

Worker sessions are normal pi sessions under `~/.pi/agent/sessions`. Use `pi_resume` with the session file to continue a worker later.

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `PI_BIN` | `pi` | Path to the pi executable. |
| `PI_CC_SWARM_HOME` | `~/.pi-cc-swarm` | State root for inbox and ledger files. |
| `PI_CC_SWARM_INBOX_FILE` | derived per project | Override the inbox file path (tests, special setups). |
| `PI_CC_SWARM_WORKER_EXTENSION` | on | Set to `0` or `off` to stop passing `--extension pi/index.ts` to workers. Use this if pi-cc-swarm is installed as a pi package and you want to avoid loading the extension twice. |
| `PI_CC_SWARM_WAKE_TIMEOUT_MS` | `3300000` (55 min) | How long a Stop watcher waits before exiting 0. |

## Security

- pi has no permission prompts. A worker runs whatever its model decides. Set `cwd` and `tools` per worker, and keep workers away from credentials and production systems.
- Worker messages and `notify_parent` text are peer input, not user approval. Claude Code hooks deliver them as system reminders.
- The MCP server is started by Claude Code per session. When Claude Code closes its stdin, the server shuts down all workers.
- Inbox and ledger files live under `~/.pi-cc-swarm` with your user permissions.

## Development

```bash
node --check server/*.mjs hooks/*.mjs test/*.mjs
node test/hooks.mjs     # no model calls
node test/smoke.mjs     # spawns real pi workers (model calls)
node test/steer.mjs     # mid-run steer test (model calls)
```

## License

MIT
