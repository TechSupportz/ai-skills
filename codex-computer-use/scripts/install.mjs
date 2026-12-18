// Install (or --uninstall) Codex computer use for Claude Code as the MCP server "codex-cu".
// Run with the Codex app's node: install.sh does this for you.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INSTALL = path.join(os.homedir(), ".claude/codex-cu");
const SETTINGS = path.join(os.homedir(), ".claude/settings.json");
const NODE = process.execPath;
const HOOK = `"${NODE}" "$HOME/.claude/codex-cu/stop-hook.mjs"`;
const isOurHook = (h) => (h.command || "").includes("codex-cu/stop-hook.mjs");

const ok = (m) => console.log(`  \x1b[32m✔\x1b[0m ${m}`);
const fail = (m) => (console.error(`  \x1b[31m✘\x1b[0m ${m}`), process.exit(1));

function claude(...args) {
  const r = spawnSync("claude", args, { encoding: "utf8" });
  if (r.error) fail("Claude Code's `claude` command isn't on your PATH. Install Claude Code first.");
  return r;
}

function readSettings() {
  return existsSync(SETTINGS) ? JSON.parse(readFileSync(SETTINGS, "utf8")) : {};
}

function writeSettings(s) {
  mkdirSync(path.dirname(SETTINGS), { recursive: true });
  writeFileSync(SETTINGS, JSON.stringify(s, null, 2) + "\n");
}

// Start the proxy like Claude Code would and check that the js tool shows up.
function smokeTest() {
  return new Promise((resolve) => {
    const child = spawn(NODE, [path.join(INSTALL, "proxy.mjs")], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    const done = (result) => (clearTimeout(timer), child.kill(), resolve(result));
    const timer = setTimeout(() => done({ error: err.trim() || "no reply within 30s" }), 30000);
    child.stderr.on("data", (d) => (err += d));
    child.on("exit", () => done({ error: err.trim() || "server exited" }));
    child.stdout.on("data", (d) => {
      out += d;
      for (const line of out.split("\n")) {
        try {
          const msg = JSON.parse(line);
          if (msg.id === 2) done({ tools: (msg.result?.tools || []).map((t) => t.name) });
        } catch {}
      }
    });
    const send = (m) => child.stdin.write(JSON.stringify(m) + "\n");
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "codex-cu-install", version: "1" } } });
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  });
}

async function install() {
  console.log("Installing codex-cu for Claude Code\n");
  if (process.platform !== "darwin") fail("Codex computer use only runs on macOS.");
  claude("--version");

  mkdirSync(INSTALL, { recursive: true });
  for (const f of ["proxy.mjs", "stop-hook.mjs"]) copyFileSync(path.join(HERE, f), path.join(INSTALL, f));
  ok(`Copied proxy and Stop hook to ${INSTALL}`);

  const { tools, error } = await smokeTest();
  if (!tools?.includes("js")) fail(`cua_repl didn't start: ${error || `tools were ${tools}`}`);
  ok("cua_repl starts and lists its tools");

  claude("mcp", "remove", "--scope", "user", "codex-cu");
  const server = { type: "stdio", command: NODE, args: [path.join(INSTALL, "proxy.mjs")] };
  const add = claude("mcp", "add-json", "--scope", "user", "codex-cu", JSON.stringify(server));
  if (add.status !== 0) fail(`claude mcp add-json failed: ${add.stderr.trim()}`);
  ok("Registered the codex-cu MCP server (user scope)");

  const settings = readSettings();
  const stop = ((settings.hooks ??= {}).Stop ??= []);
  for (const g of stop) g.hooks = (g.hooks || []).filter((h) => !isOurHook(h));
  settings.hooks.Stop = stop.filter((g) => g.hooks.length);
  settings.hooks.Stop.push({ hooks: [{ type: "command", command: HOOK, timeout: 15 }] });
  writeSettings(settings);
  ok("Added the Stop hook to ~/.claude/settings.json");

  console.log(`
Done. Start a new Claude Code session and try:
  "Use codex-cu to open Calculator and work out 12*12"

Codex updates are picked up automatically. To remove: install.sh --uninstall`);
}

function uninstall() {
  claude("mcp", "remove", "--scope", "user", "codex-cu");
  ok("Removed the codex-cu MCP server");
  if (existsSync(SETTINGS)) {
    const settings = readSettings();
    if (settings.hooks?.Stop) {
      for (const g of settings.hooks.Stop) g.hooks = (g.hooks || []).filter((h) => !isOurHook(h));
      settings.hooks.Stop = settings.hooks.Stop.filter((g) => g.hooks.length);
      if (!settings.hooks.Stop.length) delete settings.hooks.Stop;
      writeSettings(settings);
    }
    ok("Removed the Stop hook");
  }
  rmSync(INSTALL, { recursive: true, force: true });
  ok(`Deleted ${INSTALL}`);
}

process.argv.includes("--uninstall") ? uninstall() : await install();
