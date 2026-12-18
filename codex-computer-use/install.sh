#!/bin/sh
# Install Codex computer use for Claude Code:
#   curl -fsSL https://raw.githubusercontent.com/TechSupportz/ai-skills/main/codex-computer-use/install.sh | sh
# Remove it again with: ... | sh -s -- --uninstall
set -eu

REPO=https://raw.githubusercontent.com/TechSupportz/ai-skills/main/codex-computer-use/scripts

# The Codex app ships its own node, so nothing else needs installing.
NODE=""
for app in "/Applications/ChatGPT.app" "$HOME/Applications/ChatGPT.app" "/Applications/Codex.app" "$HOME/Applications/Codex.app"; do
  if [ -x "$app/Contents/Resources/cua_node/bin/node" ]; then NODE="$app/Contents/Resources/cua_node/bin/node"; break; fi
done
if [ -z "$NODE" ]; then
  echo "Couldn't find the Codex app's computer use. Install the Codex app, turn on Computer Use, then run this again." >&2
  exit 1
fi

# Use the scripts next to this file when run from a clone, else download them.
DIR=$(cd "$(dirname "$0")" 2>/dev/null && pwd || true)
if [ -n "$DIR" ] && [ -f "$DIR/scripts/install.mjs" ]; then
  SCRIPTS="$DIR/scripts"
else
  SCRIPTS=$(mktemp -d)
  trap 'rm -rf "$SCRIPTS"' EXIT
  for f in install.mjs proxy.mjs stop-hook.mjs; do curl -fsSL "$REPO/$f" -o "$SCRIPTS/$f"; done
fi

"$NODE" "$SCRIPTS/install.mjs" "$@"
