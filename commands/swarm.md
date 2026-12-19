---
description: Run a task as a pi-cc-swarm swarm of pi workers
argument-hint: "<task>"
---

Run this task with pi-cc-swarm workers: $ARGUMENTS

Use the pi-cc-swarm skill.

1. Decide if the task splits into independent slices. If it does, write one self-contained prompt per slice. If it does not, use one worker.
2. Spawn workers with `pi_spawn`. Give each worker a clear name and cwd. Pick a model or thinking level only if the user asked for it.
3. Watch with `pi_wait`. Steer with `pi_send` when a worker goes off track. Do not poll in a tight loop.
4. Validate each worker result yourself before you report it.
5. Stop workers you no longer need with `pi_kill`, unless the user may continue them.
