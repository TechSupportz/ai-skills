---
name: emoji-git-commit
description: Drafts concise, emoji-prefixed commit messages and confirms before executing
---

# emoji-git-commit

Use any time the user wants to commit, or a commit is implied by staged or unstaged changes.

The repo's `commit-msg` hook enforces the format: an emoji-and-space subject, and no AI `Co-Authored-By:` trailer. Your job is the judgment the hook can't make: the right emoji, the right words, and the user's approval.

## Steps

1. **Ensure the hook.** From the repo, run `sh <this skill's dir>/scripts/install-hook.sh`. It is idempotent: it installs `.githooks/commit-msg` and sets `core.hooksPath`, refreshes a stale copy, or reports "up to date". Exit 2 means it found hooks it won't overwrite (a foreign `commit-msg`, or live hooks in `.git/hooks`); it changes nothing and prints the fix. Relay that to the user and carry on with the commit. A newly installed `.githooks/commit-msg` is a change to stage with this commit.

2. **Stage.** Run `git status --short`. Default to `git add .`, leaving out secrets, `.env` files, build artifacts and unrelated files. Say what you are staging before you stage it.

3. **Read the diff.** Run `git diff --cached` and draft from what it actually shows.

4. **Draft.** One line per change, led by the emoji for its type:
   - ✨ new feature
   - ⚡ enhancement
   - 🐞 bug fix
   - 🛠️ misc / chore

   Several distinct changes get one `-m` each, never a paragraph: `git commit -m "✨ Add dark mode toggle" -m "🐞 Fix login redirect"`.

5. **Confirm.** Show the staged files and the draft exactly as:

   📝 "✨ Add dark mode toggle" | "🐞 Fix login redirect"

   Take a single reply. Use the environment's question tool if it has one, with free-text entry and no separate "Edit" option; otherwise print the exact `git commit` command and ask: `Reply 'yes' to commit, 'cancel' to abort, or tell me how to change the message.`
   - **yes**: go to step 6.
   - **cancel**: stop without committing.
   - **anything else**: apply it as edits to the draft and repeat this step.

6. **Commit** only on an explicit "yes". If the hook rejects the message, fix the draft and return to step 5.

When scope is unclear, ask.
