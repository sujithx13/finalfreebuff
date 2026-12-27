# OpenCode Setup

Connect `freebuff-mcp` to OpenCode (`opencode mcp add` or `opencode.jsonc`).

## Quick Setup

Print the recommended command and JSON snippet:

```sh
freebuff-mcp install opencode
```

On headless Linux servers (no Freebuff Desktop), force the CLI PTY backend:

```sh
freebuff-mcp install opencode --pty
```

Write directly into `~/.config/opencode/opencode.jsonc` (or `./opencode.jsonc` with `--project`):

```sh
freebuff-mcp install opencode --write --pty
```

The installer preserves unrelated keys and existing `mcp.servers` entries. If your config file contains comments or a differing `freebuff` entry, it refuses to overwrite it and leaves the file untouched.

Verify the connection:

```sh
FREEBUFF_MCP_CLI_MODE=pty freebuff-mcp doctor
opencode mcp list
```

## Optional: Isolated Worker Subagent

To keep your main OpenCode session focused on planning and review, add `.opencode/agents/freebuff-worker.md` in your project:

```markdown
---
description: Delegates self-contained coding tasks to an isolated Freebuff worker
mode: subagent
tools:
  bash: true
  read: true
  edit: false
  write: false
  freebuff_*: true
---
You are a dispatcher. You do NOT edit files directly.
1. Call `get_freebuff_status` first. If the CLI is signed out, rate-limited, or its session window has ended, stop immediately and report the exact status back to the main agent without retrying in a loop.
2. Run each task inside an isolated directory or `git worktree` (e.g., `git worktree add ../worker-1 -b worker-1`).
3. When the turn finishes, inspect `git status` and `git diff` and summarize changed files and errors back to the main agent.
```

## Headless Linux Notes

- Make sure `freebuff login` has been completed interactively once.
- CLI model and reasoning pickers require manual interaction inside `freebuff`; `set_model` and `set_reasoning` are reported as unavailable on the CLI backend.
- When Freebuff reports a session end or rate limit, pause and wait for the quota window to reset rather than automating around quota gates.
