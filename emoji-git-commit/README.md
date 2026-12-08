# emoji-git-commit

A simple skill that drafts concise, emoji-prefixed commit messages

## What it does

- Reads your staged diff
- Picks an emoji prefix based on change type
- Drafts a concise message
- Installs the repo's `commit-msg` hook
- Asks for confirmation (with inline editing) before running `git commit`

## Emoji Guide

| Emoji | Type |
|-------|------|
| ✨ | New feature |
| ⚡ | Enhancement |
| 🐞 | Bug fix |
| 🛠️ | Chore/Misc |

## Commit hook

`hooks/commit-msg` rejects subjects without a leading emoji and any AI `Co-Authored-By:` trailer (Merge, Revert, fixup!, squash! and amend! subjects are exempt from the emoji rule). The skill installs it into each repo with `scripts/install-hook.sh`, which copies it to `.githooks/` and sets `core.hooksPath`, and won't overwrite hooks it didn't write.
