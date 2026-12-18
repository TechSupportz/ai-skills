# codex-computer-use

Lets Claude Code use the computer-use engine that ships with the Codex app, so Claude can drive native macOS apps (Calculator, Finder, Notes, …) in the background without taking over your screen.

## Install

You need macOS, Claude Code, and the Codex app with Computer Use turned on. Then run:

```sh
curl -fsSL https://raw.githubusercontent.com/TechSupportz/ai-skills/main/codex-computer-use/install.sh | sh
```

Start a new Claude Code session and ask it to, say, "use codex-cu to open Calculator and work out 12*12".

Codex updates are picked up automatically, so you don't need to re-run it. To remove it:

```sh
curl -fsSL https://raw.githubusercontent.com/TechSupportz/ai-skills/main/codex-computer-use/install.sh | sh -s -- --uninstall
```

## How it works

The installer registers Codex's `cua_repl` as a user-scope MCP server named `codex-cu`, run with the Codex app's own `node`. It also adds a Stop hook to `~/.claude/settings.json`. Nothing else gets installed.

| File | Purpose |
| --- | --- |
| `install.sh` | Finds the Codex app's `node` and runs the installer with it |
| `scripts/install.mjs` | Copies the scripts to `~/.claude/codex-cu/`, checks that `cua_repl` starts, then registers `codex-cu` and the Stop hook |
| `scripts/proxy.mjs` | Starts `cua-repl.mjs` from the newest Codex plugin and adds the `x-codex-turn-metadata` that it requires on every tool call |
| `scripts/stop-hook.mjs` | When a Claude turn ends, tells that session's proxy, which calls `turn_ended` |

Codex launches `cua_repl` itself as `node_repl --require-browser-access`, which needs pipes only the Codex app provides. The proxy runs `cua-repl.mjs` with plain `node` and the plugin's env instead.

## Limitation

Native apps only. The Codex app only accepts browser control from processes it launched itself, so browser calls through `codex-cu` hang. The proxy tells Claude this in the server's instructions. Use Claude in Chrome for browser work.
