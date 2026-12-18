// stdio MCP proxy for Codex's cua_repl: node proxy.mjs [<command> [args...]]
// With no command, it starts cua-repl.mjs from the newest Codex computer-use plugin,
// so a Codex update needs no re-install.
// Adds _meta["x-codex-turn-metadata"] to every tools/call, and on a "turn_ended"
// poke from stop-hook.mjs calls the hidden turn_ended tool and starts a new turn.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const NOTE =
  "\n\nNative macOS apps only. Browser calls hang: the Codex app rejects browser control " +
  "from processes it did not launch. Use a different browser tool for websites.";

// Codex's own command (node_repl --require-browser-access) needs pipes only the Codex
// app provides, so run cua-repl.mjs with the plugin's plain node and env instead.
function resolveCuaRepl() {
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const cache = path.join(codexHome, "plugins/cache/openai-bundled/unified-computer-use");
  const version = (v) => v.split(".").map(Number);
  const newer = (a, b) => {
    const [x, y] = [version(a), version(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  };
  const versions = existsSync(cache)
    ? readdirSync(cache).filter((v) => existsSync(path.join(cache, v, ".mcp.json"))).sort(newer)
    : [];
  if (!versions.length) throw new Error(`No Codex computer-use plugin in ${cache}. Turn on Computer Use in the Codex app.`);
  const version_ = versions.at(-1);
  const cfg = JSON.parse(readFileSync(path.join(cache, version_, ".mcp.json"), "utf8")).mcpServers.cua_repl;
  const env = { ...cfg.env };
  const node = env.NODE_REPL_NODE_PATH;
  const script = (env.NODE_REPL_NODE_MODULE_DIRS || "")
    .split(":").filter(Boolean)
    .map((d) => path.join(d, "@oai/cua-repl/bin/cua-repl.mjs"))
    .find(existsSync);
  if (!node || !existsSync(node) || !script) {
    throw new Error(`Codex computer-use plugin ${version_} has an unknown layout: no node or @oai/cua-repl/bin/cua-repl.mjs.`);
  }
  env.CUA_REPL_NODE_REPL_PATH ||= path.join(path.dirname(node), "node_repl");
  return { version: version_, command: node, args: [script], env };
}

main();

function main() {
let [command, ...args] = process.argv.slice(2);
let env = process.env;
if (!command) {
  try {
    const t = resolveCuaRepl();
    ({ command, args } = t);
    env = { ...process.env, ...t.env };
  } catch (e) {
    console.error(`codex-cu: ${e.message}`);
    process.exit(1);
  }
}
const claudePid = process.env.CLAUDE_PID || String(process.ppid);
const sessionId = process.env.CLAUDE_CODE_SESSION_ID || randomUUID();
let turnId = randomUUID();
let turnUsed = false;

const child = spawn(command, args, { env, stdio: ["pipe", "pipe", "inherit"] });
child.on("exit", (code) => process.exit(code ?? 1));

function lines(stream, onLine) {
  let buf = "";
  stream.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (line.trim()) onLine(line);
    }
  });
}

// Claude -> server: stamp tools/call with turn metadata.
lines(process.stdin, (line) => {
  try {
    const msg = JSON.parse(line);
    if (msg.method === "tools/call") {
      msg.params ??= {};
      msg.params._meta = {
        ...msg.params._meta,
        "x-codex-turn-metadata": JSON.stringify({ session_id: sessionId, turn_id: turnId }),
      };
      turnUsed = true;
      line = JSON.stringify(msg);
    }
  } catch {}
  child.stdin.write(line + "\n");
});
process.stdin.on("end", () => child.stdin.end());

// Server -> Claude: pass through, except replies to the proxy's own requests.
// The initialize reply gets the native-apps-only note added to its instructions.
const own = new Map();
let ownSeq = 0;
lines(child.stdout, (line) => {
  try {
    const msg = JSON.parse(line);
    if (!msg.method && own.has(msg.id)) {
      own.get(msg.id)(msg);
      own.delete(msg.id);
      return;
    }
    if (msg.result?.protocolVersion && msg.result.serverInfo) {
      msg.result.instructions = (msg.result.instructions || "") + NOTE;
      line = JSON.stringify(msg);
    }
  } catch {}
  process.stdout.write(line + "\n");
});

function endTurn() {
  const ended = turnId;
  const used = turnUsed;
  turnId = randomUUID();
  turnUsed = false;
  if (!used) return Promise.resolve();
  const id = `codex-cu-proxy-${++ownSeq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => (own.delete(id), resolve()), 10000);
    own.set(id, () => (clearTimeout(timer), resolve()));
    child.stdin.write(JSON.stringify({
      jsonrpc: "2.0", id, method: "tools/call",
      params: { name: "turn_ended", arguments: { hook_event_name: "Stop", session_id: sessionId, turn_id: ended } },
    }) + "\n");
  });
}

// One socket per Claude process, so a Stop hook only reaches its own session.
const dir = path.join(os.tmpdir(), `codex-cu-${process.getuid()}`);
const sock = path.join(dir, `${claudePid}.sock`);
mkdirSync(dir, { recursive: true, mode: 0o700 });
rmSync(sock, { force: true });
net.createServer((conn) => {
  conn.once("data", async (d) => {
    if (d.toString().trim() === "turn_ended") await endTurn();
    conn.end("ok\n");
  });
}).listen(sock);

const cleanup = () => rmSync(sock, { force: true });
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { child.kill(sig); process.exit(0); });
}
