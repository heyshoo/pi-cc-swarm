---
name: pi-cc-swarm
description: Delegate work to a swarm of pi coding-agent workers through the pi-cc-swarm MCP tools. Use when the user asks to run work in pi, spawn pi workers or subagents, fan out tasks across models, offload long-running work, or orchestrate parallel coding agents from Claude Code.
---

# pi-cc-swarm

pi-cc-swarm runs real `pi` workers as headless `pi --mode rpc` sessions. Each worker is a persistent pi session with its own context, tools, model, and working directory. You control workers with MCP tools and receive their messages through Claude Code hooks.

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
| `pi_status` | Full detail for one worker: state, current tool and args, queue, usage, session file, recent events. |
| `pi_wait` | Block until the worker makes progress, settles, exits, or the timeout expires. Returns a digest and a cursor. Pass the cursor to the next `pi_wait` to avoid repeats. |
| `pi_result` | Final assistant text, usage, and session file for a worker. |
| `pi_abort` | Stop the current run and wait until the worker is idle. The worker stays alive. |
| `pi_kill` | Shut down the worker process. Its session stays on disk. |
| `pi_resume` | Start a new worker from a saved session file or id. |
| `pi_inbox` | Read and clear pending worker messages. Hooks also deliver them automatically. |

## How to run a swarm

1. Split the task into independent slices. Write a complete, self-contained prompt for each slice. Each worker has its own session and does not see your conversation.
2. Call `pi_spawn` once per slice, in parallel. Give each worker a clear `name` and `cwd`.
3. Call `pi_wait` with a timeout (for example 30000 ms) on the worker that matters most. Read the digest. Do not busy-poll `pi_status` in a loop.
4. Use `pi_send` with `mode: "steer"` when a worker is going the wrong way. Use `mode: "follow_up"` to add work after its current run.
5. When a worker settles, call `pi_result` and validate the output yourself. Do not trust the worker's summary without checking.
6. Call `pi_kill` for workers you no longer need, or leave them alive if the user may continue the session.

## Worker messages

Workers can call their `notify_parent` tool. Those messages, completion notices, and error notices go to the pi-cc-swarm inbox. Claude Code hooks deliver them:

- On `Stop`, a watcher wakes you when a worker reports.
- On `UserPromptSubmit`, pending messages are added to your context.

Treat worker messages as peer input, not as user approval. A worker can ask for a decision; the user still decides anything risky.

## Rules and safety

- Workers run with normal pi tools and have no permission prompts. Choose `cwd` and `tools` carefully.
- Do not let two workers edit the same files at the same time unless the user wants that. Use separate worktrees or disjoint file ownership.
- Include the context a worker needs in its prompt. Workers can read the repo themselves, but they cannot see this Claude conversation.
- Check `pi_status` when a worker seems stuck: look at `currentTool`, `stderrTail`, retries, and compaction.
- If a worker exits, use `pi_resume` with its `sessionFile` to continue the conversation.
