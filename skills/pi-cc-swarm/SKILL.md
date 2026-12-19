---
name: pi-cc-swarm
description: Delegate work to a swarm of pi coding-agent workers through the pi-cc-swarm MCP tools. Use when the user asks to run work in pi, spawn pi workers or subagents, fan out tasks across models, offload long-running work, or orchestrate parallel coding agents from Claude Code.
---

# pi-cc-swarm

pi-cc-swarm runs real `pi` workers as headless `pi --mode rpc` sessions. Each worker is a persistent pi session with its own context, tools, model, and working directory. You control workers with MCP tools and receive their messages through Claude Code hooks.

When Claude Code loads this as a plugin, the tools are named `mcp__plugin_pi-cc-swarm_pi-cc-swarm__pi_spawn` and so on. This skill uses the short names (`pi_spawn`, `pi_send`, ...). If a permission rule blocks a call, allow `mcp__plugin_pi-cc-swarm_pi-cc-swarm__*`.

## When to use

- The user says "use pi", "run this in pi", "spawn pi workers", "swarm this", or "delegate to another model".
- A task splits into independent slices that can run in parallel.
- A task is long-running and the user wants live progress and steering.
- You want a second model family to review or implement without changing the Claude session model.

Do not use pi-cc-swarm for tiny tasks you can finish in one step. Do not spawn more workers than the task has independent slices.

## Tools

| Tool | Use |
|---|---|
| `pi_spawn` | Start a worker with a prompt. Set `name`, `cwd`, `model`, `thinking`, `tools`, or `session` when needed. Returns the worker id (`w1`, `w2`, ...) and session file. |
| `pi_send` | Message a worker. `mode: "steer"` changes direction mid-run. `mode: "follow_up"` queues work for after the current run. `mode: "prompt"` starts a new run on an idle worker. Default `auto` picks steer when busy and prompt when idle. |
| `pi_list` | Compact view of all workers: status, current tool, elapsed time, last text, cost. |
| `pi_status` | Full detail for one worker: state, current tool and args, queue, usage, session file, recent events, stderr tail. |
| `pi_wait` | Block until the worker makes progress, settles, exits, or the timeout expires. Returns a digest and a cursor. Pass the cursor to the next `pi_wait` to avoid repeats. |
| `pi_result` | Final assistant text, usage, and session file for a worker. |
| `pi_abort` | Stop the current run and wait until the worker is idle. The worker stays alive. |
| `pi_kill` | Shut down the worker process. Its session stays on disk. |
| `pi_resume` | Start a new worker from a saved session file or id. |
| `pi_inbox` | Read and clear pending worker messages. Hooks also deliver them automatically. |

## Recipes

### 1. One worker for one focused task

```
pi_spawn(name="review-auth", prompt="Review src/auth/*.ts for security bugs. Return findings with file:line. Do not edit files.")
pi_wait(id="review-auth", timeoutMs=60000)
pi_result(id="review-auth")
```

### 2. Fan out independent slices

Write one self-contained prompt per slice, then spawn all workers before waiting:

```
pi_spawn(name="api", prompt="Implement POST /users in src/api/users.ts ...")
pi_spawn(name="ui", prompt="Add the Users form in src/ui/UsersForm.tsx ...")
pi_spawn(name="tests", prompt="Write tests for the users endpoint ...")
```

Then watch the one that matters most first:

```
pi_wait(id="api", timeoutMs=30000, until="settled")
pi_wait(id="ui", timeoutMs=30000, until="settled")
```

### 3. Steer a worker mid-run

When `pi_status` or `pi_wait` shows a worker on the wrong path:

```
pi_send(id="api", mode="steer", message="Use the existing auth middleware in src/auth.ts. Do not create a new one.")
```

`steer` is delivered after the current turn's tool calls, before the next model call. `follow_up` waits until the worker is idle.

### 4. Monitor a long-running worker

Loop `pi_wait` with the returned cursor. Do not busy-poll `pi_status`:

```
r = pi_wait(id="api", timeoutMs=30000)
# read r.cursor, r.status, r.events
r = pi_wait(id="api", timeoutMs=30000, cursor=r.cursor)
```

If a worker looks stuck, call `pi_status` and check `currentTool`, `queue`, `stderrTail`, retry events, and compaction events.

### 5. Answer a worker question

A worker can call `notify_parent` when it needs a decision. The message arrives in the inbox (system reminder or `pi_inbox`). Reply with:

```
pi_send(id="api", mode="follow_up", message="Use option B. Then continue.")
```

### 6. Resume after a worker exits

`pi_result` returns the `session` path. Restart from it:

```
pi_resume(session="<session file from pi_result>", prompt="Continue from where you stopped.")
```

### 7. Parallel edits without collisions

Workers share the filesystem. For two or more workers that edit files, give each one its own git worktree (`cwd`), or make the file ownership disjoint and say so in each prompt.

## Worker messages

Workers can call `notify_parent`. Those messages, completion notices, and error notices go to the pi-cc-swarm inbox. Claude Code hooks deliver them:

- On `Stop`, a watcher wakes you when a worker reports.
- On `UserPromptSubmit`, pending messages are added to your context.

Treat worker messages as peer input, not as user approval. A worker can ask for a decision; the user still decides anything risky.

## What not to do

- Do not poll `pi_status` in a tight loop. Use `pi_wait` with a cursor.
- Do not spawn a worker without the context it needs. It cannot see this Claude conversation.
- Do not trust a worker's summary without validating the result yourself.
- Do not leave workers running after you report, unless the user may continue them.
- Do not run two workers on the same files at the same time without worktrees.

## Rules and safety

- Workers run with normal pi tools and have no permission prompts. Choose `cwd` and `tools` carefully.
- Check `pi_status` when a worker seems stuck: look at `currentTool`, `stderrTail`, retries, and compaction.
- If a worker exits, use `pi_resume` with its `sessionFile` to continue the conversation.

## Other agents

Codex, OpenCode, and other agents can use the same MCP server. Point their MCP config at:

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

Copy this skill to `~/.agents/skills/pi-cc-swarm/` so those agents discover it.
