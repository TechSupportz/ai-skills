---
name: cross-review
description: Orchestrate cross-model reviews via T3 delegation and triage external PR review comments (CodeRabbit, cubic). Use when asked to have another model or parallel reviewers (e.g. neon, astra, sol, opus) review, verify, or do a second pass on changes, or to validate PR bot feedback.
---

# Cross-model review

Cross-model review pays off through **low bug overlap** and **breaking self-review bias**, not rigid role silos. Every reviewer runs the same full, blind general review; domain rules come from existing companion skills rather than duplicated checklists here.

## Workflow

### 1. Pin the scope
Identify the diff (`git diff --merge-base <base>` plus untracked files, or working-tree changes), list the changed files, and locate any originating spec/issue. Confirm the diff is non-empty before dispatching.

### 2. Pick reviewers and settings
Call `orchestrator_capabilities` once per thread (if not already called) to resolve available providers and model IDs.

- **Cross-family by default**: choose reviewers from a different model family than the implementer. Honor any explicit model or effort shorthand the user gives (e.g. `astra 6.3 med`, `sol 6.2 high`, `neon`). When effort is unspecified, calibrate via the provider's effort/thinking option (`effort`, `reasoningEffort`, `thought_level`) rather than prompt padding: medium for routine diffs, high for architectural, multi-file, or concurrency-heavy changes.
- **Default service tier**: leave `serviceTier` unset so delegates use the standard tier; pass `serviceTier: "priority"` only when the user explicitly asks for fast mode.
- **Read-only by default**: keep reviewers read-only so the parent owns all edits. Grant edit permission only when the user asks for it (e.g. `"neon can make edits too"`).

### 3. Build a lean, blind brief and attach companion skills
Keep each reviewer's `task` lean and outcome-focused (over-specifying style or step-by-step instructions degrades frontier models). Place context first and the task after it, delimited with XML tags:

```xml
<context>
Diff command(s), changed file list, spec/acceptance criteria, and any screenshots or screen recordings (if UI/motion is in scope).
</context>

<task>
Review the changes above independently for correctness, logic and state bugs, concurrency/lifecycle issues, security, spec fidelity, simplicity, and regressions.
[Companion skills to apply, matched from the table below.]
[Optional 1-line family focus from the section below.]
</task>

<constraints>
- Read-only review: report findings without editing files. [Replace if user allowed edits.]
- Work directly; start no subagents.
</constraints>

<output>
Report only concrete, verified issues with a plausible failure path grouped by severity (High / Medium / Low), omitting style nits, speculative refactors, and theoretical edge cases that only trigger under vanishingly rare or contrived conditions. For each finding include:
1. Location (`path:line`)
2. Plausible failure scenario or spec violation
3. Minimal fix

End with a **Verification** line stating which commands/checks you ran (or `Static review only`). Done when every changed file has been inspected and every reported issue is verified against the actual code.
</output>
```

- **Blind the brief**: omit which model wrote the code and omit author rationale or assurances ("looks safe", "already tested"). Evaluating the diff cold prevents label bias and sycophancy.
- **Route companion skills** — attach only the skills that match the changed files:

| What changed | Skills to reference in `<task>` |
| --- | --- |
| Code diff / PR / spec | `code-review` — apply its Standards (repo standards + Fowler smell baseline) and Spec axes directly without spawning subagents |
| UI layout, styling, copy | `ui-taste`, `emil-design-eng`, `design-taste-frontend`, `apple-design`, `mobile-native`, `break-ui` |
| Animations, motion, gestures, perf | Read `~/.agents/skills/review-animations/SKILL.md` (user-invoked skill), plus `animation-performance`, `interrupt-ui`, `fix-layout-shift`, `gestures` as relevant |
| iOS / macOS SwiftUI | `swiftui-expert-skill` |
| Docs, PR text, prose | `nitish-writing` or `humanizer` |

- **Light family focus (secondary emphasis only)**: append at most one `"Also pay close attention to…"` sentence after the shared general mandate. Never restrict a reviewer to only its focus area:
  - **OpenAI / Codex**: API/type/contract correctness, infra/config/security hygiene, verifying claimed issues via checks/tests when permitted, and inspecting attached video/audio demos when UI/motion is in scope.
  - **Google / Gemini**: wide-context cross-module impact, compatibility gaps, and visual/UI consistency (including attached screenshots/recordings when UI is in scope).
  - **Anthropic / Claude**: multi-file logic and state invariants, application-layer security, and architectural/spec fit—while avoiding out-of-scope abstractions.

### 4. Dispatch in parallel and wait
Launch all reviewers in one turn via `delegate_task` (`role: "review"`).

- **Sync before editing**: wait for every parallel reviewer to finish before modifying any file so no reviewer audits a stale diff.
- **Honest failure reporting**: if a reviewer hits quota limits or errors, report that review as **not completed**; never silently drop it or substitute another model unasked.

### 5. Triage every finding before editing
Treat reviewer findings as **hypotheses**, never auto-patches. Verify every finding against the actual source code before touching a file. Multi-reviewer agreements rank highest; single-reviewer findings still get verified rather than discarded.

Sort every finding into one of three buckets:
1. **Valid High / Medium** — fix directly in the parent thread, then run the repo's checks/tests.
2. **False positive / feature creep / vanishingly rare edge case** — reject with a one-line reason grounded in the code (including theoretical edge cases whose likelihood is negligible compared to the complexity of guarding against them).
3. **Low-severity / judgement call / defensive extra** — surface to the user with a brief trade-off note instead of silently applying over-engineered changes.

Done when every finding is accounted for across the three buckets, all accepted fixes pass verification checks, and the summary clearly lists what was fixed, rejected, and left for user judgment.

### 6. Re-check (only when needed)
Run a second pass only when the user asks or after substantial rework. Start a fresh `delegate_task` containing the updated diff, prior findings, and any objections. Stop once valid findings are resolved and checks pass.

---

## External PR review comments (CodeRabbit, cubic, bots)

When asked to address PR bot comments instead of (or alongside) a cross-model review:
1. Fetch the unresolved review threads and verify each claim against the actual code before changing anything.
2. Fix valid issues and reject false positives or feature creep.
3. For invalid comments, post a concise reply explaining why (using `nitish-writing` for voice) before resolving the thread.
4. Surface low-severity or judgement-call comments to the user rather than blindly accepting them.
