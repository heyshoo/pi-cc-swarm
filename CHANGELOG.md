# Changelog

## 0.1.2

- Moved the npm package to the scoped name `@devanshoo/pi-cc-swarm`.
- The old unscoped `pi-cc-swarm` package is deprecated in favor of the scoped package.
- Install with `pi install npm:@devanshoo/pi-cc-swarm`.

## 0.1.1

- Enriched the pi-cc-swarm skill with recipes: single worker, fan-out, mid-run steer, long-running monitoring, worker questions, resume, and parallel worktrees.
- Added notes on plugin-prefixed tool names and use from other MCP agents.
- The pi package now ships only the worker extension (`notify_parent`). The skill stays in the repo and in the Claude Code plugin; other agents can copy it to `~/.agents/skills/`.
- Added `pi.image` so the package gallery shows the icon.
- Added this changelog.

## 0.1.0

- Initial release.
- Claude Code plugin: MCP server over `pi --mode rpc`, skill, `/pi-cc-swarm:swarm` command, Stop and UserPromptSubmit inbox hooks.
- pi package: `notify_parent` worker extension.
