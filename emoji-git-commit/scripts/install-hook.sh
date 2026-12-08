#!/bin/sh
# Install or refresh the emoji-git-commit commit-msg hook in the current repo. Safe to re-run.
# Exit 0: installed or refreshed. Exit 2: conflict with existing hooks; nothing changed.
set -eu
src="$(cd "$(dirname "$0")/.." && pwd)/hooks/commit-msg"
cd "$(git rev-parse --show-toplevel)"

hooks_path=$(git config --get core.hooksPath || true)
if [ -z "$hooks_path" ]; then
	# Setting core.hooksPath makes git ignore .git/hooks, so live hooks there would silently stop running.
	live=$(find "$(git rev-parse --git-common-dir)/hooks" -type f ! -name '*.sample' 2>/dev/null || true)
	if [ -n "$live" ]; then
		echo "conflict: core.hooksPath is unset and these hooks in .git/hooks would stop running:" >&2
		echo "$live" >&2
		echo "Move them into .githooks/ and re-run, or ask the user how to proceed." >&2
		exit 2
	fi
	set_path=1
	hooks_path=.githooks
else
	set_path=0
fi

dest="$hooks_path/commit-msg"
if [ -f "$dest" ] && ! grep -q 'emoji-git-commit' "$dest"; then
	echo "conflict: $dest exists and is not the emoji-git-commit hook." >&2
	echo "To chain it, copy $src to $hooks_path/emoji-commit-msg and add this line to $dest:" >&2
	echo "  \"\$(dirname \"\$0\")/emoji-commit-msg\" \"\$1\" || exit 1" >&2
	exit 2
fi

mkdir -p "$hooks_path"
if [ -f "$dest" ] && cmp -s "$src" "$dest"; then
	echo "up to date: $dest"
else
	cp "$src" "$dest"
	chmod +x "$dest"
	echo "installed: $dest"
fi
if [ "$set_path" = 1 ]; then
	git config core.hooksPath "$hooks_path"
	echo "set core.hooksPath=$hooks_path"
fi
